import { db } from "@/db";
import { auditLogs, ngoVerifications, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { DARPAN_REGEX, PAN_REGEX } from "@/lib/ai";
import { and, eq, gte } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * POST /api/admin/verifications/bulk-approve
 * Approves all high-confidence (Green lane: fuzzy >= 85, valid PAN & Darpan) pending NGO verifications.
 */
export async function POST() {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Operations access required", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role !== "ADMIN") {
    return Response.json({ error: "Operations access required" }, { status: 403 });
  }

  const candidates = await db
    .select()
    .from(ngoVerifications)
    .where(and(eq(ngoVerifications.status, "PENDING_VERIFICATION"), gte(ngoVerifications.aiFuzzyMatchScore, 85)));

  const green = candidates.filter(
    (v) =>
      v.panNumber &&
      PAN_REGEX.test(v.panNumber.toUpperCase()) &&
      v.darpanId &&
      DARPAN_REGEX.test(v.darpanId.toUpperCase()),
  );

  let approvedCount = 0;
  await db.transaction(async (tx) => {
    for (const v of green) {
      await tx
        .update(ngoVerifications)
        .set({ status: "VERIFIED", rejectionReason: null, reviewedAt: new Date() })
        .where(eq(ngoVerifications.id, v.id));

      await tx
        .update(ngos)
        .set({ isVerified: true, badge: "VERIFIED" })
        .where(eq(ngos.id, v.ngoId));

      await tx.insert(auditLogs).values({
        actorId: sessionUser.id,
        action: "NGO_VERIFIED_BULK_APPROVED",
        entityType: "ngo_verifications",
        entityId: v.id,
        meta: { fuzzyScore: v.aiFuzzyMatchScore, darpanId: v.darpanId },
      });
      approvedCount++;
    }
  });

  return Response.json({ approvedCount });
}
