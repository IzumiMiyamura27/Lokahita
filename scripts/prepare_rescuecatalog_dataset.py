"""Prepare an India-only retrieval corpus from RescueCatalog's public CSV feed.

This creates a dated snapshot; it does not verify whether a request is still open.
"""

import csv
import json
from datetime import date
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "rag" / "rescuecatalog-aid-requests.csv"
TARGET = ROOT / "data" / "rag" / "rescuecatalog-india-aid-requests.jsonl"


def main() -> None:
    with SOURCE.open(encoding="utf-8-sig", newline="") as stream:
        rows = csv.DictReader(stream)
        india_rows = [row for row in rows if row.get("country", "").strip().casefold() == "india"]

    with TARGET.open("w", encoding="utf-8", newline="\n") as stream:
        for row in india_rows:
            record = {
                "id": row.get("id", ""),
                "title": row.get("kit", ""),
                "country": row.get("country", ""),
                "location": row.get("location", ""),
                "buyer_type": row.get("buyer_type", ""),
                "request_type": row.get("request_type", ""),
                "quantity": row.get("quantity", ""),
                "quantity_text": row.get("quantity_text", ""),
                "details": row.get("contents", ""),
                "published": row.get("published", ""),
                "deadline": row.get("deadline", ""),
                "status_at_snapshot": row.get("status", ""),
                "source_url": row.get("source_url", ""),
                "catalog_url": row.get("page", ""),
                "dataset": "RescueCatalog public aid requests",
                "snapshot_date": date.today().isoformat(),
                "retrieval_text": " ".join(
                    part.strip()
                    for part in (
                        row.get("kit", ""), row.get("country", ""), row.get("location", ""),
                        row.get("buyer_type", ""), row.get("request_type", ""),
                        row.get("quantity_text", ""), row.get("contents", ""),
                    )
                    if part and part.strip()
                ),
            }
            stream.write(json.dumps(record, ensure_ascii=False) + "\n")

    print(f"Wrote {len(india_rows)} records to {TARGET.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
