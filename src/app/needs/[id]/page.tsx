import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  FileText,
  Landmark,
  MapPin,
  Quote,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { db } from "@/db";
import { donations, needs, ngos } from "@/db/schema";
import NeedDetailClient from "@/components/NeedDetailClient";
import type { NeedDTO } from "@/components/NeedCard";
import { DEFAULT_LOCATION } from "@/lib/constants";
import { cosineSimilarity } from "@/lib/embeddings";
import { formatDate, inrFromPaise, pct } from "@/lib/format";
import { haversineKm } from "@/lib/matching";
import { needImage } from "@/lib/images";
import { CategoryIcon, StatusPill, UrgencyBadge, VerifiedChip } from "@/components/ui-bits";

export const dynamic = "force-dynamic";

function toDTO(need: typeof needs.$inferSelect, ngo: typeof ngos.$inferSelect): NeedDTO {
  return {
    id: need.id,
    title: need.title,
    category: need.category,
    urgency: need.urgency,
    status: need.status,
    quantityRequired: need.quantityRequired,
    quantityFulfilled: need.quantityFulfilled,
    unit: need.unit,
    fulfillmentPct: pct(need.quantityFulfilled, need.quantityRequired),
    locationCity: need.locationCity,
    distanceKm: Math.round(haversineKm(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng, need.lat, need.lng) * 10) / 10,
    deadline: need.deadline?.toISOString() ?? null,
    raisedInPaise: need.raisedInPaise,
    requiredSkills: need.requiredSkills ?? [],
    ngo: { id: ngo.id, name: ngo.name, city: ngo.city, isVerified: ngo.isVerified, badge: ngo.badge, upiId: ngo.upiId, upiQrUrl: ngo.upiQrUrl },
  };
}

