"""Stage 1 — NLP. Understand the request.

Extracts the structured intent carried by a plain-language message:
the category of help, quantities, place, deadline and required skills.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field, asdict
from datetime import datetime
from typing import Any

CATEGORY_LEXICON: list[tuple[str, str]] = [
    ("FOOD", r"food|rice|wheat|atta|dal|grocer|ration|meal|grain|oil|biscuit|vegetable|milk|bread|kitchen"),
    ("CLOTHING", r"t[\s-]?shirts?|shirts?|garments?|blanket|sweater|jacket|cloth|shawl|woollen|woolen|warm|cardigan|sock|uniform|saree|shoe"),
    ("EDUCATION", r"book|school|tuition|scholarship|stationery|notebook|exam|fee|library|tablet|laptop|phone|mobile|smartphone|cellphone|classroom|student|teach"),
    ("MEDICAL", r"medic|surgery|vaccine|hospital|camp|oxygen|wheelchair|medicine|insulin|dental|checkup|ambulance|blood|health"),
    ("FUNDS", r"fund|money|rupee|lakh|crore|donation|fundrais|sponsor|monetary|cash|₹"),
    ("VOLUNTEER_TIME", r"volunteer|hour|weekend|mentor|coach|manpower|hands|help out"),
]

NUMBER_WORDS = {
    "a": 1, "an": 1, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6,
    "seven": 7, "eight": 8, "nine": 9, "ten": 10, "twenty": 20, "thirty": 30,
    "forty": 40, "fifty": 50, "hundred": 100, "thousand": 1000,
}

CITIES: dict[str, tuple[float, float, list[str]]] = {
    "Mumbai": (19.076, 72.8777, ["andheri", "bandra", "dadar", "powai", "dharavi", "juhu", "kurla", "chembur"]),
    "Delhi": (28.6139, 77.209, ["saket", "rohini", "dwarka", "lajpat nagar", "karol bagh", "okhla"]),
    "Bengaluru": (12.9716, 77.5946, ["koramangala", "indiranagar", "whitefield", "jayanagar", "hsr layout"]),
    "Pune": (18.5204, 73.8567, ["kothrud", "hadapsar", "viman nagar"]),
    "Chennai": (13.0827, 80.2707, ["adyar", "velachery", "t nagar"]),
    "Kolkata": (22.5726, 88.3639, ["salt lake", "ballygunge", "howrah"]),
    "Hyderabad": (17.385, 78.4867, ["banjara hills", "secunderabad", "kukatpally"]),
    "Jaipur": (26.9124, 75.7873, ["malviya nagar", "vaishali nagar"]),
}

SKILL_PATTERNS: list[tuple[str, str]] = [
    (r"teach|tutor|class|mentor|lesson", "Teaching"),
    (r"driv|deliver|transport|van|logistic", "Driving & Logistics"),
    (r"medic|nurse|doctor|clinic|first aid", "Medical Aid"),
    (r"cook|kitchen|meal", "Cooking"),
    (r"sort|pack|warehouse|inventory", "Sorting & Packing"),
    (r"design|social media|photo|video|content", "Design & Media"),
    (r"account|audit|excel|data", "Accounting"),
]

WEEKDAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"]


@dataclass
class NlpResult:
    category: str
    quantity: int
    unit: str
    location: str
    locality: str | None
    lat: float
    lng: float
    deadline_days: int
    required_skills: list[str] = field(default_factory=list)
    keywords: list[str] = field(default_factory=list)

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


def _detect_category(text: str) -> str:
    best, best_score = "FUNDS", 0
    for category, pattern in CATEGORY_LEXICON:
        hits = len(re.findall(pattern, text, flags=re.I))
        if hits > best_score:
            best, best_score = category, hits
    return best


def _detect_quantity(text: str) -> tuple[int, str]:
    digit = re.search(r"(\d[\d,]*)\s*([a-zA-Z-]+)?", text)
    if digit:
        qty = int(digit.group(1).replace(",", ""))
        unit = (digit.group(2) or "").lower().strip("-")
        if unit in {"in", "at", "for", "before", "by", "and", "the", "to"}:
            unit = ""
        return qty, _singular(unit) if unit else "unit"
    for word, value in NUMBER_WORDS.items():
        if re.search(rf"\b{word}\b", text, flags=re.I):
            return value, "unit"
    return 100, "unit"


def _singular(word: str) -> str:
    if word.endswith("ies"):
        return word[:-3] + "y"
    if word.endswith("s") and not word.endswith("ss") and len(word) > 3:
        return word[:-1]
    return word


def _detect_location(text: str) -> tuple[str, str | None, float, float]:
    lowered = text.lower()
    for city, (lat, lng, localities) in CITIES.items():
        for locality in localities:
            if locality in lowered:
                offset = sum(ord(c) for c in locality)
                return city, locality.title(), round(lat + ((offset % 17) - 8) / 100, 4), round(lng + ((offset % 13) - 6) / 100, 4)
    for city, (lat, lng, _) in CITIES.items():
        if city.lower() in lowered:
            return city, None, lat, lng
    return "Mumbai", None, 19.076, 72.8777


def _detect_deadline_days(text: str) -> int:
    lowered = text.lower()
    explicit = re.search(r"(?:in|within|next)\s+(\d+)\s*days?", lowered)
    if explicit:
        return max(1, int(explicit.group(1)))
    if re.search(r"tonight|today|immediately|asap|right now", lowered):
        return 1
    if "tomorrow" in lowered:
        return 2
    weekday = re.search(r"(?:before|by|till)\s+(" + "|".join(WEEKDAYS) + ")", lowered)
    if weekday:
        target = WEEKDAYS.index(weekday.group(1))
        today = datetime.now().weekday()
        delta = target - today
        return delta if delta > 0 else delta + 7
    if re.search(r"this week|within a week", lowered):
        return 7
    if "next week" in lowered:
        return 10
    if "this month" in lowered:
        return 30
    return 14


def _detect_skills(text: str, category: str) -> list[str]:
    found: list[str] = []
    for pattern, skill in SKILL_PATTERNS:
        if re.search(pattern, text, flags=re.I) and skill not in found:
            found.append(skill)
    if not found and category == "VOLUNTEER_TIME":
        found.append("Field Work")
    return found[:3]


def analyse(text: str) -> NlpResult:
    """Run the full NLP understanding stage over a user or NGO message."""
    clean = (text or "").strip()
    category = _detect_category(clean)
    quantity, unit = _detect_quantity(clean)
    city, locality, lat, lng = _detect_location(clean)
    keywords = [w for w in re.findall(r"[a-zA-Z]{4,}", clean.lower())][:12]
    return NlpResult(
        category=category,
        quantity=quantity,
        unit=unit,
        location=city,
        locality=locality,
        lat=lat,
        lng=lng,
        deadline_days=_detect_deadline_days(clean),
        required_skills=_detect_skills(clean, category),
        keywords=keywords,
    )
