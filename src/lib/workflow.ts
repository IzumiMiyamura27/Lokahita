import type { NeedStatus } from "./constants";

/**
 * MODULE 3 — Workflow guards. State machines are enforced both in the
 * database (enum + CHECK constraints) and here in the service layer.
 */

export const NEED_TRANSITIONS: Record<NeedStatus, NeedStatus[]> = {
  DRAFT: ["OPEN"],
  OPEN: ["PARTIALLY_FULFILLED", "FULFILLED", "PROOF_PENDING"],
  PARTIALLY_FULFILLED: ["FULFILLED", "PROOF_PENDING"],
  FULFILLED: ["PROOF_PENDING"],
  PROOF_PENDING: ["CLOSED_VERIFIED"],
  CLOSED_VERIFIED: [],
};

export const DONATION_TRANSITIONS: Record<string, string[]> = {
  INITIATED: ["PENDING", "FAILED"],
  PENDING: ["SUCCESS", "FAILED"],
  SUCCESS: ["REFUNDED"],
  FAILED: [],
  REFUNDED: [],
};

export const VERIFICATION_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ["PENDING_VERIFICATION"],
  PENDING_VERIFICATION: ["VERIFIED", "REJECTED", "RESUBMISSION_REQUIRED"],
  VERIFIED: [],
  REJECTED: ["RESUBMISSION_REQUIRED"],
  RESUBMISSION_REQUIRED: ["PENDING_VERIFICATION"],
};

export const VOLUNTEER_TRANSITIONS: Record<string, string[]> = {
  SUGGESTED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
};

export class WorkflowError extends Error {
  status: number;
  constructor(message: string, status = 409) {
    super(message);
    this.status = status;
  }
}

export function assertNeedTransition(from: NeedStatus, to: NeedStatus): void {
  if (!NEED_TRANSITIONS[from]?.includes(to)) {
    throw new WorkflowError(`Illegal need state transition: ${from} → ${to}`);
  }
}

/**
 * MODULE 3.1 Guard: unverified NGOs may not request money.
 */
export function assertFundsAllowed(isVerified: boolean, category: string): void {
  if (category === "FUNDS" && !isVerified) {
    throw new WorkflowError(
      "Unverified NGOs cannot post monetary (FUNDS) requests. Complete verification first.",
      403,
    );
  }
}

export function assertVerified(isVerified: boolean): void {
  if (!isVerified) {
    throw new WorkflowError("NGO is not verified yet.", 403);
  }
}

export function afterDonationNeedStatus(
  quantityRequired: number,
  quantityFulfilled: number,
): NeedStatus | null {
  if (quantityFulfilled >= quantityRequired) return "FULFILLED";
  if (quantityFulfilled > 0) return "PARTIALLY_FULFILLED";
  return null;
}

export const PROOF_WINDOW_DAYS = 14;

export function proofDeadline(): Date {
  const d = new Date();
  d.setDate(d.getDate() + PROOF_WINDOW_DAYS);
  return d;
}

export function isValidHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}
