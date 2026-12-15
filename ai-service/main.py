"""Lokahita AI microservice (FastAPI).

Communication bridge between Java (Spring Boot) and the Python ML stack.

Request path for a user message:
    React -> Spring Boot -> FastAPI
        -> NLP (understand the request)
        -> Sentiment AI (understand the meaning)
        -> Sentence Transformer (text -> embedding)
        -> FAISS (search similar needs)
        -> Cosine similarity (find the best match)
        -> Recommendation engine (rank by need)
        -> Retrieve NGO information
        -> RAG (build the grounded prompt)
        -> Gemini LLM (write the natural-language reply)
    -> Spring Boot -> React -> user sees the result
"""
from __future__ import annotations

import logging
import os
import time
import uuid
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

# Load root .env
_ROOT_ENV = Path(__file__).resolve().parent.parent / ".env"
if _ROOT_ENV.exists():
    load_dotenv(_ROOT_ENV)
_LOCAL_ENV = Path(__file__).resolve().parent.parent / ".env.local"
if _LOCAL_ENV.exists():
    load_dotenv(_LOCAL_ENV, override=True)

from fastapi import BackgroundTasks, FastAPI, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request as StarletteRequest
from starlette.responses import Response as StarletteResponse

from pipeline import db as need_db
from pipeline import embeddings, gemini, nlp, predictor, rag, recommender, sentiment, verification
from pipeline.faiss_store import STORE, cosine_similarity

logging.basicConfig(level=logging.INFO)
LOGGER = logging.getLogger("lokahita.ai")

app = FastAPI(
    title="Lokahita AI Service",
    version="1.0.0",
    description="NLP, sentiment, embeddings, FAISS retrieval, recommendation and RAG for Lokahita.",
)

class TimingAndTracingMiddleware(BaseHTTPMiddleware):
    """Injects distributed request IDs and latency metrics headers into every response."""
    async def dispatch(self, request: StarletteRequest, call_next: Any) -> StarletteResponse:
        req_id = request.headers.get("x-request-id") or f"req_{uuid.uuid4().hex[:12]}"
        started = time.perf_counter()
        response = await call_next(request)
        duration_ms = round((time.perf_counter() - started) * 1000, 2)
        response.headers["X-Request-Id"] = req_id
        response.headers["X-Processing-Time-Ms"] = str(duration_ms)
        response.headers["X-Lokahita-Service"] = "ai-microservice"
        return response

