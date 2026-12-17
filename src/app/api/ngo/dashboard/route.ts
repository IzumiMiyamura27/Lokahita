import { db } from "@/db";
import { donations, needs, ngoVerifications, ngos, users, volunteerMatches } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { latestVerificationForNgo, primaryNgo } from "@/lib/demo";
import { pct } from "@/lib/format";
import { CITIES } from "@/lib/constants";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/ngo/dashboard — everything the NGO portal renders, in one call. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account to open the portal", authRequired: true }, { status: 401 });
  }
  const requestedNgoId = url.searchParams.get("ngoId");
  const ngo = await primaryNgo(requestedNgoId, sessionUser);
  if (!ngo) {
    return Response.json(
      { error: requestedNgoId ? "Forbidden: you can only view your own NGO dashboard" : "NGO not found" },
      { status: requestedNgoId ? 403 : 404 },
    );
  }

  const [verification, ngoNeeds, ngoDonations, ngoVolunteers] = await Promise.all([
    latestVerificationForNgo(ngo.id),
    db.select().from(needs).where(eq(needs.ngoId, ngo.id)).orderBy(desc(needs.createdAt)),
    db
      .select({ donation: donations, needTitle: needs.title })
      .from(donations)
      .innerJoin(needs, eq(donations.needId, needs.id))
      .where(eq(donations.ngoId, ngo.id))
      .orderBy(desc(donations.createdAt))
      .limit(25),
    db
      .select({ match: volunteerMatches, volunteer: users, needTitle: needs.title })
      .from(volunteerMatches)
      .innerJoin(users, eq(volunteerMatches.volunteerId, users.id))
      .innerJoin(needs, eq(volunteerMatches.needId, needs.id))
      .where(eq(needs.ngoId, ngo.id))
      .orderBy(desc(volunteerMatches.createdAt))
      .limit(25),
  ]);

  const raised = ngoDonations
    .filter((d) => d.donation.status === "SUCCESS")
    .reduce((sum, d) => sum + d.donation.amountInPaise, 0);
  const hours = ngoVolunteers.reduce((sum, v) => sum + (v.match.loggedHours ?? 0), 0);
  const delivered = ngoNeeds.reduce((sum, n) => sum + n.quantityFulfilled, 0);

  return Response.json({
    ngo: {
      id: ngo.id,
      name: ngo.name,
      registeredName: ngo.registeredName,
      city: ngo.city,
      isVerified: ngo.isVerified,
      badge: ngo.badge,
      mission: ngo.mission,
      description: ngo.description,
      coverImageUrl: ngo.coverImageUrl,
    },
    verification: verification
      ? {
          id: verification.id,
          status: verification.status,
          rejectionReason: verification.rejectionReason,
          aiFuzzyMatchScore: verification.aiFuzzyMatchScore,
          panNumber: verification.panNumber,
          darpanId: verification.darpanId,
          createdAt: verification.createdAt,
          reviewedAt: verification.reviewedAt,
        }
      : null,
    stats: {
      openNeeds: ngoNeeds.filter((n) => ["OPEN", "PARTIALLY_FULFILLED"].includes(n.status)).length,
      awaitingProof: ngoNeeds.filter((n) => n.status === "PROOF_PENDING").length,
      closedNeeds: ngoNeeds.filter((n) => n.status === "CLOSED_VERIFIED").length,
      raisedInPaise: raised,
      deliveredUnits: delivered,
      volunteerHours: Math.round(hours * 10) / 10,
    },
    needs: ngoNeeds.map((n) => {
      const daysLeft = n.deadline ? Math.ceil((new Date(n.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : 14;
      const unfulfilled = Math.max(0, n.quantityRequired - n.quantityFulfilled);
      const isAtRisk = ["OPEN", "PARTIALLY_FULFILLED"].includes(n.status) && (daysLeft <= 4 || (unfulfilled > 100 && daysLeft <= 7));
      return {
        id: n.id,
        title: n.title,
        category: n.category,
        urgency: n.urgency,
        status: n.status,
        quantityRequired: n.quantityRequired,
        quantityFulfilled: n.quantityFulfilled,
        unit: n.unit,
        fulfillmentPct: pct(n.quantityFulfilled, n.quantityRequired),
        locationCity: n.locationCity,
        deadline: n.deadline,
        proofDueAt: n.proofDueAt,
        proofInvoicesUrl: n.proofInvoicesUrl,
        proofPhotosUrl: n.proofPhotosUrl,
        raisedInPaise: n.raisedInPaise,
        createdAt: n.createdAt,
        isAtRisk,
      };
    }),
    donations: ngoDonations.map(({ donation, needTitle }) => ({
      id: donation.id,
      needTitle,
      amountInPaise: donation.amountInPaise,
      units: donation.units,
      status: donation.status,
      donorName: donation.donorName,
      receiptNumber: donation.receiptNumber,
      is80gIssued: donation.is80gIssued,
      createdAt: donation.createdAt,
    })),
    volunteers: ngoVolunteers.map(({ match, volunteer, needTitle }) => ({
      id: match.id,
      volunteerName: volunteer.name,
      city: volunteer.city,
      needTitle,
      status: match.status,
      matchScore: match.matchScore,
      loggedHours: match.loggedHours,
      rating: match.ngoFeedbackRating,
      createdAt: match.createdAt,
    })),
  });
}

/** Silences unused-import TS error for schema used only as type source. */
export type { ngoVerifications };

/** PATCH /api/ngo/dashboard — update NGO details (name, mission, description, city). */
export async function PATCH(req: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account to update organisation details", authRequired: true }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    mission?: string;
    description?: string;
    city?: string;
  } | null;

  if (!body) {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const ngo = await primaryNgo(null, sessionUser);
  if (!ngo) {
    return Response.json({ error: "NGO not found" }, { status: 404 });
  }

  const rawCity = (body.city ?? "").trim();
  const matchedCity = CITIES.find(
    (c) =>
      c.name.toLowerCase() === rawCity.toLowerCase() ||
      rawCity.toLowerCase().includes(c.name.toLowerCase()),
  );

  const updates: Record<string, unknown> = {};
  if (body.name?.trim()) updates.name = body.name.trim();
  if (body.mission !== undefined) updates.mission = body.mission;
  if (body.description !== undefined) updates.description = body.description;
  if (rawCity) {
    updates.city = rawCity || matchedCity?.name || ngo.city;
    updates.lat = matchedCity?.lat ?? ngo.lat;
    updates.lng = matchedCity?.lng ?? ngo.lng;
  }

  if (Object.keys(updates).length === 0) {
    return Response.json({ error: "No valid fields to update" }, { status: 400 });
  }

  await db.update(ngos).set(updates).where(eq(ngos.id, ngo.id));

  return Response.json({ success: true });
}
