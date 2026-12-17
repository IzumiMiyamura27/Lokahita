import { db } from "@/db";
import { ngos } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { primaryNgo } from "@/lib/demo";
import { deleteFile, saveFile } from "@/lib/storage";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);
const FILE_URL_PREFIX = "/api/files/";

async function ownedNgo() {
  const user = await getSessionUser();
  if (!user || user.role !== "NGO") return null;
  return primaryNgo(null, user);
}

async function removeStoredCover(url: string | null) {
  if (url?.startsWith(FILE_URL_PREFIX)) {
    await deleteFile(url.slice(FILE_URL_PREFIX.length)).catch(() => false);
  }
}

const unauthorized = () =>
  Response.json({ error: "Sign in with an NGO account to change the cover photo", authRequired: true }, { status: 401 });

/** POST /api/ngo/cover — upload the background photo shown on the NGO portal header. */
export async function POST(req: Request) {
  const ngo = await ownedNgo();
  if (!ngo) return unauthorized();

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return Response.json({ error: "Choose an image to upload" }, { status: 422 });
  }
  if (!IMAGE_TYPES.has(file.type)) {
    return Response.json({ error: "Cover photo must be a PNG, JPEG or WebP image" }, { status: 422 });
  }

  try {
    const stored = await saveFile(Buffer.from(await file.arrayBuffer()), file.name, "general");
    if (!IMAGE_TYPES.has(stored.mimeType)) {
      await deleteFile(stored.storageKey);
      return Response.json({ error: "Cover photo must be a PNG, JPEG or WebP image" }, { status: 422 });
    }
    await db.update(ngos).set({ coverImageUrl: stored.publicUrl }).where(eq(ngos.id, ngo.id));
    await removeStoredCover(ngo.coverImageUrl);
    return Response.json({ coverImageUrl: stored.publicUrl }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the cover photo";
    return Response.json({ error: message }, { status: 422 });
  }
}

/** DELETE /api/ngo/cover — revert to the default portal background. */
export async function DELETE() {
  const ngo = await ownedNgo();
  if (!ngo) return unauthorized();
  await db.update(ngos).set({ coverImageUrl: null }).where(eq(ngos.id, ngo.id));
  await removeStoredCover(ngo.coverImageUrl);
  return Response.json({ coverImageUrl: null });
}
