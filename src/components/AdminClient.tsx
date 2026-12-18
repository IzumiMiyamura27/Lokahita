"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  BadgeCheck,
  Building2,
  Check,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Landmark,
  Loader2,
  QrCode,
  Search,
  ShieldCheck,
  Stamp,
  UploadCloud,
  X,
} from "lucide-react";
import { formatDate, inr } from "@/lib/format";
import { ScoreRing, SectionHeading } from "./ui-bits";

interface QueueItem {
  id: string;
  status: string;
  darpanId: string | null;
  panNumber: string | null;
  bankIfsc: string | null;
  bankAccountNumber: string | null;
  bankAccountHolderName: string | null;
  doc80gUrl: string | null;
  docPanUrl: string | null;
  docRegCertUrl: string | null;
  docDarpanUrl?: string | null;
  docPassbookUrl: string | null;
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

interface OfflineDonationItem {
  donation: {
    id: string;
    amount: number;
    status: string;
    paymentMethod: string;
    utrNumber: string | null;
    screenshotUrl: string | null;
    ocrExtractedUtr: string | null;
    ocrExtractedAmount: number | null;
    ocrConfidence: number | null;
    verificationNote: string | null;
    createdAt: string;
  };
  need: {
    id: string;
    title: string;
    targetAmount: number;
  };
  ngo: {
    id: string;
    name: string;
  };
  donor: {
    id: string;
    name: string;
    email: string;
  };
}

const DOC_TABS = [
  { key: "80g", label: "80G Certificate" },
  { key: "pan", label: "PAN Card" },
  { key: "reg", label: "Registration" },
  { key: "darpan", label: "Darpan Certificate" },
  { key: "cheque", label: "Bank Proof" },
] as const;

const REJECT_REASONS = [
  "Bank holder name mismatch",
  "PAN / Darpan could not be verified",
  "80G certificate expired",
  "Document illegible",
];

export default function AdminClient() {
  const [mainTab, setMainTab] = useState<"verifications" | "offline_donations">("verifications");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [docTab, setDocTab] = useState<(typeof DOC_TABS)[number]["key"]>("80g");
  const [modal, setModal] = useState<"approve" | "reject" | "request" | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [toast, setToast] = useState("");
  const [ngoSearch, setNgoSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [cityFilter, setCityFilter] = useState<string>("ALL");

  // Offline Direct UPI donations state
  const [offlineItems, setOfflineItems] = useState<OfflineDonationItem[]>([]);
  const [offlineLoading, setOfflineLoading] = useState(false);
  const [selectedOfflineId, setSelectedOfflineId] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);
  const [reconcileResult, setReconcileResult] = useState<{
    matchedCount: number;
    processedRows: number;
    matchedUtrs: string[];
  } | null>(null);
  const [offlineRejectModal, setOfflineRejectModal] = useState(false);
  const [offlineRejectReason, setOfflineRejectReason] = useState("");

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

  const loadOffline = useCallback(async () => {
    setOfflineLoading(true);
    try {
      const res = await fetch("/api/admin/offline-donations?status=PENDING");
      if (res.status === 401 || res.status === 403) return;
      const data = await res.json();
      const list: OfflineDonationItem[] = data.donations ?? [];
      setOfflineItems(list);
      setSelectedOfflineId((cur) => cur ?? list[0]?.donation.id ?? null);
    } finally {
      setOfflineLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    loadOffline();
  }, [load, loadOffline]);

  const cities = Array.from(new Set(items.map((i) => i.ngo.city).filter(Boolean))).sort();
  const filteredItems = items.filter((item) => {
    if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
    if (cityFilter !== "ALL" && item.ngo.city !== cityFilter) return false;
    const q = ngoSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.ngo.name.toLowerCase().includes(q) ||
      item.ngo.registeredName.toLowerCase().includes(q) ||
      item.ngo.city.toLowerCase().includes(q) ||
      (item.panNumber ?? "").toLowerCase().includes(q) ||
      (item.darpanId ?? "").toLowerCase().includes(q)
    );
  });

  const selected = filteredItems.find((i) => i.id === selectedId) ?? filteredItems[0] ?? null;
  const pending = items.filter((i) => i.status === "PENDING_VERIFICATION" || i.status === "RESUBMISSION_REQUIRED").length;
  const greenPendingCount = items.filter(
    (i) => i.status === "PENDING_VERIFICATION" && (i.aiFuzzyMatchScore ?? 0) >= 85,
  ).length;

  async function bulkApproveGreen() {
    setBulkApproving(true);
    try {
      const res = await fetch("/api/admin/verifications/bulk-approve", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Bulk approve failed");
      setToast(`Bulk approved ${data.approvedCount} high-confidence NGO(s).`);
      setTimeout(() => setToast(""), 5200);
      await load();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Bulk approve failed");
    } finally {
      setBulkApproving(false);
    }
  }

  const selectedOffline = offlineItems.find((i) => i.donation.id === selectedOfflineId) ?? null;

  async function handleCsvUpload(file: File) {
    setReconciling(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/ngo/reconcile-statement", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Reconciliation failed");
      setReconcileResult({
        matchedCount: data.matchedCount,
        processedRows: data.processedRows,
        matchedUtrs: data.matchedUtrs || [],
      });
      setToast(`Auto-reconciliation complete: ${data.matchedCount} donation(s) verified & 80G minted!`);
      setTimeout(() => setToast(""), 6000);
      await loadOffline();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Statement upload failed");
    } finally {
      setReconciling(false);
    }
  }

  async function reviewOffline(id: string, action: "APPROVE" | "REJECT", reason?: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/offline-donations/${id}/review`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Review failed");
      setOfflineRejectModal(false);
      setOfflineRejectReason("");
      setToast(
        action === "APPROVE"
          ? `Direct UPI donation approved! 80G receipt issued.`
          : "Direct UPI donation rejected",
      );
      setTimeout(() => setToast(""), 5200);
      await loadOffline();
    } catch (e) {
      setToast(e instanceof Error ? e.message : "Review failed");
    } finally {
      setBusy(false);
    }
  }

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
          <Link href={`/login?next=/admin/verifications`} className="mt-7 inline-block rounded-full bg-night px-7 py-3.5 text-sm font-semibold text-foam hover:bg-saffron">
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
              ? "Rejected — review recorded"
            : "Changes requested — review recorded",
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
          <div>
            <SectionHeading
              overline="Operations console"
              title={
                <>
                  The verification <em className="display-italic text-marigold">queue</em>.
                </>
              }
              sub="AI pre-screens every file before it reaches a human. Green-ring files are one-click approvals; red-ring files deserve the ledger eye."
            />
            {/* Main console navigation tabs */}
            <div className="mt-6 flex flex-wrap gap-2">
              <button
                onClick={() => setMainTab("verifications")}
                className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-all ${
                  mainTab === "verifications"
                    ? "bg-night text-foam shadow-lift"
                    : "border border-ink/15 bg-paper text-ink/70 hover:border-ink/35"
                }`}
              >
                <ShieldCheck className="h-4 w-4 text-marigold" /> NGO Verifications ({pending})
              </button>
              <button
                onClick={() => {
                  setMainTab("offline_donations");
                  loadOffline();
                }}
                className={`flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-bold transition-all ${
                  mainTab === "offline_donations"
                    ? "bg-night text-foam shadow-lift"
                    : "border border-ink/15 bg-paper text-ink/70 hover:border-ink/35"
                }`}
              >
                <QrCode className="h-4 w-4 text-saffron" /> Direct UPI & Bank Reconcile ({offlineItems.length})
              </button>
            </div>
          </div>

          <span className="flex items-center gap-2 rounded-full border border-marigold/50 bg-marigold/12 px-5 py-3 text-[0.78rem] font-bold text-saffron">
            <span className="h-2 w-2 animate-pulse-dot rounded-full bg-saffron" />
            {mainTab === "verifications" ? `${pending} NGOs awaiting review` : `${offlineItems.length} UPI receipts awaiting review`}
          </span>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-5 py-10 md:px-8">
        {mainTab === "verifications" ? (
          loading ? (
            <div className="grid place-items-center py-24">
              <div className="ring-track h-14 w-14 rounded-full" />
            </div>
          ) : (
            <div className="space-y-6">
              {/* Search & Filter bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink/10 bg-cream p-3.5 shadow-card">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink/40" />
                  <input
                    type="text"
                    value={ngoSearch}
                    onChange={(e) => setNgoSearch(e.target.value)}
                    placeholder="Search NGO by name, city, PAN, or Darpan ID…"
                    className="w-full rounded-xl border border-ink/12 bg-paper py-2.5 pr-9 pl-10 text-sm text-ink placeholder:text-ink/40 outline-none focus:border-marigold"
                  />
                  {ngoSearch && (
                    <button
                      type="button"
                      onClick={() => setNgoSearch("")}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-3 -translate-y-1/2 text-ink/45 hover:text-ink"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: "ALL", label: "All" },
                    { key: "PENDING_VERIFICATION", label: "Pending" },
                    { key: "RESUBMISSION_REQUIRED", label: "Resubmit" },
                    { key: "VERIFIED", label: "Verified" },
                    { key: "REJECTED", label: "Rejected" },
                  ].map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => setStatusFilter(s.key)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                        statusFilter === s.key
                          ? "bg-night text-foam shadow-sm"
                          : "border border-ink/12 bg-paper text-ink/70 hover:border-marigold"
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <select
                  value={cityFilter}
                  onChange={(e) => setCityFilter(e.target.value)}
                  aria-label="Filter NGOs by city"
                  className="rounded-xl border border-ink/12 bg-paper px-3.5 py-2 text-xs font-semibold text-ink outline-none focus:border-marigold"
                >
                  <option value="ALL">All cities</option>
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>

                {greenPendingCount > 0 && (
                  <button
                    type="button"
                    onClick={bulkApproveGreen}
                    disabled={bulkApproving}
                    className="flex items-center gap-1.5 rounded-full bg-leaf px-4 py-2 text-xs font-bold text-foam transition-all hover:opacity-90 disabled:opacity-50"
                  >
                    {bulkApproving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <BadgeCheck className="h-3.5 w-3.5" />}
                    Bulk Approve Green ({greenPendingCount})
                  </button>
                )}
              </div>

              <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
              {/* queue list */}
              <div className="space-y-3">
                {filteredItems.length === 0 ? (
                  <div className="rounded-2xl border border-ink/10 bg-cream p-6 text-center shadow-card">
                    <p className="text-sm font-medium text-ink/60">No NGOs match your search or filters.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setNgoSearch("");
                        setStatusFilter("ALL");
                        setCityFilter("ALL");
                      }}
                      className="mt-3 rounded-full border border-ink/15 px-4 py-1.5 text-xs font-semibold text-saffron hover:border-marigold"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  filteredItems.map((item) => {
                  const active = selected?.id === item.id;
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
                          <p className={`mt-0.5 truncate font-mono text-[0.66rem] ${active ? "text-marigold" : "text-saffron"}`}>
                            Darpan: {item.darpanId || "Pending"}
                          </p>
                          <StatusMini status={item.status} dark={active} />
                        </div>
                      </div>
                    </button>
                  );
                }))}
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
                        <div>
                          <Detail k="Darpan ID" v={selected.darpanId} mono />
                          {selected.darpanId && (
                            <a
                              href="https://ngodarpan.gov.in/index.php/search/"
                              target="_blank"
                              rel="noreferrer"
                              className="mt-1 inline-flex items-center gap-1 text-[0.66rem] font-semibold text-saffron hover:underline"
                            >
                              Verify on NGO Darpan <ExternalLink className="h-2.5 w-2.5" />
                            </a>
                          )}
                        </div>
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
                      <p className="mt-4 w-full break-words rounded-lg bg-night/95 px-3 py-2.5 font-mono text-[0.6rem] leading-relaxed text-marigold/85">
                        {selected.aiOcrText || "OCR text unavailable"}
                      </p>
                    </div>
                  </div>

                  {/* doc viewer */}
                  <div className="p-6 md:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-3">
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
                      {(() => {
                        const docMap = {
                          "80g": selected.doc80gUrl,
                          pan: selected.docPanUrl,
                          reg: selected.docRegCertUrl,
                          darpan: selected.docDarpanUrl ?? null,
                          cheque: selected.docPassbookUrl ?? null,
                        };
                        const activeUrl = docMap[docTab];
                        return activeUrl ? (
                          <a
                            href={activeUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-full border border-ink/15 bg-paper px-3.5 py-1.5 text-[0.7rem] font-semibold text-saffron hover:border-marigold"
                          >
                            Open full file <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : null;
                      })()}
                    </div>
                    <div className="mt-4 overflow-hidden rounded-2xl border border-ink/10 bg-parch/50">
                      <DocumentPreview
                        url={
                          ({
                            "80g": selected.doc80gUrl,
                            pan: selected.docPanUrl,
                            reg: selected.docRegCertUrl,
                            darpan: selected.docDarpanUrl ?? null,
                            cheque: selected.docPassbookUrl ?? null,
                          })[docTab]
                        }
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
            </div>
          )
        ) : (
          /* Offline Direct UPI & Bank Reconcile Tab */
          <div className="space-y-6">
            {/* Auto-Reconcile Statement Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-marigold/30 bg-marigold/10 p-5 shadow-card">
              <div className="flex items-center gap-3">
                <div className="grid h-11 w-11 place-items-center rounded-xl bg-marigold text-night">
                  <FileSpreadsheet className="h-6 w-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm text-ink">Automatic Bank Statement CSV Reconciler</h3>
                  <p className="text-xs text-ink/65">
                    Upload official NGO bank statement (SBI, HDFC, ICICI, Axis). UTR credits will automatically match & mint 80G receipts with 0% fraud.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label className="flex cursor-pointer items-center gap-2 rounded-full bg-night px-5 py-2.5 text-xs font-bold text-foam transition-all hover:bg-saffron">
                  {reconciling ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                  <span>{reconciling ? "Reconciling..." : "Upload Bank Statement CSV"}</span>
                  <input
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    disabled={reconciling}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleCsvUpload(file);
                    }}
                  />
                </label>
              </div>
            </div>

            {reconcileResult && (
              <div className="rounded-xl border border-leaf/30 bg-leaf/10 p-4 text-xs text-ink">
                <p className="font-bold text-leaf flex items-center gap-1.5">
                  <BadgeCheck className="h-4 w-4" /> Reconciliation Result:
                </p>
                <p className="mt-1">
                  Processed <strong>{reconcileResult.processedRows}</strong> statement rows. Successfully matched and verified <strong>{reconcileResult.matchedCount}</strong> pending donation(s).
                </p>
              </div>
            )}

            {/* Offline donations grid */}
            {offlineLoading ? (
              <div className="grid place-items-center py-24">
                <div className="ring-track h-14 w-14 rounded-full" />
              </div>
            ) : offlineItems.length === 0 ? (
              <div className="grid place-items-center rounded-[1.6rem] border border-dashed border-ink/15 bg-cream/60 py-20 text-center">
                <QrCode className="h-10 w-10 text-ink/25" />
                <h4 className="mt-3 font-semibold text-ink/70">No pending Direct UPI donations</h4>
                <p className="mt-1 text-xs text-ink/45">All submitted receipts have been verified and reconciled.</p>
              </div>
            ) : (
              <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
                {/* Left side: List of pending donations */}
                <div className="space-y-3">
                  {offlineItems.map((item) => {
                    const active = item.donation.id === selectedOfflineId;
                    const ocrMatch = item.donation.ocrConfidence && item.donation.ocrConfidence >= 75;
                    return (
                      <button
                        key={item.donation.id}
                        onClick={() => setSelectedOfflineId(item.donation.id)}
                        className={`w-full rounded-2xl border p-4 text-left transition-all ${
                          active
                            ? "border-night bg-night text-foam shadow-lift"
                            : "border-ink/10 bg-cream shadow-card hover:-translate-y-0.5 hover:shadow-lift"
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-sm font-bold">{item.donor.name}</p>
                            <p className={`text-xs mt-0.5 ${active ? "text-foam/60" : "text-ink/50"}`}>{item.ngo.name}</p>
                          </div>
                          <span className={`font-mono text-sm font-bold ${active ? "text-marigold" : "text-saffron"}`}>
                            {inr(item.donation.amount)}
                          </span>
                        </div>
                        <div className="mt-3 flex items-center justify-between text-xs">
                          <span className="font-mono text-[0.7rem] opacity-75">UTR: {item.donation.utrNumber}</span>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.62rem] font-bold ${
                            ocrMatch
                              ? "bg-leaf/20 text-leaf"
                              : "bg-marigold/20 text-saffron"
                          }`}>
                            AI {item.donation.ocrConfidence ?? 0}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Right side: Detailed Review Panel */}
                {selectedOffline ? (
                  <div className="overflow-hidden rounded-[1.6rem] border border-ink/10 bg-cream shadow-card">
                    <div className="border-b border-ink/8 p-6 md:p-8">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <p className="text-[0.64rem] font-bold tracking-widest text-ink/45 uppercase">Receipt Review</p>
                          <h2 className="font-display text-2xl font-medium mt-1">{selectedOffline.donor.name}</h2>
                          <p className="text-xs text-ink/55 mt-0.5">{selectedOffline.donor.email}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[0.64rem] font-bold tracking-widest text-ink/45 uppercase">Amount Submitted</p>
                          <p className="font-mono text-2xl font-bold text-saffron mt-0.5">{inr(selectedOffline.donation.amount)}</p>
                          <p className="text-xs text-ink/55 mt-0.5">Towards: {selectedOffline.need.title}</p>
                        </div>
                      </div>

                      {/* AI Vision Cross-Check Breakdown */}
                      <div className="mt-6 rounded-2xl border border-ink/10 bg-paper p-5">
                        <div className="flex items-center justify-between">
                          <p className="flex items-center gap-2 text-xs font-bold text-ink uppercase tracking-wider">
                            <BadgeCheck className="h-4 w-4 text-marigold" />
                            AI Vision OCR Cross-Verification
                          </p>
                          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                            (selectedOffline.donation.ocrConfidence ?? 0) >= 80 ? "bg-leaf/15 text-leaf" : "bg-terra/15 text-terra"
                          }`}>
                            Confidence: {selectedOffline.donation.ocrConfidence ?? 0}%
                          </span>
                        </div>

                        <div className="mt-4 grid gap-3 sm:grid-cols-2 text-xs">
                          <div className="rounded-xl border border-ink/10 bg-cream p-3">
                            <span className="text-ink/50 text-[0.68rem] uppercase font-bold">UTR / Reference No</span>
                            <div className="mt-1 flex items-center justify-between">
                              <span className="font-mono font-bold">{selectedOffline.donation.utrNumber}</span>
                              {selectedOffline.donation.ocrExtractedUtr === selectedOffline.donation.utrNumber ? (
                                <span className="text-leaf font-bold">✓ OCR Match</span>
                              ) : (
                                <span className="text-terra font-bold">⚠ {selectedOffline.donation.ocrExtractedUtr || "Not Detected"}</span>
                              )}
                            </div>
                          </div>

                          <div className="rounded-xl border border-ink/10 bg-cream p-3">
                            <span className="text-ink/50 text-[0.68rem] uppercase font-bold">Amount Check</span>
                            <div className="mt-1 flex items-center justify-between">
                              <span className="font-mono font-bold">{inr(selectedOffline.donation.amount)}</span>
                              {selectedOffline.donation.ocrExtractedAmount === selectedOffline.donation.amount ? (
                                <span className="text-leaf font-bold">✓ OCR Match</span>
                              ) : (
                                <span className="text-terra font-bold">
                                  {selectedOffline.donation.ocrExtractedAmount ? `₹${selectedOffline.donation.ocrExtractedAmount}` : "Uncertain"}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {selectedOffline.donation.verificationNote && (
                          <div className="mt-3 rounded-lg bg-parch/70 p-3 text-xs text-ink/75">
                            <strong>AI Analysis:</strong> {selectedOffline.donation.verificationNote}
                          </div>
                        )}
                      </div>

                      {/* Payment Screenshot Display */}
                      <div className="mt-6">
                        <div className="flex items-center justify-between mb-2">
                          <span className="text-xs font-bold text-ink/60 uppercase tracking-wider">Uploaded Payment Receipt</span>
                          {selectedOffline.donation.screenshotUrl && (
                            <a
                              href={selectedOffline.donation.screenshotUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-saffron hover:underline font-semibold"
                            >
                              <ExternalLink className="h-3 w-3" /> Open Full Image
                            </a>
                          )}
                        </div>
                        <div className="max-h-96 overflow-hidden rounded-2xl border border-ink/15 bg-night/5 flex items-center justify-center p-2">
                          {selectedOffline.donation.screenshotUrl ? (
                            <img
                              src={selectedOffline.donation.screenshotUrl}
                              alt="Payment Screenshot"
                              className="max-h-80 w-auto rounded-lg object-contain shadow-sm"
                            />
                          ) : (
                            <p className="py-12 text-xs text-ink/40">No screenshot attached</p>
                          )}
                        </div>
                      </div>

                      {/* Approval / Rejection action buttons */}
                      <div className="mt-6 flex flex-wrap items-center gap-3">
                        <button
                          onClick={() => reviewOffline(selectedOffline.donation.id, "APPROVE")}
                          disabled={busy}
                          className="flex items-center gap-2 rounded-full bg-leaf px-7 py-3 text-sm font-bold text-foam transition-all hover:bg-leaf-2 hover:shadow-lift disabled:opacity-40"
                        >
                          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                          Approve & Mint 80G
                        </button>
                        <button
                          onClick={() => setOfflineRejectModal(true)}
                          disabled={busy}
                          className="flex items-center gap-2 rounded-full border border-terra/40 bg-terra/8 px-6 py-3 text-sm font-bold text-terra transition-all hover:bg-terra/15 disabled:opacity-40"
                        >
                          <X className="h-4 w-4" />
                          Reject Receipt
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid place-items-center rounded-[1.6rem] border border-dashed border-ink/15 bg-cream/60 py-24 text-ink/40">
                    Select a donation from the list to review
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Offline Reject Modal */}
      <AnimatePresence>
        {offlineRejectModal && selectedOffline && (
          <motion.div
            className="fixed inset-0 z-[70] grid place-items-center bg-night/60 p-4 backdrop-blur-sm"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOfflineRejectModal(false)}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, scale: 0.94, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="my-auto w-full max-w-md rounded-[1.25rem] border border-ink/10 dark:border-ink/20 bg-cream p-6 shadow-lift sm:rounded-[1.6rem]"
            >
              <div className="grid h-12 w-12 place-items-center rounded-full bg-terra/12 text-terra">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="font-display mt-4 text-2xl font-medium">Reject Direct UPI Receipt?</h3>
              <p className="mt-2 text-sm text-ink/60">
                Please provide a rejection reason (e.g. UTR not found on bank statement, mismatched screenshot amount).
              </p>
              <textarea
                value={offlineRejectReason}
                onChange={(e) => setOfflineRejectReason(e.target.value)}
                placeholder="Reason for rejection..."
                rows={3}
                className="mt-4 w-full resize-none rounded-xl border border-ink/10 bg-paper p-3 text-sm outline-none focus:border-terra"
              />
              <div className="mt-5 flex gap-3">
                <button
                  onClick={() => reviewOffline(selectedOffline.donation.id, "REJECT", offlineRejectReason)}
                  disabled={busy || offlineRejectReason.trim().length < 5}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-terra py-3 text-sm font-bold text-foam hover:opacity-90 disabled:opacity-40"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <X className="h-4 w-4" />} Reject
                </button>
                <button
                  onClick={() => setOfflineRejectModal(false)}
                  className="rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold text-ink/60"
                >
                  Cancel
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
              className="my-auto w-full max-w-md rounded-[1.25rem] border border-ink/10 dark:border-ink/20 bg-cream p-5 shadow-lift sm:rounded-[1.6rem] sm:p-7"
            >
              {modal === "approve" ? (
                <>
                  <div className="grid h-12 w-12 place-items-center rounded-full bg-leaf/12 text-leaf">
                    <Stamp className="h-5 w-5" />
                  </div>
                  <h3 className="font-display mt-4 text-2xl font-medium">Issue the verified badge?</h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink/60">
                    {selected.ngo.name} will unlock monetary (FUNDS) requests and receive a reviewed badge. Lokahita only issues payment acknowledgements; statutory tax certificates remain the donee's responsibility.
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

function DocumentPreview({ url }: { url: string | null | undefined }) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [mime, setMime] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    if (!url) {
      setBlobUrl(null);
      setMime("");
      setErr("");
      return;
    }
    let alive = true;
    let created: string | null = null;
    setLoading(true);
    setErr("");
    fetch(url, { credentials: "include" })
      .then(async (res) => {
        if (!res.ok) throw new Error("Could not load document");
        const blob = await res.blob();
        if (!alive) return;
        created = URL.createObjectURL(blob);
        setMime(blob.type || res.headers.get("Content-Type") || "");
        setBlobUrl(created);
      })
      .catch((e) => {
        if (alive) setErr(e instanceof Error ? e.message : "Could not load document");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    return () => {
      alive = false;
      if (created) URL.revokeObjectURL(created);
    };
  }, [url]);

  if (!url) {
    return (
      <div className="grid h-[420px] place-items-center p-8 text-center text-sm text-ink/55">
        No document was uploaded for this item.
      </div>
    );
  }
  if (loading) {
    return (
      <div className="grid h-[420px] place-items-center p-8 text-center text-xs text-ink/55">
        <div className="flex flex-col items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-saffron" />
          <span>Decrypting & loading document…</span>
        </div>
      </div>
    );
  }
  if (err || !blobUrl) {
    return (
      <div className="grid h-[420px] place-items-center p-8 text-center text-sm text-terra">
        {err || "Preview unavailable — use 'Open full file' above."}
      </div>
    );
  }
  if (mime.startsWith("image/")) {
    return (
      <div className="flex h-[420px] w-full items-center justify-center bg-paper p-3">
        <img src={blobUrl} alt="Submitted compliance document" className="max-h-full max-w-full rounded-lg object-contain shadow-sm" />
      </div>
    );
  }
  return <iframe src={blobUrl} title="Submitted compliance document" className="h-[420px] w-full" />;
}
