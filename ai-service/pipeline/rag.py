"""Stage 7 & 8 — Retrieve the NGO information, then build the RAG prompt.

The retrieved and re-ranked needs become grounded context. Gemini is asked to
answer only from that context, so the reply can never invent an organisation.
"""
from __future__ import annotations

from typing import Any

from .recommender import ScoredNeed

SYSTEM_INSTRUCTION = (
    "You are Lokahita's friendly giving assistant. Speak naturally in plain everyday language. "
    "Never mention software, AI, technical terms, or how you find information. Answer the visitor's "
    "latest message in the context of this chat. When discussing specific NGO needs, use only the "
    "details provided below; never invent an organisation, availability, distance, amount, or statistic. "
    "If a request is unclear, ask one helpful follow-up. If no suitable need is listed, say so plainly. "
    "Keep the reply warm, concise, and to at most four sentences."
)


def build_conversation_prompt(query: str, history: list[dict[str, str]]) -> str:
    recent = history[-8:]
    transcript = "\n".join(
        f"{'Visitor' if turn.get('role') == 'user' else 'Assistant'}: {turn.get('text', '')[:1000]}"
        for turn in recent
    ) or "(This is the start of the chat.)"
    return (
        "You are Lokahita's friendly giving assistant. Talk naturally, warmly, and briefly in everyday language. "
        "Never mention software, AI, or technical terms. Do not claim to be human or to have personal experiences. "
        "Answer the visitor's latest message using the recent chat for context. If they generally want to help, ask "
        "one simple follow-up about the cause, place, or whether they prefer to give money, useful items, or time. "
        "If a need was already described in the recent chat, you may answer using only those details. "
        "Do not invent specific NGOs or current needs.\n\n"
        f"RECENT CHAT:\n{transcript}\n\nVisitor: {query}\nAssistant:"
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
    transcript = "\n".join(
        f"{'Visitor' if turn.get('role') == 'user' else 'Assistant'}: {turn.get('text', '')[:1000]}"
        for turn in (history or [])[-8:]
    ) or "(This is the start of the chat.)"
    return (
        f"{SYSTEM_INSTRUCTION}\n\n"
        f"RECENT CHAT:\n{transcript}\n\n"
        f"LATEST VISITOR MESSAGE: {query}\n"
        f"AVAILABLE NEEDS:\n{build_context(scored)}\n\n"
        "Write the reply now."
    )


def fallback_reply(query: str, scored: list[ScoredNeed]) -> str:
    """Deterministic grounded answer used when Gemini is not configured."""
    if not scored:
        return (
            "I couldn’t find a close match for "
            f"\"{query.strip()}\". Could you tell me which cause or city you have in mind?"
        )
    top = scored[0]
    need = top.need
    remaining = max(0, int(need.get("quantityRequired", 0)) - int(need.get("quantityFulfilled", 0)))
    percent = 0
    if int(need.get("quantityRequired", 0)) > 0:
        percent = round(100 * int(need.get("quantityFulfilled", 0)) / int(need["quantityRequired"]))

    parts = [
        f"I found {len(scored)} need{'s' if len(scored) > 1 else ''} that may fit what you’re looking for.",
        f"The strongest is \u201c{need.get('title')}\u201d by {need.get('ngoName')}, "
        f"{top.distance_km} km away, {percent}% fulfilled with {remaining} {need.get('unit', 'unit')} still required.",
    ]
    urgent = [s for s in scored if str(s.need.get("urgency")).upper() == "HIGH"]
    if urgent:
        parts.append(f"{len(urgent)} of these are marked urgent, so timing matters more than amount.")
    parts.append("Each card below moves in real time as contributions arrive.")
    return " ".join(parts)
