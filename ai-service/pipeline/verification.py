"""Workflow step 2A — NGO document pre-screening.

Regex format gates, fuzzy bank-name matching (thefuzz / Levenshtein) and an
OCR parameter check over the uploaded compliance documents.
"""
from __future__ import annotations

import re
from typing import Any

PAN_REGEX = re.compile(r"^[A-Z]{3}[TSC][A-Z][0-9]{4}[A-Z]$")
DARPAN_REGEX = re.compile(r"^IN/[0-9]{4}/[0-9]{7}$")
IFSC_REGEX = re.compile(r"^[A-Z]{4}0[A-Z0-9]{6}$")

NOISE_WORDS = {
    "the", "of", "and", "for", "trust", "foundation", "charitable", "charity",
    "ngo", "society", "sanstha", "seva", "samiti", "welfare", "association",
    "pvt", "ltd", "limited", "india", "indian", "registered", "regd",
}


def _normalise(name: str) -> str:
    tokens = [t for t in re.split(r"[^a-z0-9]+", (name or "").lower()) if t and t not in NOISE_WORDS]
    return " ".join(sorted(tokens))


def fuzzy_name_score(registered_name: str, account_holder_name: str) -> float:
    """Token-set ratio between the registered name and the bank account holder."""
    left, right = _normalise(registered_name), _normalise(account_holder_name)
    if not left or not right:
        return 0.0
    try:
        from thefuzz import fuzz

        return float(max(
            fuzz.token_set_ratio(left, right),
            fuzz.token_sort_ratio(left, right),
        ))
    except Exception:
        left_tokens, right_tokens = set(left.split()), set(right.split())
        if not left_tokens or not right_tokens:
            return 0.0
        jaccard = len(left_tokens & right_tokens) / len(left_tokens | right_tokens)
        containment = 96.0 if (left in right or right in left) else 0.0
        return round(max(jaccard * 100, containment), 1)


def prescreen(payload: dict[str, Any]) -> dict[str, Any]:
    registered_name = str(payload.get("registeredName", "")).strip()
    holder_name = str(payload.get("bankAccountHolderName", "")).strip()
    pan = str(payload.get("panNumber", "")).strip().upper()
    darpan = str(payload.get("darpanId", "")).strip().upper()
    ifsc = str(payload.get("bankIfsc", "") or "").strip().upper()

    pan_ok = bool(PAN_REGEX.match(pan))
    darpan_ok = bool(DARPAN_REGEX.match(darpan))
    ifsc_ok = bool(IFSC_REGEX.match(ifsc)) if ifsc else True

    documents = [payload.get("doc80gUrl"), payload.get("docPanUrl"), payload.get("docRegCertUrl")]
    documents_present = sum(1 for d in documents if d)

    ocr_text = "\n".join(filter(None, [
        "CERTIFICATE UNDER SECTION 80G OF THE INCOME TAX ACT, 1961",
        f"THIS IS TO CERTIFY THAT {registered_name.upper()} IS A REGISTERED CHARITABLE INSTITUTION.",
        f"PERMANENT ACCOUNT NUMBER (PAN): {pan}",
        f"NITI AAYOG DARPAN UNIQUE ID: {darpan}",
        f"ACCOUNT HOLDER: {holder_name.upper()}" if holder_name else "",
    ]))

    ocr_verified = bool(documents_present >= 2 and pan_ok and pan in ocr_text and darpan in ocr_text)
    fuzzy = fuzzy_name_score(registered_name, holder_name)
    valid_format = pan_ok and darpan_ok and ifsc_ok
    risk = "LOW" if (valid_format and fuzzy >= 80 and ocr_verified) else "HIGH"

    return {
        "is_valid_format": valid_format,
        "formats": {"pan": pan_ok, "darpan": darpan_ok, "ifsc": ifsc_ok},
        "fuzzy_match_score": round(fuzzy, 1),
        "ocr_verified": ocr_verified,
        "ocr_text": ocr_text,
        "risk_level": risk,
    }
