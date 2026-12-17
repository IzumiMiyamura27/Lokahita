"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BadgeCheck,
  Download,
  FileText,
  HandHeart,
  IndianRupee,
  Layers,
  Quote,
  Receipt,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { getDonorBadges, pickGivingQuote } from "@/lib/donor-recognition";
import { formatDate, inrFromPaise } from "@/lib/format";
import { CountUp, Stagger, staggerItem } from "./motion";
import { SectionHeading, StatusPill } from "./ui-bits";
import type { NeedStatus } from "@/lib/constants";

interface LedgerRow {
  id: string;
  date: string;
  amountInPaise: number;
  units: number;
  status: string;
  donorPan: string | null;
  receiptNumber: string | null;
  is80gIssued: boolean;
  receiptUrl: string | null;
  need: { id: string; title: string; category: string; status: NeedStatus; unit: string };
  ngo: { name: string; isVerified: boolean };
}

interface Summary {
  donor: { id: string; name: string; city: string };
  totals: { totalGivenInPaise: number; eligible80gInPaise: number; needsHelped: number; receiptCount: number; financialYear: string };
  ledger: LedgerRow[];
}

export default function GivingClient() {
  const [data, setData] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [unauthenticated, setUnauthenticated] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/donor/summary");
      if (res.status === 401) {
        setUnauthenticated(true);
        return;
      }
      const text = await res.text();
      let payload: any = null;
      try {
        payload = text ? JSON.parse(text) : null;
      } catch {
        throw new Error("Could not load your giving ledger (server returned invalid response)");
      }
      if (!res.ok) throw new Error(payload?.error ?? "Could not load your giving ledger");
      setData(payload);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load your giving ledger");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="grid min-h-[70dvh] place-items-center pt-24">
        <div className="ring-track h-14 w-14 rounded-full" />
      </div>
    );
  }

  if (!data) {
    if (unauthenticated) {
      return (
        <section className="mx-auto grid min-h-[80dvh] max-w-xl place-items-center px-5 pt-28 text-center">
          <div>
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-marigold/15 text-saffron">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <h1 className="font-display mt-6 text-3xl font-medium text-balance">Your ledger is private — sign in to open it.</h1>
            <p className="mt-3 text-sm leading-relaxed text-ink/55">
              Payment receipts and totals belong to your account alone.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/login?next=/giving" className="rounded-full bg-night px-7 py-3.5 text-sm font-semibold text-foam hover:bg-saffron">
                Sign in
              </Link>
              <Link href="/register?next=/giving" className="rounded-full border border-ink/15 px-7 py-3.5 text-sm font-semibold hover:border-ink/35">
                Create account
              </Link>
            </div>
          </div>
        </section>
      );
    }
    return (
      <section role="alert" className="mx-auto grid min-h-[70dvh] max-w-xl place-items-center px-5 pt-24 text-center">
        <div>
          <p className="font-display text-2xl text-terra">Your giving ledger could not be loaded.</p>
          <p className="mt-2 text-sm text-ink/55">{error || "Please try again."}</p>
          <button type="button" onClick={load} className="mt-5 rounded-full bg-night px-6 py-3 text-sm font-semibold text-foam hover:bg-saffron">Try again</button>
        </div>
      </section>
    );
  }
  const { donor, totals, ledger } = data;

  return (
    <div className="relative">
      {/* hero — light-mode friendly header so fixed navbar stays 100% legible */}
      <section className="relative border-b border-ink/10 bg-gradient-to-b from-parch/75 to-paper pt-32 pb-14 md:pt-40">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div>
            <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">Impact passport</p>
            <h1 className="font-display mt-3 text-[2.5rem] leading-[1.04] font-medium text-balance text-ink md:text-[3.4rem]">
              {donor.name.split(" ")[0]}, here is your <em className="display-italic text-saffron">ledger of good</em>.
            </h1>
            <p className="mt-4 max-w-lg text-[0.92rem] text-ink/65">
              Every payment confirmation and donation receipt is kept in your personal account ledger.
            </p>
          </div>

          <Stagger className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { icon: IndianRupee, v: <CountUp to={Math.round(totals.totalGivenInPaise / 100)} prefix="₹" />, l: "Total contributed" },
              { icon: Layers, v: <CountUp to={totals.needsHelped} />, l: "Needs helped" },
              { icon: Receipt, v: <CountUp to={totals.receiptCount} />, l: "Payment receipts" },
              { icon: FileText, v: totals.financialYear, l: "Financial year", raw: true },
            ].map((t) => (
              <motion.div
                key={t.l}
                variants={staggerItem}
                className="rounded-2xl border border-ink/12 bg-cream p-6 shadow-card"
              >
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-night text-marigold">
                  <t.icon className="h-4 w-4" />
                </span>
                <p className="font-display mt-4 text-[1.9rem] leading-none font-medium text-ink md:text-[2.2rem]">{t.v}</p>
                <p className="mt-2 text-[0.64rem] font-semibold tracking-widest text-ink/50 uppercase">{t.l}</p>
              </motion.div>
            ))}
          </Stagger>

          {(() => {
            const badges = getDonorBadges(totals.needsHelped, totals.totalGivenInPaise);
            const quote = pickGivingQuote(totals.needsHelped + totals.receiptCount);
            return (
              <div className="mt-6 grid gap-4 lg:grid-cols-[1.6fr_1fr]">
                <div className="rounded-2xl border border-ink/12 bg-cream p-5 shadow-card">
                  <p className="flex items-center gap-1.5 text-[0.68rem] font-bold tracking-[0.22em] text-saffron uppercase">
                    <Sparkles className="h-3.5 w-3.5" /> Impact Badges
                  </p>
                  <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {badges.map((badge) => (
                      <div
                        key={badge.id}
                        className={`rounded-xl border px-3.5 py-2.5 transition-all ${
                          badge.unlocked
                            ? "border-leaf/30 bg-leaf/8 text-ink"
                            : "border-ink/10 bg-paper/60 text-ink/45"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold">{badge.title}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[0.6rem] font-bold uppercase ${
                            badge.unlocked ? "bg-leaf text-foam" : "bg-ink/10 text-ink/50"
                          }`}>
                            {badge.unlocked ? "Earned" : "Locked"}
                          </span>
                        </div>
                        <p className="mt-1 text-[0.7rem] opacity-75">{badge.subtitle}</p>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col justify-center rounded-2xl border border-marigold/30 bg-marigold/10 p-5 shadow-card">
                  <p className="flex items-center gap-1.5 text-[0.68rem] font-bold tracking-[0.22em] text-saffron uppercase">
                    <Quote className="h-3.5 w-3.5" /> Word of Gratitude
                  </p>
                  <p className="font-display mt-2.5 text-lg leading-snug text-ink italic">
                    “{quote.text}”
                  </p>
                  <p className="mt-2 text-xs font-semibold text-ink/60">— {quote.author}</p>
                </div>
              </div>
            );
          })()}
        </div>
      </section>

      {/* ledger */}
      <section className="mx-auto max-w-7xl px-5 py-16 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            overline={`FY ${totals.financialYear} giving ledger`}
            title={
              <>
                Every rupee, <em className="display-italic text-leaf">receipt-stamped</em>
              </>
            }
            sub="Download a payment acknowledgement for each successful donation. This is not Form 10BE."
          />
          <Link href="/explore" className="group flex items-center gap-2 rounded-full bg-night px-6 py-3.5 text-[0.85rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift">
            Explore needs <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>

        {ledger.length === 0 ? (
          <div className="mt-10 rounded-[1.4rem] border border-dashed border-ink/20 bg-cream/60 p-16 text-center">
            <HandHeart className="mx-auto h-8 w-8 text-ink/30" />
            <p className="font-display mt-4 text-2xl text-ink/55">Your ledger is a blank page — for now.</p>
            <Link href="/explore" className="mt-6 inline-block rounded-full bg-marigold px-7 py-3.5 text-[0.85rem] font-bold text-night hover:bg-marigold-2">
              Find your first step towards humanity
            </Link>
          </div>
        ) : (
          <div className="mt-10 space-y-3">
            {ledger.map((row, i) => (
              <motion.div
                key={row.id}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.04, duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="flex flex-wrap items-center gap-4 rounded-2xl border border-ink/10 bg-cream px-5 py-4 shadow-card transition-all hover:shadow-lift"
              >
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-night text-marigold">
                  <IndianRupee className="h-4.5 w-4.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link href={`/needs/${row.need.id}`} className="font-display block truncate text-[1.05rem] font-medium hover:text-saffron">
                    {row.need.title}
                  </Link>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.7rem] text-ink/45">
                    <span>{formatDate(row.date)}</span>·<span>{row.ngo.name}</span>·
                    <span>
                      {row.units} {row.need.unit}
                      {row.units === 1 ? "" : "s"}
                    </span>
                  </p>
                </div>
                <div className="hidden md:block">
                  <StatusPill status={row.need.status} />
                </div>
                <div className="text-right">
                  <p className="font-display text-[1.2rem] font-semibold">{inrFromPaise(row.amountInPaise)}</p>
                  <p className={`text-[0.6rem] font-bold tracking-widest uppercase ${row.status === "SUCCESS" ? "text-leaf" : "text-ink/40"}`}>
                    {row.status}
                  </p>
                </div>
                {row.receiptUrl && row.receiptNumber ? (
                  <a
                    href={row.receiptUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 rounded-full bg-marigold/15 px-4 py-2.5 text-[0.72rem] font-bold text-saffron transition-all hover:bg-marigold hover:text-night"
                    title={row.receiptNumber}
                  >
                    <Download className="h-3.5 w-3.5" /> Payment receipt
                  </a>
                ) : (
                  <span className="flex items-center gap-1.5 rounded-full bg-ink/6 px-4 py-2.5 text-[0.68rem] font-semibold text-ink/40">
                    <ShieldCheck className="h-3.5 w-3.5" /> NGO unverified
                  </span>
                )}
              </motion.div>
            ))}
          </div>
        )}

        <div className="mt-10 flex items-start gap-3 rounded-2xl border border-marigold/40 bg-marigold/10 px-5 py-4 text-[0.8rem] text-ink/70">
          <BadgeCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-saffron" />
          <p>
            Lokahita provides payment acknowledgements only. Any statutory tax certificate must come from the eligible donee organisation after its required filings.
          </p>
        </div>
      </section>
    </div>
  );
}
