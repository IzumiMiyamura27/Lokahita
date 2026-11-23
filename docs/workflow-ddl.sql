-- =====================================================================
-- LOKAHITA · MODULE 1 — State-machine enforcing DDL (reference)
-- The live schema is applied via Drizzle (`npx drizzle-kit push`);
-- this file documents the same constraints in canonical SQL.
-- =====================================================================

CREATE TYPE verification_status AS ENUM
  ('DRAFT', 'PENDING_VERIFICATION', 'VERIFIED', 'REJECTED', 'RESUBMISSION_REQUIRED');

CREATE TYPE need_status AS ENUM
  ('DRAFT', 'OPEN', 'PARTIALLY_FULFILLED', 'FULFILLED', 'PROOF_PENDING', 'CLOSED_VERIFIED');

CREATE TYPE need_category AS ENUM
  ('FOOD', 'CLOTHING', 'EDUCATION', 'MEDICAL', 'FUNDS', 'VOLUNTEER_TIME');

CREATE TYPE urgency AS ENUM ('HIGH', 'MEDIUM', 'LOW');

CREATE TYPE donation_status AS ENUM
  ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');

CREATE TYPE volunteer_match_status AS ENUM
  ('SUGGESTED', 'ACCEPTED', 'COMPLETED', 'CANCELLED');

-- ---------------------------------------------------------------------
-- 1. NGO verification lifecycle
-- ---------------------------------------------------------------------
CREATE TABLE ngo_verifications (
  id                        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id                    UUID NOT NULL REFERENCES ngos(id),
  status                    verification_status NOT NULL DEFAULT 'DRAFT',
  darpan_id                 VARCHAR(40),
  pan_number                VARCHAR(16),
  doc_80g_url               TEXT,
  doc_pan_url               TEXT,
  doc_reg_cert_url          TEXT,
  bank_account_number       VARCHAR(30),
  bank_ifsc                 VARCHAR(16),
  bank_account_holder_name  VARCHAR(220),
  ai_fuzzy_match_score      REAL CHECK (ai_fuzzy_match_score BETWEEN 0 AND 100),
  ai_ocr_text               TEXT,
  rejection_reason          TEXT,
  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at               TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- 2. Need lifecycle
-- ---------------------------------------------------------------------
CREATE TABLE needs (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ngo_id              UUID NOT NULL REFERENCES ngos(id),
  title               VARCHAR(220) NOT NULL,
  raw_text            TEXT NOT NULL,
  category            need_category NOT NULL,
  urgency             urgency NOT NULL DEFAULT 'MEDIUM',
  quantity_required   INT NOT NULL CHECK (quantity_required > 0),
  quantity_fulfilled  INT NOT NULL DEFAULT 0,
  location_city       VARCHAR(120) NOT NULL,
  lat                 REAL NOT NULL,
  lng                 REAL NOT NULL,
  deadline            TIMESTAMPTZ,
  proof_due_at        TIMESTAMPTZ,
  status              need_status NOT NULL DEFAULT 'DRAFT',
  proof_invoices_url  JSONB NOT NULL DEFAULT '[]',
  proof_photos_url    JSONB NOT NULL DEFAULT '[]',
  embedding           REAL[384],
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT needs_qty_chk CHECK (quantity_fulfilled >= 0 AND quantity_fulfilled <= quantity_required)
);

-- ---------------------------------------------------------------------
-- 3. Donation & payment lifecycle
-- ---------------------------------------------------------------------
CREATE TABLE donations (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  donor_id            UUID NOT NULL REFERENCES users(id),
  ngo_id              UUID NOT NULL REFERENCES ngos(id),
  need_id             UUID NOT NULL REFERENCES needs(id),
  amount_in_paise     INT NOT NULL CHECK (amount_in_paise > 0),
  units               INT NOT NULL DEFAULT 0,
  status              donation_status NOT NULL DEFAULT 'INITIATED',
  razorpay_order_id   VARCHAR(60),
  razorpay_payment_id VARCHAR(60),
  razorpay_signature  TEXT,
  receipt_number      VARCHAR(60) UNIQUE,
  is_80g_issued       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_at        TIMESTAMPTZ
);

-- ---------------------------------------------------------------------
-- 4. Volunteer match lifecycle
-- ---------------------------------------------------------------------
CREATE TABLE volunteer_matches (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  volunteer_id        UUID NOT NULL REFERENCES users(id),
  need_id             UUID NOT NULL REFERENCES needs(id),
  status              volunteer_match_status NOT NULL DEFAULT 'SUGGESTED',
  match_score         REAL CHECK (match_score BETWEEN 0 AND 100),
  logged_hours        REAL NOT NULL DEFAULT 0,
  ngo_feedback_rating INT CHECK (ngo_feedback_rating BETWEEN 1 AND 5),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- Transition guards (service layer mirrors these in src/lib/workflow.ts)
-- needs:            DRAFT→OPEN→PARTIALLY_FULFILLED→FULFILLED→PROOF_PENDING→CLOSED_VERIFIED
-- donations:        INITIATED→PENDING→SUCCESS (→REFUNDED) | FAILED
-- verifications:    DRAFT→PENDING_VERIFICATION→VERIFIED | REJECTED | RESUBMISSION_REQUIRED
-- volunteer matches: SUGGESTED→ACCEPTED→COMPLETED | CANCELLED
-- ---------------------------------------------------------------------
