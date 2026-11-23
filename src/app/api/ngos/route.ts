import { db } from "@/db";
import { ngos } from "@/db/schema";
import { latestVerificationForNgo } from "@/lib/demo";
import { desc } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.select().from(ngos).orderBy(desc(ngos.createdAt));
  const withVerification = await Promise.all(
    rows.map(async (ngo) => {
      const v = await latestVerificationForNgo(ngo.id);
      return {
        id: ngo.id,
        name: ngo.name,
        registeredName: ngo.registeredName,
        city: ngo.city,
        isVerified: ngo.isVerified,
        badge: ngo.badge,
        verificationStatus: v?.status ?? "DRAFT",
      };
    }),
  );
  return Response.json({ ngos: withVerification });
}
