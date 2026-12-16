import { db } from "@/db";
import { donations, needs, ngoVerifications, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { latestVerificationForNgo } from "@/lib/demo";
import { generateDonationReceipt } from "@/lib/pdf";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/donation/{id}/receipt — download a payment acknowledgement. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const sessionUser = await getSessionUser();
  if (!sessionUser || sessionUser.role !== "DONOR") {
    return Response.json({ error: "Sign in with the donor account to view this receipt", authRequired: true }, { status: 401 });
  }

  const rows = await db
    .select({ donation: donations, need: needs, ngo: ngos })
    .from(donations)
    .innerJoin(needs, eq(donations.needId, needs.id))
    .innerJoin(ngos, eq(donations.ngoId, ngos.id))
    .where(eq(donations.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) return Response.json({ error: "Donation not found" }, { status: 404 });
  if (row.donation.donorId !== sessionUser.id) return Response.json({ error: "This receipt belongs to another donor" }, { status: 403 });
  if (row.donation.status !== "SUCCESS") {
    return Response.json({ error: "Receipt is only available for successful donations" }, { status: 409 });
  }
  if (!row.donation.receiptNumber) {
    return Response.json({ error: "No receipt is available for this donation" }, { status: 404 });
  }

  const verification = await latestVerificationForNgo(row.ngo.id);

  const pdf = await generateDonationReceipt({
    receiptNumber: row.donation.receiptNumber,
    dateISO: new Date(row.donation.confirmedAt ?? row.donation.createdAt).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
    donorName: row.donation.donorName ?? "Donor",
    donorPan: row.donation.donorPan ?? "—",
    ngoName: row.ngo.name,
    ngoRegisteredName: row.ngo.registeredName,
    ngoPan: verification?.panNumber ?? "—",
    ngoDarpan: verification?.darpanId ?? "—",
    amountInPaise: row.donation.amountInPaise,
    needTitle: row.need.title,
  });

  const safeNumber = row.donation.receiptNumber.replace(/[^\w-]+/g, "_");
  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Donation_Receipt_${safeNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
