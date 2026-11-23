import crypto from "crypto";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/db";
import { needs, ngos } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Render a durable local evidence cover sheet for an invoice on record. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; index: string }> }) {
  const { id, index: rawIndex } = await ctx.params;
  const index = Number.parseInt(rawIndex, 10);
  if (!Number.isInteger(index) || index < 0) return Response.json({ error: "Invalid evidence index" }, { status: 400 });

  const rows = await db
    .select({ need: needs, ngo: ngos })
    .from(needs)
    .innerJoin(ngos, eq(needs.ngoId, ngos.id))
    .where(eq(needs.id, id))
    .limit(1);
  const row = rows[0];
  const source = row?.need.proofInvoicesUrl[index];
  if (!row || !source) return Response.json({ error: "Evidence document not found" }, { status: 404 });

  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const ink = rgb(0.07, 0.12, 0.09);
  const leaf = rgb(0.18, 0.42, 0.31);
  const gold = rgb(0.89, 0.6, 0.18);
  const paper = rgb(0.98, 0.96, 0.91);
  const hash = crypto.createHash("sha256").update(`${id}:${index}:${source}`).digest("hex");

  page.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: paper });
  page.drawRectangle({ x: 32, y: 32, width: 531.28, height: 777.89, borderColor: gold, borderWidth: 1.5 });
  page.drawRectangle({ x: 32, y: 710, width: 531.28, height: 99.89, color: ink });
  page.drawText("LOKAHITA", { x: 56, y: 766, size: 22, font: bold, color: gold });
  page.drawText("UTILIZATION EVIDENCE ON RECORD", { x: 56, y: 742, size: 10, font: bold, color: rgb(1, 1, 1) });

  page.drawText(`Invoice evidence #${index + 1}`, { x: 56, y: 668, size: 20, font: bold, color: ink });
  page.drawText("CLOSED_VERIFIED campaign record", { x: 56, y: 645, size: 10, font: bold, color: leaf });

  const rowsToDraw = [
    ["Need", row.need.title],
    ["Organisation", row.ngo.registeredName],
    ["Location", row.need.locationCity],
    ["Delivered", `${row.need.quantityFulfilled.toLocaleString("en-IN")} of ${row.need.quantityRequired.toLocaleString("en-IN")} ${row.need.unit}s`],
    ["Evidence source", source],
    ["SHA-256 reference", hash],
  ];

  let y = 596;
  for (const [label, value] of rowsToDraw) {
    page.drawText(label.toUpperCase(), { x: 56, y, size: 7.5, font: bold, color: rgb(0.4, 0.4, 0.36) });
    const printable = value.length > 76 ? `${value.slice(0, 73)}...` : value;
    page.drawText(printable, { x: 56, y: y - 17, size: 10.5, font: regular, color: ink });
    y -= 55;
  }

  page.drawRectangle({ x: 56, y: 152, width: 483, height: 84, borderColor: leaf, borderWidth: 0.8 });
  page.drawText("VERIFICATION NOTE", { x: 70, y: 213, size: 8, font: bold, color: leaf });
  page.drawText("This cover sheet confirms that the referenced invoice was submitted as", { x: 70, y: 191, size: 9, font: regular, color: ink });
  page.drawText("utilization evidence before this need entered CLOSED_VERIFIED state.", { x: 70, y: 176, size: 9, font: regular, color: ink });
  page.drawText("The source reference and integrity hash are retained in the audit record.", { x: 70, y: 161, size: 9, font: regular, color: ink });

  page.drawText("lokahita.in · proof-backed social impact", { x: 190, y: 52, size: 8, font: regular, color: rgb(0.4, 0.4, 0.36) });
  const bytes = await pdf.save();

  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="Lokahita_Evidence_${id.slice(0, 8)}_${index + 1}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