app.add_middleware(TimingAndTracingMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --------------------------------------------------------------------------- #
# Background Queue & Task Management
# --------------------------------------------------------------------------- #

class TaskState:
    PENDING = "PENDING"
    PROCESSING = "PROCESSING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"

class IndexTaskManager:
    def __init__(self) -> None:
        self.tasks: dict[str, dict[str, Any]] = {}
        self.total_queued: int = 0
        self.total_processed: int = 0
        self.total_failed: int = 0

    def create_task(self, need_id: str) -> str:
        task_id = f"task_{uuid.uuid4().hex[:12]}"
        self.tasks[task_id] = {
            "id": task_id,
            "needId": need_id,
            "status": TaskState.PENDING,
            "createdAt": time.time(),
            "completedAt": None,
            "error": None,
        }
        self.total_queued += 1
        return task_id

    def mark_processing(self, task_id: str) -> None:
        if task_id in self.tasks:
            self.tasks[task_id]["status"] = TaskState.PROCESSING

    def mark_completed(self, task_id: str, meta: dict[str, Any] | None = None) -> None:
        if task_id in self.tasks:
            self.tasks[task_id]["status"] = TaskState.COMPLETED
            self.tasks[task_id]["completedAt"] = time.time()
            if meta:
                self.tasks[task_id]["meta"] = meta
            self.total_processed += 1

    def mark_failed(self, task_id: str, error: str) -> None:
        if task_id in self.tasks:
            self.tasks[task_id]["status"] = TaskState.FAILED
            self.tasks[task_id]["completedAt"] = time.time()
            self.tasks[task_id]["error"] = error
            self.total_failed += 1

    def get_status(self, task_id: str) -> dict[str, Any] | None:
        return self.tasks.get(task_id)

    def stats(self) -> dict[str, Any]:
        pending = sum(1 for t in self.tasks.values() if t["status"] in (TaskState.PENDING, TaskState.PROCESSING))
        return {
            "pending": pending,
            "totalQueued": self.total_queued,
            "totalProcessed": self.total_processed,
            "totalFailed": self.total_failed,
            "activeTasks": len(self.tasks),
        }

TASK_MANAGER = IndexTaskManager()

def process_index_task(task_id: str, record: dict[str, Any]) -> None:
    TASK_MANAGER.mark_processing(task_id)
    try:
        need_id = record["id"]
        vector = embeddings.encode(embeddings.need_text(record))
        STORE.upsert(need_id, vector, record)
        TASK_MANAGER.mark_completed(task_id, {
            "needId": need_id,
            "dim": int(vector.shape[0]),
            "indexedCount": len(STORE),
        })
        LOGGER.info("Async vector indexing completed for need %s (task=%s)", need_id, task_id)
    except Exception as exc:
        LOGGER.exception("Async vector indexing failed for need %s (task=%s): %s", record.get("id"), task_id, exc)
        TASK_MANAGER.mark_failed(task_id, str(exc))


DEFAULT_FALLBACK_NEEDS = [
    {
        "id": "need-funds-winter-ration",
        "title": "Winter ration kits procurement for 500 vulnerable families",
        "rawText": "Appealing for ₹250000 in funds to procure winter ration kits for 500 families in Delhi within a week",
        "category": "FUNDS",
        "urgency": "HIGH",
        "quantityRequired": 250000,
        "quantityFulfilled": 96500,
        "unit": "rupee",
        "locationCity": "Delhi",
        "lat": 28.5245,
        "lng": 77.2066,
        "requiredSkills": [],
        "ngoName": "Annapurna Relief Trust",
    },
    {
        "id": "need-clothing-blankets",
        "title": "78 blankets and warm sweaters for pavement families in Andheri",
        "rawText": "Urgently need 78 blankets and sweaters for pavement families in Andheri Mumbai before Friday",
        "category": "CLOTHING",
        "urgency": "HIGH",
        "quantityRequired": 78,
        "quantityFulfilled": 41,
        "unit": "blanket",
        "locationCity": "Mumbai",
        "lat": 19.1197,
        "lng": 72.8464,
        "requiredSkills": [],
        "ngoName": "Asha Kiran Foundation",
    },
    {
        "id": "need-food-meals",
        "title": "600 cooked meal kits for daily-wage workers at Saket shelter",
        "rawText": "Need 600 cooked meal kits for daily-wage workers at the Saket shelter in Delhi",
        "category": "FOOD",
        "urgency": "HIGH",
        "quantityRequired": 600,
        "quantityFulfilled": 312,
        "unit": "kit",
        "locationCity": "Delhi",
        "lat": 28.5245,
        "lng": 77.2066,
        "requiredSkills": [],
        "ngoName": "Annapurna Relief Trust",
    },
    {
        "id": "need-medical-eyecamp",
        "title": "Free eye-care and cataract screening camp for 200 seniors",
        "rawText": "Organising a free eye-care camp for 200 senior citizens in Okhla Delhi early next month",
        "category": "MEDICAL",
        "urgency": "MEDIUM",
        "quantityRequired": 200,
        "quantityFulfilled": 45,
        "unit": "checkup",
        "locationCity": "Delhi",
        "lat": 28.6139,
        "lng": 77.209,
        "requiredSkills": ["Medical Aid", "First Aid"],
        "ngoName": "Umeed Health Mission Trust",
    },
    {
        "id": "need-education-tablets",
        "title": "40 tablets for digital classrooms for girls in Koramangala",
        "rawText": "We require 40 tablets for digital classrooms for girls in Koramangala Bengaluru this month",
        "category": "EDUCATION",
        "urgency": "MEDIUM",
        "quantityRequired": 40,
        "quantityFulfilled": 14,
        "unit": "tablet",
        "locationCity": "Bengaluru",
        "lat": 12.9716,
        "lng": 77.5946,
        "requiredSkills": ["Teaching"],
        "ngoName": "Goonj Karnataka Initiative",
    },
]


def hydrate() -> dict[str, Any]:
    """Rebuild the FAISS index from PostgreSQL (needs joined with NGOs), falling back to verified seed catalog."""
    rows = need_db.fetch_open_needs()
    if not rows:
        LOGGER.info("No open needs in database — populating FAISS index with verified fallback catalog")
        rows = DEFAULT_FALLBACK_NEEDS

    # A rebuild, not a merge: anything absent from the database drops out.
    STORE.clear()
    vectors = embeddings.encode_batch([embeddings.need_text(row) for row in rows])
    for row, vector in zip(rows, vectors):
        STORE.upsert(row["id"], vector, row)
    LOGGER.info("FAISS hydration complete — %d needs indexed", len(STORE))
    return {"hydrated": len(rows), "total": len(STORE), "backend": STORE.backend}


@app.on_event("startup")
def on_startup() -> None:
    started = time.perf_counter()
    result = hydrate()
    LOGGER.info(
        "Startup complete in %.2fs — backend=%s, indexed=%s, dim=%d, gemini=%s",
        time.perf_counter() - started,
        result.get("backend", STORE.backend),
        result.get("total"),
        embeddings.EMBEDDING_DIM,
        gemini.is_configured(),
    )


@app.post("/ai/index/hydrate")
def rehydrate() -> dict[str, Any]:
    """Manually triggered full resync from the database."""
    return hydrate()


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #

class MatchSearchRequest(BaseModel):
    query: str = ""
    messages: list[dict[str, Any]] = Field(default_factory=list)
    lat: float = 19.076
    lng: float = 72.8777
    skills: list[str] = Field(default_factory=list)
    category: str | None = None
    maxDistanceKm: float | None = None
    limit: int = 4


class ExtractRequest(BaseModel):
    rawText: str


class IndexRequest(BaseModel):
    id: str
    title: str = ""
    rawText: str = ""
    category: str = "FUNDS"
    urgency: str = "MEDIUM"
    locationCity: str = "Mumbai"
    unit: str = "unit"
    lat: float = 19.076
    lng: float = 72.8777
    quantityRequired: int = 0
    quantityFulfilled: int = 0
    ngoName: str = ""
    requiredSkills: list[str] = Field(default_factory=list)


# --------------------------------------------------------------------------- #
# Health & index management
# --------------------------------------------------------------------------- #

@app.get("/api/health")
@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "ok": True,
        "service": "lokahita-ai",
        "vector_backend": STORE.backend,
        "indexed_needs": len(STORE),
        "embedding_dim": embeddings.EMBEDDING_DIM,
        "gemini": gemini.is_configured(),
    }


