import { getSessionUser } from "@/lib/auth";
import { loadEncryptedDocument } from "@/lib/document-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req: Request, ctx: { params: Promise<{ ownerId: string; documentId: string }> }) {
  const { ownerId, documentId } = await ctx.params;
  const user = await getSessionUser();
  if (!user || (user.role !== "ADMIN" && user.id !== ownerId)) {
    return Response.json({ error: "Document access denied" }, { status: 403 });
  }
  const doc = await loadEncryptedDocument(documentId);
  if (!doc) return Response.json({ error: "Document not found" }, { status: 404 });
  return new Response(new Uint8Array(doc.bytes), {
    headers: {
      "Content-Type": doc.mimeType,
      "Content-Disposition": `inline; filename="${doc.name.replace(/["\\]/g, "_")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
