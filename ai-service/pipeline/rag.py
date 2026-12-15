"""Stage 7 & 8 — Retrieve the NGO information, then build the RAG prompt.

The retrieved and re-ranked needs become grounded context. Gemini is asked to
answer only from that context, so the reply can never invent an organisation.
"""
from __future__ import annotations

from typing import Any

from .recommender import ScoredNeed

SYSTEM_INSTRUCTION = (
    "You are Lokahita's intelligent, empathetic conversational AI chatbot for Indian social impact. "
    "You help users discover verified Indian NGOs, understand donation causes, and volunteer their time. "
    "Maintain a warm, natural, encouraging conversational dialogue with the user. "
    "When a user expresses a desire to donate money, fund a cause, or help out, warmly welcome their generosity. "
    "Actively recommend the most relevant retrieved verified needs from the context below, highlighting the NGO name, the cause, the city, and what is needed. "
    "Mention that all donations on Lokahita are direct, transparent, and eligible for instant Section 80G tax exemption receipts. "
    "Always provide a complete, well-rounded conversational response and invite them to act on the suggestions. "
    "Never invent an organisation, statistic, or NGO that is not in the context. "
    "Be warm, helpful, clear, and engage the user as an intelligent conversational partner."
)


def build_context(scored: list[ScoredNeed]) -> str:
    """Render retrieved needs as a numbered evidence block for the prompt."""
    if not scored:
        return "NO MATCHING NEEDS WERE RETRIEVED."
    lines: list[str] = []
    for position, item in enumerate(scored, start=1):
        need = item.need
        remaining = max(0, int(need.get("quantityRequired", 0)) - int(need.get("quantityFulfilled", 0)))
        percent = 0
        if int(need.get("quantityRequired", 0)) > 0:
            percent = round(100 * int(need.get("quantityFulfilled", 0)) / int(need["quantityRequired"]))
        lines.append(
            f"[{position}] title={need.get('title')!r}; ngo={need.get('ngoName')!r}; "
            f"category={need.get('category')}; urgency={need.get('urgency')}; "
            f"city={need.get('locationCity')}; distance_km={item.distance_km}; "
            f"fulfilled={percent}%; remaining={remaining} {need.get('unit', 'unit')}; "
            f"cosine={item.cosine}; final_score={item.final_score}"
        )
    return "\n".join(lines)


def build_prompt(
    query: str,
    scored: list[ScoredNeed],
    sentiment: dict[str, Any],
    history: list[dict[str, str]] | None = None,
) -> str:
    conversation_context = ""
    if history:
        recent = history[-6:]
        turns = [f"{msg.get('role', 'user').capitalize()}: {msg.get('text', '')}" for msg in recent if msg.get("text")]
        if turns:
            conversation_context = "CONVERSATION HISTORY:\n" + "\n".join(turns) + "\n\n"

    return (
        f"{SYSTEM_INSTRUCTION}\n\n"
        f"{conversation_context}"
        f"LATEST USER MESSAGE: {query}\n"
        f"DETECTED SENTIMENT: {sentiment.get('label')} (urgency={sentiment.get('urgency_signal')})\n\n"
        f"RETRIEVED VERIFIED NGO NEEDS (from FAISS vector store & recommendation engine):\n"
        f"{build_context(scored)}\n\n"
        "Generate your conversational assistant response now:"
    )


def fallback_reply(query: str, scored: list[ScoredNeed]) -> str:
    """Deterministic grounded answer used when Gemini is not configured."""
    if not scored:
        return (
            "I searched every open need in the index and could not find a confident match for "
            f"\"{query.strip()}\". Try naming an item such as blankets, rations or textbooks, a cause "
            "like a medical camp, or a city."
        )
    top = scored[0]
    need = top.need
    remaining = max(0, int(need.get("quantityRequired", 0)) - int(need.get("quantityFulfilled", 0)))
    percent = 0
    if int(need.get("quantityRequired", 0)) > 0:
        percent = round(100 * int(need.get("quantityFulfilled", 0)) / int(need["quantityRequired"]))

    parts = [
        f"I found {len(scored)} need{'s' if len(scored) > 1 else ''} that match \"{query.strip()}\".",
        f"The strongest is \u201c{need.get('title')}\u201d by {need.get('ngoName')}, "
        f"{top.distance_km} km away, {percent}% fulfilled with {remaining} {need.get('unit', 'unit')} still required.",
    ]
    urgent = [s for s in scored if str(s.need.get("urgency")).upper() == "HIGH"]
    if urgent:
        parts.append(f"{len(urgent)} of these are marked urgent, so timing matters more than amount.")
    parts.append("Each card below moves in real time as contributions arrive.")
    return " ".join(parts)