@app.post("/ai/index", status_code=status.HTTP_200_OK)
def index_need(
    payload: IndexRequest,
    background_tasks: BackgroundTasks,
    async_mode: bool = Query(default=False, alias="async"),
) -> dict[str, Any]:
    """Embed a published need and upsert it into the FAISS collection.
    
    When async_mode is True, enqueues the embedding task in the background
    worker and returns immediately with a task status identifier.
    """
    record = payload.model_dump()
    if async_mode:
        task_id = TASK_MANAGER.create_task(payload.id)
        background_tasks.add_task(process_index_task, task_id, record)
        return {
            "queued": True,
            "taskId": task_id,
            "status": "PENDING",
            "needId": payload.id,
            "message": "Need vector indexing queued in background worker",
        }

    # Synchronous path
    vector = embeddings.encode(embeddings.need_text(record))
    STORE.upsert(payload.id, vector, record)
    return {
        "indexed": True,
        "id": payload.id,
        "dim": int(vector.shape[0]),
        "collection": "ngo_needs",
        "backend": STORE.backend,
        "embedding": [round(float(v), 6) for v in vector.tolist()],
    }


@app.get("/ai/tasks/status/{task_id}")
def task_status(task_id: str) -> dict[str, Any]:
    """Get the current progress of an asynchronous background indexing task."""
    stat = TASK_MANAGER.get_status(task_id)
    if not stat:
        return {"error": "Task not found", "taskId": task_id, "found": False}
    return {"found": True, "task": stat}


