import { NextRequest } from "next/server";
import {
  verifyWebhookSignature,
  reconcilePaymentSuccess,
  reconcilePaymentFailure,
} from "@/lib/reconciliation";

export const dynamic = "force-dynamic";

/**
 * POST /api/webhooks/razorpay
 * Asynchronous webhook listener for Razorpay payment lifecycle events.
 * Reconciles captured payments and failures even if the donor's browser disconnects.
 */
export async function POST(req: NextRequest) {
  const signature = req.headers.get("x-razorpay-signature");
  const rawBody = await req.text();

  // 1. Verify cryptographic HMAC-SHA256 signature
  const isValid = verifyWebhookSignature(rawBody, signature);
  if (!isValid) {
    return Response.json(
      { error: "Invalid Razorpay webhook signature." },
      { status: 400 },
    );
  }

  let eventPayload: Record<string, unknown>;
  try {
    eventPayload = JSON.parse(rawBody);
  } catch {
    return Response.json({ error: "Malformed JSON payload" }, { status: 400 });
  }

  const event = String(eventPayload.event || "");

  try {
    const payment = (eventPayload.payload as Record<string, unknown>)?.payment as
      | { entity?: Record<string, unknown> }
      | undefined;
    const paymentEntity = payment?.entity;

    const orderId = String(paymentEntity?.order_id || "");
    const paymentId = String(paymentEntity?.id || "");

    // 2. Handle Payment Success
    if (event === "payment.captured" || event === "order.paid") {
      if (orderId && paymentId) {
        const result = await reconcilePaymentSuccess({
          orderId,
          paymentId,
          source: "webhook",
        });

        return Response.json({
          ok: true,
          status: result.status,
          receiptNumber: result.receiptNumber,
          needStatus: result.needStatus,
        });
      }
    }

    // 3. Handle Payment Failure
    if (event === "payment.failed") {
      if (orderId) {
        const errorDesc = String(
          paymentEntity?.error_description || "Payment failed at gateway",
        );
        await reconcilePaymentFailure({
          orderId,
          paymentId,
          reason: errorDesc,
          source: "webhook",
        });

        return Response.json({ ok: true, status: "MARKED_FAILED" });
      }
    }

    // Acknowledge other unhandled events safely
    return Response.json({ ok: true, status: "IGNORED", event });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Reconciliation error";
    // Returning 200 with error log so Razorpay does not endlessly retry non-retryable application logic
    return Response.json({ ok: false, error: message }, { status: 200 });
  }
}
