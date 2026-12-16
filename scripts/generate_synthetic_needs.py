"""Append balanced, clearly synthetic extraction examples to the evaluation JSONL."""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / "data" / "evaluation" / "need-extraction-synthetic.jsonl"
RAG_DATASET = ROOT / "data" / "rag" / "needs-synthetic.jsonl"

LOCATIONS = [
    ("Mumbai", "Andheri"), ("Mumbai", "Dharavi"), ("Mumbai", "Bandra"),
    ("Delhi", "Saket"), ("Delhi", "Okhla"), ("Delhi", "Rohini"),
    ("Bengaluru", "Koramangala"), ("Bengaluru", "Whitefield"), ("Bengaluru", "Jayanagar"),
    ("Pune", "Kothrud"), ("Pune", "Hadapsar"), ("Chennai", "Adyar"),
    ("Chennai", "Velachery"), ("Kolkata", "Salt Lake"), ("Kolkata", "Howrah"),
    ("Hyderabad", "Secunderabad"), ("Hyderabad", "Kukatpally"),
    ("Jaipur", "Malviya Nagar"), ("Jaipur", "Vaishali Nagar"),
]

SPECS = {
    "FOOD": {
        "items": ["meals", "rice", "ration kits", "milk packets", "food parcels", "bread loaves", "grocery kits", "vegetable kits", "snack packs", "wheat flour bags"],
        "recipients": ["families facing food shortages", "children at the community kitchen", "daily-wage workers", "older residents", "families displaced by flooding"],
    },
    "CLOTHING": {
        "items": ["blankets", "sweaters", "jackets", "shawls", "socks", "uniforms", "shirts", "t-shirts", "sarees", "cardigans"],
        "recipients": ["families in the night shelter", "children at the learning centre", "older people living alone", "people without warm clothing", "families in the resettlement colony"],
    },
    "EDUCATION": {
        "items": ["books", "notebooks", "school bags", "tablets", "laptops", "stationery kits", "exam guides", "library books", "classroom desks", "scholarships"],
        "recipients": ["first-generation learners", "students at the local school", "girls preparing for exams", "children in the after-school programme", "students from low-income families"],
    },
    "MEDICAL": {
        "items": ["wheelchairs", "medicine packs", "vaccine doses", "first-aid kits", "insulin pens", "oxygen cylinders", "dental checkups", "blood tests", "mobility aids", "medical kits"],
        "recipients": ["older patients at the clinic", "families who cannot afford treatment", "residents of the community shelter", "children at the health camp", "patients recovering at home"],
    },
    "FUNDS": {
        "items": ["funding for emergency shelter", "funds for school fees", "money for clinic supplies", "financial support for meal kits", "funds for flood recovery", "donations for clean water", "funding for assistive devices", "money for learning materials", "funds for a community kitchen", "donations for medicine"],
        "recipients": ["families facing an unexpected crisis", "children at the neighbourhood centre", "patients at the charitable clinic", "residents rebuilding after floods", "people who need immediate support"],
    },
    "VOLUNTEER_TIME": {
        "items": ["hours of tutoring", "hours of teaching", "hours of meal preparation", "hours of driving", "hours of first aid support", "hours of mentoring", "hours of sorting donations", "hours of bookkeeping", "hours of translation", "hours of outreach"],
        "recipients": ["children at the after-school centre", "families at the community kitchen", "older residents who need transport", "students preparing for exams", "people attending the weekend health camp"],
    },
}

