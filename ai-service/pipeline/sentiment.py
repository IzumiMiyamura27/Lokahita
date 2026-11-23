"""Stage 2 — Sentiment AI. Understand the meaning behind the request.

Scores emotional intensity and distress so that genuinely urgent messages
are weighted above routine ones during ranking.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, asdict
from typing import Any

CRISIS_TERMS = r"urgent|urgently|emergency|immediately|asap|critical|dying|starving|crisis|disaster|flood|collapse|tonight"
DISTRESS_TERMS = r"struggl|suffer|desperate|shortage|lack|without|unable|hungry|cold|homeless|displaced|stranded"
POSITIVE_TERMS = r"thank|grateful|happy|success|celebrat|achieved|completed|delivered"
HOPE_TERMS = r"help|support|hope|together|rebuild|restore|care"


@dataclass
class SentimentResult:
    polarity: float           # -1 distressed .. +1 positive
    urgency_signal: float     # 0 .. 1 — how emergency-like the language is
    intensity: float          # 0 .. 1 — overall emotional weight
    label: str                # CRISIS | DISTRESS | NEUTRAL | POSITIVE

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


def _count(pattern: str, text: str) -> int:
    return len(re.findall(pattern, text, flags=re.I))


def analyse(text: str) -> SentimentResult:
    clean = (text or "").strip()
    if not clean:
        return SentimentResult(0.0, 0.0, 0.0, "NEUTRAL")

    crisis = _count(CRISIS_TERMS, clean)
    distress = _count(DISTRESS_TERMS, clean)
    positive = _count(POSITIVE_TERMS, clean)
    hope = _count(HOPE_TERMS, clean)
    exclamations = clean.count("!")
    shouted = sum(1 for w in clean.split() if len(w) > 3 and w.isupper())

    urgency_signal = min(1.0, (crisis * 0.42) + (distress * 0.18) + (exclamations * 0.08) + (shouted * 0.1))
    negative_weight = crisis + distress
    positive_weight = positive + (hope * 0.5)
    total = negative_weight + positive_weight
    polarity = 0.0 if total == 0 else round((positive_weight - negative_weight) / total, 3)
    intensity = min(1.0, round((negative_weight + positive_weight + exclamations) / 6, 3))

    if crisis >= 1 or urgency_signal >= 0.5:
        label = "CRISIS"
    elif distress >= 1:
        label = "DISTRESS"
    elif polarity > 0.3:
        label = "POSITIVE"
    else:
        label = "NEUTRAL"

    return SentimentResult(
        polarity=polarity,
        urgency_signal=round(urgency_signal, 3),
        intensity=intensity,
        label=label,
    )
