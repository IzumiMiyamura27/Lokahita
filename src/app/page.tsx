import type { Metadata } from "next";
import { db } from "@/db";
import { donations, needs, ngos, users, volunteerMatches } from "@/db/schema";
import HomePage from "@/components/HomePage";
import NgoHomeDashboard from "@/components/NgoHomeDashboard";
import { getSessionUser } from "@/lib/auth";
import type { NeedDTO } from "@/components/NeedCard";
import { pct } from "@/lib/format";
import { desc, eq, inArray, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Verified Giving With Proof",
  description: "Find reviewed NGO needs, donate or volunteer, keep payment receipts and follow contributions through documented closure.",
  alternates: { canonical: "/" },
};

export default async function Page() {
  const sessionUser = await getSessionUser();
  if (sessionUser?.role === "NGO") return <NgoHomeDashboard />;

  let stats = {
    verifiedNgos: 0,
    openNeeds: 0,
    closedNeeds: 0,
    raisedInPaise: 0,
    donors: 0,
    volunteerHours: 0,
  };
  let featured: NeedDTO[] = [];

  try {
    const [s, featuredRows] = await Promise.all([
      Promise.all([
        db.select({ c: sql<number>`count(*)::int` }).from(ngos).where(eq(ngos.isVerified, true)),
        db.select({ c: sql<number>`count(*)::int` }).from(needs).where(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"])),
        db.select({ c: sql<number>`count(*)::int` }).from(needs).where(eq(needs.status, "CLOSED_VERIFIED")),
        db.select({ c: sql<number>`coalesce(sum(${donations.amountInPaise}),0)::int` }).from(donations).where(eq(donations.status, "SUCCESS")),
        db.select({ c: sql<number>`count(*)::int` }).from(users).where(eq(users.role, "DONOR")),
        db.select({ c: sql<number>`coalesce(sum(${volunteerMatches.loggedHours}),0)::float` }).from(volunteerMatches),
      ]),
      db
        .select({ need: needs, ngo: ngos })
        .from(needs)
        .innerJoin(ngos, eq(needs.ngoId, ngos.id))
        .where(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"]))
        .orderBy(desc(needs.createdAt))
        .limit(6),
    ]);

    stats = {
      verifiedNgos: s[0][0]?.c ?? 0,
      openNeeds: s[1][0]?.c ?? 0,
      closedNeeds: s[2][0]?.c ?? 0,
      raisedInPaise: s[3][0]?.c ?? 0,
      donors: s[4][0]?.c ?? 0,
      volunteerHours: Math.round((s[5][0]?.c ?? 0) * 10) / 10,
    };

    featured = featuredRows.map(({ need, ngo }) => ({
      id: need.id,
      title: need.title,
      category: need.category,
      urgency: need.urgency,
      status: need.status,
      quantityRequired: need.quantityRequired,
      quantityFulfilled: need.quantityFulfilled,
      unit: need.unit,
      fulfillmentPct: pct(need.quantityFulfilled, need.quantityRequired),
      locationCity: need.locationCity,
      deadline: need.deadline?.toISOString() ?? null,
      raisedInPaise: need.raisedInPaise,
      ngo: { id: ngo.id, name: ngo.name, city: ngo.city, isVerified: ngo.isVerified, badge: ngo.badge },
    }));
  } catch {
    // DB not migrated yet — landing renders with zero-state values
  }

  return <HomePage stats={stats} featuredNeeds={featured} />;
}
