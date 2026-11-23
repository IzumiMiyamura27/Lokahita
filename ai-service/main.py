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
import time
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from pipeline import db as need_db
from pipeline import embeddings, gemini, nlp, rag, recommender, sentiment, verification
from pipeline.faiss_store import STORE, cosine_similarity

logging.basicConfig(level=logging.INFO)
LOGGER = logging.getLogger("lokahita.ai")

app = FastAPI(
    title="Lokahita AI Service",
    version="1.0.0",
    description="NLP, sentiment, embeddings, FAISS retrieval, recommendation and RAG for Lokahita.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def hydrate() -> dict[str, Any]:
    """Rebuild the FAISS index from PostgreSQL (needs joined with NGOs)."""
    rows = need_db.fetch_open_needs()
    if not rows:
        LOGGER.info("Nothing to hydrate — index left as-is (%d needs)", len(STORE))
        return {"hydrated": 0, "total": len(STORE)}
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


@app.post("/ai/index")
def index_need(payload: IndexRequest) -> dict[str, Any]:
    """Embed a published need and upsert it into the FAISS collection."""
    record = payload.model_dump()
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


# --------------------------------------------------------------------------- #
# Step 2B — plain-text need extraction
# --------------------------------------------------------------------------- #

@app.post("/ai/extract")
def extract(payload: ExtractRequest) -> dict[str, Any]:
    understanding = nlp.analyse(payload.rawText)
    mood = sentiment.analyse(payload.rawText)

    urgency = "HIGH" if mood.urgency_signal >= 0.5 or understanding.deadline_days <= 3 else (
        "MEDIUM" if understanding.deadline_days <= 10 else "LOW"
    )
    place = f"{understanding.locality}, {understanding.location}" if understanding.locality else understanding.location
    quantity_label = (
        f"Rs. {understanding.quantity:,}" if understanding.unit == "rupee"
        else f"{understanding.quantity} {understanding.unit}{'' if understanding.quantity == 1 else 's'}"
    )
    title = f"{quantity_label} needed in {place}".title()

    vector = embeddings.encode(
        embeddings.need_text({
            "title": title,
            "rawText": payload.rawText,
            "category": understanding.category,
            "locationCity": understanding.location,
            "unit": understanding.unit,
            "requiredSkills": understanding.required_skills,
        })
    )

    return {
        "extraction": {
            "category": understanding.category,
            "urgency": urgency,
            "quantity": understanding.quantity,
            "location": understanding.location,
            "deadline_days": understanding.deadline_days,
            "required_skills": understanding.required_skills,
        },
        "title": title,
        "unit": understanding.unit,
        "locality": understanding.locality,
        "lat": understanding.lat,
        "lng": understanding.lng,
        "sentiment": mood.as_dict(),
        "confidence": round(min(0.97, 0.6 + 0.1 * len(understanding.keywords) / 4), 2),
        "vector": {
            "dim": int(vector.shape[0]),
            "collection": "ngo_needs",
            "preview": [round(float(v), 6) for v in vector[:24].tolist()],
        },
    }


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

    # 8 — RAG: build the grounded prompt
    prompt = rag.build_prompt(query or "open needs near me", ranked, mood.as_dict())
    record("RAG", f"prompt built with {len(ranked)} grounded sources", prompt_chars=len(prompt))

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
