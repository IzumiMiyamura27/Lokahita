import { prescreenNgoDocuments } from "@/lib/ai";

export const dynamic = "force-dynamic";

/**
 * WORKFLOW STEP 2A — POST /ai/verify-document
 * Regex format gates + fuzzy bank-name match + OCR parameter extraction.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

  const registeredName = String(body.registeredName ?? "").trim();
  const bankAccountHolderName = String(body.bankAccountHolderName ?? "").trim();
  const panNumber = String(body.panNumber ?? "").trim();
  const darpanId = String(body.darpanId ?? "").trim();

  if (!registeredName || !panNumber || !darpanId) {
    return Response.json(
      { error: "registeredName, panNumber and darpanId are required" },
      { status: 422 },
    );
  }

  const result = prescreenNgoDocuments({
    registeredName,
    bankAccountHolderName,
    panNumber,
    darpanId,
    bankIfsc: body.bankIfsc ? String(body.bankIfsc) : undefined,
    doc80gUrl: (body.doc80gUrl as string | null) ?? null,
    docPanUrl: (body.docPanUrl as string | null) ?? null,
    docRegCertUrl: (body.docRegCertUrl as string | null) ?? null,
  });

  return Response.json(result);
}
