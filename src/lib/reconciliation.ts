import crypto from "crypto";
import { db } from "@/db";
import { auditLogs, donations, needs, ngos, users } from "@/db/schema";
import { latestVerificationForNgo } from "@/lib/demo";
import { sendDonationReceiptNotification } from "@/lib/notifications";
import { makeReceiptNumber, verifyPaymentSignature } from "@/lib/razorpay";
import { afterDonationNeedStatus, proofDeadline, WorkflowError } from "@/lib/workflow";
import { eq, sql } from "drizzle-orm";

const DEMO_SECRET = "lokahita_demo_hmac_secret";

export function webhookSecret(): string {
  return process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET || DEMO_SECRET;
}

/**
 * Verifies Razorpay Webhook HMAC-SHA256 signature against the raw request body.
 * Uses timingSafeEqual to protect against timing attacks.
 */
export function verifyWebhookSignature(rawBody: string, signatureHeader: string | null): boolean {
  if (!signatureHeader) return false;
  try {
    const secret = webhookSecret();
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const a = Buffer.from(expected.trim());
    const b = Buffer.from(signatureHeader.trim());
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export interface ReconcileSuccessResult {
  donation: typeof donations.$inferSelect;
  status: "SUCCESS" | "ALREADY_SUCCESS";
  needStatus: string;
  is80gIssued: boolean;
  receiptNumber: string | null;
}

/**
 * Reconciles a successful donation.
 * Strictly IDEMPOTENT: Replaying this operation with the same orderId will never
 * double-count units or generate duplicate receipt numbers.
 */
export async function reconcilePaymentSuccess({
  orderId,
  donationId,
  paymentId,
  signature,
  source = "client_verify",
}: {
  orderId?: string;
  donationId?: string;
  paymentId?: string;
  signature?: string;
  source?: "client_verify" | "webhook" | "direct_upi_admin" | "bank_statement";
}): Promise<ReconcileSuccessResult> {
  const result = await db.transaction(async (tx) => {
    const whereCond = donationId
      ? eq(donations.id, donationId)
      : orderId
      ? eq(donations.razorpayOrderId, orderId)
      : null;

    if (!whereCond) throw new WorkflowError("Either orderId or donationId is required for reconciliation", 400);

    const rows = await tx
      .select({ donation: donations, need: needs, ngo: ngos, donorUser: users })
      .from(donations)
      .innerJoin(needs, eq(donations.needId, needs.id))
      .innerJoin(ngos, eq(donations.ngoId, ngos.id))
      .leftJoin(users, eq(donations.donorId, users.id))
      .where(whereCond)
      .limit(1);

    const row = rows[0];
    if (!row) throw new WorkflowError(`Donation record not found`, 404);

    // Idempotent guard: already processed
    if (row.donation.status === "SUCCESS") {
      return {
        donation: row.donation,
        status: "ALREADY_SUCCESS" as const,
        needStatus: row.need.status,
        is80gIssued: row.donation.is80gIssued,
        receiptNumber: row.donation.receiptNumber,
        context: row,
      };
    }

    // If a signature is provided, verify it
    if (signature && orderId && paymentId) {
      const valid = verifyPaymentSignature(orderId, paymentId, signature);
      if (!valid) {
        await tx
          .update(donations)
          .set({ status: "FAILED", razorpayPaymentId: paymentId })
          .where(eq(donations.id, row.donation.id));

        await tx.insert(auditLogs).values({
          action: "DONATION_SIGNATURE_INVALID",
          entityType: "donations",
          entityId: row.donation.id,
          meta: { orderId, source },
        });

        throw new WorkflowError("Payment signature verification failed", 400);
      }
    }

    // Calculate receipt number if NGO is verified
    const is80gIssued = row.ngo.isVerified;
    let receiptNumber: string | null = null;
    if (is80gIssued) {
      const [{ count: successCount }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(donations)
        .where(eq(donations.status, "SUCCESS"));
      receiptNumber = makeReceiptNumber(successCount + 1);
    }

    // Update donation status
    const effectivePaymentId = paymentId || row.donation.utrNumber || row.donation.razorpayPaymentId || `direct_${Date.now()}`;
    const [donation] = await tx
      .update(donations)
      .set({
        status: "SUCCESS",
        razorpayPaymentId: effectivePaymentId,
        razorpaySignature: signature || row.donation.razorpaySignature,
        receiptNumber,
        is80gIssued,
        confirmedAt: new Date(),
      })
      .where(eq(donations.id, row.donation.id))
      .returning();

    // Roll-up fulfilment onto the need
    const newFulfilled = Math.min(row.need.quantityRequired, row.need.quantityFulfilled + row.donation.units);
    let newStatus = afterDonationNeedStatus(row.need.quantityRequired, newFulfilled);
    let proofDueAt = row.need.proofDueAt;

    if (newStatus === "FULFILLED") {
      newStatus = "PROOF_PENDING";
      proofDueAt = proofDeadline();
    }

    const [updatedNeed] = await tx
      .update(needs)
      .set({
        quantityFulfilled: newFulfilled,
        raisedInPaise: row.need.raisedInPaise + row.donation.amountInPaise,
        ...(newStatus ? { status: newStatus as typeof needs.$inferSelect.status, proofDueAt } : {}),
      })
      .where(eq(needs.id, row.need.id))
      .returning();

    // Audit log
    await tx.insert(auditLogs).values({
      actorId: row.donation.donorId,
      action: "DONATION_RECONCILED_SUCCESS",
      entityType: "donations",
      entityId: row.donation.id,
      meta: {
        orderId,
        paymentId,
        units: row.donation.units,
        amountInPaise: row.donation.amountInPaise,
        receiptNumber,
        source,
        previousNeedStatus: row.need.status,
        newNeedStatus: updatedNeed.status,
      },
    });

    return {
      donation,
      status: "SUCCESS" as const,
      needStatus: updatedNeed.status,
      is80gIssued,
      receiptNumber,
      context: row,
    };
  });

  // Transactional Notification Dispatch (asynchronous, non-blocking)
  if (result.status === "SUCCESS" && result.is80gIssued && result.receiptNumber) {
    void (async () => {
      try {
        const row = result.context;
        const verification = await latestVerificationForNgo(result.donation.ngoId);
        await sendDonationReceiptNotification({
          donationId: result.donation.id,
          donorId: result.donation.donorId,
          donorEmail: row.donorUser?.email ?? null,
          donorName: result.donation.donorName || row.donorUser?.name || "Donor",
          donorPan: result.donation.donorPan,
          amountInPaise: result.donation.amountInPaise,
          receiptNumber: result.receiptNumber!,
          needId: row.need.id,
          needTitle: row.need.title,
          ngoId: row.ngo.id,
          ngoName: row.ngo.name,
          ngoPan: verification?.panNumber ?? undefined,
          ngoDarpan: verification?.darpanId ?? undefined,
        });
      } catch (err) {
        console.error("[reconciliation] Notification dispatch failed:", err);
      }
    })();
  }

  return {
    donation: result.donation,
    status: result.status,
    needStatus: result.needStatus,
    is80gIssued: result.is80gIssued,
    receiptNumber: result.receiptNumber,
  };
}

/**
 * Reconciles a failed or cancelled payment.
 */
export async function reconcilePaymentFailure({
  orderId,
  paymentId,
  reason = "Gateway rejected payment",
  source = "webhook",
}: {
  orderId: string;
  paymentId?: string;
  reason?: string;
  source?: string;
}): Promise<boolean> {
  return await db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(donations)
      .where(eq(donations.razorpayOrderId, orderId))
      .limit(1);

    const donation = rows[0];
    if (!donation) return false;

    // Do not downgrade if already confirmed
    if (donation.status === "SUCCESS") return true;

    await tx
      .update(donations)
      .set({
        status: "FAILED",
        razorpayPaymentId: paymentId || donation.razorpayPaymentId,
      })
      .where(eq(donations.id, donation.id));

    await tx.insert(auditLogs).values({
      actorId: donation.donorId,
      action: "DONATION_RECONCILED_FAILED",
      entityType: "donations",
      entityId: donation.id,
      meta: { orderId, paymentId, reason, source },
    });

    return true;
  });
}
