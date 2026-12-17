import { db } from "@/db";
import { ngoVerifications, ngos, users, type Ngo, type User } from "@/db/schema";
import { desc, eq } from "drizzle-orm";
import { DEMO } from "./constants";

/** Resolve (or lazily create) the demo contributor used by the UI. */
export async function ensureDemoDonor(): Promise<User> {
  return ensureUser(DEMO.donorEmail, "Aarav Mehta", "DONOR", []);
}

export async function ensureDemoVolunteer(): Promise<User> {
  return ensureUser(DEMO.volunteerEmail, "Isha Rao", "VOLUNTEER", [
    "Teaching",
    "Driving & Logistics",
    "Sorting & Packing",
    "Design & Media",
  ]);
}

export async function ensureAdmin(): Promise<User> {
  return ensureUser(DEMO.adminEmail, "Lokahita Ops", "ADMIN", []);
}

async function ensureUser(email: string, name: string, role: "NGO" | "DONOR" | "VOLUNTEER" | "ADMIN", skills: string[]): Promise<User> {
  const found = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (found[0]) return found[0];
  const inserted = await db
    .insert(users)
    .values({ email, name, role, skills, city: "Mumbai", lat: 19.076, lng: 72.8777 })
    .returning();
  return inserted[0];
}

/** The NGO the "For NGOs" portal operates as (session user wins, then demo). */
export async function primaryNgo(ngoId?: string | null, sessionUser?: User | null): Promise<Ngo | null> {
  if (ngoId) {
    const byId = await db.select().from(ngos).where(eq(ngos.id, ngoId)).limit(1);
    if (byId[0] && (!sessionUser || sessionUser.role === "ADMIN" || byId[0].userId === sessionUser.id)) {
      return byId[0];
    }
    if (sessionUser?.role === "NGO") return null;
  }
  if (sessionUser?.role === "NGO") {
    const owned = await db.select().from(ngos).where(eq(ngos.userId, sessionUser.id)).limit(1);
    if (owned[0]) return owned[0];

    // Lazy create an unverified NGO for this authenticated NGO account if not yet created
    const [created] = await db
      .insert(ngos)
      .values({
        userId: sessionUser.id,
        name: sessionUser.name,
        registeredName: sessionUser.name,
        mission: "Dedicated to social welfare and community empowerment.",
        description: "",
        city: sessionUser.city ?? "Mumbai",
        lat: sessionUser.lat ?? 19.076,
        lng: sessionUser.lng ?? 72.8777,
        isVerified: false,
        badge: "NONE",
      })
      .returning();
    return created ?? null;
  }
  // Public visitors / unauthenticated users fall back to demo NGO
  const owner = await db.select().from(users).where(eq(users.email, DEMO.primaryNgoEmail)).limit(1);
  if (owner[0]) {
    const owned = await db.select().from(ngos).where(eq(ngos.userId, owner[0].id)).limit(1);
    if (owned[0]) return owned[0];
  }
  const any = await db.select().from(ngos).orderBy(desc(ngos.createdAt)).limit(1);
  return any[0] ?? null;
}

export async function latestVerificationForNgo(ngoId: string) {
  const rows = await db
    .select()
    .from(ngoVerifications)
    .where(eq(ngoVerifications.ngoId, ngoId))
    .orderBy(desc(ngoVerifications.createdAt))
    .limit(1);
  return rows[0] ?? null;
}
