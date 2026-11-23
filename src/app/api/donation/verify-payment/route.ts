import { db } from "@/db";
import { auditLogs, donations, needs, ngos } from "@/db/schema";
import { ensureAdmin } from "@/lib/demo";
import { makeReceiptNumber, verifyPaymentSignature } from "@/lib/razorpay";
import { afterDonationNeedStatus, proofDeadline, WorkflowError } from "@/lib/workflow";
import { eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * MODULE 3.3 — POST /api/donation/verify-payment
 * HMAC-SHA256 verification of `order_id|payment_id` → SUCCESS → quantity
 * roll-up on the need → 80G receipt issuance.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    orderId?: string;
    paymentId?: string;
    signature?: string;
  } | null;

  if (!body?.orderId || !body.paymentId || !body.signature) {
    return Response.json({ error: "orderId, paymentId and signature are required" }, { status: 422 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select({ donation: donations, need: needs, ngo: ngos })
        .from(donations)
        .innerJoin(needs, eq(donations.needId, needs.id))
        .innerJoin(ngos, eq(donations.ngoId, ngos.id))
        .where(eq(donations.razorpayOrderId, body.orderId!))
        .limit(1);

      const row = rows[0];
      if (!row) throw new WorkflowError("Donation not found for this order", 404);

      // Idempotent replay
      if (row.donation.status === "SUCCESS") {
        return {
          donation: row.donation,
          status: "ALREADY_SUCCESS" as const,
          needStatus: row.need.status,
        };
      }

      const valid = verifyPaymentSignature(body.orderId!, body.paymentId!, body.signature!);
      if (!valid) {
        await tx
          .update(donations)
          .set({ status: "FAILED", razorpayPaymentId: body.paymentId })
          .where(eq(donations.id, row.donation.id));
        await tx.insert(auditLogs).values({
          action: "DONATION_SIGNATURE_INVALID",
          entityType: "donations",
          entityId: row.donation.id,
          meta: { orderId: body.orderId },
        });
        throw new WorkflowError("Payment signature verification failed", 400);
      }

      const [{ count: successCount }] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(donations)
        .where(eq(donations.status, "SUCCESS"));

      const receiptNumber = makeReceiptNumber(successCount + 1);
      const is80gIssued = row.ngo.isVerified;

      const [donation] = await tx
        .update(donations)
        .set({
          status: "SUCCESS",
          razorpayPaymentId: body.paymentId,
          razorpaySignature: body.signature,
          receiptNumber: is80gIssued ? receiptNumber : null,
          is80gIssued,
          confirmedAt: new Date(),
        })
        .where(eq(donations.id, row.donation.id))
        .returning();

      // Module 3.2 — quantity roll-up & lifecycle transitions
      const newFulfilled = Math.min(
        row.need.quantityRequired,
        row.need.quantityFulfilled + row.donation.units,
      );
      let newStatus = afterDonationNeedStatus(row.need.quantityRequired, newFulfilled);
      let proofDueAt = row.need.proofDueAt;
      let transitionNote: string | null = null;

      if (newStatus === "FULFILLED") {
        // OPEN/PARTIAL → FULFILLED → PROOF_PENDING with a 14-day proof timer
        newStatus = "PROOF_PENDING";
        proofDueAt = proofDeadline();
        transitionNote = `${row.need.status} → FULFILLED → PROOF_PENDING (proof due ${proofDueAt.toISOString()})`;
      }

      const [updatedNeed] = await tx
        .update(needs)
        .set({
          quantityFulfilled: newFulfilled,
          raisedInPaise: row.need.raisedInPaise + row.donation.amountInPaise,
          ...(newStatus ? { status: newStatus as typeof row.need.status, proofDueAt } : {}),
        })
        .where(eq(needs.id, row.need.id))
        .returning();

      const admin = await ensureAdmin();
      await tx.insert(auditLogs).values({
        actorId: admin.id,
        action: "DONATION_SUCCESS_80G_ISSUED",
        entityType: "donations",
        entityId: donation.id,
        meta: {
          receiptNumber: donation.receiptNumber,
          is80gIssued,
          paymentId: body.paymentId,
          needTransition: transitionNote,
          needId: row.need.id,
        },
      });

      return { donation, status: "SUCCESS" as const, needStatus: updatedNeed.status };
    });

    return Response.json({
      verified: true,
      status: result.donation.status,
      donationId: result.donation.id,
      receiptNumber: result.donation.receiptNumber,
      is80gIssued: result.donation.is80gIssued,
      receiptUrl: `/api/donation/${result.donation.id}/receipt`,
      needStatus: result.needStatus,
    });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message, verified: false }, { status: err.status });
    }
    throw err;
  }
}
