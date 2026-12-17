import { db } from "@/db";
import { donations } from "@/db/schema";
import { verifyPayuResponse } from "@/lib/payu";
import { makeReceiptNumber } from "@/lib/razorpay";
import { eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const origin = new URL(req.url).origin;

  if (!form) {
    return Response.redirect(`${origin}/giving?payu=failed`, 303);
  }

  const status = String(form.get("status") ?? "").toLowerCase();
  const txnid = String(form.get("txnid") ?? "");
  const amount = String(form.get("amount") ?? "");
  const productinfo = String(form.get("productinfo") ?? "");
  const firstname = String(form.get("firstname") ?? "");
  const email = String(form.get("email") ?? "");
  const hash = String(form.get("hash") ?? "");
  const mihpayid = String(form.get("mihpayid") ?? "");

  const valid = verifyPayuResponse({ status, txnid, amount, productinfo, firstname, email, hash });
  if (!valid || status !== "success" || !txnid) {
    if (txnid) {
      await db
        .update(donations)
        .set({ status: "FAILED", razorpayPaymentId: mihpayid || null })
        .where(eq(donations.razorpayOrderId, txnid));
    }
    return Response.redirect(`${origin}/giving?payu=failed`, 303);
  }

  const [{ count: successCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(donations)
    .where(eq(donations.status, "SUCCESS"));

  const receiptNumber = makeReceiptNumber(successCount + 1);
  await db
    .update(donations)
    .set({
      status: "SUCCESS",
      razorpayPaymentId: mihpayid || txnid,
      razorpaySignature: hash,
      receiptNumber,
      confirmedAt: new Date(),
    })
    .where(eq(donations.razorpayOrderId, txnid));

  return Response.redirect(`${origin}/giving?payu=success&txnid=${encodeURIComponent(txnid)}`, 303);
}
