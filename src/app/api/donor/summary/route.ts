import { db } from "@/db";
import { donations, needs, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/donor/summary — the signed-in contributor's giving ledger + FY tax receipts. */
export async function GET() {
  const donor = await getSessionUser();
  if (!donor) {
    return Response.json({ error: "Please sign in to view your giving ledger", authRequired: true }, { status: 401 });
  }

  const rows = await db
    .select({ donation: donations, need: needs, ngo: ngos })
    .from(donations)
    .innerJoin(needs, eq(donations.needId, needs.id))
    .innerJoin(ngos, eq(donations.ngoId, ngos.id))
    .where(eq(donations.donorId, donor.id))
    .orderBy(desc(donations.createdAt));

  const successful = rows.filter((r) => r.donation.status === "SUCCESS");
  const totalGivenInPaise = successful.reduce((s, r) => s + r.donation.amountInPaise, 0);
  const eligible80gInPaise = successful
    .filter((r) => r.donation.is80gIssued)
    .reduce((s, r) => s + r.donation.amountInPaise, 0);
  const needsHelped = new Set(successful.map((r) => r.need.id)).size;
  const year = new Date().getFullYear();

  return Response.json({
    donor: { id: donor.id, name: donor.name, city: donor.city },
    totals: {
      totalGivenInPaise,
      eligible80gInPaise,
      needsHelped,
      receiptCount: successful.filter((r) => r.donation.is80gIssued).length,
      financialYear: `${year}-${String(year + 1).slice(2)}`,
    },
    ledger: rows.map(({ donation, need, ngo }) => ({
      id: donation.id,
      date: donation.confirmedAt ?? donation.createdAt,
      amountInPaise: donation.amountInPaise,
      units: donation.units,
      status: donation.status,
      donorPan: donation.donorPan,
      receiptNumber: donation.receiptNumber,
      is80gIssued: donation.is80gIssued,
      receiptUrl: donation.is80gIssued ? `/api/donation/${donation.id}/receipt` : null,
      need: { id: need.id, title: need.title, category: need.category, status: need.status, unit: need.unit },
      ngo: { name: ngo.name, isVerified: ngo.isVerified },
    })),
  });
}
