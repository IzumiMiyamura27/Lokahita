import { db } from "@/db";
import { auditLogs, donations, needs, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { buildPayuFormFields } from "@/lib/payu";
import { createRazorpayOrder } from "@/lib/razorpay";
import { sanitizePan, sanitizeText } from "@/lib/sanitize";
import { WorkflowError } from "@/lib/workflow";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const UNIT_COST_INR: Record<string, number> = {
  FOOD: 50,
  CLOTHING: 250,
  EDUCATION: 300,
  MEDICAL: 200,
  FUNDS: 1,
  VOLUNTEER_TIME: 0,
  SHELTER: 400,
  DISASTER_RELIEF: 500,
  WATER_SANITATION: 250,
};

/**
 * MODULE 3.3 — POST /api/donation/create-order
 * Initializes a Razorpay order (in paise) and an INITIATED donation record.
 */
export async function POST(req: Request) {
  // Enforce sliding-window rate limit against carding and order flooding
  const limited = enforceRateLimit(req, "donation_create");
  if (limited) return limited;

  const body = (await req.json().catch(() => null)) as {
    needId?: string;
    amountRupees?: number;
    units?: number;
    donorName?: string;
    donorPan?: string;
  } | null;

  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Sign in with a donor account to donate", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role === "NGO") {
    return Response.json({ error: "NGO accounts cannot donate to other NGOs. Please sign in with a Donor account." }, { status: 403 });
  }
  if (sessionUser.role !== "DONOR") {
    return Response.json({ error: "Only Donor accounts can make donations" }, { status: 403 });
  }

  const needId = sanitizeText(body?.needId);
  const amountRupees = Math.floor(body?.amountRupees ?? 0);
  if (!needId || amountRupees < 1) {
    return Response.json({ error: "needId and an amount of at least ₹1 are required" }, { status: 422 });
  }

  try {
    const rows = await db
      .select({ need: needs, ngo: ngos })
      .from(needs)
      .innerJoin(ngos, eq(needs.ngoId, ngos.id))
      .where(eq(needs.id, needId))
      .limit(1);

    const row = rows[0];
    if (!row) throw new WorkflowError("Need not found", 404);
    if (!["OPEN", "PARTIALLY_FULFILLED"].includes(row.need.status)) {
      throw new WorkflowError(`This need is ${row.need.status} and no longer accepts donations`);
    }

    const remaining = Math.max(0, row.need.quantityRequired - row.need.quantityFulfilled);
    let units: number;
    if (row.need.category === "FUNDS" || row.need.unit === "rupee") {
      units = amountRupees; // for monetary needs the unit IS a rupee
    } else if (body?.units && body.units > 0) {
      units = Math.min(Math.floor(body.units), Math.max(1, remaining));
    } else {
      const cost = UNIT_COST_INR[row.need.category] || 100;
      units = Math.max(1, Math.min(remaining, Math.floor(amountRupees / cost) || 1));
    }

    const donor = sessionUser;
    const amountInPaise = amountRupees * 100;
    const sanitizedDonorName = sanitizeText(body?.donorName) || donor.name;
    const sanitizedDonorPan = sanitizePan(body?.donorPan);

    const order = await createRazorpayOrder(amountInPaise, `lk_${Date.now()}`);

    const [donation] = await db
      .insert(donations)
      .values({
        donorId: donor.id,
        ngoId: row.ngo.id,
        needId: row.need.id,
        amountInPaise,
        units,
        status: "INITIATED",
        razorpayOrderId: order.orderId,
        donorName: sanitizedDonorName,
        donorPan: sanitizedDonorPan,
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: donor.id,
      action: "DONATION_ORDER_CREATED",
      entityType: "donations",
      entityId: donation.id,
      meta: { orderId: order.orderId, amountInPaise, units, demo: order.demo },
    });

    const payu = buildPayuFormFields({
      txnid: order.orderId,
      amountRupees,
      productinfo: row.need.title.slice(0, 80),
      firstname: sessionUser.name.split(" ")[0] || "Donor",
      email: sessionUser.email,
      origin: new URL(req.url).origin,
    });

    return Response.json({
      donationId: donation.id,
      orderId: order.orderId,
      keyId: order.keyId,
      amountInPaise: order.amountInPaise,
      currency: order.currency,
      units,
      demo: order.demo,
      paymentId: order.paymentId ?? null,
      signature: order.signature ?? null,
      payu,
      ngo: { name: row.ngo.name, isVerified: row.ngo.isVerified },
      need: { title: row.need.title, unit: row.need.unit },
    });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
