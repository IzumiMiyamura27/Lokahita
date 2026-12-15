import { db } from "@/db";
import { users } from "@/db/schema";
import { createSession, jsonWithSession, publicUser, verifyPassword } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { sanitizeText } from "@/lib/sanitize";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** POST /api/auth/login — verify credentials, mint a session cookie. */
export async function POST(req: Request) {
  // Enforce sliding-window rate limit against brute-force attacks
  const limited = enforceRateLimit(req, "auth_login");
  if (limited) return limited;

  const body = (await req.json().catch(() => null)) as { email?: string; password?: string; role?: string } | null;
  const email = sanitizeText(body?.email).toLowerCase();
  const password = body?.password ?? "";

  if (!email || !password) {
    return Response.json({ error: "Email and password are required" }, { status: 422 });
  }

  const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
  const user = rows[0];
  if (!user || !user.passwordHash || !user.passwordSalt || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    return Response.json({ error: "Invalid email or password" }, { status: 401 });
  }

  // Sign-in offers three account types. If the visitor picked one that does
  // not match this account, say which option to use instead of silently
  // signing them into the wrong workspace.
  const expected = body?.role?.trim().toUpperCase();
  if (expected && ["DONOR", "NGO", "ADMIN"].includes(expected) && user.role !== expected) {
    return Response.json(
      {
        error: `This is a ${user.role} account — choose the ${user.role} option to sign in.`,
        expectedRole: user.role,
      },
      { status: 403 },
    );
  }

  const { token, expiresAt } = await createSession(user);
  return jsonWithSession({ user: publicUser(user) }, token, expiresAt);
}
