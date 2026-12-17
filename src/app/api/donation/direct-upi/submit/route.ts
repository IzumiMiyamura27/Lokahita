import { db } from "@/db";
import { auditLogs, donations, needs, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { callAiService, remoteAiEnabled } from "@/lib/pipeline";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sanitizePan, sanitizeText } from "@/lib/sanitize";
import { saveFile } from "@/lib/storage";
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
};

/**
 * POST /api/donation/direct-upi/submit
 * Direct NGO UPI QR payment submission with 12-digit UTR and screenshot proof.
 * Enforces strict UTR deduplication to eliminate replay attacks, plus Gemini Vision OCR.
 */
export async function POST(req: Request) {
  const limited = enforceRateLimit(req, "donation_create");
  if (limited) return limited;

  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Please sign in to submit a donation receipt", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role === "NGO") {
    return Response.json({ error: "NGO accounts cannot donate to other NGOs. Please sign in with a Donor account." }, { status: 403 });
  }

  const formData = await req.formData().catch(() => null);
  if (!formData) {
    return Response.json({ error: "Invalid form data submission" }, { status: 400 });
  }

  const needId = sanitizeText(formData.get("needId"));
  const amountRupees = Math.floor(Number(formData.get("amountRupees") || 0));
  const rawUtr = String(formData.get("utrNumber") || "").trim();
  const cleanUtr = rawUtr.replace(/[^0-9]/g, "");
  const donorName = sanitizeText(formData.get("donorName")) || sessionUser.name;
  const donorPan = sanitizePan(formData.get("donorPan"));
  const unitsParam = Math.floor(Number(formData.get("units") || 0));
  const screenshotFile = formData.get("screenshot") as File | null;

  if (!needId) return Response.json({ error: "needId is required" }, { status: 422 });
  if (amountRupees < 1) return Response.json({ error: "Amount must be at least ₹1" }, { status: 422 });
  if (!cleanUtr || cleanUtr.length !== 12) {
    return Response.json(
      { error: "Valid 12-digit UPI Reference / UTR Number is required (e.g. 432109876543)" },
      { status: 422 },
    );
  }
  if (!screenshotFile || !(screenshotFile instanceof File)) {
    return Response.json({ error: "Payment confirmation screenshot is required" }, { status: 422 });
  }

  try {
    // 1. Verify Need Status
    const rows = await db
      .select({ need: needs, ngo: ngos })
      .from(needs)
      .innerJoin(ngos, eq(needs.ngoId, ngos.id))
      .where(eq(needs.id, needId))
      .limit(1);

    const row = rows[0];
    if (!row) throw new WorkflowError("Need not found", 404);
    if (!["OPEN", "PARTIALLY_FULFILLED"].includes(row.need.status)) {
      throw new WorkflowError(`This need is ${row.need.status} and no longer accepts contributions`);
    }

    // 2. Anti-Replay: Verify UTR Uniqueness
    const duplicate = await db.select().from(donations).where(eq(donations.utrNumber, cleanUtr)).limit(1);
    if (duplicate[0]) {
      return Response.json(
        {
          error: `UTR ${cleanUtr} has already been registered on Lokahita. Replay submissions are strictly rejected.`,
          code: "DUPLICATE_UTR",
        },
        { status: 409 },
      );
    }

    // 3. Secure Screenshot Storage with Magic-Byte Validation
    const fileBuffer = Buffer.from(await screenshotFile.arrayBuffer());
    const saved = await saveFile(fileBuffer, screenshotFile.name, "proof");

    // 4. AI Vision OCR Extraction
    let ocrResult: {
      is_verified?: boolean;
      utr_match?: boolean;
      amount_match?: boolean;
      extracted_utr?: string;
      extracted_amount?: number;
      confidence?: number;
    } | null = null;

    if (remoteAiEnabled()) {
      const base64Data = `data:${saved.mimeType};base64,${fileBuffer.toString("base64")}`;
      ocrResult = await callAiService("/ai/verify-payment-screenshot", {
        imageData: base64Data,
        expectedUtr: cleanUtr,
        expectedAmount: amountRupees,
        ngoName: row.ngo.name,
      });
    }

    // 5. Calculate Units
    const remaining = Math.max(0, row.need.quantityRequired - row.need.quantityFulfilled);
    let units: number;
    if (row.need.category === "FUNDS" || row.need.unit === "rupee") {
      units = amountRupees;
    } else if (unitsParam > 0) {
      units = Math.min(unitsParam, Math.max(1, remaining));
    } else {
      const cost = UNIT_COST_INR[row.need.category] || 100;
      units = Math.max(1, Math.min(remaining, Math.floor(amountRupees / cost) || 1));
    }

    // 6. Record Donation Pending Admin Reconciliation
    const [donation] = await db
      .insert(donations)
      .values({
        donorId: sessionUser.id,
        ngoId: row.ngo.id,
        needId: row.need.id,
        amountInPaise: amountRupees * 100,
        units,
        status: "PENDING",
        paymentMethod: "DIRECT_UPI",
        utrNumber: cleanUtr,
        screenshotUrl: saved.storageKey,
        ocrExtractedUtr: ocrResult?.extracted_utr ?? null,
        ocrExtractedAmount: ocrResult?.extracted_amount ? Math.round(ocrResult.extracted_amount) : null,
        ocrConfidence: ocrResult?.confidence ?? 0.5,
        donorName,
        donorPan,
        verificationNote: ocrResult?.is_verified
          ? "AI Vision OCR matched UTR & Amount"
          : "Pending manual admin/bank verification",
      })
      .returning();

    await db.insert(auditLogs).values({
      actorId: sessionUser.id,
      action: "DIRECT_UPI_DONATION_SUBMITTED",
      entityType: "donations",
      entityId: donation.id,
      meta: {
        utrNumber: cleanUtr,
        amountRupees,
        needId,
        ocrVerified: Boolean(ocrResult?.is_verified),
        ocrConfidence: ocrResult?.confidence,
      },
    });

    return Response.json(
      {
        donationId: donation.id,
        status: "PENDING",
        utrNumber: cleanUtr,
        amountRupees,
        ocr: ocrResult,
        message: "Payment submitted successfully. Your 80G tax receipt will be issued upon admin verification.",
      },
      { status: 201 },
    );
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    console.error("[direct-upi] Submission failed:", err);
    return Response.json({ error: "Failed to process offline UPI submission" }, { status: 500 });
  }
}
