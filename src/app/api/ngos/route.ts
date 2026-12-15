import { db } from "@/db";
import { ngos, ngoVerifications } from "@/db/schema";
import { buildPaginatedEnvelope, keysetCondition, parsePaginationParams } from "@/lib/pagination";
import { desc, eq, and, SQL } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/ngos — paginated directory with single-query verification join (eliminating N+1 queries). */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const { limit, cursor } = parsePaginationParams(url, 12, 50);
  const verifiedOnly = url.searchParams.get("verified") === "1";

  const conditions: SQL[] = [];
  if (verifiedOnly) conditions.push(eq(ngos.isVerified, true));

  const cursorSql = keysetCondition(ngos.createdAt, ngos.id, cursor);
  if (cursorSql) conditions.push(cursorSql);

  const rows = await db
    .select({
      id: ngos.id,
      name: ngos.name,
      registeredName: ngos.registeredName,
      city: ngos.city,
      isVerified: ngos.isVerified,
      badge: ngos.badge,
      createdAt: ngos.createdAt,
      verificationStatus: ngoVerifications.status,
    })
    .from(ngos)
    .leftJoin(ngoVerifications, eq(ngos.id, ngoVerifications.ngoId))
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(desc(ngos.createdAt), desc(ngos.id))
    .limit(limit + 1);

  // Group / de-duplicate in case of multiple verification historical rows
  const seen = new Set<string>();
  const uniqueNgos = [];
  for (const r of rows) {
    if (!seen.has(r.id)) {
      seen.add(r.id);
      uniqueNgos.push({
        id: r.id,
        name: r.name,
        registeredName: r.registeredName,
        city: r.city,
        isVerified: r.isVerified,
        badge: r.badge,
        createdAt: r.createdAt,
        verificationStatus: r.verificationStatus ?? "DRAFT",
      });
    }
  }

  const envelope = buildPaginatedEnvelope(uniqueNgos, limit);

  return Response.json({
    ngos: envelope.items,
    pagination: {
      nextCursor: envelope.nextCursor,
      hasMore: envelope.hasMore,
      limit: envelope.limit,
    },
  });
}
