import { db } from "@/db";
import { ngoVerifications, ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { generateSampleDocument } from "@/lib/pdf";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * GET /api/docs/sample?type=80g|pan|reg|cheque&v=<verificationId>
 * Renders the compliance document bundle the admin reviews, with an OCR
 * annotation strip reflecting what the AI pass extracted.
 */
export async function GET(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "ADMIN") return Response.json({ error: "Operations access required" }, { status: 403 });
  const url = new URL(req.url);
  const typeParam = url.searchParams.get("type") ?? "80g";
  const type = (["80g", "pan", "reg", "cheque"].includes(typeParam) ? typeParam : "80g") as
    | "80g"
    | "pan"
    | "reg"
    | "cheque";
  const verificationId = url.searchParams.get("v");

  let orgName = "Sample Welfare Trust";
  let pan: string | undefined;
  let darpan: string | undefined;
  let accountHolder: string | undefined;
  let accountNumber: string | undefined;
  let ifsc: string | undefined;

  if (verificationId) {
    const rows = await db
      .select({ verification: ngoVerifications, ngo: ngos })
      .from(ngoVerifications)
      .innerJoin(ngos, eq(ngoVerifications.ngoId, ngos.id))
      .where(eq(ngoVerifications.id, verificationId))
      .limit(1);
    if (rows[0]) {
      orgName = rows[0].ngo.registeredName;
      pan = rows[0].verification.panNumber ?? undefined;
      darpan = rows[0].verification.darpanId ?? undefined;
      accountHolder = rows[0].verification.bankAccountHolderName ?? undefined;
      accountNumber = rows[0].verification.bankAccountNumber ?? undefined;
      ifsc = rows[0].verification.bankIfsc ?? undefined;
    }
  }

  const pdf = await generateSampleDocument({ type, orgName, pan, darpan, accountHolder, accountNumber, ifsc });

  return new Response(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${type}-${orgName.slice(0, 12).replace(/\W+/g, "_")}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
