"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Check,
  FileText,
  Landmark,
  Loader2,
  ShieldCheck,
  Stamp,
  X,
} from "lucide-react";
import { formatDate } from "@/lib/format";
import { ScoreRing, SectionHeading } from "./ui-bits";

interface QueueItem {
  id: string;
  status: string;
  darpanId: string | null;
  panNumber: string | null;
  bankIfsc: string | null;
  bankAccountNumber: string | null;
  bankAccountHolderName: string | null;
  aiFuzzyMatchScore: number | null;
  aiOcrText: string | null;
  rejectionReason: string | null;
  createdAt: string;
  ngo: {
    id: string;
    name: string;
    registeredName: string;
    mission: string;
    city: string;
    isVerified: boolean;
    badge: string;
  };
}

const DOC_TABS = [
  { key: "80g", label: "80G Certificate" },
  { key: "pan", label: "PAN Card" },
  { key: "reg", label: "Registration" },
  { key: "cheque", label: "Bank Proof" },
] as const;

const REJECT_REASONS = [
  "Bank holder name mismatch",
  "PAN / Darpan could not be verified",
  "80G certificate expired",
  "Document illegible",
];

export default function AdminClient() {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [docTab, setDocTab] = useState<(typeof DOC_TABS)[number]["key"]>("80g");
  const [modal, setModal] = useState<"approve" | "reject" | "request" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/verifications");
      if (res.status === 401) {
        setUnauthenticated(true);
        return;
      }
      const data = await res.json();
      const list: QueueItem[] = data.verifications ?? [];
      setItems(list);
      setSelectedId((cur) => cur ?? list.find((i) => i.status === "PENDING_VERIFICATION")?.id ?? list[0]?.id ?? null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = items.find((i) => i.id === selectedId) ?? null;
  const pending = items.filter((i) => i.status === "PENDING_VERIFICATION" || i.status === "RESUBMISSION_REQUIRED").length;

  if (!loading && unauthenticated) {
    return (
      <section className="mx-auto grid min-h-[80dvh] max-w-xl place-items-center px-5 pt-32 text-center">
        <div>
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-terra/12 text-terra">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="font-display mt-6 text-3xl font-medium text-balance">Operations area — restricted.</h1>
          <p className="mt-3 text-sm leading-relaxed text-ink/55">
            Verification files contain applicant identity data. Sign in with an operations account to open the queue.
          </p>
          <Link href={`/login?next=/admin/verifications`} className="mt-7 inline-block rounded-full bg-night px-7 py-3.5 text-sm font-semibold text-cream hover:bg-saffron">
            Sign in to continue
          </Link>
        </div>
      </section>
    );
  }

  async function review(action: "APPROVE" | "REJECT" | "REQUEST_RESUBMISSION") {
    if (!selected) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/verifications/${selected.id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason: action === "APPROVE" ? undefined : reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Review failed");
      setModal(null);
      setReason("");
      setToast(
        action === "APPROVE"
          ? `${selected.ngo.name} verified — badge issued & audit logged`
          : action === "REJECT"
            ? "Rejected — alert email dispatched"
            : "Changes requested — file sent back to the NGO",
      );
      setTimeout(() => setToast(""), 5200);
      await load();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Review failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="relative">
      <div className="border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-32 pb-10 md:pt-40">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-6 px-5 md:px-8">
          <SectionHeading
            overline="Operations console"
            title={
              <>
                The verification <em className="display-italic text-marigold">queue</em>.
              </>
            }
            sub="AI pre-screens every file before it reaches a human. Green-ring files are one-click approvals; red-ring files deserve the ledger eye."
          />
          <span className="flex items-center gap-2 rounded-full border border-marigold/50 bg-marigold/12 px-5 py-3 text-[0.78rem] font-bold text-saffron">
            <span className="h-2 w-2 animate-pulse-dot rounded-full bg-saffron" />
            {pending} awaiting review
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        {loading ? (
          <div className="grid place-items-center py-24">
            <div className="ring-track h-14 w-14 rounded-full" />
          </div>
        ) : (
          <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
            {/* queue list */}
            <div className="space-y-3">
              {items.map((item) => {
                const active = item.id === selectedId;
                return (
                  <button
                    key={item.id}
                    onClick={() => setSelectedId(item.id)}
                    className={`w-full rounded-2xl border p-4 text-left transition-all ${
                      active
                        ? "border-night bg-night text-foam shadow-lift"
                        : "border-ink/10 bg-cream shadow-card hover:-translate-y-0.5 hover:shadow-lift"
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <ScoreRing score={item.aiFuzzyMatchScore ?? 0} size={58} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.92rem] font-semibold">{item.ngo.name}</p>
                        <p className={`truncate text-[0.68rem] ${active ? "text-foam/50" : "text-ink/45"}`}>
                          {item.ngo.city} · filed {formatDate(item.createdAt)}
                        </p>
                        <StatusMini status={item.status} dark={active} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* review panel */}
            {selected ? (
              <div className="overflow-hidden rounded-[1.6rem] border border-ink/10 bg-cream shadow-card">
                {/* details */}
                <div className="grid gap-6 border-b border-ink/8 p-6 md:grid-cols-[1.2fr_0.8fr] md:p-8">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-[1.55rem] leading-tight font-medium">{selected.ngo.registeredName}</h2>
                        <p className="mt-1 flex items-center gap-1.5 text-[0.76rem] text-ink/50">
                          <Building2 className="h-3.5 w-3.5 text-saffron" /> {selected.ngo.city} · {selected.ngo.mission}
                        </p>
                      </div>
                      {selected.ngo.isVerified && (
                        <span className="flex items-center gap-1 rounded-full bg-leaf/10 px-3 py-1.5 text-[0.64rem] font-bold text-leaf uppercase">
                          <ShieldCheck className="h-3.5 w-3.5" /> Verified
                        </span>
                      )}
                    </div>
                    <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 text-[0.8rem]">
                      <Detail k="PAN" v={selected.panNumber} mono />
                      <Detail k="Darpan ID" v={selected.darpanId} mono />
                      <Detail k="Bank IFSC" v={selected.bankIfsc} mono />
                      <Detail k="Account" v={selected.bankAccountNumber ? `••••${selected.bankAccountNumber.slice(-4)}` : null} mono />
                    </div>
                    <div className="mt-5 rounded-xl bg-parch/70 px-4 py-3">
                      <p className="flex items-center gap-2 text-[0.66rem] font-bold tracking-widest text-ink/50 uppercase">
                        <Landmark className="h-3 w-3" /> Name cross-check
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.78rem]">
                        <span className="rounded-lg bg-cream px-2.5 py-1 font-semibold">{selected.ngo.registeredName}</span>
                        <span className="text-ink/35">vs</span>
                        <span className={`rounded-lg px-2.5 py-1 font-semibold ${
                          (selected.aiFuzzyMatchScore ?? 0) >= 80 ? "bg-leaf/10 text-leaf" : "bg-terra/10 text-terra"
                        }`}>
                          {selected.bankAccountHolderName ?? "—"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* AI panel */}
                  <div className="flex flex-col items-center justify-center rounded-2xl border border-ink/10 bg-paper p-6">
                    <ScoreRing score={selected.aiFuzzyMatchScore ?? 0} size={104} />
                    <p className="mt-3 text-[0.66rem] font-bold tracking-[0.22em] text-ink/45 uppercase">AI fuzzy match</p>
                    <p className={`mt-2 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.66rem] font-bold tracking-widest uppercase ${
                      (selected.aiFuzzyMatchScore ?? 0) >= 80 ? "bg-leaf/12 text-leaf" : "bg-terra/12 text-terra"
                    }`}>
                      {(selected.aiFuzzyMatchScore ?? 0) >= 80 ? (
                        <><BadgeCheck className="h-3 w-3" /> Low risk — recommend approve</>
                      ) : (
                        <><AlertTriangle className="h-3 w-3" /> High risk — review closely</>
                      )}
                    </p>
                    <p className="mt-4 w-full rounded-lg bg-night/95 px-3 py-2.5 font-mono text-[0.6rem] leading-relaxed text-marigold/80">
                      {selected.aiOcrText?.split("\n")[1]?.slice(0, 64) ?? "OCR text unavailable"}…
                    </p>
                  </div>
                </div>

                {/* doc viewer */}
                <div className="p-6 md:p-8">
                  <div className="flex flex-wrap items-center gap-2">
                    {DOC_TABS.map((t) => (
                      <button
                        key={t.key}
                        onClick={() => setDocTab(t.key)}
                        className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[0.7rem] font-semibold transition-all ${
                          docTab === t.key ? "border-night bg-night text-foam" : "border-ink/12 bg-paper text-ink/60 hover:border-ink/30"
                        }`}
                      >
                        <FileText className="h-3 w-3" /> {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="mt-4 overflow-hidden rounded-2xl border border-ink/10 bg-parch/50">
                    <iframe
                      key={`${selected.id}-${docTab}`}
                      src={`/api/docs/sample?type=${docTab}&v=${selected.id}`}
                      title="Compliance document"
                      className="h-[420px] w-full"
                    />
                  </div>

                  {selected.status === "PENDING_VERIFICATION" || selected.status === "RESUBMISSION_REQUIRED" ? (
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => setModal("approve")}
                        className="flex items-center gap-2 rounded-full bg-leaf px-7 py-3.5 text-[0.85rem] font-bold text-foam transition-all hover:bg-leaf-2 hover:shadow-lift"
                      >
                        <Stamp className="h-4 w-4" /> Approve & issue badge
                      </button>
                      <button
                        onClick={() => setModal("request")}
                        className="flex items-center gap-2 rounded-full border border-saffron/40 bg-marigold/8 px-7 py-3.5 text-[0.85rem] font-bold text-saffron transition-all hover:bg-marigold/15"
                      >
                        <FileText className="h-4 w-4" /> Request changes
                      </button>
                      <button
                        onClick={() => setModal("reject")}
                        className="flex items-center gap-2 rounded-full border border-terra/40 bg-terra/8 px-7 py-3.5 text-[0.85rem] font-bold text-terra transition-all hover:bg-terra/15"
                      >
                        <X className="h-4 w-4" /> Reject with reason
                      </button>
                    </div>
                  ) : (
                    <p className="mt-6 flex items-center gap-2 text-[0.8rem] font-medium text-ink/50">
                      {selected.status === "VERIFIED" ? (
                        <><ShieldCheck className="h-4 w-4 text-leaf" /> Approved — badge issued and audit record written.</>
                      ) : (
                        <><AlertTriangle className="h-4 w-4 text-terra" /> Rejected{selected.rejectionReason ? `: ${selected.rejectionReason}` : ""}</>
                      )}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid place-items-center rounded-[1.6rem] border border-dashed border-ink/15 bg-cream/60 py-24 text-ink/40">
                Select a file from the queue
              </div>
            )}
          </div>
        )}
      </div>

      {/* modals */}
      <AnimatePresence>
        {modal && selected && (
          <motion.div
            className="fixed inset-0 z-[70] grid place-items-center bg-night/60 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setModal(null)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.94, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ type: "spring", damping: 24, stiffness: 320 }}
              className="my-auto w-full max-w-md rounded-[1.25rem] bg-cream p-5 shadow-lift sm:rounded-[1.6rem] sm:p-7"
            >
              {modal === "approve" ? (
                <>
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-leaf/12 text-leaf">
                    <Stamp className="h-5 w-5" />
                  </div>
                  <h3 className="font-display mt-4 text-2xl font-medium">Issue the verified badge?</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/60">
                    {selected.ngo.name} will unlock monetary (FUNDS) requests, its donors will receive instant 80G
                    receipts, and an audit record will be written to the trust ledger.
                  </p>
                  <div className="mt-6 flex gap-3">
                    <button
                      onClick={() => review("APPROVE")}
                      disabled={busy}
                      className="flex flex-1 items-center justify-center gap-2 rounded-full bg-leaf py-3.5 text-sm font-bold text-foam hover:bg-leaf-2 disabled:opacity-40"
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />} Approve
                    </button>
                    <button onClick={() => setModal(null)} className="rounded-full border border-ink/15 px-6 py-3.5 text-sm font-semibold text-ink/60">
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className={`grid h-12 w-12 place-items-center rounded-full ${modal === "reject" ? "bg-terra/12 text-terra" : "bg-marigold/15 text-saffron"}`}>
                    {modal === "reject" ? <AlertTriangle className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                  </div>
                  <h3 className="font-display mt-4 text-2xl font-medium">
                    {modal === "reject" ? "Reject this file?" : "Request changes?"}
                  </h3>
                  <p className="mt-2 text-sm text-ink/60">
                    {modal === "reject"
                      ? "An alert email with the reason is dispatched immediately."
                      : "The file returns to the NGO as RESUBMISSION_REQUIRED — verification stays open, with your note attached."}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {REJECT_REASONS.map((r) => (
                      <button
                        key={r}
                        onClick={() => setReason(r)}
                        className={`rounded-full border px-3 py-1.5 text-[0.68rem] font-medium transition-all ${
                          reason === r
                            ? modal === "reject"
                              ? "border-terra bg-terra/10 text-terra"
                              : "border-saffron bg-marigold/12 text-saffron"
                            : "border-ink/12 text-ink/55 hover:border-ink/30"
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="review-note" className="mt-4 block text-[0.66rem] font-bold tracking-widest text-ink/50 uppercase">Review note</label>
                  <p className="mt-1 text-[0.7rem] text-ink/45">This exact note is stored on the record and included in the notification email.</p>
                  <textarea
                    id="review-note"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={3}
                    className="mt-2 w-full resize-none rounded-xl border border-ink/10 bg-paper p-4 text-sm outline-none focus:border-terra"
                  />
                  <div className="mt-5 flex gap-3">
                    <button
                      onClick={() => review(modal === "reject" ? "REJECT" : "REQUEST_RESUBMISSION")}
                      disabled={busy || reason.trim().length < 6}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-full py-3.5 text-sm font-bold text-foam disabled:opacity-40 ${
                        modal === "reject" ? "bg-terra hover:opacity-90" : "bg-saffron hover:bg-marigold-2 hover:text-night"
                      }`}
                    >
                      {busy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : modal === "reject" ? (
                        <X className="h-4 w-4" />
                      ) : (
                        <FileText className="h-4 w-4" />
                      )}
                      {modal === "reject" ? "Reject & notify" : "Send back for changes"}
                    </button>
                    <button onClick={() => setModal(null)} className="rounded-full border border-ink/15 px-6 py-3.5 text-sm font-semibold text-ink/60">
                      Cancel
                    </button>
                  </div>
                </>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-24 left-1/2 z-[75] flex -translate-x-1/2 items-center gap-2 rounded-full bg-night px-5 py-3 text-[0.8rem] font-medium text-foam shadow-lift"
          >
            <BadgeCheck className="h-4 w-4 text-marigold" /> {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

function Detail({ k, v, mono }: { k: string; v: string | null; mono?: boolean }) {
  return (
    <div>
      <p className="text-[0.6rem] font-bold tracking-widest text-ink/40 uppercase">{k}</p>
      <p className={`mt-0.5 font-semibold ${mono ? "font-mono text-[0.78rem]" : ""}`}>{v ?? "—"}</p>
    </div>
  );
}

function StatusMini({ status, dark }: { status: string; dark?: boolean }) {
  const map: Record<string, [string, string]> = {
    PENDING_VERIFICATION: ["#E39A2D", "Pending review"],
    RESUBMISSION_REQUIRED: ["#C97A2B", "Resubmission"],
    VERIFIED: ["#3E7C59", "Verified"],
    REJECTED: ["#C4553B", "Rejected"],
    DRAFT: ["#8A8577", "Draft"],
  };
  const [color, label] = map[status] ?? ["#8A8577", status];
  return (
    <span className="mt-1 inline-flex items-center gap-1.5 text-[0.66rem] font-bold tracking-wider uppercase" style={{ color: dark ? "#EFB04A" : color }}>
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}
