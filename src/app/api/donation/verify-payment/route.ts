import { getSessionUser } from "@/lib/auth";
import { reconcilePaymentSuccess } from "@/lib/reconciliation";
import { WorkflowError } from "@/lib/workflow";

export const dynamic = "force-dynamic";

/**
 * MODULE 3.3 — POST /api/donation/verify-payment
 * HMAC-SHA256 verification of `order_id|payment_id` → SUCCESS → quantity
 * roll-up on the need → ordinary donation acknowledgement.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    orderId?: string;
    paymentId?: string;
    signature?: string;
  } | null;

  if (!body?.orderId || !body.paymentId || !body.signature) {
    return Response.json(
      { error: "orderId, paymentId and signature are required" },
      { status: 422 },
    );
  }

  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "DONOR") {
    return Response.json({ error: "Sign in with the donating account to verify this payment", authRequired: true }, { status: 401 });
  }

  try {
    const result = await reconcilePaymentSuccess({
      orderId: body.orderId,
      paymentId: body.paymentId,
      signature: body.signature,
      source: "client_verify",
    });

    return Response.json({
      verified: true,
      status: result.status,
      donationId: result.donation.id,
      receiptNumber: result.receiptNumber,
      is80gIssued: result.is80gIssued,
      receiptUrl: `/api/donation/${result.donation.id}/receipt`,
      needStatus: result.needStatus,
    });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message, verified: false }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Payment verification failed";
    return Response.json({ error: msg, verified: false }, { status: 500 });
  }
}
