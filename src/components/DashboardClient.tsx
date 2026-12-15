"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BadgeCheck,
  Camera,
  Download,
  HandHeart,
  IndianRupee,
  Layers,
  MapPin,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Star,
  Timer,
  TrendingUp,
} from "lucide-react";
import { daysLeft, formatDate, inrFromPaise } from "@/lib/format";
import type { NeedStatus } from "@/lib/constants";
import NgoUtilizationUploadModal, { type ProofNeed } from "./NgoUtilizationUploadModal";
import NgoUtilizationReportModal, { type ReportNeed } from "./NgoUtilizationReportModal";
import { ProgressBar, SectionHeading, StatusPill, UrgencyBadge, VerifiedChip } from "./ui-bits";
import { Stagger, staggerItem } from "./motion";

interface DashboardData {
  ngo: { id: string; name: string; registeredName: string; city: string; isVerified: boolean; badge: string; mission: string };
  verification: { id: string; status: string; rejectionReason: string | null; aiFuzzyMatchScore: number | null } | null;
  stats: {
    openNeeds: number;
    awaitingProof: number;
    closedNeeds: number;
    raisedInPaise: number;
    deliveredUnits: number;
    volunteerHours: number;
  };
  needs: Array<{
    id: string;
    title: string;
    category: string;
    urgency: "HIGH" | "MEDIUM" | "LOW";
    status: NeedStatus;
    quantityRequired: number;
    quantityFulfilled: number;
    unit: string;
    fulfillmentPct: number;
    locationCity: string;
    deadline: string | null;
    proofDueAt: string | null;
    proofInvoicesUrl: string[];
    proofPhotosUrl: string[];
    raisedInPaise: number;
    isAtRisk?: boolean;
  }>;
  donations: Array<{
    id: string;
    needTitle: string;
    amountInPaise: number;
    units: number;
    status: string;
    donorName: string | null;
    receiptNumber: string | null;
    is80gIssued: boolean;
    createdAt: string;
  }>;
  volunteers: Array<{
    id: string;
    volunteerName: string;
    city: string | null;
    needTitle: string;
    status: string;
    matchScore: number | null;
    loggedHours: number;
    rating: number | null;
  }>;
}

