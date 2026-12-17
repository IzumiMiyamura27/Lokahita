import { db } from "@/db";
import { auditLogs, needs, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { CITIES, DEFAULT_LOCATION, type NeedCategory, type Urgency } from "@/lib/constants";
import { ensureAdmin } from "@/lib/demo";
import { embed, needEmbeddingText } from "@/lib/embeddings";
import { pct } from "@/lib/format";
import { haversineKm } from "@/lib/matching";
import { buildPaginatedEnvelope, keysetCondition, parsePaginationParams } from "@/lib/pagination";
import { callAiService, remoteAiEnabled } from "@/lib/pipeline";
import { sanitizeStringArray, sanitizeText } from "@/lib/sanitize";
import { assertFundsAllowed, WorkflowError } from "@/lib/workflow";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/needs — explorer feed with keyset pagination & geo + fulfillment maths. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const category = url.searchParams.get("category") as NeedCategory | null;
  const urgency = url.searchParams.get("urgency") as Urgency | null;
  const includeAll = url.searchParams.get("all") === "1";
  const ngoId = url.searchParams.get("ngoId");
  const hasLat = url.searchParams.has("lat") && Number.isFinite(Number(url.searchParams.get("lat")));
  const hasLng = url.searchParams.has("lng") && Number.isFinite(Number(url.searchParams.get("lng")));
  const sessionUser = !hasLat || !hasLng ? await getSessionUser() : null;
  const lat = hasLat ? Number(url.searchParams.get("lat")) : (sessionUser?.lat ?? DEFAULT_LOCATION.lat);
  const lng = hasLng ? Number(url.searchParams.get("lng")) : (sessionUser?.lng ?? DEFAULT_LOCATION.lng);

  const { limit, cursor } = parsePaginationParams(url, 12, 50);

  const conditions: SQL[] = [];
  if (!includeAll) conditions.push(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"]));
  if (category) conditions.push(eq(needs.category, category));
  if (urgency) conditions.push(eq(needs.urgency, urgency));
  if (ngoId) conditions.push(eq(needs.ngoId, ngoId));

  const cursorSql = keysetCondition(needs.createdAt, needs.id, cursor);
  if (cursorSql) conditions.push(cursorSql);

  const rows = await db
    .select({ need: needs, ngo: ngos })
    .from(needs)
    .innerJoin(ngos, eq(needs.ngoId, ngos.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(needs.createdAt), desc(needs.id))
    .limit(limit + 1);

  const formatted = rows.map(({ need, ngo }) => ({
    id: need.id,
    title: need.title,
    rawText: need.rawText,
    category: need.category,
    urgency: need.urgency,
    status: need.status,
    quantityRequired: need.quantityRequired,
    quantityFulfilled: need.quantityFulfilled,
    unit: need.unit,
    fulfillmentPct: pct(need.quantityFulfilled, need.quantityRequired),
    locationCity: need.locationCity,
    distanceKm: Math.round(haversineKm(lat, lng, need.lat, need.lng) * 10) / 10,
    deadline: need.deadline,
    proofDueAt: need.proofDueAt,
    requiredSkills: need.requiredSkills ?? [],
    raisedInPaise: need.raisedInPaise,
    createdAt: need.createdAt,
    ngo: {
      id: ngo.id,
      name: ngo.name,
      city: ngo.city,
      isVerified: ngo.isVerified,
      badge: ngo.badge,
      upiId: ngo.upiId,
      upiQrUrl: ngo.upiQrUrl,
    },
  }));

  const envelope = buildPaginatedEnvelope(formatted, limit);

  return Response.json({
    needs: envelope.items,
    pagination: {
      nextCursor: envelope.nextCursor,
      hasMore: envelope.hasMore,
      limit: envelope.limit,
    },
  });
}

/**
 * POST /api/needs — publish a need (DRAFT → OPEN) after AI extraction.
 * Enforces the Module 3.1 guard: unverified NGOs cannot post FUNDS.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    ngoId?: string | null;
    title?: string;
    rawText?: string;
    category?: NeedCategory;
    urgency?: Urgency;
    quantity?: number;
    quantityRequired?: number;
    unit?: string;
    locationCity?: string;
    deadlineDays?: number;
    requiredSkills?: string[];
    latitude?: number;
    longitude?: number;
    aiExtraction?: Record<string, unknown>;
    upiId?: string;
    upiQrUrl?: string;
  } | null;

  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account to publish a need", authRequired: true }, { status: 401 });
  }

  const rawText = sanitizeText(body?.rawText);
  const title = sanitizeText(body?.title);
  const category = body?.category;
  const quantity = Number(body?.quantity ?? body?.quantityRequired);

  if (!rawText || !category || !Number.isFinite(quantity) || quantity <= 0 || !title) {
    return Response.json({ error: "title, rawText, category and quantity are required" }, { status: 422 });
  }

  try {
    const ownedNgos = await db.select().from(ngos).where(eq(ngos.userId, sessionUser.id)).limit(1);
    const ngo = ownedNgos[0];
    if (!ngo) return Response.json({ error: "No NGO found for this account" }, { status: 404 });

    // Workflow guard: unverified NGOs cannot post needs until verified
    if (!ngo.isVerified) {
      return Response.json(
        { error: "Verification Awaited — your NGO must be verified before you can post needs. Complete verification at /ngo/verify." },
        { status: 403 }
      );
    }
    assertFundsAllowed(ngo.isVerified, category);

    // If custom UPI ID or QR code was uploaded for this NGO, save it
    if (body?.upiId || body?.upiQrUrl) {
      await db
        .update(ngos)
        .set({
          upiId: sanitizeText(body?.upiId) || ngo.upiId,
          upiQrUrl: sanitizeText(body?.upiQrUrl) || ngo.upiQrUrl,
        })
        .where(eq(ngos.id, ngo.id));
    }

    const rawCity = sanitizeText(body?.locationCity) || ngo.city;
    const matchedCity = CITIES.find(
      (c) =>
        c.name.toLowerCase() === rawCity.toLowerCase() ||
        rawCity.toLowerCase().includes(c.name.toLowerCase()),
    );
    const cityName = rawCity || matchedCity?.name || ngo.city;
    const lat = typeof body?.latitude === "number" && Number.isFinite(body.latitude) ? body.latitude : (matchedCity?.lat ?? ngo.lat);
    const lng = typeof body?.longitude === "number" && Number.isFinite(body.longitude) ? body.longitude : (matchedCity?.lng ?? ngo.lng);
    const deadlineDays = Math.min(120, Math.max(1, body?.deadlineDays ?? 14));
    const deadline = new Date(Date.now() + deadlineDays * 86_400_000);
    const unit = sanitizeText(body?.unit) || "unit";
    const requiredSkills = sanitizeStringArray(body?.requiredSkills);

    const vector = embed(
      needEmbeddingText({
        title,
        rawText,
        category,
        locationCity: cityName,
        unit,
        requiredSkills,
      }),
    );

    const [need] = await db
      .insert(needs)
      .values({
        ngoId: ngo.id,
        title,
        rawText,
        category,
        urgency: body?.urgency ?? "MEDIUM",
        quantityRequired: Math.round(quantity),
        unit,
        locationCity: cityName,
        lat,
        lng,
        deadline,
        requiredSkills,
        status: "OPEN", // DRAFT → OPEN on publish
        aiExtraction: body?.aiExtraction ?? null,
        embedding: vector,
      })
      .returning();

    const admin = await ensureAdmin();
    await db.insert(auditLogs).values({
      actorId: admin.id,
      action: "NEED_PUBLISHED_VECTOR_INDEXED",
      entityType: "needs",
      entityId: need.id,
      meta: { collection: "ngo_needs", dim: 384, category: need.category, faissPushed: remoteAiEnabled() },
    });

    // Keep the Python FAISS index hot via non-blocking background queue
    if (remoteAiEnabled()) {
      void callAiService("/ai/index?async=true", {
        id: need.id,
        title: need.title,
        rawText: need.rawText,
        category: need.category,
        urgency: need.urgency,
        locationCity: need.locationCity,
        unit: need.unit,
        lat: need.lat,
        lng: need.lng,
        quantityRequired: need.quantityRequired,
        quantityFulfilled: 0,
        ngoName: ngo.name,
        requiredSkills: need.requiredSkills ?? [],
      }).catch(() => null);
    }

    return Response.json({ need }, { status: 201 });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
