import { NextRequest } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { saveFile, type FileCategory } from "@/lib/storage";

export const dynamic = "force-dynamic";

/**
 * POST /api/upload
 * Secure multipart file upload endpoint for compliance documents & proof photos.
 */
export async function POST(req: NextRequest) {
  const user = await getSessionUser();
  if (!user) {
    return Response.json(
      { error: "Authentication required to upload documents.", authRequired: true },
      { status: 401 },
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const categoryRaw = formData.get("category");

    if (!file || !(file instanceof File)) {
      return Response.json({ error: "No file was provided in the upload request." }, { status: 400 });
    }

    const category: FileCategory =
      categoryRaw === "verification" || categoryRaw === "proof" ? categoryRaw : "general";

    // Convert file to Node Buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const stored = await saveFile(buffer, file.name, category);

    return Response.json({
      ok: true,
      url: stored.publicUrl,
      storageKey: stored.storageKey,
      filename: stored.originalName,
      mimeType: stored.mimeType,
      size: stored.size,
      uploadedAt: stored.uploadedAt,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to upload file.";
    return Response.json({ error: message }, { status: 422 });
  }
}