export default function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [proofNeed, setProofNeed] = useState<ProofNeed | null>(null);
  const [reportNeed, setReportNeed] = useState<ReportNeed | null>(null);
  const [ratingBusy, setRatingBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError("");
    setUnauthenticated(false);
    try {
      const res = await fetch("/api/ngo/dashboard");
      const payload = await res.json();
      if (res.status === 401) {
        setUnauthenticated(true);
        return;
      }
      if (!res.ok) throw new Error(payload.error ?? "Could not load the NGO dashboard");
      setData(payload);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load the NGO dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function rateMatch(id: string, rating: number) {
    setRatingBusy(id);
    setFeedback("");
    try {
      const res = await fetch(`/api/volunteer/match/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not save the rating");
      setFeedback("Volunteer feedback saved successfully.");
      await load();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not save the rating");
    } finally {
      setRatingBusy(null);
    }
  }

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
        <div className="mx-auto grid min-h-[80dvh] max-w-xl place-items-center px-5 pt-28 text-center">
          <div>
            <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-marigold/15 text-saffron">
              <ShieldAlert className="h-7 w-7" />
            </div>
            <p className="font-display mt-6 text-3xl font-medium text-balance">The NGO portal requires an organisation account.</p>
            <p className="mt-3 text-sm leading-relaxed text-ink/55">
              Sign in with the account that owns your NGO — or register and complete verification to create one.
            </p>
            <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
              <Link href="/login?next=/ngo/dashboard" className="rounded-full bg-night px-7 py-3.5 text-sm font-semibold text-foam hover:bg-saffron">
                Sign in
              </Link>
              <Link href="/register?next=/ngo/verify" className="rounded-full border border-ink/15 px-7 py-3.5 text-sm font-semibold hover:border-ink/35">
                Register your NGO
              </Link>
            </div>
          </div>
        </div>
      );
    }
    return (
      <div role={loadError ? "alert" : undefined} className="mx-auto max-w-xl px-5 pt-40 pb-24 text-center">
        <p className="font-display text-2xl text-ink/60">{loadError ? "The dashboard could not be loaded." : "No NGO profile found yet."}</p>
        <p className="mt-2 text-sm text-ink/50">{loadError || "Complete verification to create your organisation profile."}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          {loadError && <button type="button" onClick={load} className="rounded-full border border-ink/15 px-6 py-3 text-sm font-semibold hover:border-ink/35">Try again</button>}
          <Link href="/ngo/verify" className="rounded-full bg-night px-6 py-3 text-sm font-semibold text-foam hover:bg-saffron">
            Start verification
          </Link>
        </div>
      </div>
    );
  }

  const { ngo, verification, stats } = data;
  const proofWindowNeed = data.needs.find((n) => n.status === "PROOF_PENDING");

  return (
    <section className="relative">
      {/* header */}
      <div className="border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-32 pb-10 md:pt-40">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div>
              <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">NGO portal</p>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <h1 className="font-display text-4xl font-medium tracking-tight md:text-5xl">{ngo.name}</h1>
                <VerifiedChip verified={ngo.isVerified} badge={ngo.badge} />
              </div>
              <p className="mt-3 flex items-center gap-2 text-sm text-ink/55">
                <MapPin className="h-3.5 w-3.5 text-saffron" /> {ngo.city} · {ngo.mission}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {!ngo.isVerified && (
                <Link
                  href="/ngo/verify"
                  className="flex items-center gap-2 rounded-full border border-terra/40 bg-terra/10 px-5 py-3 text-[0.82rem] font-bold text-terra transition-all hover:bg-terra hover:text-foam shadow-sm"
                >
                  <ShieldCheck className="h-4 w-4" /> Complete Verification
                </Link>
              )}
              <Link
                href="/ngo/post-need"
                className="flex items-center gap-2 rounded-full bg-night px-6 py-3.5 text-[0.85rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift"
              >
                <Plus className="h-4 w-4" /> Post a need
              </Link>
            </div>
          </div>

          {!ngo.isVerified && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-terra/30 bg-terra/10 p-5 shadow-card"
            >
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 place-items-center rounded-xl bg-terra text-foam">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-ink">Action Required: Complete NGO Verification</h3>
                  <p className="text-xs text-ink/70">
                    Upload your 80G certificate, PAN, and Bank proof to unlock monetary (FUNDS) campaigns, Direct UPI QR donations, and instant 80G tax receipt issuance.
                  </p>
                </div>
              </div>
              <Link
                href="/ngo/verify"
                className="flex items-center gap-2 rounded-full bg-terra px-6 py-2.5 text-xs font-bold text-foam hover:bg-terra/90 shadow-sm"
              >
                <ShieldCheck className="h-4 w-4" /> {verification ? "Check / Update Verification" : "Start Verification Now"}
              </Link>
            </motion.div>
          )}

          {verification && verification.status !== "VERIFIED" && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-4 flex items-start gap-3 rounded-2xl border border-marigold/40 bg-marigold/10 px-5 py-4 text-[0.83rem] text-ink/75"
            >
              <ShieldAlert className="mt-0.5 h-4.5 w-4.5 shrink-0 text-saffron" />
              <p>
                <span className="font-bold">Verification {verification.status.replace(/_/g, " ")}</span> — you can post goods and
                volunteering needs now; monetary (FUNDS) requests and 80G issuance unlock once an admin approves your file.
                {verification.rejectionReason && <span className="block mt-1 text-terra">Reason noted: {verification.rejectionReason}</span>}
              </p>
            </motion.div>
          )}

          {proofWindowNeed && (
            <motion.button
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => setProofNeed(proofWindowNeed)}
              className="mt-4 flex w-full items-center justify-between rounded-2xl border border-terra/30 bg-terra/8 px-5 py-4 text-left transition-all hover:bg-terra/12"
            >
              <span className="flex items-center gap-3 text-[0.83rem] font-medium text-terra">
                <Timer className="h-4.5 w-4.5" />
                <span>
                  “{proofWindowNeed.title}” hit 100% — utilization proof due in{" "}
                  <span className="font-bold">{daysLeft(proofWindowNeed.proofDueAt)} days</span>.
                </span>
              </span>
              <span className="flex items-center gap-1 text-[0.78rem] font-bold text-terra">
                Upload now <ArrowUpRight className="h-4 w-4" />
              </span>
            </motion.button>
          )}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-12 md:px-8">
        {feedback && (
          <div role="status" className={`mb-6 rounded-xl border px-4 py-3 text-sm font-medium ${feedback.includes("successfully") ? "border-leaf/25 bg-leaf/10 text-leaf" : "border-terra/25 bg-terra/10 text-terra"}`}>
            {feedback}
          </div>
        )}
        {/* stat tiles */}
        <Stagger className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {[
            { label: "Open needs", value: stats.openNeeds, icon: Layers, tone: "text-ink" },
            { label: "Awaiting proof", value: stats.awaitingProof, icon: Camera, tone: "text-terra" },
            { label: "Closed verified", value: stats.closedNeeds, icon: BadgeCheck, tone: "text-leaf" },
            { label: "Raised", value: inrFromPaise(stats.raisedInPaise), icon: IndianRupee, tone: "text-saffron", raw: true },
            { label: "Units delivered", value: stats.deliveredUnits.toLocaleString("en-IN"), icon: TrendingUp, tone: "text-leaf", raw: true },
            { label: "Volunteer hours", value: stats.volunteerHours, icon: HandHeart, tone: "text-ink" },
          ].map((t) => (
            <motion.div key={t.label} variants={staggerItem} className="rounded-2xl border border-ink/10 bg-cream p-5 shadow-card">
              <t.icon className={`h-4.5 w-4.5 ${t.tone}`} />
              <p className="font-display mt-3 text-[1.7rem] leading-none font-medium">{t.value}</p>
              <p className="mt-1.5 text-[0.62rem] font-semibold tracking-widest text-ink/45 uppercase">{t.label}</p>
            </motion.div>
          ))}
        </Stagger>

        <div className="mt-12 grid gap-10 xl:grid-cols-[1.5fr_1fr]">
          {/* needs */}
          <div>
            <SectionHeading overline="Lifecycle board" title="Needs in flight" />
            <div className="mt-7 space-y-3.5">
              {data.needs.length === 0 && (
                <p className="rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-8 text-center text-sm text-ink/50">
                  Nothing posted yet — your first need is one sentence away.
                </p>
              )}
              {data.needs.map((n) => {
                const proofLeft = daysLeft(n.proofDueAt);
                return (
                  <motion.div
                    key={n.id}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    className="rounded-2xl border border-ink/10 bg-cream p-5 shadow-card transition-all hover:shadow-lift"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <UrgencyBadge urgency={n.urgency} />
                        <StatusPill status={n.status} />
                        {n.isAtRisk && (
                          <span className="rounded-full bg-terra/12 px-2 py-0.5 text-[0.62rem] font-bold tracking-wide text-terra uppercase">
                            At-Risk (ML)
                          </span>
                        )}
                      </div>
                      <span className="text-[0.7rem] text-ink/45">{n.locationCity} · due {formatDate(n.deadline)}</span>
                    </div>
                    <p className="font-display mt-3 text-[1.1rem] leading-snug font-medium">{n.title}</p>
                    <div className="mt-3 flex items-center gap-3">
                      <ProgressBar pct={n.fulfillmentPct} tone={n.fulfillmentPct >= 100 ? "leaf" : "marigold"} />
                      <span className="shrink-0 text-[0.74rem] font-semibold text-ink/60">
                        {n.quantityFulfilled.toLocaleString("en-IN")}/{n.quantityRequired.toLocaleString("en-IN")} {n.unit}s
                      </span>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-ink/8 pt-3.5">
                      <span className="text-[0.72rem] text-ink/50">
                        {n.raisedInPaise > 0 ? `${inrFromPaise(n.raisedInPaise)} routed here` : "No funds routed yet"}
                      </span>
                      {n.status === "PROOF_PENDING" && (
                        <button
                          onClick={() => setProofNeed(n)}
                          className="flex items-center gap-1.5 rounded-full bg-terra px-4 py-2 text-[0.72rem] font-bold text-foam transition-all hover:shadow-lift"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          Upload proof{proofLeft != null && ` · ${proofLeft}d left`}
                        </button>
                      )}
                      {n.status === "CLOSED_VERIFIED" && (
                        <button
                          onClick={() => setReportNeed({ ...n, proofInvoicesUrl: n.proofInvoicesUrl ?? [], proofPhotosUrl: n.proofPhotosUrl ?? [] })}
                          className="flex items-center gap-1.5 rounded-full bg-leaf/10 px-4 py-2 text-[0.72rem] font-bold text-leaf transition-all hover:bg-leaf hover:text-foam"
                        >
                          <ShieldCheck className="h-3.5 w-3.5" /> View utilization report
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* donations + volunteers */}
          <div className="space-y-10">
            <div>
              <SectionHeading overline="Payments" title="Donations & 80G" />
              <div className="mt-7 space-y-2.5">
                {data.donations.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-6 text-center text-[0.8rem] text-ink/50">
                    Donations appear the moment a payment signature verifies.
                  </p>
                )}
                {data.donations.map((d) => (
                  <div key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-ink/8 bg-cream px-4 py-3">
                    <div className="min-w-0">
                      <p className="truncate text-[0.82rem] font-semibold">{d.donorName ?? "Donor"}</p>
                      <p className="truncate text-[0.68rem] text-ink/45">{d.needTitle}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <p className="text-[0.85rem] font-bold">{inrFromPaise(d.amountInPaise)}</p>
                        <p className={`text-[0.6rem] font-bold tracking-widest uppercase ${d.status === "SUCCESS" ? "text-leaf" : "text-ink/40"}`}>
                          {d.status}
                        </p>
                      </div>
                      {d.is80gIssued && d.receiptNumber && (
                        <a
                          href={`/api/donation/${d.id}/receipt`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`80G ${d.receiptNumber}`}
                          className="grid h-8 w-8 place-items-center rounded-full bg-marigold/15 text-saffron transition-all hover:bg-marigold hover:text-night"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <SectionHeading overline="People" title="Volunteer matches" />
              <div className="mt-7 space-y-2.5">
                {data.volunteers.length === 0 && (
                  <p className="rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-6 text-center text-[0.8rem] text-ink/50">
                    Skilled volunteers matched by the engine will land here.
                  </p>
                )}
                {data.volunteers.map((v) => (
                  <div key={v.id} className="rounded-xl border border-ink/8 bg-cream px-4 py-3">
                    <div className="flex items-center justify-between">
                      <p className="text-[0.82rem] font-semibold">{v.volunteerName}</p>
                      <span className="rounded-full bg-leaf/10 px-2.5 py-0.5 text-[0.62rem] font-bold text-leaf">
                        {v.matchScore != null ? `${Math.round(v.matchScore)}% match` : v.status}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[0.68rem] text-ink/45">
                      {v.needTitle} · {v.loggedHours}h logged · {v.status}
                    </p>
                    {v.status === "COMPLETED" && (
                      <div className="mt-1.5 flex items-center gap-1">
                        {Array.from({ length: 5 }).map((_, i) => {
                          const val = i + 1;
                          const interactive = v.rating == null;
                          return (
                            <button
                              key={val}
                              disabled={!interactive || ratingBusy === v.id}
                              onClick={() => rateMatch(v.id, val)}
                              title={interactive ? `Rate ${val} star${val > 1 ? "s" : ""}` : "Rated"}
                              className={interactive ? "transition-transform hover:scale-125" : "cursor-default"}
                            >
                              <Star className={`h-3.5 w-3.5 ${(v.rating ?? 0) >= val ? "fill-marigold text-marigold" : interactive ? "fill-ink/10 text-ink/25" : "fill-ink/10 text-ink/10"}`} />
                            </button>
                          );
                        })}
                        {v.rating == null && <span className="ml-1 text-[0.58rem] font-semibold text-ink/40">rate this volunteer</span>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <NgoUtilizationUploadModal need={proofNeed} onClose={() => setProofNeed(null)} onUploaded={load} />
      <NgoUtilizationReportModal need={reportNeed} onClose={() => setReportNeed(null)} />
    </section>
  );
}
