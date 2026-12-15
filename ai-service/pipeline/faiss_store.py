"""Stage 4 & 5 — FAISS vector search and cosine similarity.

Vectors are L2-normalised before insertion, so FAISS inner-product search
(IndexFlatIP) returns exact cosine similarity for every candidate.
"""
from __future__ import annotations

import logging
import threading
from typing import Any

import numpy as np

from .embeddings import EMBEDDING_DIM

LOGGER = logging.getLogger(__name__)

try:  # faiss is optional at import time
    import faiss  # type: ignore

    _FAISS_AVAILABLE = True
except Exception:  # pragma: no cover
    faiss = None  # type: ignore
    _FAISS_AVAILABLE = False


class NeedVectorStore:
    """In-memory FAISS index over the `ngo_needs` collection."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._ids: list[str] = []
        self._payloads: dict[str, dict[str, Any]] = {}
        self._matrix = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
        self._index = faiss.IndexFlatIP(EMBEDDING_DIM) if _FAISS_AVAILABLE else None

    @property
    def backend(self) -> str:
        return "faiss-IndexFlatIP" if _FAISS_AVAILABLE else "numpy-cosine"

    def __len__(self) -> int:
        return len(self._ids)

    def __contains__(self, need_id: str) -> bool:
        return need_id in self._payloads

    def get(self, need_id: str) -> dict[str, Any] | None:
        return self._payloads.get(need_id)

    def clear(self) -> None:
        """Drop every vector so hydration is a true rebuild, never a merge."""
        with self._lock:
            self._ids = []
            self._payloads = {}
            self._matrix = np.zeros((0, EMBEDDING_DIM), dtype=np.float32)
            if self._index is not None:
                self._index.reset()

    def upsert(self, need_id: str, vector: np.ndarray, payload: dict[str, Any]) -> None:
        vector = np.asarray(vector, dtype=np.float32).reshape(1, -1)
        norm = float(np.linalg.norm(vector))
        if norm:
            vector = vector / norm
        with self._lock:
            if need_id in self._payloads:
                position = self._ids.index(need_id)
                self._matrix[position] = vector[0]
                self._payloads[need_id] = payload
                self._rebuild_locked()
                return
            self._ids.append(need_id)
            self._payloads[need_id] = payload
            self._matrix = np.vstack([self._matrix, vector]) if len(self._matrix) else vector
            if self._index is not None:
                self._index.add(vector)

    def _rebuild_locked(self) -> None:
        if self._index is None:
            return
        self._index.reset()
        if len(self._matrix):
            self._index.add(self._matrix)

    def search(self, query: np.ndarray, k: int = 10) -> list[tuple[dict[str, Any], float]]:
        """k-NN over the index; returns (payload, cosine similarity) pairs."""
        with self._lock:
            if not self._ids:
                return []
            query = np.asarray(query, dtype=np.float32).reshape(1, -1)
            norm = float(np.linalg.norm(query))
            if norm:
                query = query / norm
            top_k = min(k, len(self._ids))

            if self._index is not None:
                scores, positions = self._index.search(query, top_k)
                pairs = zip(positions[0].tolist(), scores[0].tolist())
            else:
                sims = (self._matrix @ query[0]).tolist()
                ranked = sorted(enumerate(sims), key=lambda item: item[1], reverse=True)[:top_k]
                pairs = ranked

            results: list[tuple[dict[str, Any], float]] = []
            for position, score in pairs:
                if position < 0 or position >= len(self._ids):
                    continue
                payload = self._payloads[self._ids[position]]
                results.append((payload, max(0.0, min(1.0, float(score)))))
            return results


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Explicit cosine similarity, clamped to [0, 1] for ranking."""
    a = np.asarray(a, dtype=np.float32).ravel()
    b = np.asarray(b, dtype=np.float32).ravel()
    denominator = float(np.linalg.norm(a) * np.linalg.norm(b))
    if denominator == 0.0:
        return 0.0
    return max(0.0, min(1.0, float(np.dot(a, b) / denominator)))


STORE = NeedVectorStore()
