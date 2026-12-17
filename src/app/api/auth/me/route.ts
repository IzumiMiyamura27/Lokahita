import { db } from "@/db";
import { ngos, users } from "@/db/schema";
import { getSessionUser, publicUser } from "@/lib/auth";
import { CITIES } from "@/lib/constants";
import { sanitizeStringArray, sanitizeText } from "@/lib/sanitize";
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

/** PATCH /api/auth/me — update signed-in user's profile, address/city, coordinates, or skills. */
export async function PATCH(req: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: "Not signed in", authRequired: true }, { status: 401 });

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    address?: string;
    city?: string;
    lat?: number;
    lng?: number;
    skills?: string[];
    autoDetect?: boolean;
  } | null;

  if (!body) return Response.json({ error: "Invalid JSON body" }, { status: 400 });

  const name = body.name !== undefined ? sanitizeText(body.name) : user.name;
  if (!name || name.length < 2) {
    return Response.json({ error: "Name must be at least 2 characters" }, { status: 422 });
  }

  const rawAddress = sanitizeText(body.address);
  const rawCity = sanitizeText(body.city);
  const formattedCity =
    rawAddress && rawCity
      ? `${rawAddress}, ${rawCity}`
      : rawAddress || rawCity || user.city || "Mumbai";

  const matchedCity = CITIES.find(
    (c) =>
      c.name.toLowerCase() === rawCity.toLowerCase() ||
      formattedCity.toLowerCase().includes(c.name.toLowerCase()),
  );

  const lat =
    typeof body.lat === "number" && Number.isFinite(body.lat)
      ? body.lat
      : matchedCity?.lat ?? user.lat ?? 19.076;
  const lng =
    typeof body.lng === "number" && Number.isFinite(body.lng)
      ? body.lng
      : matchedCity?.lng ?? user.lng ?? 72.8777;

  const skills = Array.isArray(body.skills) ? sanitizeStringArray(body.skills) : user.skills;

  const [updated] = await db
    .update(users)
    .set({
      name,
      city: formattedCity,
      lat,
      lng,
      skills,
    })
    .where(eq(users.id, user.id))
    .returning();

  let ngo = null;
  if (user.role === "NGO" && !body.autoDetect) {
    const [updatedNgo] = await db
      .update(ngos)
      .set({ city: formattedCity, lat, lng })
      .where(eq(ngos.userId, user.id))
      .returning();
    if (updatedNgo) {
      ngo = {
        id: updatedNgo.id,
        name: updatedNgo.name,
        isVerified: updatedNgo.isVerified,
        badge: updatedNgo.badge,
      };
    }
  }

  return Response.json({ user: publicUser(updated), ngo });
}
