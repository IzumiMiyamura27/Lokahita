import crypto from "crypto";
import "dotenv/config";
import { eq, isNotNull } from "drizzle-orm";
import { db } from "./index";
import { users } from "./schema";
import { hashPassword, verifyPassword } from "../lib/auth";

const LEGACY_DEMO_PASSWORD = "demo1234";

/**
 * One-off hardening: every account still using the previously published demo
 * password is re-randomised so demo fixtures can no longer be signed into by
 * visitors. Accounts that already chose their own password are untouched.
 */
async function main() {
  const candidates = await db
    .select()
    .from(users)
    .where(isNotNull(users.passwordHash));

  let locked = 0;
  for (const u of candidates) {
    if (!u.passwordSalt || !u.passwordHash) continue;
    if (verifyPassword(LEGACY_DEMO_PASSWORD, u.passwordSalt, u.passwordHash)) {
      const { salt, hash } = hashPassword(crypto.randomBytes(24).toString("hex"));
      await db.update(users).set({ passwordHash: hash, passwordSalt: salt }).where(eq(users.id, u.id));
      locked++;
    }
  }

  console.log(`Locked ${locked} demo account(s) with randomised passwords; ${candidates.length - locked} account(s) already had private passwords.`);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
