"""Stage 6 — Recommendation engine. Rank needs for this specific user.

Multi-signal priority formula:

    final = 0.5 * cosine
          + 0.2 * (1 / (1 + distance_km))
          + 0.2 * urgency_weight
          + 0.1 * skill_match

The sentiment stage can lift the urgency term when the message itself is
written in crisis language.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, asdict
from typing import Any

URGENCY_WEIGHT = {"HIGH": 1.0, "MEDIUM": 0.6, "LOW": 0.3}

W_COSINE = 0.5
W_PROXIMITY = 0.2
W_URGENCY = 0.2
W_SKILL = 0.1


@dataclass
class ScoredNeed:
    need: dict[str, Any]
    cosine: float
    distance_km: float
    proximity_score: float
    urgency_weight: float
    skill_score: float
    final_score: float

    def as_dict(self) -> dict[str, Any]:
        payload = asdict(self)
        payload["need"] = self.need
        return payload


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (math.sin(d_lat / 2) ** 2
         + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2)
    return radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def skill_match(required: list[str], available: list[str]) -> float:
    if not required:
        return 0.5  # neutral — the need demands no specific skill
    if not available:
        return 0.0
    have = {s.strip().lower() for s in available}
    hits = 0
    for skill in required:
        token = skill.strip().lower()
        if token in have or any(token in h or h in token for h in have):
            hits += 1
    return hits / len(required)


def rank(
    candidates: list[tuple[dict[str, Any], float]],
    user_lat: float,
    user_lng: float,
    user_skills: list[str],
    urgency_boost: float = 0.0,
    limit: int = 5,
) -> list[ScoredNeed]:
    """Re-rank FAISS candidates with the multi-signal priority formula."""
    scored: list[ScoredNeed] = []
    for need, cosine in candidates:
        distance = haversine_km(user_lat, user_lng, float(need.get("lat", 0.0)), float(need.get("lng", 0.0)))
        proximity = 1.0 / (1.0 + distance)
        urgency = URGENCY_WEIGHT.get(str(need.get("urgency", "MEDIUM")).upper(), 0.6)
        urgency = min(1.0, urgency + urgency_boost)
        skills = skill_match(need.get("requiredSkills") or [], user_skills)

        final = (W_COSINE * cosine) + (W_PROXIMITY * proximity) + (W_URGENCY * urgency) + (W_SKILL * skills)
        scored.append(ScoredNeed(
            need=need,
            cosine=round(cosine, 4),
            distance_km=round(distance, 2),
            proximity_score=round(proximity, 4),
            urgency_weight=round(urgency, 3),
            skill_score=round(skills, 3),
            final_score=round(final, 4),
        ))

    scored.sort(key=lambda s: s.final_score, reverse=True)
    return scored[:limit]
