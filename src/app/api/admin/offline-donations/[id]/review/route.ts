import { db } from "@/db";
import { auditLogs, donations } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { reconcilePaymentSuccess } from "@/lib/reconciliation";
import { sanitizeText } from "@/lib/sanitize";
import { WorkflowError } from "@/lib/workflow";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/offline-donations/[id]/review
 * Admin approval or rejection of a Direct UPI donation.
 * Approving executes full idempotent reconciliation, mints Section 80G receipt,
 * and emails receipt PDF to the donor.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Admin access required", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role !== "ADMIN") {
    return Response.json({ error: "Admin access required" }, { status: 403 });
  }

  const { id } = await ctx.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Invalid donation ID format" }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as {
    action?: "APPROVE" | "REJECT";
    reason?: string;
  } | null;

  const action = body?.action;
  if (!action || !["APPROVE", "REJECT"].includes(action)) {
    return Response.json({ error: "action must be either APPROVE or REJECT" }, { status: 422 });
  }

  try {
    const existing = await db.select().from(donations).where(eq(donations.id, id)).limit(1);
    const donation = existing[0];
    if (!donation) return Response.json({ error: "Donation record not found" }, { status: 404 });
    if (donation.status === "SUCCESS") {
      return Response.json({ error: "Donation has already been verified and reconciled" }, { status: 409 });
    }

    if (action === "APPROVE") {
      const reconciled = await reconcilePaymentSuccess({
        donationId: id,
        source: "direct_upi_admin",
      });

      await db.insert(auditLogs).values({
        actorId: sessionUser.id,
        action: "DIRECT_UPI_DONATION_APPROVED",
        entityType: "donations",
        entityId: id,
        meta: {
          adminEmail: sessionUser.email,
          receiptNumber: reconciled.receiptNumber,
          utrNumber: donation.utrNumber,
        },
      });

      return Response.json({
        success: true,
        status: "SUCCESS",
        receiptNumber: reconciled.receiptNumber,
        message: "Donation approved and 80G tax receipt dispatched to donor",
      });
    } else {
      const reason = sanitizeText(body?.reason) || "Payment could not be verified in NGO bank account";
      await db
        .update(donations)
        .set({ status: "FAILED", verificationNote: reason })
        .where(eq(donations.id, id));

      await db.insert(auditLogs).values({
        actorId: sessionUser.id,
        action: "DIRECT_UPI_DONATION_REJECTED",
        entityType: "donations",
        entityId: id,
        meta: {
          adminEmail: sessionUser.email,
          reason,
          utrNumber: donation.utrNumber,
        },
      });

      return Response.json({
        success: true,
        status: "FAILED",
        reason,
        message: "Donation marked as rejected",
      });
    }
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("[offline-review] Failed:", err);
    return Response.json({ error: "Failed to process review" }, { status: 500 });
  }
}
