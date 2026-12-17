import { db } from "@/db";
import { auditLogs, ngoVerifications, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { VERIFICATION_TRANSITIONS, WorkflowError } from "@/lib/workflow";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

type Action = "APPROVE" | "REJECT" | "REQUEST_RESUBMISSION";

/**
 * MODULE 3.1 — POST /api/admin/verifications/{id}/review
 * APPROVE → VERIFIED + badge + audit · REJECT → REJECTED + reason + alert.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Operations access required", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role !== "ADMIN") {
    return Response.json({ error: "Operations access required" }, { status: 403 });
  }
  const admin = sessionUser;

  const { id } = await ctx.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return Response.json({ error: "Invalid verification ID format" }, { status: 400 });
  }

  const body = (await req.json().catch(() => null)) as { action?: Action; reason?: string } | null;
  const action = body?.action;

  if (!action || !["APPROVE", "REJECT", "REQUEST_RESUBMISSION"].includes(action)) {
    return Response.json({ error: "action must be APPROVE, REJECT or REQUEST_RESUBMISSION" }, { status: 422 });
  }
  if (action !== "APPROVE" && !body?.reason?.trim()) {
    return Response.json({ error: "A reason is required for rejection / resubmission" }, { status: 422 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(ngoVerifications)
        .where(eq(ngoVerifications.id, id))
        .limit(1);
      const verification = rows[0];
      if (!verification) throw new WorkflowError("Verification not found", 404);

      const target =
        action === "APPROVE" ? "VERIFIED" : action === "REJECT" ? "REJECTED" : "RESUBMISSION_REQUIRED";

      const allowed = VERIFICATION_TRANSITIONS[verification.status] ?? [];
      if (!allowed.includes(target)) {
        throw new WorkflowError(`Illegal verification transition: ${verification.status} → ${target}`);
      }

      const [updated] = await tx
        .update(ngoVerifications)
        .set({
          status: target as (typeof ngoVerifications.$inferSelect)["status"],
          rejectionReason: action === "APPROVE" ? null : (body?.reason ?? null),
          reviewedAt: new Date(),
        })
        .where(eq(ngoVerifications.id, id))
        .returning();

      if (action === "APPROVE") {
        await tx
          .update(ngos)
          .set({ isVerified: true, badge: "VERIFIED" })
          .where(eq(ngos.id, verification.ngoId));
      } else if (action === "REJECT") {
        await tx.update(ngos).set({ isVerified: false, badge: "NONE" }).where(eq(ngos.id, verification.ngoId));
      }

      await tx.insert(auditLogs).values({
        actorId: admin.id,
        action: action === "APPROVE" ? "NGO_VERIFIED_BADGE_ISSUED" : `NGO_${target}`,
        entityType: "ngo_verifications",
        entityId: id,
        meta: {
          reason: body?.reason ?? null,
        },
      });

      return updated;
    });

    return Response.json({ verification: result });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
