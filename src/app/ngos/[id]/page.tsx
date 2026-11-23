import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ArrowLeft, Landmark, MapPin, Radar, ShieldCheck } from "lucide-react";
import { db } from "@/db";
import { donations, needs, ngoVerifications, ngos } from "@/db/schema";
import NeedCard, { type NeedDTO } from "@/components/NeedCard";
import { StatusPill } from "@/components/ui-bits";
import { DEFAULT_LOCATION } from "@/lib/constants";
import { inrFromPaise, pct } from "@/lib/format";
import { haversineKm } from "@/lib/matching";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const rows = await db.select().from(ngos).where(eq(ngos.id, id)).limit(1);
  if (!rows[0]) return { title: "Organisation not found", robots: { index: false, follow: false } };
  const ngo = rows[0];
  return {
    title: ngo.name,
    description: `${ngo.mission || `${ngo.name} on Lokahita`} Based in ${ngo.city}.`,
    alternates: { canonical: `/ngos/${id}` },
  };
}

export default async function NgoProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const rows = await db.select().from(ngos).where(eq(ngos.id, id)).limit(1);
  const ngo = rows[0];
  if (!ngo) notFound();

  const [ngoNeeds, verification, received] = await Promise.all([
    db.select().from(needs).where(eq(needs.ngoId, id)).orderBy(desc(needs.createdAt)),
    db.select().from(ngoVerifications).where(eq(ngoVerifications.ngoId, id)).orderBy(desc(ngoVerifications.createdAt)).limit(1),
    db.select().from(donations).where(eq(donations.ngoId, id)),
  ]);

  const raised = received.filter((d) => d.status === "SUCCESS").reduce((s, d) => s + d.amountInPaise, 0);
  const closed = ngoNeeds.filter((n) => n.status === "CLOSED_VERIFIED").length;
  const open = ngoNeeds.filter((n) => n.status === "OPEN" || n.status === "PARTIALLY_FULFILLED");
  const distanceKm = Math.round(haversineKm(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng, ngo.lat, ngo.lng) * 10) / 10;

  const toDTO = (n: typeof needs.$inferSelect): NeedDTO => ({
    id: n.id,
    title: n.title,
    category: n.category,
    urgency: n.urgency,
    status: n.status,
    quantityRequired: n.quantityRequired,
    quantityFulfilled: n.quantityFulfilled,
    unit: n.unit,
    fulfillmentPct: pct(n.quantityFulfilled, n.quantityRequired),
    locationCity: n.locationCity,
    distanceKm: Math.round(haversineKm(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng, n.lat, n.lng) * 10) / 10,
    deadline: n.deadline?.toISOString() ?? null,
    raisedInPaise: n.raisedInPaise,
    ngo: { id: ngo.id, name: ngo.name, city: ngo.city, isVerified: ngo.isVerified, badge: ngo.badge },
  });

  return (
    <div>
      <section className="relative overflow-hidden border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-28 pb-12 md:pt-36">
        <div className="blockprint pointer-events-none absolute inset-0 text-saffron/10" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <Link href="/ngos" className="inline-flex items-center gap-2 text-[0.74rem] font-semibold text-ink/50 hover:text-ink">
            <ArrowLeft className="h-3.5 w-3.5" /> All organisations
          </Link>

          <div className="mt-5 flex flex-wrap items-start justify-between gap-6">
            <div className="max-w-2xl">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-4xl leading-tight font-medium md:text-5xl">{ngo.name}</h1>
                {ngo.isVerified && (
                  <span className="flex items-center gap-1.5 rounded-full bg-leaf/10 px-3 py-1.5 text-[0.64rem] font-bold tracking-wide text-leaf uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" /> Verified
                  </span>
                )}
              </div>
              <p className="mt-3 text-[0.98rem] leading-relaxed text-ink/60 text-pretty">{ngo.mission}</p>
              <div className="mt-4 flex flex-wrap items-center gap-4 text-[0.78rem] text-ink/55">
                <span className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-saffron" /> {ngo.city} · {distanceKm} km from Mumbai centre
                </span>
                <span className="flex items-center gap-1.5">
                  <Landmark className="h-3.5 w-3.5 text-saffron" /> {ngo.registeredName}
                </span>
              </div>
            </div>
            <Link
              href="/radar"
              className="flex items-center gap-2 rounded-full border border-ink/15 bg-cream px-5 py-3 text-[0.8rem] font-semibold transition-colors hover:border-ink/35"
            >
              <Radar className="h-4 w-4 text-saffron" /> See on radar
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Open needs", String(open.length)],
              ["Closed with proof", String(closed)],
              ["Received", inrFromPaise(raised)],
              ["Verification", verification[0]?.status.replace(/_/g, " ").toLowerCase() ?? "not started"],
            ].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-ink/10 bg-cream px-4 py-4 shadow-card">
                <p className="font-display text-[1.4rem] leading-none font-semibold capitalize">{value}</p>
                <p className="mt-1.5 text-[0.6rem] font-bold tracking-widest text-ink/45 uppercase">{label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 md:px-8">
        <h2 className="font-display text-[1.8rem] font-medium">Open needs</h2>
        {open.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-dashed border-ink/20 bg-cream/60 p-10 text-center text-sm text-ink/50">
            Nothing open right now. Past work is listed below.
          </p>
        ) : (
          <div className="mt-6 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {open.map((n, i) => (
              <NeedCard key={n.id} need={toDTO(n)} index={i} />
            ))}
          </div>
        )}

        {ngoNeeds.length > open.length && (
          <>
            <h2 className="font-display mt-14 text-[1.8rem] font-medium">History</h2>
            <div className="mt-6 space-y-2.5">
              {ngoNeeds
                .filter((n) => n.status !== "OPEN" && n.status !== "PARTIALLY_FULFILLED")
                .map((n) => (
                  <Link
                    key={n.id}
                    href={`/needs/${n.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ink/8 bg-cream px-5 py-4 transition-all hover:border-ink/25"
                  >
                    <span className="min-w-0">
                      <span className="font-display block truncate text-[1rem] font-medium">{n.title}</span>
                      <span className="text-[0.7rem] text-ink/45">
                        {n.quantityFulfilled.toLocaleString("en-IN")} of {n.quantityRequired.toLocaleString("en-IN")} {n.unit}s delivered
                      </span>
                    </span>
                    <StatusPill status={n.status} />
                  </Link>
                ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
