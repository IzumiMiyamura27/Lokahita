import { db } from "@/db";
import { auditLogs, ngoVerifications, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { prescreenNgoDocumentInputsOf } from "@/lib/verify";
import { CITIES } from "@/lib/constants";
import { desc, eq } from "drizzle-orm";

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
    description?: string;
    city?: string;
    panNumber?: string;
    darpanId?: string;
    bankAccountNumber?: string;
    bankIfsc?: string;
    bankAccountHolderName?: string;
    doc80gUrl?: string;
    docPanUrl?: string;
    docRegCertUrl?: string;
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
  const rawCity = (body.city ?? "").trim();
  const matchedCity = CITIES.find(
    (c) =>
      c.name.toLowerCase() === rawCity.toLowerCase() ||
      rawCity.toLowerCase().includes(c.name.toLowerCase()),
  );

  const owned = await db.select().from(ngos).where(eq(ngos.userId, sessionUser.id)).limit(1);
  const ngo = owned[0];
  if (!ngo) return Response.json({ error: "No organisation profile is linked to this account" }, { status: 409 });

  await db.update(ngos).set({
    name: body.orgName?.trim() || body.registeredName,
    registeredName: body.registeredName,
    mission: body.mission ?? "",
    description: body.description ?? "",
    city: rawCity || matchedCity?.name || ngo.city,
    lat: matchedCity?.lat ?? ngo.lat,
    lng: matchedCity?.lng ?? ngo.lng,
    ...(body.upiId?.trim() ? { upiId: body.upiId.trim() } : {}),
    ...(body.upiQrUrl?.trim() ? { upiQrUrl: body.upiQrUrl.trim() } : {}),
  }).where(eq(ngos.id, ngo.id));

  const [verification] = await db
    .insert(ngoVerifications)
    .values({
      ngoId: ngo.id,
      status: "PENDING_VERIFICATION",
      darpanId: body.darpanId.toUpperCase(),
      panNumber: body.panNumber.toUpperCase(),
      doc80gUrl: body.doc80gUrl ?? null,
      docPanUrl: body.docPanUrl ?? null,
      docRegCertUrl: body.docRegCertUrl ?? null,
      docPassbookUrl: body.docPassbookUrl ?? null,
      bankAccountNumber: body.bankAccountNumber ?? null,
      bankIfsc: body.bankIfsc ?? null,
      bankAccountHolderName: body.bankAccountHolderName,
      aiFuzzyMatchScore: screen.fuzzy_match_score,
      aiOcrText: screen.ocr_text,
    })
    .returning();

  await db.insert(auditLogs).values({
    actorId: sessionUser.id,
    action: "NGO_VERIFICATION_SUBMITTED",
    entityType: "ngo_verifications",
    entityId: verification.id,
    meta: { risk_level: screen.risk_level, fuzzy: screen.fuzzy_match_score },
  });

  return Response.json({
    ngoId: ngo.id,
    verificationId: verification.id,
    status: verification.status,
    prescreen: screen,
  });
}
