"""PostgreSQL hydration for the FAISS index.

On startup (and on demand) the service pulls every open or partially
fulfilled need with its organisation, so retrieval always runs against live
data instead of an empty store.
"""
from __future__ import annotations

import logging
import os
from typing import Any

try:
    import psycopg2
    import psycopg2.extras
    _HAVE_PSYCOPG2 = True
except ImportError:
    _HAVE_PSYCOPG2 = False
from dotenv import load_dotenv

load_dotenv()

LOGGER = logging.getLogger(__name__)

QUERY = """
    SELECT
        n.id,
        n.title,
        n.raw_text      AS "rawText",
        n.category,
        n.urgency,
        n.unit,
        n.location_city AS "locationCity",
        n.lat,
        n.lng,
        n.quantity_required AS "quantityRequired",
        n.quantity_fulfilled AS "quantityFulfilled",
        n.required_skills AS "requiredSkills",
        g.name          AS "ngoName"
    FROM needs n
    INNER JOIN ngos g ON g.id = n.ngo_id
    WHERE n.status IN ('OPEN', 'PARTIALLY_FULFILLED')
    ORDER BY n.created_at DESC
"""


def fetch_open_needs() -> list[dict[str, Any]]:
    """Load open needs with their NGO names. Never raises — callers degrade."""
    if not _HAVE_PSYCOPG2:
        LOGGER.info("psycopg2 not installed in current environment — direct db hydration skipped")
        return []
    url = os.getenv("DATABASE_URL")
    if not url:
        LOGGER.warning("DATABASE_URL is not set — FAISS hydration skipped")
        return []
    try:
        connection = psycopg2.connect(url, connect_timeout=6)
        try:
            with connection.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cursor:
                cursor.execute(QUERY)
                rows = [dict(row) for row in cursor.fetchall()]
        finally:
            connection.close()

        for row in rows:
            if isinstance(row.get("requiredSkills"), str):
                row["requiredSkills"] = []
            row["id"] = str(row["id"])
        LOGGER.info("Hydrated %d open needs from PostgreSQL", len(rows))
        return rows
    except Exception as exc:  # pragma: no cover - depends on runtime db
        LOGGER.warning("FAISS hydration failed: %s", exc)
        return []
