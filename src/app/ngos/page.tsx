import type { Metadata } from "next";
import Link from "next/link";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { ArrowUpRight, MapPin, Radar, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { needs, ngos } from "@/db/schema";
import { SectionHeading } from "@/components/ui-bits";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Organisation directory",
  description: "Every organisation on Lokahita, their verification state and the needs they currently have open.",
  alternates: { canonical: "/ngos" },
};

export default async function NgoDirectoryPage() {
  const rows = await db
    .select({
      ngo: ngos,
      openNeeds: sql<number>`count(${needs.id})::int`,
    })
    .from(ngos)
    .leftJoin(needs, eq(needs.ngoId, ngos.id))
    .groupBy(ngos.id)
    .orderBy(desc(ngos.isVerified), ngos.name);

  const openByNgo = await db
    .select({ ngoId: needs.ngoId, c: sql<number>`count(*)::int` })
    .from(needs)
    .where(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"]))
    .groupBy(needs.ngoId);
  const openMap = new Map(openByNgo.map((r) => [r.ngoId, r.c]));

  const verified = rows.filter((r) => r.ngo.isVerified).length;

  return (
    <div>
      <section className="border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-32 pb-12 md:pt-40">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <SectionHeading
            overline="Organisation directory"
            title={
              <>
                Every organisation, <em className="display-italic text-saffron">on the record</em>.
              </>
            }
            sub="Verification status is shown exactly as it stands. Organisations awaiting review can still raise goods and volunteering needs, but never monetary ones."
          />
          <div className="mt-7 flex flex-wrap gap-3">
            <span className="rounded-full border border-ink/12 bg-cream px-4 py-2 text-[0.76rem] font-semibold">
              {rows.length} organisations
            </span>
            <span className="rounded-full border border-leaf/30 bg-leaf/10 px-4 py-2 text-[0.76rem] font-semibold text-leaf">
              {verified} verified
            </span>
            <Link
              href="/radar"
              className="flex items-center gap-2 rounded-full bg-night px-4 py-2 text-[0.76rem] font-semibold text-foam transition-colors hover:bg-saffron"
            >
              <Radar className="h-3.5 w-3.5" /> Find them near me
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 md:px-8">
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ ngo }) => (
            <Link
              key={ngo.id}
              href={`/ngos/${ngo.id}`}
              className="group rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-card transition-all hover:-translate-y-1 hover:shadow-lift"
            >
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-display text-[1.25rem] leading-snug font-medium group-hover:text-saffron">{ngo.name}</h2>
                <ArrowUpRight className="mt-1 h-4 w-4 shrink-0 text-ink/30 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-saffron" />
              </div>
              <p className="mt-2 line-clamp-2 text-[0.82rem] leading-relaxed text-ink/55">{ngo.mission}</p>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-ink/8 pt-4">
                <span className="flex items-center gap-1 text-[0.72rem] text-ink/50">
                  <MapPin className="h-3 w-3 text-saffron" /> {ngo.city}
                </span>
                <span className="text-ink/20">·</span>
                <span className="text-[0.72rem] font-semibold text-ink/60">{openMap.get(ngo.id) ?? 0} open needs</span>
                {ngo.isVerified && (
                  <span className="ml-auto flex items-center gap-1 rounded-full bg-leaf/10 px-2.5 py-1 text-[0.6rem] font-bold tracking-wide text-leaf uppercase">
                    <ShieldCheck className="h-3 w-3" /> Verified
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
