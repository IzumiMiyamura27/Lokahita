"use client";

import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BadgeCheck,
  Camera,
  Download,
  HandHeart,
  ImagePlus,
  IndianRupee,
  Layers,
  Loader2,
  MapPin,
  PenLine,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Star,
  Timer,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import { daysLeft, formatDate, inrFromPaise } from "@/lib/format";
import { CITIES } from "@/lib/constants";
import type { NeedStatus } from "@/lib/constants";
import NgoUtilizationUploadModal, { type ProofNeed } from "./NgoUtilizationUploadModal";
import NgoUtilizationReportModal, { type ReportNeed } from "./NgoUtilizationReportModal";
import { ProgressBar, StatusPill, UrgencyBadge, VerifiedChip } from "./ui-bits";
import { Stagger, staggerItem } from "./motion";

const DEFAULT_COVER_URL =
  "https://images.pexels.com/photos/6646952/pexels-photo-6646952.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1400";

interface DashboardData {
  ngo: { id: string; name: string; registeredName: string; city: string; isVerified: boolean; badge: string; mission: string; description: string; coverImageUrl: string | null };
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
  const [coverBusy, setCoverBusy] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editName, setEditName] = useState("");
  const [editMission, setEditMission] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCity, setEditCity] = useState("");
  const coverInputRef = useRef<HTMLInputElement>(null);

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

  async function updateCover(file: File | null) {
    setCoverBusy(true);
    setFeedback("");
    try {
      let res: Response;
      if (file) {
        const form = new FormData();
        form.append("file", file);
        res = await fetch("/api/ngo/cover", { method: "POST", body: form });
      } else {
        res = await fetch("/api/ngo/cover", { method: "DELETE" });
      }
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not update the cover photo");
      setData((prev) => (prev ? { ...prev, ngo: { ...prev.ngo, coverImageUrl: payload.coverImageUrl } } : prev));
      setFeedback(file ? "Cover photo updated successfully." : "Cover photo removed successfully.");
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not update the cover photo");
    } finally {
      setCoverBusy(false);
      if (coverInputRef.current) coverInputRef.current.value = "";
    }
  }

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

  function openEditModal() {
    if (!data) return;
    setEditName(data.ngo.name);
    setEditMission(data.ngo.mission);
    setEditDescription(data.ngo.description);
    setEditCity(data.ngo.city);
    setEditModalOpen(true);
  }

  async function saveOrgDetails() {
    setEditBusy(true);
    setFeedback("");
    try {
      const res = await fetch("/api/ngo/dashboard", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          mission: editMission,
          description: editDescription,
          city: editCity,
        }),
      });
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not update organisation details");
      setFeedback("Organisation details updated successfully.");
      setEditModalOpen(false);
      await load();
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Could not update organisation details");
    } finally {
      setEditBusy(false);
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
      {/* header with NGO background image */}
      <div className={`relative overflow-hidden border-b border-ink/10 pt-28 pb-10 md:pt-32 ${ngo.coverImageUrl ? "min-h-[26rem]" : ""}`}>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-cover bg-center ${ngo.coverImageUrl ? "" : "opacity-20"}`}
          style={{ backgroundImage: `url('${ngo.coverImageUrl ?? DEFAULT_COVER_URL}')` }}
        />
        {ngo.coverImageUrl ? (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-b from-paper via-paper/75 to-transparent" />
            <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-b from-transparent to-paper" />
          </>
        ) : (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-b from-paper/85 via-paper/80 to-paper" />
        )}
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <div className="flex justify-end">
            <div className="flex max-w-full flex-nowrap items-center gap-2 overflow-x-auto rounded-full border border-ink/10 bg-paper/85 p-1.5 shadow-card backdrop-blur">
              <input
                ref={coverInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) updateCover(file);
                }}
              />
              <button
                type="button"
                disabled={coverBusy}
                onClick={() => coverInputRef.current?.click()}
                className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-[0.8rem] font-semibold shadow-sm backdrop-blur transition-all disabled:opacity-60 bg-paper text-ink hover:bg-cream"
              >
                <ImagePlus className="h-4 w-4" /> {coverBusy ? "Uploading…" : ngo.coverImageUrl ? "Change cover photo" : "Add cover photo"}
              </button>
              {ngo.coverImageUrl && (
                <button
                  type="button"
                  disabled={coverBusy}
                  onClick={() => updateCover(null)}
                  title="Remove cover photo"
                  aria-label="Remove cover photo"
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-paper text-ink/60 shadow-sm transition-all hover:text-terra disabled:opacity-60"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              {!ngo.isVerified && (
                <Link href="/ngo/verify" className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-[0.8rem] font-semibold shadow-sm backdrop-blur transition-all disabled:opacity-60 bg-terra/10 font-bold text-terra hover:bg-terra hover:text-foam">
                  <ShieldCheck className="h-4 w-4" /> Complete Verification
                </Link>
              )}
              <Link href="/ngo/post-need" className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-[0.8rem] font-semibold shadow-sm backdrop-blur transition-all disabled:opacity-60 bg-night text-foam hover:bg-saffron">
                <Plus className="h-4 w-4" /> Post a need
              </Link>
            </div>
          </div>

          <div className={`inline-block max-w-full ${ngo.coverImageUrl ? "mt-40 rounded-2xl bg-paper/85 px-6 py-5 shadow-card backdrop-blur" : "mt-6"}`}>
            <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">NGO portal</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h1 className="font-display text-4xl font-medium tracking-tight md:text-5xl">{ngo.name}</h1>
              <VerifiedChip verified={ngo.isVerified} badge={ngo.badge} />
            </div>
            <p className="mt-3 flex items-center gap-2 text-sm text-ink/70">
              <MapPin className="h-3.5 w-3.5 text-saffron" /> {ngo.city} · {ngo.mission}
            </p>
            {ngo.description && (
              <p className="mt-2 text-sm leading-relaxed text-ink/60">{ngo.description}</p>
            )}
          </div>

          {!ngo.isVerified && verification?.status !== "PENDING_VERIFICATION" && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-terra/30 bg-paper/90 p-5 shadow-card backdrop-blur"
            >
              <div className="flex items-center gap-3">
                <div className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-terra text-foam">
                  <ShieldAlert className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-ink">Action Required: Complete NGO Verification</h3>
                  <p className="text-xs text-ink/70">
                    Upload your 80G certificate, PAN, and Bank proof to unlock need publishing, monetary (FUNDS) campaigns, and instant 80G tax receipts.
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

          {verification && verification.status === "PENDING_VERIFICATION" && !ngo.isVerified && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-marigold/60 border-l-4 border-l-saffron bg-paper px-5 py-4 text-[0.9rem] font-medium text-ink shadow-card"
            >
              <div className="flex items-center gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-saffron text-foam">
                  <ShieldAlert className="h-5 w-5" />
                </span>
                <p>
                  <strong className="font-bold text-saffron">Verification Awaited</strong> — your compliance documents are under admin review. Need publishing will unlock once approved.
                </p>
              </div>
              <Link
                href="/ngo/verify"
                className="rounded-full border border-marigold/50 bg-paper px-4 py-2 text-xs font-semibold text-ink hover:border-marigold"
              >
                Verification status
              </Link>
            </motion.div>
          )}

          {proofWindowNeed && (
            <motion.button
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => setProofNeed(proofWindowNeed)}
              className="mt-4 flex w-full items-center justify-between rounded-2xl border border-terra/30 bg-paper/90 px-5 py-4 text-left shadow-card backdrop-blur transition-all hover:bg-paper"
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

        {/* About the organisation */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-ink/10 bg-paper/60 p-6 shadow-card md:p-8"
        >
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/8 pb-5">
            <div>
              <p className="flex items-center gap-3 text-[0.7rem] font-semibold tracking-[0.32em] text-saffron uppercase">
                <span className="h-px w-8 bg-saffron/50" />
                About this organisation
              </p>
              <h2 className="font-display mt-2 text-2xl font-medium md:text-3xl">{ngo.name}</h2>
            </div>
            <button
              type="button"
              onClick={openEditModal}
              className="flex items-center gap-2 rounded-full border border-ink/15 bg-cream px-4 py-2 text-[0.78rem] font-semibold text-ink transition-all hover:border-marigold hover:bg-marigold/10"
            >
              <PenLine className="h-3.5 w-3.5" /> Edit details
            </button>
          </header>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <div className="md:col-span-2">
              <p className="text-[0.68rem] font-semibold tracking-widest text-ink/45 uppercase">About us</p>
              <p className="mt-2 text-sm leading-relaxed text-ink/80">{ngo.description || ngo.mission}</p>
            </div>
            <div>
              <p className="text-[0.68rem] font-semibold tracking-widest text-ink/45 uppercase">Mission</p>
              <p className="mt-2 text-sm leading-relaxed text-ink/80">{ngo.mission}</p>
            </div>
            <div>
              <p className="text-[0.68rem] font-semibold tracking-widest text-ink/45 uppercase">Location</p>
              <p className="mt-2 flex items-center gap-2 text-sm text-ink/80">
                <MapPin className="h-4 w-4 text-saffron" /> {ngo.city}
              </p>
            </div>
            <div>
              <p className="text-[0.68rem] font-semibold tracking-widest text-ink/45 uppercase">Registered legal name</p>
              <p className="mt-2 text-sm text-ink/80">{ngo.registeredName}</p>
            </div>
            <div>
              <p className="text-[0.68rem] font-semibold tracking-widest text-ink/45 uppercase">Verification status</p>
              <div className="mt-2 flex items-center gap-2">
                <VerifiedChip verified={ngo.isVerified} badge={ngo.badge} />
                <span className="text-sm text-ink/60">
                  {ngo.isVerified ? "Verified and can receive donations" : "Verification pending"}
                </span>
              </div>
            </div>
          </div>
        </motion.div>

        <div className="mt-12 space-y-8">
          <DashboardPanel overline="Lifecycle board" title="Needs in flight" count={data.needs.length}>
            {data.needs.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-8 text-center text-sm text-ink/50">
                Nothing posted yet — your first need is one sentence away.
              </p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {data.needs.map((n) => {
                  const proofLeft = daysLeft(n.proofDueAt);
                  return (
                    <motion.div
                      key={n.id}
                      initial={{ opacity: 0, y: 16 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      className="flex h-full flex-col rounded-2xl border border-ink/10 bg-cream p-5 shadow-card transition-all hover:shadow-lift"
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
                      <div className="mt-3 mb-4 flex items-center gap-3">
                        <ProgressBar pct={n.fulfillmentPct} tone={n.fulfillmentPct >= 100 ? "leaf" : "marigold"} />
                        <span className="shrink-0 text-[0.74rem] font-semibold text-ink/60">
                          {n.quantityFulfilled.toLocaleString("en-IN")}/{n.quantityRequired.toLocaleString("en-IN")} {n.unit}s
                        </span>
                      </div>
                      <div className="mt-auto flex items-center justify-between border-t border-ink/8 pt-3.5">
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
            )}
          </DashboardPanel>

          <DashboardPanel overline="Payments" title="Donations & receipts" count={data.donations.length}>
            {data.donations.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-6 text-center text-[0.8rem] text-ink/50">
                Donations appear the moment a payment signature verifies.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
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
                      {d.receiptNumber && (
                        <a
                          href={`/api/donation/${d.id}/receipt`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Donation receipt ${d.receiptNumber}`}
                          className="grid h-8 w-8 place-items-center rounded-full bg-marigold/15 text-saffron transition-all hover:bg-marigold hover:text-night"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </DashboardPanel>

          <DashboardPanel overline="People" title="Volunteer matches" count={data.volunteers.length}>
            {data.volunteers.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ink/15 bg-cream/60 p-6 text-center text-[0.8rem] text-ink/50">
                Skilled volunteers matched by the engine will land here.
              </p>
            ) : (
              <div className="grid gap-3 md:grid-cols-2">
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
            )}
          </DashboardPanel>
        </div>
      </div>

      <NgoUtilizationUploadModal need={proofNeed} onClose={() => setProofNeed(null)} onUploaded={load} />
      <NgoUtilizationReportModal need={reportNeed} onClose={() => setReportNeed(null)} />

      {/* Edit organisation details modal */}
      <AnimatePresence>
        {editModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-night/60 backdrop-blur-sm"
            onClick={() => setEditModalOpen(false)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg rounded-3xl border border-ink/10 bg-paper p-6 shadow-lift md:p-8"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-medium">Edit organisation details</h3>
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="grid h-8 w-8 place-items-center rounded-full bg-ink/5 text-ink/60 transition-colors hover:bg-ink/10 hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="mt-6 space-y-4">
                <div>
                  <label className="mb-1.5 block text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">Public name</label>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm font-medium outline-none focus:border-marigold"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">Mission (one line)</label>
                  <input
                    type="text"
                    value={editMission}
                    onChange={(e) => setEditMission(e.target.value)}
                    className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm font-medium outline-none focus:border-marigold"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">About us (3-4 lines)</label>
                  <textarea
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    rows={4}
                    className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm font-medium outline-none focus:border-marigold resize-none"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">City</label>
                  <select
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    className="w-full rounded-xl border border-ink/10 bg-cream px-4 py-3 text-sm font-medium outline-none focus:border-marigold"
                  >
                    {CITIES.map((c) => (
                      <option key={c.name}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="mt-6 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="rounded-full border border-ink/15 px-6 py-2.5 text-[0.8rem] font-semibold text-ink transition-colors hover:border-ink/35"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveOrgDetails}
                  disabled={editBusy}
                  className="flex items-center gap-2 rounded-full bg-night px-6 py-2.5 text-[0.8rem] font-semibold text-foam transition-all hover:bg-saffron disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {editBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Save changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function DashboardPanel({ overline, title, count, children }: { overline: string; title: string; count: number; children: ReactNode }) {
  return (
    <section className="rounded-3xl border border-ink/10 bg-paper/60 p-6 shadow-card md:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-ink/8 pb-5">
        <div>
          <p className="flex items-center gap-3 text-[0.7rem] font-semibold tracking-[0.32em] text-saffron uppercase">
            <span className="h-px w-8 bg-saffron/50" />
            {overline}
          </p>
          <h2 className="font-display mt-2 text-2xl font-medium md:text-3xl">{title}</h2>
        </div>
        <span className="rounded-full border border-ink/10 bg-cream px-3 py-1 text-[0.7rem] font-semibold text-ink/55">
          {count} {count === 1 ? "entry" : "entries"}
        </span>
      </header>
      <div className="mt-6">{children}</div>
    </section>
  );
}