@app.get("/ai/queue")
def queue_metrics() -> dict[str, Any]:
    """Inspect background AI queue metrics and worker activity."""
    return {
        "queue": TASK_MANAGER.stats(),
        "vectorStore": {
            "backend": STORE.backend,
            "indexedNeeds": len(STORE),
            "dim": embeddings.EMBEDDING_DIM,
        },
    }


@app.post("/ai/index/bulk")
def index_bulk(payload: list[IndexRequest]) -> dict[str, Any]:
    texts = [embeddings.need_text(item.model_dump()) for item in payload]
    vectors = embeddings.encode_batch(texts)
    for item, vector in zip(payload, vectors):
        STORE.upsert(item.id, vector, item.model_dump())
    return {"indexed": len(payload), "total": len(STORE), "backend": STORE.backend}


# --------------------------------------------------------------------------- #
# Step 2A — document pre-screening
# --------------------------------------------------------------------------- #

@app.post("/ai/verify-document")
def verify_document(payload: dict[str, Any]) -> dict[str, Any]:
    return verification.prescreen(payload)


class ScreenshotVerifyRequest(BaseModel):
    imageData: str
    expectedUtr: str = ""
    expectedAmount: float = 0
    ngoName: str = ""


@app.post("/ai/verify-payment-screenshot")
def verify_screenshot(payload: ScreenshotVerifyRequest) -> dict[str, Any]:
    """Verify UPI screenshot using Gemini 1.5 Flash Vision OCR & UTR matching."""
    return verification.verify_payment_screenshot(
        image_data=payload.imageData,
        expected_utr=payload.expectedUtr,
        expected_amount=payload.expectedAmount,
        expected_ngo=payload.ngoName,
    )


# --------------------------------------------------------------------------- #
# Step 2B — plain-text need extraction
# --------------------------------------------------------------------------- #

@app.post("/ai/extract")
def extract(payload: ExtractRequest) -> dict[str, Any]:
    llm_extracted = gemini.extract_need_with_gemini(payload.rawText)
    understanding = nlp.analyse(payload.rawText)
    mood = sentiment.analyse(payload.rawText)

    if llm_extracted and isinstance(llm_extracted, dict):
        category = llm_extracted.get("category", understanding.category)
        urgency = llm_extracted.get("urgency", "MEDIUM")
        quantity = int(llm_extracted.get("quantity") or understanding.quantity)
        unit = str(llm_extracted.get("unit") or understanding.unit)
        location = str(llm_extracted.get("location") or understanding.location)
        locality = llm_extracted.get("locality") or understanding.locality
        deadline_days = int(llm_extracted.get("deadline_days") or understanding.deadline_days)
        required_skills = list(llm_extracted.get("required_skills") or understanding.required_skills)
        lat = understanding.lat
        lng = understanding.lng
    else:
        category = understanding.category
        urgency = "HIGH" if mood.urgency_signal >= 0.5 or understanding.deadline_days <= 3 else (
            "MEDIUM" if understanding.deadline_days <= 10 else "LOW"
        )
        quantity = understanding.quantity
        unit = understanding.unit
        location = understanding.location
        locality = understanding.locality
        deadline_days = understanding.deadline_days
        required_skills = understanding.required_skills
        lat = understanding.lat
        lng = understanding.lng

    place = f"{locality}, {location}" if locality else location
    quantity_label = (
        f"Rs. {quantity:,}" if unit == "rupee"
        else f"{quantity} {unit}{'' if quantity == 1 else 's'}"
    )
    title = f"{quantity_label} needed in {place}".title()

    vector = embeddings.encode(
        embeddings.need_text({
            "title": title,
            "rawText": payload.rawText,
            "category": category,
            "locationCity": location,
            "unit": unit,
            "requiredSkills": required_skills,
        })
    )

    return {
        "extraction": {
            "category": category,
            "urgency": urgency,
            "quantity": quantity,
            "location": location,
            "deadline_days": deadline_days,
            "required_skills": required_skills,
        },
        "title": title,
        "unit": unit,
        "locality": locality,
        "lat": lat,
        "lng": lng,
        "sentiment": mood.as_dict(),
        "confidence": round(0.95 if llm_extracted else min(0.97, 0.6 + 0.1 * len(understanding.keywords) / 4), 2),
        "source": "gemini-llm" if llm_extracted else "nlp-lexicon",
        "vector": {
            "dim": int(vector.shape[0]),
            "collection": "ngo_needs",
            "preview": [round(float(v), 6) for v in vector[:24].tolist()],
        },
    }


