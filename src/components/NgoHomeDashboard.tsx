"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  BadgeCheck,
  Clock,
  FileText,
  HandHeart,
  IndianRupee,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { formatDate, inrFromPaise } from "@/lib/format";

interface Donation {
  id: string;
  donorId: string;
  donorName: string | null;
  amountInPaise: number;
  units: number;
  status: string;
  paymentMethod: string;
  receiptNumber: string | null;
  is80gIssued: boolean;
  createdAt: string;
  needId: string;
  needTitle: string;
}

interface InsightsData {
  ngo: { id: string; name: string; city: string; isVerified: boolean; badge: string; description: string };
  verification: { status: string; rejectionReason: string | null; createdAt: string; reviewedAt: string | null } | null;
  needs: Array<{
    id: string;
    title: string;
    category: string;
    status: string;
    quantityRequired: number;
    quantityFulfilled: number;
    unit: string;
    raisedInPaise: number;
  }>;
  donations: Donation[];
  volunteers: { total: number; active: number; hours: number };
}

type StatusFilter = "ALL" | "SUCCESS" | "PENDING" | "FAILED";
type Metric = "amount" | "count";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const OPEN_STATUSES = ["OPEN", "PARTIALLY_FULFILLED"];

function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(key: string) {
  const [y, m] = key.split("-");
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
}

function statusGroup(status: string): StatusFilter {
  if (status === "SUCCESS") return "SUCCESS";
  if (status === "INITIATED" || status === "PENDING") return "PENDING";
  return "FAILED";
}

