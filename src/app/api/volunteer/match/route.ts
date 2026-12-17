import { db } from "@/db";
import { auditLogs, needs, volunteerMatches } from "@/db/schema";
import { DEFAULT_LOCATION } from "@/lib/constants";
import { getSessionUser } from "@/lib/auth";
import { computeSkillMatch, haversineKm } from "@/lib/matching";
import { afterDonationNeedStatus, proofDeadline, WorkflowError } from "@/lib/workflow";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * MODULE 1.4 — POST /api/volunteer/match
 * SUGGESTED → ACCEPTED (+ optional logged hours → COMPLETED).
 * The match score blends skill overlap and proximity.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    needId?: string;
    hours?: number;
  } | null;

  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Please sign in to volunteer", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role === "NGO") {
    return Response.json({ error: "NGO accounts cannot volunteer or pledge to other NGOs." }, { status: 403 });
  }

  if (!body?.needId) return Response.json({ error: "needId is required" }, { status: 422 });

  try {
    const volunteer = sessionUser;

    const rows = await db.select().from(needs).where(eq(needs.id, body.needId)).limit(1);
    const need = rows[0];
    if (!need) throw new WorkflowError("Need not found", 404);
    if (!["OPEN", "PARTIALLY_FULFILLED"].includes(need.status)) {
      throw new WorkflowError("This need is no longer accepting volunteers");
    }

    const distanceKm = haversineKm(
      volunteer.lat ?? DEFAULT_LOCATION.lat,
      volunteer.lng ?? DEFAULT_LOCATION.lng,
      need.lat,
      need.lng,
    );
    const skillScore = computeSkillMatch(need.requiredSkills ?? [], volunteer.skills ?? []);
    const proximityScore = 1 / (1 + distanceKm);
    const matchScore = Math.round((0.6 * skillScore + 0.4 * proximityScore) * 1000) / 10;

    const hours = Math.min(40, Math.max(0, body.hours ?? 0));
    const status = hours > 0 ? "COMPLETED" : "ACCEPTED";

    const [match] = await db
      .insert(volunteerMatches)
      .values({
        volunteerId: volunteer.id,
        needId: need.id,
        status: status as (typeof volunteerMatches.$inferSelect)["status"],
        matchScore,
        loggedHours: hours,
      })
      .returning();

    // Volunteering hours fulfil VOLUNTEER_TIME needs (unit = volunteer-hour)
    let needStatus = need.status;
    if (hours > 0 && need.category === "VOLUNTEER_TIME") {
      const newFulfilled = Math.min(need.quantityRequired, need.quantityFulfilled + Math.round(hours));
      let next = afterDonationNeedStatus(need.quantityRequired, newFulfilled);
      let proofDueAt = need.proofDueAt;
      if (next === "FULFILLED") {
        next = "PROOF_PENDING";
        proofDueAt = proofDeadline();
      }
      const [updated] = await db
        .update(needs)
        .set({
          quantityFulfilled: newFulfilled,
          ...(next ? { status: next as typeof need.status, proofDueAt } : {}),
        })
        .where(eq(needs.id, need.id))
        .returning();
      needStatus = updated.status;
    }

    await db.insert(auditLogs).values({
      actorId: volunteer.id,
      action: `VOLUNTEER_MATCH_${status}`,
      entityType: "volunteer_matches",
      entityId: match.id,
      meta: { matchScore, distanceKm: Math.round(distanceKm * 10) / 10, skillScore, hours },
    });

    return Response.json({ match: { ...match, status }, needStatus }, { status: 201 });
  } catch (err) {
    if (err instanceof WorkflowError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    throw err;
  }
}
