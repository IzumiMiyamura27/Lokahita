import { db } from "@/db";
import { donations, needs, volunteerMatches } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { latestVerificationForNgo, primaryNgo } from "@/lib/demo";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/ngo/insights — data for the signed-in NGO's home dashboard. */
export async function GET() {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account", authRequired: true }, { status: 401 });
  }
  const ngo = await primaryNgo(null, sessionUser);
  if (!ngo) return Response.json({ error: "NGO not found", noNgo: true }, { status: 404 });

  const [verification, ngoNeeds, ngoDonations, ngoVolunteers] = await Promise.all([
    latestVerificationForNgo(ngo.id),
    db.select().from(needs).where(eq(needs.ngoId, ngo.id)).orderBy(desc(needs.createdAt)),
    db
      .select({
        id: donations.id,
        donorId: donations.donorId,
        donorName: donations.donorName,
        amountInPaise: donations.amountInPaise,
        units: donations.units,
        status: donations.status,
        paymentMethod: donations.paymentMethod,
        receiptNumber: donations.receiptNumber,
        is80gIssued: donations.is80gIssued,
        createdAt: donations.createdAt,
        needId: donations.needId,
        needTitle: needs.title,
      })
      .from(donations)
      .innerJoin(needs, eq(donations.needId, needs.id))
      .where(eq(donations.ngoId, ngo.id))
      .orderBy(desc(donations.createdAt))
      .limit(1000),
    db
      .select({ hours: volunteerMatches.loggedHours, status: volunteerMatches.status })
      .from(volunteerMatches)
      .innerJoin(needs, eq(volunteerMatches.needId, needs.id))
      .where(eq(needs.ngoId, ngo.id)),
  ]);

  return Response.json({
    ngo: { id: ngo.id, name: ngo.name, city: ngo.city, isVerified: ngo.isVerified, badge: ngo.badge, description: ngo.description },
    verification: verification
      ? {
          status: verification.status,
          rejectionReason: verification.rejectionReason,
          createdAt: verification.createdAt,
          reviewedAt: verification.reviewedAt,
        }
      : null,
    needs: ngoNeeds.map((n) => ({
      id: n.id,
      title: n.title,
      category: n.category,
      status: n.status,
      quantityRequired: n.quantityRequired,
      quantityFulfilled: n.quantityFulfilled,
      unit: n.unit,
      raisedInPaise: n.raisedInPaise,
    })),
    donations: ngoDonations,
    volunteers: {
      total: ngoVolunteers.length,
      active: ngoVolunteers.filter((v) => v.status === "ACCEPTED").length,
      hours: Math.round(ngoVolunteers.reduce((s, v) => s + (v.hours ?? 0), 0) * 10) / 10,
    },
  });
}
