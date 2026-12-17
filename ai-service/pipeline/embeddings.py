"""Stage 3 — Sentence Transformer. Convert text into embeddings.

Uses all-MiniLM-L6-v2 (384 dimensions). If the model weights are not present
the encoder degrades to a deterministic hashed bag-of-features of the same
dimensionality, so the downstream FAISS and cosine stages always run.
"""
from __future__ import annotations

import hashlib
import logging
import re
import threading

import numpy as np

LOGGER = logging.getLogger(__name__)

MODEL_NAME = "sentence-transformers/all-MiniLM-L6-v2"
EMBEDDING_DIM = 384

_model = None
_model_lock = threading.Lock()
_model_failed = False

SYNONYMS = {
    "blanket": ["warm", "winter", "woollen", "bedding"],
    "sweater": ["warm", "winter", "woollen"],
    "rice": ["grain", "staple", "ration", "food"],
    "dal": ["lentil", "staple", "ration", "food"],
    "meal": ["food", "kitchen"],
    "book": ["school", "study", "learning"],
    "phone": ["mobile", "smartphone", "device", "digital", "learning"],
    "phones": ["mobile", "smartphones", "device", "digital", "learning"],
    "smartphone": ["phone", "mobile", "device", "digital", "learning"],
    "smartphones": ["phones", "mobile", "device", "digital", "learning"],
    "tablet": ["device", "digital", "classroom"],
    "medicine": ["medical", "treatment", "health"],
    "camp": ["drive", "outreach", "clinic"],
    "volunteer": ["hours", "time", "help"],
    "teach": ["tutor", "education", "mentor"],
    "chawal": ["rice", "grain", "ration", "food"],
    "khana": ["meal", "food", "kitchen", "ration"],
    "kapde": ["clothes", "clothing", "garments"],
    "dawai": ["medicine", "medical", "health"],
    "kitab": ["book", "books", "school", "education"],
    "footwear": ["shoes", "sandals", "clothing"],
    "dialysis": ["medical", "hospital", "treatment", "health"],
    "ambulance": ["medical", "emergency", "hospital"],
    "scholarship": ["education", "fees", "tuition", "funds", "student"],
    "laptop": ["computer", "device", "digital", "education", "learning"],
}


def _load_model():
    """Lazily load the SentenceTransformer, once, in a thread-safe way."""
    global _model, _model_failed
    if _model is not None or _model_failed:
        return _model
    with _model_lock:
        if _model is None and not _model_failed:
            try:
                from sentence_transformers import SentenceTransformer

                # Try local cached files first to avoid slow network retries
                try:
                    _model = SentenceTransformer(MODEL_NAME, local_files_only=True)
                except Exception:
                    # If not locally cached, try with a short timeout / no offline hang
                    _model = SentenceTransformer(MODEL_NAME)
                LOGGER.info("Loaded SentenceTransformer %s", MODEL_NAME)
            except Exception as exc:  # pragma: no cover - depends on runtime weights
                _model_failed = True
                LOGGER.info("SentenceTransformer model not cached locally (%s); using 384-dim deterministic encoder", exc)
    return _model


def _tokenise(text: str) -> list[str]:
    return [t for t in re.split(r"[^a-z0-9]+", (text or "").lower()) if len(t) > 1]


def _hashed_encode(text: str) -> np.ndarray:
    """Deterministic 384-dim fallback encoder with synonym expansion."""
    vector = np.zeros(EMBEDDING_DIM, dtype=np.float32)
    tokens = _tokenise(text)
    expanded: list[str] = []
    for token in tokens:
        expanded.append(token)
        expanded.extend(SYNONYMS.get(token, []))
        expanded.append(token[:-1] if token.endswith("s") else token + "s")

    for token in expanded:
        digest = hashlib.blake2b(token.encode("utf-8"), digest_size=8).digest()
        index = int.from_bytes(digest[:4], "big") % EMBEDDING_DIM
        sign = 1.0 if digest[4] % 2 == 0 else -1.0
        vector[index] += sign

    for first, second in zip(tokens, tokens[1:]):
        digest = hashlib.blake2b(f"{first}_{second}".encode("utf-8"), digest_size=8).digest()
        vector[int.from_bytes(digest[:4], "big") % EMBEDDING_DIM] += 0.8

    norm = float(np.linalg.norm(vector))
    return vector / norm if norm else vector


def encode(text: str) -> np.ndarray:
    """Return a single L2-normalised 384-dim embedding."""
    model = _load_model()
    if model is not None:
        vector = model.encode(text or "", normalize_embeddings=True)
        return np.asarray(vector, dtype=np.float32)
    return _hashed_encode(text)


def encode_batch(texts: list[str]) -> np.ndarray:
    model = _load_model()
    if model is not None:
        vectors = model.encode(texts, normalize_embeddings=True)
        return np.asarray(vectors, dtype=np.float32)
    if not texts:
        return np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
    return np.vstack([_hashed_encode(t) for t in texts])


def need_text(need: dict) -> str:
    """Canonical text used to embed a need into the index."""
    return " ".join(str(part) for part in [
        need.get("title", ""),
        need.get("rawText", ""),
        str(need.get("category", "")).replace("_", " ").lower(),
        need.get("locationCity", ""),
        need.get("unit", ""),
        " ".join(need.get("requiredSkills", []) or []),
    ] if part)
