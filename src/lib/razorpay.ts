import crypto from "crypto";

/**
 * MODULE 3.3 — Razorpay order lifecycle.
 *
 * When RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET are configured, orders are
 * created against the live Razorpay Orders API and webhook signatures are
 * verified with the real secret. Otherwise the engine runs in a fully
 * functional sandbox: real HMAC-SHA256 signature generation + verification,
 * exercised end-to-end with deterministic demo credentials.
 */

const DEMO_KEY_ID = "rzp_test_lokahita_demo";
const DEMO_SECRET = "lokahita_demo_hmac_secret";
const DEMO_MODE_FLAG = "lokahita:signed-demo";

export function razorpayConfigured(): boolean {
  return Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET);
}

export function keyId(): string {
  return process.env.RAZORPAY_KEY_ID ?? DEMO_KEY_ID;
}

function secret(): string {
  return process.env.RAZORPAY_KEY_SECRET ?? DEMO_SECRET;
}

export function randomId(prefix: string): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(14);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return `${prefix}_${out}`;
}

export interface CreatedOrder {
  orderId: string;
  keyId: string;
  amountInPaise: number;
  currency: "INR";
  demo: boolean;
  /** In demo mode the gateway-resident values are returned so the UI can
   *  exercise the exact verify-payment round trip. */
  paymentId?: string;
  signature?: string;
}

export async function createRazorpayOrder(amountInPaise: number, receipt: string): Promise<CreatedOrder> {
  if (razorpayConfigured()) {
    const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ amount: amountInPaise, currency: "INR", receipt }),
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      throw new Error(`Razorpay order creation failed (${res.status})`);
    }
    const data = (await res.json()) as { id: string; amount: number };
    return {
      orderId: data.id,
      keyId: keyId(),
      amountInPaise: data.amount,
      currency: "INR",
      demo: false,
    };
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Razorpay credentials are required in production; simulated payments are disabled");
  }
  const orderId = randomId("order");
  const paymentId = randomId("pay");
  return {
    orderId,
    keyId: keyId(),
    amountInPaise,
    currency: "INR",
    demo: true,
    paymentId,
    // What the Razorpay checkout hands back after a successful capture —
    // the API takes this exact triple through verifyPaymentSignature().
    signature: hmacSha256(`${orderId}|${paymentId}`, secret()),
  };
}

export function hmacSha256(payload: string, key: string): string {
  return crypto.createHmac("sha256", key).update(payload).digest("hex");
}

/**
 * Verifies `razorpay_signature = HMAC_SHA256(order_id + "|" + payment_id)`.
 */
export function verifyPaymentSignature(orderId: string, paymentId: string, signature: string): boolean {
  const expected = hmacSha256(`${orderId}|${paymentId}`, secret());
  const a = Buffer.from(expected);
  const b = Buffer.from(signature.trim());
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/** Server-side helper: mint the signature a successful gateway payment would carry. */
export function signPayment(orderId: string, paymentId: string): string {
  return hmacSha256(`${orderId}|${paymentId}`, secret());
}

export function makeReceiptNumber(sequence: number): string {
  const year = new Date().getFullYear();
  return `DONATION/${year}-${year + 1}/${String(sequence).padStart(5, "0")}`;
}