@app.post("/ai/predict-fulfilment")
def predict_fulfilment(payload: dict[str, Any]) -> dict[str, Any]:
    """Random Forest prediction of whether an appeal will be fulfilled before expiring."""
    return predictor.predict_need_risk(payload)


# --------------------------------------------------------------------------- #
# Step 2C — the full retrieval + RAG pipeline
# --------------------------------------------------------------------------- #

@app.post("/ai/match-search")
def match_search(payload: MatchSearchRequest) -> dict[str, Any]:
    started = time.perf_counter()
    stages: list[dict[str, Any]] = []

    def record(name: str, detail: str, **extra: Any) -> None:
        stages.append({"stage": name, "detail": detail, **extra})

    query = (payload.query or "").strip()
    q_lower = query.lower()
    greetings = {"hi", "hello", "hey", "namaste", "namaskar", "good morning", "good evening", "who are you", "what are you", "help", "sup", "wassup"}
    is_greeting = q_lower in greetings or any(q_lower.startswith(g + " ") for g in ["hi", "hello", "hey", "namaste"])
    is_faq = any(p in q_lower for p in ["how does lokahita work", "what is 80g", "what is lokahita", "how to verify", "tell me about lokahita"])

    if is_greeting or is_faq:
        if is_greeting:
            prompt = (
                f'The user greeted you with: "{query}". Reply warmly and conversationally in 1-2 friendly sentences as '
                'Lokahita\'s social impact AI chatbot. Introduce yourself and ask how you can help them support causes or find NGOs today. '
                'Do not recommend specific needs or organizations yet.'
            )
            reply = gemini.generate(prompt) or (
                "Namaste! I'm Lokahita's AI impact assistant. I can help you discover verified local causes, "
                "explain 80G tax benefits, or find volunteering opportunities. How can I help you today?"
            )
        else:
            prompt = (
                f'The user asked: "{query}". Answer conversationally and clearly in 2-3 sentences as Lokahita\'s assistant. '
                'Explain how Lokahita works with verified NGOs, 0% fee direct donations, instant 80G receipts, and post-fulfillment proof. '
                'Invite them to search for a cause.'
            )
            reply = gemini.generate(prompt) or (
                "Lokahita connects you directly with verified Indian NGOs. All donations are trackable, direct, "
                "and eligible for instant Section 80G tax exemption receipts. Try searching for causes like 'blankets in Mumbai' or 'food relief in Delhi'!"
            )
        return {
            "reply": reply,
            "matches": [],
            "sentiment": {"label": "POSITIVE", "score": 0.9, "urgency_signal": 0.2},
            "pipeline": [
                {"stage": "Intent Detection", "detail": "Conversational greeting" if is_greeting else "Platform FAQ"},
                {"stage": "Conversational AI", "detail": "Direct assistant response"}
            ],
            "meta": {
                "latency_ms": round((time.perf_counter() - started) * 1000, 2),
                "mode": "conversational",
            }
        }

    # 1 — NLP: understand the request
    understanding = nlp.analyse(query)
    record("NLP", f"intent={understanding.category}, place={understanding.location}",
           keywords=understanding.keywords[:6])

    # 2 — Sentiment AI: understand the meaning
    mood = sentiment.analyse(query)
    record("Sentiment AI", f"{mood.label} (urgency={mood.urgency_signal})", **mood.as_dict())

    # 3 — Sentence Transformer: text -> embedding
    vector = embeddings.encode(query or "open needs near me")
    record("Sentence Transformer", f"{embeddings.EMBEDDING_DIM}-dim embedding",
           model=embeddings.MODEL_NAME)

    # 4 — FAISS: search similar needs
    pool = max(payload.limit * 5, 20)
    candidates = STORE.search(vector, k=pool)
    record("FAISS", f"retrieved {len(candidates)} candidates from {len(STORE)} indexed needs",
           backend=STORE.backend)

    # 5 — Cosine similarity: confirm the best matches
    if candidates:
        best = max(score for _, score in candidates)
        record("Cosine Similarity", f"best similarity {round(best, 4)}")
    else:
        record("Cosine Similarity", "no vectors to compare")

    # Optional hard filters from the caller
    filtered = [
        (need, score) for need, score in candidates
        if (not payload.category or need.get("category") == payload.category)
    ]

    # 6 — Recommendation engine: rank by need
    ranked = recommender.rank(
        filtered,
        user_lat=payload.lat,
        user_lng=payload.lng,
        user_skills=payload.skills,
        urgency_boost=0.15 * mood.urgency_signal,
        limit=payload.limit,
    )
    if payload.maxDistanceKm is not None:
        ranked = [r for r in ranked if r.distance_km <= payload.maxDistanceKm]
    record("Recommendation Engine",
           f"ranked {len(ranked)} needs with 0.5*cosine + 0.2*proximity + 0.2*urgency + 0.1*skill")

    # 7 — Retrieve NGO information (already carried on each payload)
    record("Retrieve NGO Info", f"attached organisation context for {len(ranked)} needs")

    # 8 — RAG: build the grounded prompt with multi-turn conversation memory
    history_turns = [
        {"role": str(m.get("role", "user")), "text": str(m.get("text", ""))}
        for m in (payload.messages or [])
        if m.get("text")
    ]
    prompt = rag.build_prompt(query or "open needs near me", ranked, mood.as_dict(), history=history_turns)
    record("RAG", f"prompt built with {len(ranked)} grounded sources and {len(history_turns)} history turns", prompt_chars=len(prompt))

    # 9 — Gemini LLM: natural-language reply
    reply = gemini.generate(prompt)
    if reply:
        record("Gemini LLM", "reply generated by gemini", model=gemini.MODEL_NAME)
    else:
        reply = rag.fallback_reply(query or "open needs near me", ranked)
        record("Gemini LLM", "api key absent — grounded deterministic reply used")

    matches = []
    for item in ranked:
        need = item.need
        required = int(need.get("quantityRequired", 0) or 0)
        fulfilled = int(need.get("quantityFulfilled", 0) or 0)
        matches.append({
            "id": need.get("id"),
            "title": need.get("title"),
            "ngoName": need.get("ngoName"),
            "category": need.get("category"),
            "urgency": need.get("urgency"),
            "locationCity": need.get("locationCity"),
            "unit": need.get("unit"),
            "distanceKm": item.distance_km,
            "fulfillmentPct": round(100 * fulfilled / required) if required else 0,
            "remainingUnits": max(0, required - fulfilled),
            "cosine": item.cosine,
            "finalScore": item.final_score,
        })

    return {
        "reply": reply,
        "matches": matches,
        "sentiment": mood.as_dict(),
        "pipeline": stages,
        "meta": {
            "embeddingDim": embeddings.EMBEDDING_DIM,
            "vectorBackend": STORE.backend,
            "indexedNeeds": len(STORE),
            "latencyMs": round((time.perf_counter() - started) * 1000, 2),
            "formula": "0.5*cosine + 0.2*(1/(1+km)) + 0.2*urgency + 0.1*skill",
        },
    }


@app.post("/ai/similarity")
def similarity(payload: dict[str, str]) -> dict[str, Any]:
    """Utility endpoint — direct cosine similarity between two texts."""
    left = embeddings.encode(payload.get("a", ""))
    right = embeddings.encode(payload.get("b", ""))
    return {"cosine": round(cosine_similarity(left, right), 6)}
