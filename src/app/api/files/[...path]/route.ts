import { NextRequest } from "next/server";
import { getFile } from "@/lib/storage";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/files/:category/:filename
 * Securely streams files from persistent storage.
 * Enforces role-based access on sensitive compliance documents.
 */
export async function GET(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  const { path: pathSegments } = await context.params;

  if (!pathSegments || pathSegments.length === 0) {
    return new Response("Not found", { status: 404 });
  }

  const storageKey = pathSegments.join("/");
  const category = pathSegments[0];

  // Access Control Guard:
  // Compliance verification documents (PAN cards, cancelled cheques) expose sensitive identity details.
  // Only authenticated NGO owners or ADMIN accounts may view them.
  if (category === "verification") {
    const user = await getSessionUser();
    if (!user) {
      return new Response("Unauthorized: Sign in required to access compliance documents.", { status: 401 });
    }
    if (user.role !== "ADMIN" && user.role !== "NGO") {
      return new Response("Forbidden: You do not have permission to view this compliance file.", { status: 403 });
    }
  }

  const file = await getFile(storageKey);
  if (!file) {
    return new Response("File not found or access denied.", { status: 404 });
  }

  // Security headers & caching
  const headers = new Headers();
  headers.set("Content-Type", file.mimeType);
  headers.set("Content-Length", String(file.buffer.length));
  headers.set("X-Content-Type-Options", "nosniff");

  if (category === "verification") {
    headers.set("Cache-Control", "private, no-cache, no-store, must-revalidate");
  } else {
    // Proof of utilization photos & invoices are public accountability records
    headers.set("Cache-Control", "public, max-age=86400, s-maxage=86400");
  }

  return new Response(file.buffer as unknown as BodyInit, {
    status: 200,
    headers,
  });
}