export default async function NeedDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    notFound();
  }

  const rows = await db
    .select({ need: needs, ngo: ngos })
    .from(needs)
    .innerJoin(ngos, eq(needs.ngoId, ngos.id))
    .where(eq(needs.id, id))
    .limit(1);

  const row = rows[0];
  if (!row) notFound();
  const { need, ngo } = row;

  const [donationRows, candidates] = await Promise.all([
    db
      .select()
      .from(donations)
      .where(eq(donations.needId, id))
      .orderBy(desc(donations.createdAt))
      .limit(25),
    db
      .select({ need: needs, ngo: ngos })
      .from(needs)
      .innerJoin(ngos, eq(needs.ngoId, ngos.id))
      .where(and(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"]), ne(needs.id, id)))
      .limit(60),
  ]);

  const related = candidates
    .map((c) => ({ c, sim: cosineSimilarity(need.embedding, c.need.embedding) }))
    .sort((a, b) => b.sim - a.sim)
    .slice(0, 3)
    .map(({ c }) => toDTO(c.need, c.ngo));

  const extraction = (need.aiExtraction ?? null) as {
    category?: string;
    urgency?: string;
    quantity?: number;
    location?: string;
    deadline_days?: number;
    required_skills?: string[];
    confidence?: number;
  } | null;

  const successful = donationRows.filter((d) => d.status === "SUCCESS");
  const hasProof = need.status === "CLOSED_VERIFIED" && need.proofInvoicesUrl.length > 0;

  return (
    <div className="relative">
      {/* hero image band */}
      <section className="relative">
        <div className="relative h-[21rem] overflow-hidden md:h-[26rem]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={needImage(need)} alt={need.title} className="h-full w-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-t from-night/85 via-night/25 to-night/40" />
          <div className="absolute inset-x-0 top-0 pt-24 md:pt-28">
            <div className="mx-auto max-w-7xl px-5 md:px-8">
              <Link href="/explore" className="inline-flex items-center gap-2 rounded-full bg-paper/15 px-4 py-2 text-[0.74rem] font-semibold text-foam backdrop-blur transition-colors hover:bg-paper/30">
                <ArrowLeft className="h-3.5 w-3.5" /> Back to explorer
              </Link>
            </div>
          </div>
          <div className="absolute inset-x-0 bottom-0 pb-7">
            <div className="mx-auto max-w-7xl px-5 md:px-8">
              <div className="flex flex-wrap items-center gap-2">
                <UrgencyBadge urgency={need.urgency} />
                <StatusPill status={need.status} />
                <span className="flex items-center gap-1.5 rounded-full bg-paper/90 px-2.5 py-1 text-[0.62rem] font-semibold tracking-wide text-ink uppercase">
                  <CategoryIcon category={need.category} className="h-3 w-3 text-saffron" />
                  {need.category.replace("_", " ")}
                </span>
                <span className="flex items-center gap-1.5 rounded-full bg-paper/15 px-2.5 py-1 text-[0.62rem] font-semibold text-foam backdrop-blur">
                  <MapPin className="h-3 w-3 text-marigold" /> {need.locationCity}
                </span>
              </div>
              <h1 className="font-display mt-3 max-w-3xl text-[2rem] leading-[1.05] font-medium text-foam text-balance md:text-[3rem]">
                {need.title}
              </h1>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-12 md:px-8">
        <div className="grid gap-10 lg:grid-cols-[1.6fr_1fr]">
          {/* ------ main column ------ */}
          <div className="space-y-10">
            {/* raw story */}
            <div className="relative rounded-[1.4rem] border border-ink/10 bg-cream p-7 shadow-card">
              <Quote className="absolute top-6 left-6 h-5 w-5 text-marigold" />
              <p className="display-italic pl-8 text-[1.25rem] leading-relaxed text-ink/80">{need.rawText}</p>
              <p className="mt-4 pl-8 text-[0.7rem] font-semibold tracking-widest text-ink/40 uppercase">
                Posted {formatDate(need.createdAt)} · {ngo.name}
              </p>
            </div>

            {/* AI extraction */}
            {extraction && (
              <div className="rounded-[1.4rem] border border-ink/10 bg-night p-7 text-foam shadow-card">
                <p className="flex items-center gap-2 text-[0.68rem] font-bold tracking-[0.24em] text-marigold uppercase">
                  <ScanSearch className="h-3.5 w-3.5" /> What the extraction engine understood
                </p>
                <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
                  {[
                    ["Category", extraction.category?.replace("_", " ")],
                    ["Urgency", extraction.urgency],
                    ["Quantity", extraction.quantity?.toLocaleString("en-IN")],
                    ["Location", extraction.location],
                    ["Deadline", extraction.deadline_days != null ? `${extraction.deadline_days} days` : null],
                    ["Confidence", extraction.confidence != null ? `${Math.round(extraction.confidence * 100)}%` : null],
                  ]
                    .filter(([, v]) => v)
                    .map(([k, v]) => (
                      <div key={k as string} className="rounded-xl bg-foam/5 px-4 py-3">
                        <p className="text-[0.58rem] font-bold tracking-widest text-foam/40 uppercase">{k}</p>
                        <p className="mt-1 text-[0.9rem] font-semibold">{v}</p>
                      </div>
                    ))}
                </div>
                {(extraction.required_skills ?? []).length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {extraction.required_skills!.map((s) => (
                      <span key={s} className="rounded-full bg-marigold/15 px-3 py-1.5 text-[0.68rem] font-semibold text-marigold">
                        {s}
                      </span>
                    ))}
                  </div>
                )}
                <p className="mt-5 border-t border-foam/10 pt-4 text-[0.7rem] text-foam/50">
                  Organized automatically for instant donor & volunteer matching
                </p>
              </div>
            )}

            {/* proof gallery */}
            {hasProof && (
              <div className="rounded-[1.4rem] border border-leaf/25 bg-leaf/5 p-7">
                <p className="flex items-center gap-2 text-[0.7rem] font-bold tracking-[0.24em] text-leaf uppercase">
                  <BadgeCheck className="h-4 w-4" /> Proof on record — utilization report
                </p>
                <p className="mt-2 text-[0.85rem] text-ink/60">
                  Delivered {need.quantityFulfilled.toLocaleString("en-IN")} of {need.quantityRequired.toLocaleString("en-IN")} {need.unit}s.
                  Invoices and geo-tagged photos are pinned to this need forever.
                </p>
                <div className="mt-5 grid gap-2.5">
                  {need.proofInvoicesUrl.map((u, i) => (
                    <a key={u} href={`/api/needs/${need.id}/evidence/${i}`} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-ink/10 bg-cream px-4 py-3 transition-all hover:border-leaf/40 hover:shadow-card">
                      <span className="flex items-center gap-2.5 text-[0.82rem] font-semibold">
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-marigold/15 text-saffron"><FileText className="h-4 w-4" /></span>
                        Purchase invoice #{i + 1}
                      </span>
                      <span className="font-mono text-[0.66rem] text-ink/40">{new URL(u).hostname}</span>
                    </a>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 md:grid-cols-3">
                  {need.proofPhotosUrl.map((u, i) => (
                    <div key={u} className="flex aspect-[4/3] flex-col items-center justify-center rounded-xl border border-dashed border-leaf/30 bg-cream/70 text-center">
                      <Camera className="h-5 w-5 text-leaf" />
                      <p className="mt-1.5 text-[0.62rem] font-bold text-ink/50">Distribution photo #{i + 1}</p>
                      <p className="text-[0.58rem] text-ink/35">geo-tagged · {need.locationCity}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* donations timeline */}
            <div>
              <h2 className="font-display text-[1.7rem] font-medium">The giving timeline</h2>
              {successful.length === 0 ? (
                <p className="mt-4 rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-8 text-center text-sm text-ink/50">
                  No donations yet — this page is waiting for its first act.
                </p>
              ) : (
                <ol className="relative mt-6 space-y-0 border-l-2 border-ink/10 pl-6">
                  {successful.map((d, i) => (
                    <li key={d.id} className="relative pb-6 last:pb-0">
                      <span className={`absolute -left-[31px] grid h-4 w-4 place-items-center rounded-full border-[3px] border-paper ${i === 0 ? "bg-marigold" : "bg-leaf"}`} />
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/8 bg-cream px-4 py-3">
                        <div>
                          <p className="text-[0.85rem] font-semibold">
                            {d.donorName ?? "A kind stranger"} gave {inrFromPaise(d.amountInPaise)}
                          </p>
                          <p className="text-[0.68rem] text-ink/45">
                            {formatDate(d.confirmedAt ?? d.createdAt)} · fulfilled {d.units} {need.unit}{d.units === 1 ? "" : "s"}
                          </p>
                        </div>
                        {d.receiptNumber && (
                          <span className="font-mono rounded-full bg-marigold/12 px-2.5 py-1 text-[0.6rem] font-bold text-saffron">{d.receiptNumber}</span>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* ------ right rail ------ */}
          <div className="space-y-5 lg:sticky lg:top-28 lg:self-start">
            <NeedDetailClient need={toDTO(need, ngo)} related={related} />

            {/* NGO card */}
            <div className="rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-card">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.66rem] font-bold tracking-[0.22em] text-ink/45 uppercase">Posted by</p>
                <VerifiedChip verified={ngo.isVerified} badge={ngo.badge} />
              </div>
              <p className="font-display mt-2.5 text-[1.3rem] font-medium">{ngo.name}</p>
              <p className="mt-1 text-[0.8rem] text-ink/55 text-pretty">{ngo.mission}</p>
              <p className="mt-3 flex items-center gap-1.5 text-[0.72rem] text-ink/45">
                <Landmark className="h-3.5 w-3.5 text-saffron" /> {ngo.registeredName} · {ngo.city}
              </p>
            </div>

            {/* integrity strip */}
            <div className="rounded-[1.4rem] bg-night p-6 text-foam">
              <p className="flex items-center gap-2 text-[0.66rem] font-bold tracking-[0.22em] text-marigold uppercase">
                <ShieldCheck className="h-3.5 w-3.5" /> Integrity guarantees
              </p>
              <ul className="mt-4 space-y-2.5 text-[0.76rem] text-foam/65">
                <li className="flex gap-2"><BadgeCheck className="h-3.5 w-3.5 shrink-0 text-marigold" /> Payments are processed securely through Razorpay and verified before confirmation.</li>
                <li className="flex gap-2"><BadgeCheck className="h-3.5 w-3.5 shrink-0 text-marigold" /> A payment acknowledgement is available after a successful donation.</li>
                <li className="flex gap-2"><BadgeCheck className="h-3.5 w-3.5 shrink-0 text-marigold" /> At 100%, the need cannot close without invoices + geo-tagged photos.</li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
