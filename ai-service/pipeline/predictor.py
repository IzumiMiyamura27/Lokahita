"""Random Forest Fulfilment Risk Predictor.

Uses a trained scikit-learn Random Forest model to predict the probability
that a posted need will be fulfilled before expiring. Flags at-risk needs
early so NGOs can adjust urgency, reach out to community sponsors, or recruit.
"""
from __future__ import annotations

import logging
import math
from pathlib import Path
from typing import Any

LOGGER = logging.getLogger(__name__)
MODEL_PATH = Path(__file__).resolve().parent / "model_rf.joblib"

_MODEL: Any | None = None
CATEGORIES = ["FOOD", "CLOTHING", "EDUCATION", "MEDICAL", "FUNDS", "VOLUNTEER_TIME"]
TIER_1_CITIES = {"mumbai", "delhi", "bengaluru", "pune", "chennai", "hyderabad", "kolkata"}


def get_model() -> Any | None:
    global _MODEL
    if _MODEL is None and MODEL_PATH.exists():
        try:
            import joblib

            _MODEL = joblib.load(MODEL_PATH)
            LOGGER.info("Random Forest model loaded from %s", MODEL_PATH)
        except Exception as exc:
            LOGGER.warning("Could not load Random Forest model: %s", exc)
    return _MODEL


def predict_need_risk(need_data: dict[str, Any]) -> dict[str, Any]:
    """Return fulfilment probability and risk diagnosis for a need."""
    cat = str(need_data.get("category", "FUNDS")).upper()
    cat_idx = CATEGORIES.index(cat) if cat in CATEGORIES else 4
    urg = str(need_data.get("urgency", "MEDIUM")).upper()
    urg_level = 3.0 if urg == "HIGH" else (2.0 if urg == "MEDIUM" else 1.0)
    qty = float(need_data.get("quantityRequired") or need_data.get("quantity") or 100)
    qty_log = math.log10(max(1.0, qty))
    dl_days = int(need_data.get("deadline_days") or need_data.get("deadlineDays") or 14)
    city = str(need_data.get("locationCity") or need_data.get("location") or "Mumbai").strip().lower()
    tier1 = 1.0 if city in TIER_1_CITIES else 0.0
    skills = need_data.get("requiredSkills") or need_data.get("required_skills") or []
    s_count = float(len(skills))

    features = [float(cat_idx), qty_log, urg_level, float(dl_days), tier1, s_count]

    model = get_model()
    if model is not None:
        try:
            import numpy as np

            probs = model.predict_proba(np.array([features], dtype=np.float32))[0]
            p_fulfilled = float(probs[1]) if len(probs) > 1 else float(probs[0])
        except Exception as exc:
            LOGGER.warning("Inference with loaded model failed: %s; falling back to heuristic", exc)
            p_fulfilled = _heuristic_prob(features)
    else:
        p_fulfilled = _heuristic_prob(features)

    p_fulfilled = max(0.05, min(0.98, p_fulfilled))
    risk_score = round(1.0 - p_fulfilled, 3)
    is_at_risk = bool(risk_score >= 0.45)

    risk_factors: list[str] = []
    if dl_days <= 3 and qty > 100:
        risk_factors.append(f"Short deadline ({dl_days} days) for large quantity ({int(qty):,})")
    if tier1 == 0.0:
        risk_factors.append(f"Non-metro location ({city.title()}) with smaller donor concentration")
    if urg == "LOW" and dl_days < 10:
        risk_factors.append("Low urgency may delay contributor response")
    if s_count > 2:
        risk_factors.append("Multiple niche volunteer skills required")

    recommendations: list[str] = []
    if is_at_risk:
        recommendations.append("Consider elevating urgency or sharing on external community channels.")
        if dl_days <= 5:
            recommendations.append("Extend the campaign deadline if feasible.")
    else:
        recommendations.append("Healthy fulfilment trajectory expected based on historical appeal patterns.")

    return {
        "status": "AT_RISK" if is_at_risk else "HEALTHY",
        "fulfilment_probability": round(p_fulfilled, 3),
        "risk_score": risk_score,
        "is_at_risk": is_at_risk,
        "risk_factors": risk_factors,
        "recommendations": recommendations,
        "model_used": "random-forest-v1" if model is not None else "heuristic-calibrated",
    }


def _heuristic_prob(features: list[float]) -> float:
    # features: [cat_idx, qty_log, urg_level, dl_days, tier1, s_count]
    score = 0.5 + 0.15 * features[4] + 0.1 * (features[2] - 2.0)
    if features[1] > 3.0 and features[3] < 5.0:
        score -= 0.3
    if features[3] >= 14.0:
        score += 0.15
    return max(0.1, min(0.95, score))
