import crypto from "crypto";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import { sessions, users, type User } from "@/db/schema";

export const SESSION_COOKIE = "lokahita_session";
export const SESSION_DAYS = 7;
const JWT_ALG = "HS256";
const JWT_ISSUER = "lokahita";

/**
 * Authentication model
 * --------------------
 * Transport: signed JWT (HS256) in an httpOnly cookie — claims: sub (user id),
 * email, role, name, jti (session id), iat, iss, exp.
 * Revocation: the sessions table stores each jti; logout deletes the row so
 * the token stops resolving even before its natural expiry. This gives us
 * stateless-looking JWTs with real sign-out semantics.
 */

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_JWT_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_JWT_SECRET must be configured in production");
  }
  return new TextEncoder().encode(secret ?? "lokahita-dev-jwt-secret-do-not-ship");
}

/* ---------------- password hashing (scrypt, built-in) ---------------- */

export function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, hash: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

/* ---------------- JWT sessions ---------------- */

export async function createSession(user: User): Promise<{ token: string; expiresAt: Date }> {
  const jti = crypto.randomBytes(16).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.insert(sessions).values({ token: jti, userId: user.id, expiresAt });

  const token = await new SignJWT({ email: user.email, role: user.role, name: user.name })
    .setProtectedHeader({ alg: JWT_ALG })
    .setSubject(user.id)
    .setJti(jti)
    .setIssuedAt()
    .setIssuer(JWT_ISSUER)
    .setExpirationTime(expiresAt)
    .sign(secretKey());

  return { token, expiresAt };
}

export interface AuthPayload {
  userId: string;
  email: string;
  role: User["role"];
  name: string;
  jti: string;
}

export async function verifyAuthToken(token: string): Promise<AuthPayload | null> {
  try {
    const { payload } = await jwtVerify(token, secretKey(), { issuer: JWT_ISSUER });
    if (!payload.sub || !payload.jti) return null;
    return {
      userId: payload.sub,
      email: String(payload.email ?? ""),
      role: (payload.role as User["role"]) ?? "DONOR",
      name: String(payload.name ?? ""),
      jti: payload.jti,
    };
  } catch {
    return null;
  }
}

export function sessionCookieHeader(token: string, expiresAt: Date): string {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
}

export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

export async function getSessionToken(): Promise<string | null> {
  try {
    const store = await cookies();
    return store.get(SESSION_COOKIE)?.value ?? null;
  } catch {
    return null;
  }
}

/** Resolve the signed-in user from the JWT cookie. Never throws. */
export async function getSessionUser(): Promise<User | null> {
  try {
    const token = await getSessionToken();
    if (!token) return null;
    const claims = await verifyAuthToken(token);
    if (!claims) return null;
    // The jti must still exist in the session table (revocation check)
    const rows = await db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(and(eq(sessions.token, claims.jti), gt(sessions.expiresAt, new Date())))
      .limit(1);
    return rows[0]?.user ?? null;
  } catch {
    return null;
  }
}

/** Requires an authenticated user — throws AuthError(401) otherwise. */
export class AuthError extends Error {
  status: number;
  constructor(message = "Please sign in to continue") {
    super(message);
    this.status = 401;
  }
}

export async function requireSessionUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) throw new AuthError();
  return user;
}

export async function destroySession(token: string): Promise<void> {
  const claims = await verifyAuthToken(token);
  if (!claims) return;
  await db.delete(sessions).where(eq(sessions.token, claims.jti));
}

/* ---------------- response helpers ---------------- */

export function jsonWithSession<T>(body: T, token: string, expiresAt: Date, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": sessionCookieHeader(token, expiresAt),
    },
  });
}

export function publicUser(user: User) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    city: user.city,
    lat: user.lat ?? null,
    lng: user.lng ?? null,
    skills: user.skills ?? [],
  };
}
