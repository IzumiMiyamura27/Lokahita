import { db } from "@/db";
import { donations, needs, ngos, users } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { and, desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/offline-donations
 * Retrieves all Direct UPI donations awaiting admin verification or reconciliation.
 */
export async function GET(req: Request) {
  const sessionUser = await getSessionUser();
  if (!sessionUser) {
    return Response.json({ error: "Admin access required", authRequired: true }, { status: 401 });
  }
  if (sessionUser.role !== "ADMIN") {
    return Response.json({ error: "Admin access required" }, { status: 403 });
  }

  const url = new URL(req.url);
  const statusFilter = (url.searchParams.get("status") || "PENDING").toUpperCase();
  if (!["PENDING", "SUCCESS", "FAILED"].includes(statusFilter)) {
    return Response.json({ error: "status must be PENDING, SUCCESS, or FAILED" }, { status: 422 });
  }

  const rows = await db
    .select({
      donation: donations,
      need: needs,
      ngo: ngos,
      donor: {
        id: users.id,
        name: users.name,
        email: users.email,
      },
    })
    .from(donations)
    .innerJoin(needs, eq(donations.needId, needs.id))
    .innerJoin(ngos, eq(donations.ngoId, ngos.id))
    .innerJoin(users, eq(donations.donorId, users.id))
    .where(
      and(
        eq(donations.paymentMethod, "DIRECT_UPI"),
        eq(donations.status, statusFilter as typeof donations.$inferSelect.status),
      ),
    )
    .orderBy(desc(donations.createdAt))
    .limit(50);

  return Response.json({ donations: rows });
}
