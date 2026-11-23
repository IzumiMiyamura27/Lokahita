import { db } from "@/db";
import { auditLogs, needs, ngos } from "@/db/schema";
import { CITIES, DEFAULT_LOCATION, type NeedCategory, type Urgency } from "@/lib/constants";
import { ensureAdmin } from "@/lib/demo";
import { primaryNgo } from "@/lib/demo";
import { embed, needEmbeddingText } from "@/lib/embeddings";
import { pct } from "@/lib/format";
import { haversineKm } from "@/lib/matching";
import { callAiService, remoteAiEnabled } from "@/lib/pipeline";
import { assertFundsAllowed, WorkflowError } from "@/lib/workflow";
import { and, desc, eq, inArray, type SQL } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/needs — explorer feed with geo + fulfillment maths. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const category = url.searchParams.get("category") as NeedCategory | null;
  const urgency = url.searchParams.get("urgency") as Urgency | null;
  const includeAll = url.searchParams.get("all") === "1";
  const ngoId = url.searchParams.get("ngoId");
  const lat = Number(url.searchParams.get("lat")) || DEFAULT_LOCATION.lat;
  const lng = Number(url.searchParams.get("lng")) || DEFAULT_LOCATION.lng;

  const conditions: SQL[] = [];
  if (!includeAll) conditions.push(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"]));
  if (category) conditions.push(eq(needs.category, category));
  if (urgency) conditions.push(eq(needs.urgency, urgency));
  if (ngoId) conditions.push(eq(needs.ngoId, ngoId));

  const rows = await db
    .select({ need: needs, ngo: ngos })
    .from(needs)
    .innerJoin(ngos, eq(needs.ngoId, ngos.id))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(needs.createdAt));

  return Response.json({
    needs: rows.map(({ need, ngo }) => ({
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
      },
    })),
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
    unit?: string;
    locationCity?: string;
    deadlineDays?: number;
    requiredSkills?: string[];
    latitude?: number;
    longitude?: number;
    aiExtraction?: Record<string, unknown>;
  } | null;

  if (!body?.rawText || !body.category || !body.quantity || !body.title) {
    return Response.json({ error: "title, rawText, category and quantity are required" }, { status: 422 });
  }

  try {
    const ngo = await primaryNgo(body.ngoId ?? null);
    if (!ngo) return Response.json({ error: "No NGO found" }, { status: 404 });

    // Workflow guard (Module 3.1)
    assertFundsAllowed(ngo.isVerified, body.category);

    const city = CITIES.find((c) => c.name === (body.locationCity ?? ngo.city)) ?? CITIES[0];
    const lat = typeof body.latitude === "number" ? body.latitude : city.lat;
    const lng = typeof body.longitude === "number" ? body.longitude : city.lng;
    const deadlineDays = Math.min(120, Math.max(1, body.deadlineDays ?? 14));
    const deadline = new Date(Date.now() + deadlineDays * 86_400_000);

    const vector = embed(
      needEmbeddingText({
        title: body.title,
        rawText: body.rawText,
        category: body.category,
        locationCity: city.name,
        unit: body.unit ?? "unit",
        requiredSkills: body.requiredSkills ?? [],
      }),
    );

    const [need] = await db
      .insert(needs)
      .values({
        ngoId: ngo.id,
        title: body.title,
        rawText: body.rawText,
        category: body.category,
        urgency: body.urgency ?? "MEDIUM",
        quantityRequired: Math.round(body.quantity),
        unit: body.unit ?? "unit",
        locationCity: city.name,
        lat,
        lng,
        deadline,
        requiredSkills: body.requiredSkills ?? [],
        status: "OPEN", // DRAFT → OPEN on publish
        aiExtraction: body.aiExtraction ?? null,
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

    // Keep the Python FAISS index hot — best effort, non-blocking.
    if (remoteAiEnabled()) {
      void callAiService("/ai/index", {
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