CITY_COORDS = {
    "Mumbai": (19.0760, 72.8777), "Delhi": (28.6139, 77.2090),
    "Bengaluru": (12.9716, 77.5946), "Pune": (18.5204, 73.8567),
    "Chennai": (13.0827, 80.2707), "Kolkata": (22.5726, 88.3639),
    "Hyderabad": (17.3850, 78.4867), "Jaipur": (26.9124, 75.7873),
}
CATEGORY_LABELS = {
    "FOOD": "Food & Rations", "CLOTHING": "Clothing & Warmth", "EDUCATION": "Education",
    "MEDICAL": "Medical Care", "FUNDS": "Community Support", "VOLUNTEER_TIME": "Volunteer Support",
}
CATEGORY_SKILLS = {
    "FOOD": ["Cooking", "Sorting & Packing"],
    "CLOTHING": ["Sorting & Packing", "Field Work"],
    "EDUCATION": ["Teaching", "Field Work"],
    "MEDICAL": ["Medical Aid", "Field Work"],
    "FUNDS": ["Accounting"],
    "VOLUNTEER_TIME": ["Teaching", "Field Work"],
}
UNIT_HINTS = {
    "FOOD": [("ration kits", "ration kit"), ("meal kits", "meal kit"), ("cooked meals", "meal"), ("meals", "meal"), ("milk packets", "milk packet"), ("food parcels", "food parcel"), ("bread loaves", "bread loaf"), ("grocery kits", "grocery kit"), ("vegetable kits", "vegetable kit"), ("snack packs", "snack pack"), ("wheat flour bags", "wheat flour bag"), ("rice", "rice"), ("kg", "kg")],
    "CLOTHING": [("t-shirts", "shirt"), ("shirts", "shirt"), ("blankets", "blanket"), ("sweaters", "sweater"), ("jackets", "jacket"), ("shawls", "shawl"), ("socks", "sock"), ("uniforms", "uniform"), ("sarees", "saree"), ("cardigans", "cardigan")],
    "EDUCATION": [("school bags", "school bag"), ("stationery kits", "stationery kit"), ("exam guides", "exam guide"), ("library books", "library book"), ("notebooks", "notebook"), ("scholarships", "scholarship"), ("tablets", "tablet"), ("laptops", "laptop"), ("classroom desks", "desk"), ("books", "book")],
    "MEDICAL": [("oxygen cylinders", "oxygen cylinder"), ("first-aid kits", "first-aid kit"), ("medicine packs", "medicine pack"), ("vaccine doses", "vaccine dose"), ("insulin pens", "insulin pen"), ("dental checkups", "dental checkup"), ("blood tests", "blood test"), ("mobility aids", "mobility aid"), ("wheelchairs", "wheelchair"), ("medical kits", "medical kit")],
    "VOLUNTEER_TIME": [("hours of", "volunteer hour"), ("volunteer hours", "volunteer hour"), ("volunteers", "volunteer"), ("tutors", "tutor")],
}

HIGH_TEMPLATES = [
    "Urgently need {quantity} {item} for {recipients} in {locality}, {city} within 2 days.",
    "Emergency request: please arrange {quantity} {item} for {recipients} in {locality}, {city} by tomorrow.",
    "We are urgently short of {quantity} {item} for {recipients} in {locality}, {city}; please help now.",
    "Please help us deliver {quantity} {item} to {recipients} in {locality}, {city} tonight.",
]
MEDIUM_TEMPLATES = [
    "Please help us provide {quantity} {item} to {recipients} in {locality}, {city} within 7 days.",
    "Our community programme needs {quantity} {item} for {recipients} in {locality}, {city} by next week.",
    "Could supporters arrange {quantity} {item} for {recipients} near {locality}, {city} within 8 days?",
]
LOW_TEMPLATES = [
    "This month, we plan to provide {quantity} {item} for {recipients} in {locality}, {city}.",
    "Our longer-term programme is collecting {quantity} {item} for {recipients} in {locality}, {city} by the end of this month.",
    "We are preparing next month's support and need {quantity} {item} for {recipients} in {locality}, {city} this month.",
]


def make_row(category: str, urgency: str, index: int) -> dict[str, object]:
    spec = SPECS[category]
    city, locality = LOCATIONS[(index * 7 + len(category)) % len(LOCATIONS)]
    item = spec["items"][index % len(spec["items"])]
    recipients = spec["recipients"][(index * 3) % len(spec["recipients"])]
    quantity = 12 + ((index * 17 + len(category) * 3) % 289)

    if category == "FUNDS":
        item = spec["items"][index % len(spec["items"])]
        quantity = 25000 + ((index * 13000 + 7000) % 475000)
        item_phrase = f"₹{quantity:,} {item}"
    elif category == "VOLUNTEER_TIME":
        quantity = 8 + ((index * 5) % 65)
        item_phrase = f"{quantity} {item}"
    else:
        item_phrase = f"{quantity} {item}"

    if urgency == "HIGH":
        template = HIGH_TEMPLATES[index % len(HIGH_TEMPLATES)]
    elif urgency == "MEDIUM":
        template = MEDIUM_TEMPLATES[index % len(MEDIUM_TEMPLATES)]
    else:
        template = LOW_TEMPLATES[index % len(LOW_TEMPLATES)]

    text = template.format(quantity=quantity, item=item, recipients=recipients, locality=locality, city=city)
    if category == "FUNDS":
        text = text.replace(f"{quantity} {item}", item_phrase)
    return {
        "text": text,
        "category": category,
        "quantity": quantity,
        "city": city,
        "locality": locality,
        "urgency": urgency,
    }


