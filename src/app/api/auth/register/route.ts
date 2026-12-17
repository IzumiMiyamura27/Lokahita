import { db } from "@/db";
import { ngos, users } from "@/db/schema";
import { CITIES } from "@/lib/constants";
import { createSession, hashPassword, jsonWithSession, publicUser } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sanitizeStringArray, sanitizeText } from "@/lib/sanitize";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
/** Account types offered at registration. */
const ROLES = ["DONOR", "NGO", "ADMIN"] as const;

type Role = (typeof ROLES)[number];

/** Operations accounts can read applicant PII, so they need an issued code. */
function adminCodeIsValid(code: string | undefined): boolean {
  const expected = process.env.ADMIN_ACCESS_CODE ?? (process.env.NODE_ENV === "production" ? "" : "LOKAHITA-OPS");
  return typeof code === "string" && code.trim().toUpperCase() === expected.toUpperCase();
}

/** POST /api/auth/register — create account (or claim a passwordless demo account) + session. */
export async function POST(req: Request) {
  // Enforce sliding-window rate limit against bot registrations
  const limited = enforceRateLimit(req, "auth_register");
  if (limited) return limited;

  const body = (await req.json().catch(() => null)) as {
    name?: string;
    email?: string;
    password?: string;
    role?: Role;
    city?: string;
    locality?: string;
    lat?: number;
    lng?: number;
    skills?: string[];
    adminCode?: string;
  } | null;

  const name = sanitizeText(body?.name);
  const email = sanitizeText(body?.email).toLowerCase();
  const password = body?.password ?? "";
  const role = body?.role && ROLES.includes(body.role) ? body.role : "DONOR";

  if (name.length < 2) return Response.json({ error: "Please enter your full name" }, { status: 422 });
  if (!EMAIL_RX.test(email)) return Response.json({ error: "Enter a valid email address" }, { status: 422 });
  if (password.length < 8) return Response.json({ error: "Password must be at least 8 characters" }, { status: 422 });
  if (role === "ADMIN" && !adminCodeIsValid(body?.adminCode)) {
    return Response.json({ error: "A valid operations access code is required for admin accounts" }, { status: 403 });
  }

  const selectedCity = sanitizeText(body?.city);
  const city = CITIES.find((c) => c.name === selectedCity) ?? CITIES[0];
  const locality = sanitizeText(body?.locality);
  const cityLabel = locality ? `${locality}, ${city.name}` : city.name;
  const lat =
    typeof body?.lat === "number" && Number.isFinite(body.lat) && body.lat >= -90 && body.lat <= 90
      ? body.lat
      : city.lat;
  const lng =
    typeof body?.lng === "number" && Number.isFinite(body.lng) && body.lng >= -180 && body.lng <= 180
      ? body.lng
      : city.lng;
  const skills = sanitizeStringArray(body?.skills).slice(0, 6);
  const { salt, hash } = hashPassword(password);

  const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);

  let user;
  if (existing[0]) {
    if (existing[0].passwordHash) {
      return Response.json({ error: "This email is already registered — sign in instead" }, { status: 409 });
    }
    // Claim a seeded, passwordless account
    user = (
      await db
        .update(users)
        .set({ passwordHash: hash, passwordSalt: salt, name, role, city: cityLabel, lat, lng, skills })
        .where(eq(users.id, existing[0].id))
        .returning()
    )[0];
  } else {
    user = (
      await db
        .insert(users)
        .values({ name, email, role, city: cityLabel, lat, lng, skills, passwordHash: hash, passwordSalt: salt })
        .returning()
    )[0];
  }

  // Every NGO login must own an organisation record. Without this, the NGO
  // dashboard and publish flow silently fall back to the seeded demo NGO.
  if (role === "NGO") {
    const owned = await db.select({ id: ngos.id }).from(ngos).where(eq(ngos.userId, user.id)).limit(1);
    if (!owned[0]) {
      await db.insert(ngos).values({
        userId: user.id,
        name,
        registeredName: name,
        mission: "Dedicated to social welfare and community empowerment.",
        city: cityLabel,
        lat,
        lng,
        isVerified: false,
        badge: "NONE",
      });
    }
  }

  const { token, expiresAt } = await createSession(user);
  return jsonWithSession({ user: publicUser(user) }, token, expiresAt, 201);
}
