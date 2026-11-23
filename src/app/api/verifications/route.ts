import { db } from "@/db";
import { auditLogs, ngoVerifications, ngos, users } from "@/db/schema";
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
  } | null;

  if (!body?.registeredName || !body.panNumber || !body.darpanId || !body.bankAccountHolderName) {
    return Response.json(
      { error: "registeredName, panNumber, darpanId and bankAccountHolderName are required" },
      { status: 422 },
    );
  }

  const screen = prescreenNgoDocumentInputsOf(body);
  const city = CITIES.find((c) => c.name.toLowerCase() === (body.city ?? "").toLowerCase()) ?? CITIES[0];

  // A signed-in NGO account owns this verification file; otherwise a shadow
  // account is created so the workflow can be exercised publicly.
  const sessionUser = await getSessionUser();
  const [user] = sessionUser?.role === "NGO"
    ? [sessionUser]
    : await db
        .insert(users)
        .values({
          name: body.orgName ?? body.registeredName,
          email: `ngo+${Date.now()}@lokahita.in`,
          role: "NGO",
          city: city.name,
          lat: city.lat,
          lng: city.lng,
        })
        .returning();

  const [ngo] = await db
    .insert(ngos)
    .values({
      userId: user.id,
      name: body.orgName ?? body.registeredName,
      registeredName: body.registeredName,
      mission: body.mission ?? "",
      city: city.name,
      lat: city.lat,
      lng: city.lng,
    })
    .returning();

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
      bankAccountNumber: body.bankAccountNumber ?? null,
      bankIfsc: body.bankIfsc ?? null,
      bankAccountHolderName: body.bankAccountHolderName,
      aiFuzzyMatchScore: screen.fuzzy_match_score,
      aiOcrText: screen.ocr_text,
    })
    .returning();

  await db.insert(auditLogs).values({
    actorId: user.id,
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