def make_rag_row(row: dict[str, object], index: int, category_index: int) -> dict[str, object]:
    category = str(row["category"])
    city = str(row["city"])
    locality_value = row["locality"]
    locality = str(locality_value) if locality_value else None
    quantity = int(row["quantity"])
    text = str(row["text"])
    if category == "FUNDS":
        unit = "rupee"
    else:
        lowered = text.lower()
        unit = next((value for hint, value in UNIT_HINTS[category] if hint in lowered), "")
    if not unit:
        match = re.search(r"\d[\d,]*\s+([a-zA-Z-]+)", text)
        unit = match.group(1).lower() if match else "unit"
        if unit.endswith("ies"):
            unit = unit[:-3] + "y"
        elif unit.endswith("s") and not unit.endswith("ss") and len(unit) > 3:
            unit = unit[:-1]

    group_number = category_index // 10 + 1
    ngo_name = f"Lokahita Demo {CATEGORY_LABELS[category]} Group {group_number:02d}"
    fulfilled = quantity // 3 if index % 3 == 0 else 0
    lat, lng = CITY_COORDS[city]
    place = f"{locality}, {city}" if locality else city
    return {
        "id": f"synthetic-need-{index + 1:03d}",
        "source": "synthetic_demo_data",
        "title": f"{CATEGORY_LABELS[category]} request in {place}",
        "raw_text": text,
        "category": category,
        "urgency": row["urgency"],
        "quantity_required": quantity,
        "quantity_fulfilled": fulfilled,
        "unit": unit,
        "location_city": city,
        "locality": locality,
        "lat": lat,
        "lng": lng,
        "ngo_name": ngo_name,
        "ngo_is_synthetic": True,
        "required_skills": CATEGORY_SKILLS[category],
        "status": "PARTIALLY_FULFILLED" if fulfilled else "OPEN",
    }


def main() -> None:
    DATASET.parent.mkdir(parents=True, exist_ok=True)
    existing = [json.loads(line) for line in DATASET.read_text(encoding="utf-8").splitlines() if line.strip()] if DATASET.exists() else []
    counts = Counter(row["category"] for row in existing)
    urgency_counts = Counter((row["category"], row["urgency"]) for row in existing)
    additions: list[dict[str, object]] = []

    # Bring each category to 30 examples with ten examples for each urgency level.
    for category in SPECS:
        sequence = 0
        for urgency in ("HIGH", "MEDIUM", "LOW"):
            target = 10
            needed = max(0, target - urgency_counts[(category, urgency)])
            for _ in range(needed):
                additions.append(make_row(category, urgency, sequence))
                sequence += 1

    rows = existing + additions
    DATASET.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rows), encoding="utf-8")
    rag_rows: list[dict[str, object]] = []
    category_positions: Counter[str] = Counter()
    for index, row in enumerate(rows):
        category = str(row["category"])
        rag_rows.append(make_rag_row(row, index, category_positions[category]))
        category_positions[category] += 1
    RAG_DATASET.parent.mkdir(parents=True, exist_ok=True)
    RAG_DATASET.write_text("".join(json.dumps(row, ensure_ascii=False) + "\n" for row in rag_rows), encoding="utf-8")
    print(f"Wrote {len(rows)} synthetic examples ({len(additions)} added).")
    for category in SPECS:
        counts_by_urgency = Counter(row["urgency"] for row in rows if row["category"] == category)
        print(f"{category}: {sum(counts_by_urgency.values())} total; " + ", ".join(f"{u}={counts_by_urgency[u]}" for u in ("HIGH", "MEDIUM", "LOW")))


if __name__ == "__main__":
    main()
