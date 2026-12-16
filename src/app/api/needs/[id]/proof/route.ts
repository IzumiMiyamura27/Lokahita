import { db } from "@/db";
import { auditLogs, needs, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { assertNeedTransition, WorkflowError } from "@/lib/workflow";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * MODULE 3.2 — POST /api/needs/{id}/proof
 * Utilization evidence (invoices + geotagged photos): PROOF_PENDING → CLOSED_VERIFIED.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as {
    invoices?: string[];
    photos?: string[];
    geotag?: { lat: number; lng: number } | null;
  } | null;

  const invoices = (body?.invoices ?? []).filter((u) => typeof u === "string" && u.length > 0);
  const photos = (body?.photos ?? []).filter((u) => typeof u === "string" && u.length > 0);

  if (invoices.length === 0 || photos.length === 0) {
    return Response.json({ error: "At least one invoice URL and one photo URL are required" }, { status: 422 });
  }
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account to submit proof", authRequired: true }, { status: 401 });
  }
  for (const u of [...invoices, ...photos]) {
    if (!u.startsWith(`/api/documents/${sessionUser.id}/`)) {
      return Response.json({ error: `Invalid evidence URL: ${u.slice(0, 60)}` }, { status: 422 });
    }
  }
  const geotag = body?.geotag;
  if (!geotag || !Number.isFinite(geotag.lat) || !Number.isFinite(geotag.lng) || Math.abs(geotag.lat) > 90 || Math.abs(geotag.lng) > 180) {
    return Response.json({ error: "A valid current location is required with proof" }, { status: 422 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx.select({ need: needs, ngo: ngos }).from(needs)
        .innerJoin(ngos, eq(needs.ngoId, ngos.id)).where(eq(needs.id, id)).limit(1);
      const row = rows[0];
      const need = row?.need;
      if (!need) throw new WorkflowError("Need not found", 404);
      if (row.ngo.userId !== sessionUser.id) throw new WorkflowError("Only the owning NGO can submit proof", 403);

      // allow FULFILLED → PROOF_PENDING → CLOSED_VERIFIED in one submission when
      // the need reached 100% but the timer transition has not been recorded yet
      if (need.status === "FULFILLED") {
        assertNeedTransition("FULFILLED", "PROOF_PENDING");
      } else if (need.status !== "PROOF_PENDING") {
        throw new WorkflowError(
          `Proof can only be submitted from PROOF_PENDING (current: ${need.status})`,
        );
      }
      assertNeedTransition("PROOF_PENDING", "CLOSED_VERIFIED");

      const [updated] = await tx
        .update(needs)
        .set({
          status: "CLOSED_VERIFIED",
          proofInvoicesUrl: invoices,
          proofPhotosUrl: photos,
        })
        .where(eq(needs.id, id))
        .returning();

      await tx.insert(auditLogs).values({
        actorId: need.ngoId,
        action: "NEED_CLOSED_VERIFIED_PROOF_SUBMITTED",
        entityType: "needs",
        entityId: id,
        meta: {
          invoices: invoices.length,
          photos: photos.length,
          geotag,
          utilization_report: {
            delivered: need.quantityFulfilled,
            of: need.quantityRequired,
            unit: need.unit,
          },
        },
      });

      return updated;
    });

    return Response.json({
      need: result,
      utilizationReport: {
        ngo: sessionUser.name,
        delivered: result.quantityFulfilled,
        of: result.quantityRequired,
        unit: result.unit,
        invoices: invoices.length,
        photos: photos.length,
        status: "CLOSED_VERIFIED",
      },
    });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
