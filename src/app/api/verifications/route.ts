import { db } from "@/db";
import { auditLogs, ngoVerifications, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { prescreenNgoDocumentInputsOf } from "@/lib/verify";
import { verifyUploadedDocumentsOcr } from "@/lib/document-ocr";
import { verifyDarpanWithKycProvider } from "@/lib/darpan-kyc";
import { CITIES } from "@/lib/constants";
import { and, desc, eq, inArray, ne, or } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/verifications — admin queue (pending first). Operations-only: contains applicant PII. */
export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "ADMIN") {
    return Response.json({ error: "Operations access required", authRequired: true }, { status: 401 });
  }
  const rows = await db
    .select({ verification: ngoVerifications, ngo: ngos })
    .from(ngoVerifications)
    .innerJoin(ngos, eq(ngoVerifications.ngoId, ngos.id))
    .orderBy(desc(ngoVerifications.createdAt));

  rows.sort((a, b) => {
    const rank = (s: string) =>
      s === "PENDING_VERIFICATION" ? 0 : s === "RESUBMISSION_REQUIRED" ? 1 : 2;
    return rank(a.verification.status) - rank(b.verification.status);
  });

  return Response.json({
    verifications: rows.map(({ verification, ngo }) => ({
      id: verification.id,
      status: verification.status,
      darpanId: verification.darpanId,
      panNumber: verification.panNumber,
      bankIfsc: verification.bankIfsc,
      bankAccountNumber: verification.bankAccountNumber,
      bankAccountHolderName: verification.bankAccountHolderName,
      doc80gUrl: verification.doc80gUrl,
      docPanUrl: verification.docPanUrl,
      docRegCertUrl: verification.docRegCertUrl,
      docDarpanUrl: verification.docDarpanUrl,
      docPassbookUrl: verification.docPassbookUrl,
      aiFuzzyMatchScore: verification.aiFuzzyMatchScore,
      aiOcrText: verification.aiOcrText,
      rejectionReason: verification.rejectionReason,
      createdAt: verification.createdAt,
      reviewedAt: verification.reviewedAt,
      ngo: {
        id: ngo.id,
        name: ngo.name,
        registeredName: ngo.registeredName,
        mission: ngo.mission,
        city: ngo.city,
        isVerified: ngo.isVerified,
        badge: ngo.badge,
      },
    })),
  });
}

