import { db } from "@/db";
import { getSessionUser } from "@/lib/auth";
import { saveEncryptedDocument, validateDocument } from "@/lib/document-storage";
import { ngos, needs } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const KINDS = ["80g", "pan", "reg", "darpan", "passbook", "invoice", "photo"] as const;

/** Store NGO compliance or utilization evidence as an encrypted local file. */
export async function POST(req: Request) {
  const user = await getSessionUser();
  if (!user || user.role !== "NGO") {
    return Response.json({ error: "Sign in with an NGO account to upload documents", authRequired: true }, { status: 401 });
  }

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  const kind = String(form?.get("kind") ?? "");
  if (!(file instanceof File) || !KINDS.includes(kind as (typeof KINDS)[number])) {
    return Response.json({ error: "A file and valid document kind are required" }, { status: 422 });
  }
  const invalid = validateDocument(file, kind);
  if (invalid) return Response.json({ error: invalid }, { status: 422 });

  const ownedNgos = await db.select({ id: ngos.id }).from(ngos).where(eq(ngos.userId, user.id)).limit(1);
  const ngo = ownedNgos[0];
  if (!ngo) return Response.json({ error: "No organisation profile is linked to this account" }, { status: 409 });

  if (kind === "invoice" || kind === "photo") {
    const needId = String(form?.get("needId") ?? "");
    const ownedNeed = await db.select({ id: needs.id, ownerId: ngos.userId }).from(needs)
      .innerJoin(ngos, eq(needs.ngoId, ngos.id))
      .where(eq(needs.id, needId)).limit(1);
    if (!ownedNeed[0]) return Response.json({ error: "Need not found" }, { status: 404 });
    if (ownedNeed[0].ownerId !== user.id) return Response.json({ error: "Only the owning NGO can upload this evidence" }, { status: 403 });
  }

  try {
    const id = await saveEncryptedDocument({ name: file.name, mimeType: file.type, bytes: Buffer.from(await file.arrayBuffer()) });
    return Response.json({
      url: `/api/documents/${user.id}/${id}`,
      name: file.name,
      size: file.size,
      encryptedAtRest: true,
    }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Document storage is unavailable";
    return Response.json({ error: message }, { status: 503 });
  }
}