export default function NgoHomeDashboard() {
  const [data, setData] = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [range, setRange] = useState<6 | 12>(6);
  const [metric, setMetric] = useState<Metric>("amount");
  const [hoverMonth, setHoverMonth] = useState<string | null>(null);
  const [monthFilter, setMonthFilter] = useState<string | null>(null);
  const [needFilter, setNeedFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/ngo/insights");
      const payload = await res.json();
      if (!res.ok) throw new Error(payload.error ?? "Could not load your dashboard");
      setData(payload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const insights = useMemo(() => {
    if (!data) return null;
    const success = data.donations.filter((d) => d.status === "SUCCESS");
    const total = success.reduce((s, d) => s + d.amountInPaise, 0);
    const donors = new Set(success.map((d) => d.donorId)).size;
    const now = new Date();
    const thisKey = monthKey(now);
    const lastKey = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const thisMonth = success.filter((d) => monthKey(new Date(d.createdAt)) === thisKey).reduce((s, d) => s + d.amountInPaise, 0);
    const lastMonth = success.filter((d) => monthKey(new Date(d.createdAt)) === lastKey).reduce((s, d) => s + d.amountInPaise, 0);
    const change = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : thisMonth > 0 ? 100 : 0;

    const months: string[] = [];
    for (let i = range - 1; i >= 0; i--) months.push(monthKey(new Date(now.getFullYear(), now.getMonth() - i, 1)));
    const series = months.map((key) => {
      const inMonth = success.filter((d) => monthKey(new Date(d.createdAt)) === key);
      return { key, amount: inMonth.reduce((s, d) => s + d.amountInPaise, 0), count: inMonth.length };
    });

    const byNeedMap = new Map<string, { needId: string; title: string; amount: number; count: number }>();
    for (const d of success) {
      const cur = byNeedMap.get(d.needId) ?? { needId: d.needId, title: d.needTitle, amount: 0, count: 0 };
      cur.amount += d.amountInPaise;
      cur.count += 1;
      byNeedMap.set(d.needId, cur);
    }
    const byNeed = [...byNeedMap.values()].sort((a, b) => b.amount - a.amount).slice(0, 6);

    const donorMap = new Map<string, { name: string; amount: number; count: number; last: string }>();
    for (const d of success) {
      const cur = donorMap.get(d.donorId) ?? { name: d.donorName || "Anonymous donor", amount: 0, count: 0, last: d.createdAt };
      cur.amount += d.amountInPaise;
      cur.count += 1;
      if (new Date(d.createdAt) > new Date(cur.last)) cur.last = d.createdAt;
      donorMap.set(d.donorId, cur);
    }
    const topDonors = [...donorMap.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);
    const repeatDonors = [...donorMap.values()].filter((d) => d.count > 1).length;

    return {
      total,
      count: success.length,
      donors,
      repeatDonors,
      avg: success.length ? Math.round(total / success.length) : 0,
      receipts: success.filter((d) => d.is80gIssued).length,
      pending: data.donations.filter((d) => statusGroup(d.status) === "PENDING").length,
      thisMonth,
      change,
      series,
      byNeed,
      topDonors,
      openNeeds: data.needs.filter((n) => OPEN_STATUSES.includes(n.status)).length,
      closedNeeds: data.needs.filter((n) => n.status === "CLOSED_VERIFIED").length,
      proofPending: data.needs.filter((n) => n.status === "PROOF_PENDING").length,
    };
  }, [data, range]);

  const filteredDonations = useMemo(() => {
    if (!data) return [];
    const q = query.trim().toLowerCase();
    return data.donations.filter((d) => {
      if (statusFilter !== "ALL" && statusGroup(d.status) !== statusFilter) return false;
      if (monthFilter && monthKey(new Date(d.createdAt)) !== monthFilter) return false;
      if (needFilter && d.needId !== needFilter) return false;
      if (q && !`${d.donorName ?? ""} ${d.needTitle} ${d.receiptNumber ?? ""}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [data, statusFilter, monthFilter, needFilter, query]);

  if (loading) {
    return (
      <div className="grid min-h-[70dvh] place-items-center pt-24">
        <div className="ring-track h-14 w-14 rounded-full" />
      </div>
    );
  }

  if (!data || !insights) {
    return (
      <div className="mx-auto max-w-xl px-5 pt-40 pb-24 text-center">
        <p className="font-display text-2xl text-ink/70">Your NGO dashboard is not ready yet.</p>
        <p className="mt-2 text-sm text-ink/55">{error || "Complete verification to create your organisation profile."}</p>
        <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
          <button type="button" onClick={load} className="rounded-full border border-ink/15 px-6 py-3 text-sm font-semibold hover:border-ink/35">
            Try again
          </button>
          <Link href="/ngo/verify" className="rounded-full bg-night px-6 py-3 text-sm font-semibold text-foam hover:bg-saffron">
            Start verification
          </Link>
        </div>
      </div>
    );
  }

  const { ngo, verification } = data;
  const seriesMax = Math.max(1, ...insights.series.map((s) => (metric === "amount" ? s.amount : s.count)));
  const needMax = Math.max(1, ...insights.byNeed.map((n) => n.amount));
  const hovered = insights.series.find((s) => s.key === hoverMonth);
  const selectedNeedTitle = needFilter ? data.needs.find((n) => n.id === needFilter)?.title ?? insights.byNeed.find((n) => n.needId === needFilter)?.title : null;

  const kpis = [
    { label: "Amount received", value: inrFromPaise(insights.total), icon: IndianRupee, tone: "text-saffron bg-marigold/15" },
    { label: "Donations received", value: insights.count.toLocaleString("en-IN"), icon: HandHeart, tone: "text-terra bg-terra/10" },
    { label: "Unique donors", value: insights.donors.toLocaleString("en-IN"), icon: Users, tone: "text-leaf bg-leaf/10" },
    { label: "Average donation", value: inrFromPaise(insights.avg), icon: TrendingUp, tone: "text-ink bg-ink/6" },
    { label: "Open needs", value: insights.openNeeds.toLocaleString("en-IN"), icon: Layers, tone: "text-ink bg-ink/6" },
    { label: "80G receipts issued", value: insights.receipts.toLocaleString("en-IN"), icon: FileText, tone: "text-leaf bg-leaf/10" },
  ];

  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 right-[-6%] h-[26rem] w-[26rem] rounded-full bg-marigold/12 blur-3xl" />
      <div className="mx-auto max-w-7xl px-5 pt-32 pb-24 md:px-8 md:pt-36">
        {/* header */}
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">NGO home</p>
            <h1 className="font-display mt-2 text-[2.3rem] leading-[1.05] font-medium text-balance md:text-[3rem]">
              Welcome back, <em className="display-italic text-leaf">{ngo.name}</em>
            </h1>
            <p className="mt-2 text-sm text-ink/60">
              {ngo.city} · Here is how your community is supporting you.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/ngo/post-need" className="flex items-center gap-2 rounded-full bg-night px-5 py-3 text-[0.8rem] font-semibold text-foam hover:bg-saffron">
              <Plus className="h-4 w-4" /> Post a need
            </Link>
            <Link href="/ngo/dashboard" className="flex items-center gap-2 rounded-full border border-ink/15 bg-paper px-5 py-3 text-[0.8rem] font-semibold hover:border-ink/35">
              NGO portal <ArrowUpRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        <VerificationCard isVerified={ngo.isVerified} verification={verification} />

        {/* KPI tiles */}
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
          {kpis.map((k, i) => (
            <motion.div
              key={k.label}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              whileHover={{ y: -3 }}
              className="rounded-2xl border border-ink/10 bg-cream p-5 shadow-card"
            >
              <span className={`grid h-9 w-9 place-items-center rounded-lg ${k.tone}`}>
                <k.icon className="h-4.5 w-4.5" />
              </span>
              <p className="mt-4 text-[1.35rem] font-semibold tracking-tight text-ink">{k.value}</p>
              <p className="mt-0.5 text-[0.7rem] font-semibold tracking-wider text-ink/50 uppercase">{k.label}</p>
            </motion.div>
          ))}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
          {/* monthly chart */}
          <div className="rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold text-ink">Donations over time</p>
                <p className="mt-1 flex items-center gap-1.5 text-[0.75rem] text-ink/55">
                  This month: <span className="font-semibold text-ink">{inrFromPaise(insights.thisMonth)}</span>
                  <span className={`inline-flex items-center gap-0.5 font-semibold ${insights.change >= 0 ? "text-leaf" : "text-terra"}`}>
                    {insights.change >= 0 ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                    {Math.abs(insights.change)}% vs last month
                  </span>
                </p>
              </div>
              <div className="flex gap-2">
                <Toggle options={[{ v: "amount", l: "Amount" }, { v: "count", l: "Count" }]} value={metric} onChange={(v) => setMetric(v as Metric)} />
                <Toggle options={[{ v: "6", l: "6M" }, { v: "12", l: "12M" }]} value={String(range)} onChange={(v) => setRange(Number(v) as 6 | 12)} />
              </div>
            </div>
            <div className="mt-3 h-6 text-[0.75rem] text-ink/60">
              {hovered ? (
                <>
                  <span className="font-semibold text-ink">{monthLabel(hovered.key)}</span> · {inrFromPaise(hovered.amount)} from {hovered.count} donation{hovered.count === 1 ? "" : "s"}
                </>
              ) : (
                "Hover a bar for details · click to filter the donations list"
              )}
            </div>
            <div className="mt-2 flex h-52 items-end gap-2">
              {insights.series.map((s) => {
                const v = metric === "amount" ? s.amount : s.count;
                const h = Math.max(3, (v / seriesMax) * 100);
                const active = monthFilter === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onMouseEnter={() => setHoverMonth(s.key)}
                    onMouseLeave={() => setHoverMonth(null)}
                    onFocus={() => setHoverMonth(s.key)}
                    onClick={() => setMonthFilter(active ? null : s.key)}
                    aria-label={`${monthLabel(s.key)}: ${inrFromPaise(s.amount)}, ${s.count} donations`}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-2"
                  >
                    <motion.div
                      initial={{ height: 0 }}
                      animate={{ height: `${h}%` }}
                      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                      className={`w-full max-w-12 rounded-t-lg transition-colors ${active ? "bg-saffron" : v > 0 ? "bg-marigold/70 group-hover:bg-marigold" : "bg-ink/8"}`}
                    />
                    <span className={`text-[0.62rem] font-semibold whitespace-nowrap ${active ? "text-saffron" : "text-ink/45"}`}>{monthLabel(s.key)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* top donors */}
          <div className="rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-card">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-ink">Top donors</p>
              <span className="text-[0.7rem] font-semibold text-ink/50">{insights.repeatDonors} repeat donor{insights.repeatDonors === 1 ? "" : "s"}</span>
            </div>
            {insights.topDonors.length === 0 ? (
              <p className="mt-6 text-sm text-ink/50">No donations yet. Post a need to start receiving support.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {insights.topDonors.map((d, i) => (
                  <li key={`${d.name}-${i}`} className="flex items-center gap-3 rounded-xl bg-paper px-3 py-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-night text-[0.72rem] font-bold text-marigold">
                      {d.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.85rem] font-semibold text-ink">{d.name}</p>
                      <p className="text-[0.68rem] text-ink/50">
                        {d.count} donation{d.count === 1 ? "" : "s"} · last {formatDate(d.last)}
                      </p>
                    </div>
                    <span className="text-[0.85rem] font-semibold text-saffron">{inrFromPaise(d.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_1.6fr]">
          {/* by need */}
          <div className="rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-card">
            <p className="text-sm font-semibold text-ink">Amount received by need</p>
            <p className="mt-1 text-[0.72rem] text-ink/50">Click a need to filter the donations list.</p>
            {insights.byNeed.length === 0 ? (
              <p className="mt-6 text-sm text-ink/50">No successful donations yet.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {insights.byNeed.map((n) => {
                  const active = needFilter === n.needId;
                  return (
                    <li key={n.needId}>
                      <button
                        type="button"
                        onClick={() => setNeedFilter(active ? null : n.needId)}
                        className={`w-full rounded-xl px-3 py-2.5 text-left transition-colors ${active ? "bg-marigold/15" : "hover:bg-paper"}`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[0.8rem]">
                          <span className="truncate font-semibold text-ink">{n.title}</span>
                          <span className="shrink-0 font-semibold text-ink/70">{inrFromPaise(n.amount)}</span>
                        </div>
                        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/8">
                          <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${(n.amount / needMax) * 100}%` }}
                            transition={{ duration: 0.6 }}
                            className={`h-full rounded-full ${active ? "bg-saffron" : "bg-leaf"}`}
                          />
                        </div>
                        <p className="mt-1 text-[0.66rem] text-ink/45">{n.count} donation{n.count === 1 ? "" : "s"}</p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-ink/10 pt-4 text-center">
              <MiniStat label="Volunteers" value={data.volunteers.total} />
              <MiniStat label="Volunteer hrs" value={data.volunteers.hours} />
              <MiniStat label="Needs closed" value={insights.closedNeeds} />
            </div>
          </div>

          {/* donations list */}
          <div className="rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-ink">Recent donations</p>
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink/40" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search donor, need or receipt"
                  aria-label="Search donations"
                  className="w-60 rounded-full border border-ink/10 bg-paper py-2 pr-4 pl-8 text-[0.78rem] outline-none focus:border-marigold"
                />
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {(
                [
                  ["ALL", "All"],
                  ["SUCCESS", "Successful"],
                  ["PENDING", `Pending (${insights.pending})`],
                  ["FAILED", "Failed / refunded"],
                ] as const
              ).map(([v, l]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setStatusFilter(v)}
                  className={`rounded-full border px-3 py-1.5 text-[0.7rem] font-semibold transition-colors ${statusFilter === v ? "border-night bg-night text-foam" : "border-ink/12 bg-paper text-ink/60 hover:border-ink/30"}`}
                >
                  {l}
                </button>
              ))}
              {monthFilter && <Chip label={monthLabel(monthFilter)} onClear={() => setMonthFilter(null)} />}
              {selectedNeedTitle && <Chip label={selectedNeedTitle} onClear={() => setNeedFilter(null)} />}
            </div>
            <div className="mt-4 max-h-[22rem] overflow-auto">
              <table className="w-full text-left text-[0.78rem]">
                <thead className="sticky top-0 bg-cream">
                  <tr className="border-b border-ink/10 text-[0.64rem] tracking-wider text-ink/45 uppercase">
                    <th className="py-2 pr-3 font-semibold">Donor</th>
                    <th className="py-2 pr-3 font-semibold">Need</th>
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                    <th className="py-2 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDonations.slice(0, 50).map((d) => (
                    <tr key={d.id} className="border-b border-ink/5 last:border-0">
                      <td className="py-2.5 pr-3 font-semibold text-ink">{d.donorName || "Anonymous donor"}</td>
                      <td className="max-w-[14rem] truncate py-2.5 pr-3 text-ink/70" title={d.needTitle}>{d.needTitle}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-ink/60">{formatDate(d.createdAt)}</td>
                      <td className="py-2.5 pr-3 text-right font-semibold whitespace-nowrap text-ink">{inrFromPaise(d.amountInPaise)}</td>
                      <td className="py-2.5">
                        <StatusBadge status={d.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredDonations.length === 0 && <p className="py-8 text-center text-sm text-ink/50">No donations match these filters.</p>}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function VerificationCard({ isVerified, verification }: { isVerified: boolean; verification: InsightsData["verification"] }) {
  const status = isVerified ? "VERIFIED" : verification?.status ?? "NONE";
  const meta: Record<string, { label: string; text: string; tone: string; icon: typeof Clock; cta: string }> = {
    VERIFIED: { label: "Verified", text: "Your NGO is verified and can receive donations.", tone: "border-leaf/30 bg-leaf/8 text-leaf", icon: BadgeCheck, cta: "View status / re-verify" },
    PENDING_VERIFICATION: { label: "Approval awaited", text: "Your documents are with the admin team. Please wait for the verification process.", tone: "border-marigold/50 bg-marigold/10 text-saffron", icon: Clock, cta: "View status / re-verify" },
    RESUBMISSION_REQUIRED: { label: "Resubmission required", text: verification?.rejectionReason || "The admin team needs updated documents.", tone: "border-terra/30 bg-terra/8 text-terra", icon: ShieldAlert, cta: "Start re-verification" },
    REJECTED: { label: "Rejected", text: verification?.rejectionReason || "Your last submission was not approved.", tone: "border-terra/30 bg-terra/8 text-terra", icon: ShieldAlert, cta: "Start re-verification" },
    NONE: { label: "Not submitted", text: "Complete verification to start posting needs.", tone: "border-terra/30 bg-terra/8 text-terra", icon: ShieldAlert, cta: "Start verification" },
  };
  const m = meta[status] ?? meta.NONE;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={`mt-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border bg-paper px-5 py-4 shadow-card ${m.tone.split(" ")[0]}`}
    >
      <div className="flex items-center gap-3">
        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${m.tone}`}>
          <m.icon className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[0.66rem] font-semibold tracking-widest text-ink/45 uppercase">Verification status</p>
          <p className={`text-[0.95rem] font-bold ${m.tone.split(" ").pop()}`}>{m.label}</p>
          <p className="text-[0.78rem] text-ink/65">{m.text}</p>
        </div>
      </div>
      <Link href="/ngo/verify" className="flex items-center gap-2 rounded-full border border-ink/15 bg-cream px-5 py-2.5 text-[0.78rem] font-semibold text-ink hover:border-ink/35">
        <RefreshCw className="h-3.5 w-3.5" /> {m.cta}
      </Link>
    </motion.div>
  );
}

function Toggle({ options, value, onChange }: { options: Array<{ v: string; l: string }>; value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex rounded-full border border-ink/10 bg-paper p-0.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          onClick={() => onChange(o.v)}
          className={`rounded-full px-3 py-1 text-[0.7rem] font-semibold transition-colors ${value === o.v ? "bg-night text-foam" : "text-ink/55 hover:text-ink"}`}
        >
          {o.l}
        </button>
      ))}
    </div>
  );
}

function Chip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex max-w-[14rem] items-center gap-1 rounded-full bg-marigold/15 px-3 py-1.5 text-[0.7rem] font-semibold text-saffron">
      <span className="truncate">{label}</span>
      <button type="button" onClick={onClear} aria-label={`Clear ${label} filter`}>
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function MiniStat({ label, value }: { label: string; value: number }) {
  return (
    <div>
      <p className="text-lg font-semibold text-ink">{value.toLocaleString("en-IN")}</p>
      <p className="text-[0.62rem] font-semibold tracking-wider text-ink/45 uppercase">{label}</p>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const g = statusGroup(status);
  const tone = g === "SUCCESS" ? "bg-leaf/10 text-leaf" : g === "PENDING" ? "bg-marigold/15 text-saffron" : "bg-terra/10 text-terra";
  const label = g === "SUCCESS" ? "Received" : g === "PENDING" ? "Pending" : status === "REFUNDED" ? "Refunded" : "Failed";
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[0.66rem] font-semibold ${tone}`}>{label}</span>;
}
