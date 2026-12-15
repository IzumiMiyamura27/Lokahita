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
  Receipt,
  ShieldCheck,
} from "lucide-react";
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
              Receipts, totals and 80G certificates belong to your account alone.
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
      {/* hero */}
      <section className="relative overflow-hidden bg-night pt-32 pb-28 text-foam md:pt-40">
        <div className="blockprint pointer-events-none absolute inset-0 text-marigold/20" />
        <div className="pointer-events-none absolute -top-1/4 right-[-8%] h-[26rem] w-[26rem] rounded-full bg-marigold/12 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-marigold uppercase">Impact passport</p>
          <h1 className="font-display mt-4 text-[2.6rem] leading-[1.02] font-medium text-balance md:text-[3.6rem]">
            {donor.name.split(" ")[0]}, here is your <em className="display-italic text-marigold">ledger of good</em>.
          </h1>
          <p className="mt-4 max-w-lg text-[0.92rem] text-foam/60">
            Every payment you&apos;ve made, signature-verified and receipt-stamped — your FY {totals.financialYear} 80G
            deduction is ready for filing.
          </p>
          <Stagger className="mt-12 grid grid-cols-2 gap-px overflow-hidden rounded-[1.6rem] border border-foam/10 bg-foam/10 md:grid-cols-4">
            {[
              { icon: IndianRupee, v: <CountUp to={Math.round(totals.totalGivenInPaise / 100)} prefix="₹" />, l: "Total contributed" },
              { icon: Receipt, v: <CountUp to={Math.round(totals.eligible80gInPaise / 100)} prefix="₹" />, l: "80G deductible" },
              { icon: Layers, v: <CountUp to={totals.needsHelped} />, l: "Needs helped" },
              { icon: FileText, v: <CountUp to={totals.receiptCount} />, l: "Receipts on file" },
            ].map((t) => (
              <motion.div key={t.l} variants={staggerItem} className="bg-night-2/90 p-6 backdrop-blur md:p-8">
                <t.icon className="h-4.5 w-4.5 text-marigold" />
                <p className="font-display mt-3 text-[1.9rem] leading-none font-medium md:text-[2.3rem]">{t.v}</p>
                <p className="mt-2 text-[0.62rem] font-semibold tracking-widest text-foam/45 uppercase">{t.l}</p>
              </motion.div>
            ))}
          </Stagger>
        </div>
      </section>

      {/* ledger */}
      <section className="mx-auto max-w-7xl px-5 py-16 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            overline={`FY ${totals.financialYear} tax ledger`}
            title={
              <>
                Every rupee, <em className="display-italic text-leaf">receipt-stamped</em>
              </>
            }
            sub="Download any 80G certificate — generated on payment success, verifiable any time."
          />
          <Link href="/explore" className="group flex items-center gap-2 rounded-full bg-night px-6 py-3.5 text-[0.85rem] font-semibold text-foam transition-all hover:bg-saffron">
            Give again <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </div>

        {ledger.length === 0 ? (
          <div className="mt-10 rounded-[1.4rem] border border-dashed border-ink/20 bg-cream/60 p-16 text-center">
            <HandHeart className="mx-auto h-8 w-8 text-ink/30" />
            <p className="font-display mt-4 text-2xl text-ink/55">Your ledger is a blank page — for now.</p>
            <Link href="/explore" className="mt-6 inline-block rounded-full bg-marigold px-7 py-3.5 text-[0.85rem] font-bold text-night hover:bg-marigold-2">
              Find your first need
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
                    <Download className="h-3.5 w-3.5" /> 80G PDF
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
            Filing tip: your deductible total of <span className="font-bold text-ink">{inrFromPaise(totals.eligible80gInPaise)}</span> qualifies
            under Section 80G for FY {totals.financialYear}. Keep the PAN on each receipt consistent with your ITR{ledger.some((r) => !r.donorPan) ? " — a few of yours are missing a PAN, add it at checkout next time" : ""}.
          </p>
        </div>
      </section>
    </div>
  );
}
