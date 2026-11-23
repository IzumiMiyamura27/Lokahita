import { db } from "@/db";
import { auditLogs, volunteerMatches } from "@/db/schema";
import { WorkflowError } from "@/lib/workflow";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * PATCH /api/volunteer/match/{id}
 * NGO-side feedback rating (1–5) on a COMPLETED match — completes the
 * Module 1.4 lifecycle.
 */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => null)) as { rating?: number } | null;
  const rating = Math.round(body?.rating ?? 0);

  if (rating < 1 || rating > 5) {
    return Response.json({ error: "rating must be between 1 and 5" }, { status: 422 });
  }

  try {
    const rows = await db.select().from(volunteerMatches).where(eq(volunteerMatches.id, id)).limit(1);
    const match = rows[0];
    if (!match) throw new WorkflowError("Volunteer match not found", 404);
    if (match.status !== "COMPLETED") {
      throw new WorkflowError("Only COMPLETED matches can be rated", 409);
    }

    const [updated] = await db
      .update(volunteerMatches)
      .set({ ngoFeedbackRating: rating })
      .where(eq(volunteerMatches.id, id))
      .returning();

    await db.insert(auditLogs).values({
      actorId: match.volunteerId,
      action: "VOLUNTEER_RATED_BY_NGO",
      entityType: "volunteer_matches",
      entityId: id,
      meta: { rating, loggedHours: match.loggedHours },
    });

    return Response.json({ match: updated });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
