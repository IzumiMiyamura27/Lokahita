import { db } from "@/db";
import { ngos } from "@/db/schema";
import { getSessionUser, publicUser } from "@/lib/auth";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** GET /api/auth/me — session profile (+ owned NGO for NGO accounts). */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Not signed in" }, { status: 401 });

  let ngo = null;
  if (user.role === "NGO") {
    const rows = await db.select().from(ngos).where(eq(ngos.userId, user.id)).limit(1);
    if (rows[0]) {
      ngo = {
        id: rows[0].id,
        name: rows[0].name,
        isVerified: rows[0].isVerified,
        badge: rows[0].badge,
      };
    }
  }

  return Response.json({ user: publicUser(user), ngo });
}
