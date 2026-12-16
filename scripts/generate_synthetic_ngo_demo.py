"""Generate clearly labelled fictional NGO + need records for local demos only."""

import json
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "data" / "rag" / "ngos-needs-synthetic-demo.jsonl"

CITIES = [
    ("Mumbai", "Maharashtra", ["Andheri", "Bandra", "Dharavi", "Kurla"]),
    ("Delhi", "Delhi", ["Saket", "Rohini", "Okhla", "Dwarka"]),
    ("Bengaluru", "Karnataka", ["Koramangala", "Indiranagar", "Whitefield", "Jayanagar"]),
    ("Pune", "Maharashtra", ["Kothrud", "Hadapsar", "Viman Nagar", "Shivajinagar"]),
    ("Chennai", "Tamil Nadu", ["Adyar", "Velachery", "T Nagar", "Tambaram"]),
    ("Kolkata", "West Bengal", ["Salt Lake", "Howrah", "Ballygunge", "New Town"]),
    ("Hyderabad", "Telangana", ["Secunderabad", "Kukatpally", "Charminar", "Banjara Hills"]),
    ("Jaipur", "Rajasthan", ["Malviya Nagar", "Vaishali Nagar", "Mansarovar", "Sanganer"]),
    ("Ahmedabad", "Gujarat", ["Maninagar", "Navrangpura", "Bopal", "Vastrapur"]),
    ("Lucknow", "Uttar Pradesh", ["Aliganj", "Gomti Nagar", "Hazratganj", "Indira Nagar"]),
]

ORG_NAMES = [
    "Udaan Community Foundation", "Sahyog Care Collective", "Aarohan Seva Trust",
    "Nayi Disha Foundation", "Sparsh Community Initiative", "Asha Kiran Seva Group",
    "Sanjivani Outreach Foundation", "Prerna Social Support Trust", "Umang Welfare Collective",
    "Savera Community Foundation", "Maitri Seva Initiative", "Navchetna Care Trust",
    "Anand Jyoti Foundation", "Saksham Community Services", "Karuna Outreach Collective",
    "Nirmaan Seva Foundation", "Jeevan Setu Trust", "Sarthak Social Initiative",
    "Apna Ghar Community Group", "Pragati Welfare Foundation",
]

CATEGORIES = [
    {
        "category": "FOOD", "donationType": "goods", "items": ["rice and lentils", "grocery kits", "cooked meal packets", "milk and fruit packs", "flour and cooking oil"],
        "group": ["families", "older residents", "daily-wage workers", "children", "people at a community shelter"],
        "unit": ["food kits", "meal packets", "grocery bags", "family rations"],
        "mission": "community meals and food support",
    },
    {
        "category": "CLOTHING", "donationType": "goods", "items": ["cotton T-shirts", "school uniforms", "warm blankets", "sweaters", "children's shoes"],
        "group": ["children", "families", "people staying at a shelter", "older residents", "students"],
        "unit": ["items", "uniform sets", "blankets", "pairs"],
        "mission": "clothing, warmth and essential-item support",
    },
    {
        "category": "EDUCATION", "donationType": "goods", "items": ["school notebooks", "textbook sets", "school bags", "learning tablets", "stationery kits", "mobile phones for digital learning"],
        "group": ["school students", "first-generation learners", "children in after-school classes", "students", "young learners"],
        "unit": ["kits", "sets", "bags", "tablets"],
        "mission": "learning access and after-school education",
    },
    {
        "category": "MEDICAL", "donationType": "goods_or_service", "items": ["first-aid kits", "wheelchairs", "medical check-ups", "hygiene kits", "mobility aids"],
        "group": ["older residents", "people with mobility needs", "families", "children", "community members"],
        "unit": ["kits", "wheelchairs", "check-ups", "aids"],
        "mission": "community health access and basic care",
    },
    {
        "category": "FUNDS", "donationType": "money", "items": ["school fee support", "community kitchen costs", "medical travel support", "learning materials", "shelter essentials"],
        "group": ["students", "families", "patients and caregivers", "children", "people at a community shelter"],
        "unit": ["rupees", "rupees", "rupees", "rupees", "rupees"],
        "mission": "small grants and direct community support",
    },
    {
        "category": "VOLUNTEER_TIME", "donationType": "time_or_skill", "items": ["English tutoring", "meal packing", "delivery support", "computer lessons", "community outreach"],
        "group": ["school students", "families", "older residents", "children", "community members"],
        "unit": ["volunteer hours", "volunteer hours", "delivery shifts", "class sessions", "volunteer hours"],
        "mission": "volunteer-led learning and community outreach",
    },
]


def make_record(index: int) -> dict:
    category = CATEGORIES[index % len(CATEGORIES)]
    city, state, localities = CITIES[(index * 7 + index // 10) % len(CITIES)]
    locality = localities[(index // len(CATEGORIES)) % len(localities)]
    item_index = (index // len(CATEGORIES) + index // 17) % len(category["items"])
    group_index = (index // 5 + index // 23) % len(category["group"])
    quantity = 20 + ((index * 13) % 181)
    item = category["items"][item_index]
    group = category["group"][group_index]
    unit = category["unit"][item_index % len(category["unit"])]
    name = f"DEMO NGO {index + 1:03d} — {ORG_NAMES[index % len(ORG_NAMES)]}"
    title = f"{quantity} {item} for {group} in {locality}, {city}"
    return {
        "id": f"DEMO-NEED-{index + 1:03d}",
        "ngoId": f"DEMO-NGO-{index + 1:03d}",
        "ngoName": name,
        "darpanId": None,
        "mission": f"Fictional demo organisation focused on {category['mission']}.",
        "category": category["category"],
        "donationType": category["donationType"],
        "needTitle": title,
        "description": f"Fictional example request for {quantity} {item} to support {group} in {locality}, {city}, {state}.",
        "quantityRequired": quantity,
        "quantityFulfilled": (index * 7) % max(1, quantity),
        "unit": unit,
        "city": city,
        "state": state,
        "locality": locality,
        "status": "DEMO_OPEN",
        "urgency": ["HIGH", "MEDIUM", "LOW"][index % 3],
        "isSynthetic": True,
        "displayLabel": "FICTIONAL DEMO DATA — NOT A REAL NGO OR DONATION REQUEST",
        "retrievalText": f"{category['category']} {category['donationType']} {item} {group} {locality} {city} {state} {category['mission']}",
    }


def main() -> None:
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    records = [make_record(index) for index in range(200)]
    with OUTPUT.open("w", encoding="utf-8", newline="\n") as stream:
        for record in records:
            stream.write(json.dumps(record, ensure_ascii=False) + "\n")
    print(f"Wrote {len(records)} fictional demo records to {OUTPUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
