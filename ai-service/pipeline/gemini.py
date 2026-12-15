"""Gemini LLM client — writes the final natural-language reply.

Grounded by the RAG context. When GEMINI_API_KEY is absent the caller falls
back to the deterministic grounded reply, so the pipeline never fails closed.
"""
from __future__ import annotations

import logging
import os
from typing import Any

LOGGER = logging.getLogger(__name__)

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-3.5-flash")


def is_configured() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def generate(prompt: str, max_output_tokens: int = 2048) -> str | None:
    """Return Gemini's reply, or None when unavailable."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return None
    try:
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel(MODEL_NAME)
        response = model.generate_content(
            prompt,
            generation_config={"temperature": 0.3, "max_output_tokens": max_output_tokens},
        )
        text = (response.text or "").strip()
        return text or None
    except Exception as exc:  # pragma: no cover - network dependent
        LOGGER.warning("Gemini generation failed: %s", exc)
        return None


def extract_need_with_gemini(raw_text: str) -> dict[str, Any] | None:
    """Extract structured need fields using Gemini with JSON response schema."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return None
    try:
        import json
        import google.generativeai as genai

        genai.configure(api_key=api_key)
        model = genai.GenerativeModel(MODEL_NAME)
        prompt = (
            "You are an AI assistant for Lokahita, an NGO coordination platform. "
            "Extract structured data from the following plain-text NGO need request into pure JSON format with these exact keys:\n"
            "- category: one of ['FOOD', 'CLOTHING', 'EDUCATION', 'MEDICAL', 'FUNDS', 'VOLUNTEER_TIME']\n"
            "- urgency: one of ['HIGH', 'MEDIUM', 'LOW']\n"
            "- quantity: integer (number of items, hours or funds in rupees)\n"
            "- unit: string (e.g. 'blanket', 'rupee', 'kg', 'volunteer-hour', 'book')\n"
            "- location: city name in India (e.g. 'Mumbai', 'Pune', 'Delhi')\n"
            "- locality: locality/neighbourhood name if mentioned, otherwise null\n"
            "- deadline_days: integer estimate of days until required\n"
            "- required_skills: list of string skills (for volunteer needs, otherwise empty list)\n\n"
            f"Input text: \"{raw_text}\""
        )
        response = model.generate_content(
            prompt,
            generation_config={
                "temperature": 0.1,
                "response_mime_type": "application/json",
            },
        )
        raw_json = (response.text or "").strip()
        if raw_json:
            return json.loads(raw_json)
        return None
    except Exception as exc:
        LOGGER.warning("Gemini structured extraction failed, falling back to NLP heuristics: %s", exc)
        return None
