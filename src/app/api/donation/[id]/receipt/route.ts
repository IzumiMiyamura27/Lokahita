import { db } from "@/db";
import { donations, needs, ngoVerifications, ngos } from "@/db/schema";
import { latestVerificationForNgo } from "@/lib/demo";
import { generate80gReceipt } from "@/lib/pdf";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/donation/{id}/receipt — download the generated 80G PDF. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;

  const rows = await db
    .select({ donation: donations, need: needs, ngo: ngos })
    .from(donations)
    .innerJoin(needs, eq(donations.needId, needs.id))
    .innerJoin(ngos, eq(donations.ngoId, ngos.id))
    .where(eq(donations.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) return Response.json({ error: "Donation not found" }, { status: 404 });
  if (row.donation.status !== "SUCCESS") {
    return Response.json({ error: "Receipt is only available for successful donations" }, { status: 409 });
  }
  if (!row.donation.is80gIssued || !row.donation.receiptNumber) {
    return Response.json({ error: "No 80G receipt was issued for this donation" }, { status: 404 });
  }

  const verification = await latestVerificationForNgo(row.ngo.id);

  const pdf = await generate80gReceipt({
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
      "Content-Disposition": `inline; filename="80G_Receipt_${safeNumber}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
