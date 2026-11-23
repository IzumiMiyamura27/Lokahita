import { db } from "@/db";
import { donations, needs, ngos } from "@/db/schema";
import { DEFAULT_LOCATION } from "@/lib/constants";
import { cosineSimilarity } from "@/lib/embeddings";
import { pct } from "@/lib/format";
import { haversineKm } from "@/lib/matching";
import { and, desc, eq, inArray, ne } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/needs/{id} — full detail: timeline, proof and semantic k-NN related needs. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const rows = await db
    .select({ need: needs, ngo: ngos })
    .from(needs)
    .innerJoin(ngos, eq(needs.ngoId, ngos.id))
    .where(eq(needs.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) return Response.json({ error: "Need not found" }, { status: 404 });
  const { need, ngo } = row;

  const [needDonations, candidates] = await Promise.all([
    db.select().from(donations).where(eq(donations.needId, id)).orderBy(desc(donations.createdAt)).limit(25),
    db
      .select({ need: needs, ngo: ngos })
      .from(needs)
      .innerJoin(ngos, eq(needs.ngoId, ngos.id))
      .where(and(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"]), ne(needs.id, id)))
      .limit(60),
  ]);

  const related = candidates
    .map(({ need: other, ngo: otherNgo }) => ({
      sim: cosineSimilarity(need.embedding, other.embedding),
      other,
      otherNgo,
    }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 3)
    .map(({ other, otherNgo }) => ({
      id: other.id,
      title: other.title,
      category: other.category,
      urgency: other.urgency,
      status: other.status,
      quantityRequired: other.quantityRequired,
      quantityFulfilled: other.quantityFulfilled,
      unit: other.unit,
      fulfillmentPct: pct(other.quantityFulfilled, other.quantityRequired),
      locationCity: other.locationCity,
      distanceKm: Math.round(haversineKm(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng, other.lat, other.lng) * 10) / 10,
      deadline: other.deadline,
      raisedInPaise: other.raisedInPaise,
      ngo: { id: otherNgo.id, name: otherNgo.name, city: otherNgo.city, isVerified: otherNgo.isVerified, badge: otherNgo.badge },
    }));

  return Response.json({
    need: {
      ...need,
      distanceKm: Math.round(haversineKm(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng, need.lat, need.lng) * 10) / 10,
      fulfillmentPct: pct(need.quantityFulfilled, need.quantityRequired),
    },
    ngo,
    donations: needDonations.map((d) => ({
      id: d.id,
      donorName: d.donorName,
      amountInPaise: d.amountInPaise,
      units: d.units,
      status: d.status,
      is80gIssued: d.is80gIssued,
      receiptNumber: d.receiptNumber,
      createdAt: d.createdAt,
    })),
    utilizationReport: need.proofInvoicesUrl.length
      ? {
          invoices: need.proofInvoicesUrl,
          photos: need.proofPhotosUrl,
          delivered: need.quantityFulfilled,
          of: need.quantityRequired,
          unit: need.unit,
        }
      : null,
    related,
  });
}
