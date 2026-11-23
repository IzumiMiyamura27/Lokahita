import { db } from "@/db";
import { donations, needs, ngos, users, volunteerMatches } from "@/db/schema";
import { eq, inArray, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const [
    [{ ngoCount }],
    [{ openNeeds }],
    [{ closedNeeds }],
    [{ raisedBucks }],
    [{ donors }],
    [{ hours }],
  ] = await Promise.all([
    db.select({ ngoCount: sql<number>`count(*)::int` }).from(ngos).where(eq(ngos.isVerified, true)),
    db
      .select({ openNeeds: sql<number>`count(*)::int` })
      .from(needs)
      .where(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"])),
    db.select({ closedNeeds: sql<number>`count(*)::int` }).from(needs).where(eq(needs.status, "CLOSED_VERIFIED")),
    db
      .select({ raisedBucks: sql<number>`coalesce(sum(${donations.amountInPaise}), 0)::int` })
      .from(donations)
      .where(eq(donations.status, "SUCCESS")),
    db.select({ donors: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "DONOR")),
    db
      .select({ hours: sql<number>`coalesce(sum(${volunteerMatches.loggedHours}), 0)::float` })
      .from(volunteerMatches),
  ]);

  return Response.json({
    verifiedNgos: ngoCount,
    openNeeds,
    closedNeeds,
    raisedInPaise: raisedBucks,
    donors,
    volunteerHours: Math.round(hours * 10) / 10,
  });
}