/** POST /api/verifications — NGO submits the verification wizard (DRAFT → PENDING_VERIFICATION after AI pre-screen). */
export async function POST(req: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account to submit verification", authRequired: true }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    orgName?: string;
    registeredName?: string;
    mission?: string;
    city?: string;
    panNumber?: string;
    darpanId?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    bankAccountHolderName?: string;
    doc80gUrl?: string;
    docPanUrl?: string;
    docRegCertUrl?: string;
    docDarpanUrl?: string;
    docPassbookUrl?: string;
    upiId?: string;
    upiQrUrl?: string;
  } | null;

  if (!body?.registeredName || !body.panNumber || !body.darpanId || !body.bankAccountHolderName) {
    return Response.json(
      { error: "registeredName, panNumber, darpanId and bankAccountHolderName are required" },
      { status: 422 },
    );
  }

  const screen = prescreenNgoDocumentInputsOf(body);
  if (screen.formats.personal_pan) {
    return Response.json(
      { error: "Personal PANs (4th letter 'P') cannot be used for NGOs. Please enter your Trust (T), Society/AOP (A), or Section 8 (C) PAN.", prescreen: screen },
      { status: 422 },
    );
  }
  if (!screen.is_valid_format) {
    return Response.json(
      { error: screen.triage_reasons[0] || "Invalid PAN, Darpan ID, or IFSC format.", prescreen: screen },
      { status: 422 },
    );
  }

  const rawCity = (body.city ?? "").trim();
  const matchedCity = CITIES.find(
    (c) =>
      c.name.toLowerCase() === rawCity.toLowerCase() ||
      rawCity.toLowerCase().includes(c.name.toLowerCase()),
  );

  const owned = await db.select().from(ngos).where(eq(ngos.userId, sessionUser.id)).limit(1);
  const ngo = owned[0];
  if (!ngo) return Response.json({ error: "No organisation profile is linked to this account" }, { status: 409 });

  const cleanPan = body.panNumber.trim().toUpperCase();
  const cleanDarpan = body.darpanId.trim().toUpperCase();
  const cleanAcct = body.bankAccountNumber?.trim() || "";

  const dupConditions = [eq(ngoVerifications.panNumber, cleanPan), eq(ngoVerifications.darpanId, cleanDarpan)];
  if (cleanAcct) {
    dupConditions.push(eq(ngoVerifications.bankAccountNumber, cleanAcct));
  }

  const duplicates = await db
    .select({ id: ngoVerifications.id, ngoId: ngoVerifications.ngoId })
    .from(ngoVerifications)
    .where(
      and(
        ne(ngoVerifications.ngoId, ngo.id),
        inArray(ngoVerifications.status, ["PENDING_VERIFICATION", "VERIFIED"]),
        or(...dupConditions),
      ),
    )
    .limit(1);

  if (duplicates.length > 0) {
    await db.insert(auditLogs).values({
      actorId: sessionUser.id,
      action: "NGO_VERIFICATION_DUPLICATE_BLOCKED",
      entityType: "ngos",
      entityId: ngo.id,
      meta: { pan: cleanPan, darpanId: cleanDarpan },
    });
    return Response.json(
      { error: "Duplicate identity detected: this PAN, Darpan ID, or bank account is already registered to another NGO." },
      { status: 409 },
    );
  }

  await db.update(ngos).set({
    name: body.orgName?.trim() || body.registeredName,
    registeredName: body.registeredName,
    mission: body.mission ?? "",
    city: rawCity || matchedCity?.name || ngo.city,
    lat: matchedCity?.lat ?? ngo.lat,
    lng: matchedCity?.lng ?? ngo.lng,
    ...(body.upiId?.trim() ? { upiId: body.upiId.trim() } : {}),
    ...(body.upiQrUrl?.trim() ? { upiQrUrl: body.upiQrUrl.trim() } : {}),
  }).where(eq(ngos.id, ngo.id));

  const docUrls = [body.docDarpanUrl, body.docRegCertUrl, body.docPanUrl, body.doc80gUrl, body.docPassbookUrl];
  const [kycResult, ocrResult] = await Promise.all([
    verifyDarpanWithKycProvider(cleanDarpan, body.registeredName),
    verifyUploadedDocumentsOcr({
      docUrls,
      expectedDarpan: cleanDarpan,
      expectedPan: cleanPan,
      expectedName: body.registeredName,
      expectedIfsc: body.bankIfsc,
      expectedAccount: body.bankAccountNumber,
      expectedHolder: body.bankAccountHolderName,
      passbookUrl: body.docPassbookUrl,
    }),
  ]);

  if (kycResult.configured && !kycResult.verified) {
    return Response.json(
      { error: kycResult.message, kyc: kycResult, ocr: ocrResult },
      { status: 422 },
    );
  }

  const hasUploadedDocs = docUrls.some(Boolean);
  const ocrRan = !ocrResult.summary.startsWith("OCR skipped") && !ocrResult.summary.startsWith("No uploaded documents");
  const ocrHits =
    (ocrResult.panFound ? 1 : 0) +
    (ocrResult.darpanFound ? 1 : 0) +
    (ocrResult.nameFound ? 1 : 0) +
    (ocrResult.bankVerified ? 1 : 0);
  const ocrDenominator = body.docPassbookUrl ? 4 : 3;
  const docMismatch = hasUploadedDocs && ocrRan && !ocrResult.panFound && !ocrResult.darpanFound;
  const bankMismatch = Boolean(body.docPassbookUrl) && ocrRan && !ocrResult.bankVerified;
  const autoRejectedByOcr = docMismatch || bankMismatch;
  const finalScore = !hasUploadedDocs
    ? Math.round(screen.fuzzy_match_score * 0.5)
    : ocrHits === 0
      ? Math.round(screen.fuzzy_match_score * 0.3)
      : ocrHits < ocrDenominator
        ? Math.round(screen.fuzzy_match_score * 0.5 + (ocrHits / ocrDenominator) * 50)
        : Math.round(screen.fuzzy_match_score * 0.6 + 40);

  const combinedOcrText = [
    autoRejectedByOcr ? "AUTO-REJECTED (Document Mismatch)" : screen.ocr_text,
    ocrResult.summary,
    ...(kycResult.configured ? [kycResult.message] : []),
  ].join(" | ");

  const autoRejectReason = bankMismatch && !docMismatch
    ? "Auto-rejected by OCR: Uploaded bank passbook does not match the entered IFSC, account number, or holder name."
    : "Auto-rejected by OCR: Uploaded documents do not match the entered PAN, Darpan ID, or bank details.";

  const [verification] = await db
    .insert(ngoVerifications)
    .values({
      ngoId: ngo.id,
      status: autoRejectedByOcr ? "REJECTED" : "PENDING_VERIFICATION",
      darpanId: cleanDarpan,
      panNumber: cleanPan,
      doc80gUrl: body.doc80gUrl ?? null,
      docPanUrl: body.docPanUrl ?? null,
      docRegCertUrl: body.docRegCertUrl ?? null,
      docDarpanUrl: body.docDarpanUrl ?? null,
      docPassbookUrl: body.docPassbookUrl ?? null,
      bankAccountNumber: body.bankAccountNumber ?? null,
      bankIfsc: body.bankIfsc ?? null,
      bankAccountHolderName: body.bankAccountHolderName,
      aiFuzzyMatchScore: finalScore,
      aiOcrText: combinedOcrText,
      ...(autoRejectedByOcr ? { rejectionReason: autoRejectReason, reviewedAt: new Date() } : {}),
    })
    .returning();

  await db.insert(auditLogs).values({
    actorId: sessionUser.id,
    action: autoRejectedByOcr ? "NGO_VERIFICATION_AUTO_REJECTED" : "NGO_VERIFICATION_SUBMITTED",
    entityType: "ngo_verifications",
    entityId: verification.id,
    meta: {
      risk_level: autoRejectedByOcr ? "HIGH" : screen.risk_level,
      fuzzy: finalScore,
      ocrVerified: ocrResult.ocrVerified,
      kycVerified: kycResult.verified,
    },
  });

  if (autoRejectedByOcr) {
    return Response.json(
      {
        error: autoRejectReason,
        ngoId: ngo.id,
        verificationId: verification.id,
        status: "REJECTED",
        ocr: ocrResult,
        kyc: kycResult,
      },
      { status: 422 },
    );
  }

  return Response.json({
    ngoId: ngo.id,
    verificationId: verification.id,
    status: verification.status,
    prescreen: {
      ...screen,
      ocr_verified: ocrResult.ocrVerified,
      ocr_text: combinedOcrText,
    },
    ocr: ocrResult,
    kyc: kycResult,
  });
}
