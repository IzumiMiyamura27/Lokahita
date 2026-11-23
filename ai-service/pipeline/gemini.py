"""Gemini LLM client — writes the final natural-language reply.

Grounded by the RAG context. When GEMINI_API_KEY is absent the caller falls
back to the deterministic grounded reply, so the pipeline never fails closed.
"""
from __future__ import annotations

import logging
import os

LOGGER = logging.getLogger(__name__)

MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")


def is_configured() -> bool:
    return bool(os.getenv("GEMINI_API_KEY"))


def generate(prompt: str, max_output_tokens: int = 320) -> str | None:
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
