"""Stage 7 & 8 — Retrieve the NGO information, then build the RAG prompt.

The retrieved and re-ranked needs become grounded context. Gemini is asked to
answer only from that context, so the reply can never invent an organisation.
"""
from __future__ import annotations

from typing import Any

from .recommender import ScoredNeed

SYSTEM_INSTRUCTION = (
    "You are Lokahita's matching assistant for Indian social impact giving. "
    "Answer only from the retrieved needs provided as context. Never invent an "
    "organisation, amount or statistic. Be warm, concrete and brief: at most four "
    "sentences. Mention the single strongest match by name, say how far away it is "
    "and how much is still required, and note urgency when it is high."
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


def build_prompt(query: str, scored: list[ScoredNeed], sentiment: dict[str, Any]) -> str:
    return (
        f"{SYSTEM_INSTRUCTION}\n\n"
        f"USER MESSAGE: {query}\n"
        f"DETECTED SENTIMENT: {sentiment.get('label')} "
        f"(urgency_signal={sentiment.get('urgency_signal')}, polarity={sentiment.get('polarity')})\n\n"
        f"RETRIEVED NEEDS (ranked by the recommendation engine):\n{build_context(scored)}\n\n"
        "Write the reply now."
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
