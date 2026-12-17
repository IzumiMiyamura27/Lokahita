"use client";

import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Bookmark, Hourglass, LayoutGrid, Search, Sparkles, Wand2, X } from "lucide-react";
import { CATEGORIES, CATEGORY_META, URGENCY_META, type NeedCategory, type Urgency } from "@/lib/constants";
import { useSavedNeeds } from "@/lib/saved-needs";
import InKindPledgeModal from "./InKindPledgeModal";
import NeedCard, { type NeedDTO } from "./NeedCard";
import RazorpayCheckoutModal from "./RazorpayCheckoutModal";
import VolunteerModal from "./VolunteerModal";
import { CategoryIcon, SectionHeading } from "./ui-bits";

const URGENCIES: Urgency[] = ["HIGH", "MEDIUM", "LOW"];

export default function ExploreClient() {
  const [all, setAll] = useState<NeedDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [category, setCategory] = useState<NeedCategory | "ALL">("ALL");
  const [urgency, setUrgency] = useState<Urgency | null>(null);
  const [donateNeed, setDonateNeed] = useState<NeedDTO | null>(null);
  const [volunteerNeed, setVolunteerNeed] = useState<NeedDTO | null>(null);
  const [pledgeNeed, setPledgeNeed] = useState<NeedDTO | null>(null);
  const [savedOnly, setSavedOnly] = useState(false);
  const { savedIds, toggleSaved, isSaved } = useSavedNeeds();
  const [toast, setToast] = useState("");
  const [query, setQuery] = useState("");
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [ranking, setRanking] = useState(false);
  const [rankMap, setRankMap] = useState<Map<string, { rank: number; score: number }> | null>(null);

  async function load() {
    setLoading(true);
    setLoadError("");
    try {
      const meRes = await fetch("/api/auth/me").catch(() => null);
      const meData = meRes && meRes.ok ? await meRes.json().catch(() => null) : null;
      const lat = meData?.user?.lat;
      const lng = meData?.user?.lng;
      const qs = typeof lat === "number" && typeof lng === "number" ? `?lat=${lat}&lng=${lng}` : "";
      if (typeof lat === "number" && typeof lng === "number") {
        setUserCoords({ lat, lng });
      }
      const res = await fetch(`/api/needs${qs}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not load live needs");
      setAll(data.needs ?? []);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : "Could not load live needs");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: all.length };
    for (const cat of CATEGORIES) c[cat] = all.filter((n) => n.category === cat).length;
    return c;
  }, [all]);

  const filtered = useMemo(() => {
    const base = all
      .filter((n) => category === "ALL" || n.category === category)
      .filter((n) => !urgency || n.urgency === urgency);
    if (rankMap) {
      return [...base].sort((a, b) => {
        const ra = rankMap.get(a.id)?.rank ?? 999;
        const rb = rankMap.get(b.id)?.rank ?? 999;
        return ra - rb;
      });
    }
    return base.sort((a, b) => b.urgency.localeCompare(a.urgency) || (a.distanceKm ?? 0) - (b.distanceKm ?? 0));
  }, [all, category, urgency, rankMap]);

  async function rankGrid() {
    const q = query.trim();
    if (!q) {
      setRankMap(null);
      return;
    }
    setRanking(true);
    try {
      const res = await fetch("/api/ai/match-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          limit: 50,
          rankAll: true,
          ...(userCoords ? { lat: userCoords.lat, lng: userCoords.lng } : {}),
        }),
      });
      const data = await res.json();
      const map = new Map<string, { rank: number; score: number }>();
      (data.matches ?? []).forEach((m: { id: string; finalScore: number }, i: number) => {
        map.set(m.id, { rank: i + 1, score: m.finalScore });
      });
      setRankMap(map.size > 0 ? map : null);
      setToast(map.size > 0 ? `Updated with your best matches · top match ${Math.round((data.matches[0]?.finalScore ?? 0) * 100)}%` : "No close matches found — try broader words");
      setTimeout(() => setToast(""), 4200);
      document.getElementById("explore-grid")?.scrollIntoView({ behavior: "smooth" });
    } finally {
      setRanking(false);
    }
  }

  function askLokahita() {
    window.dispatchEvent(new CustomEvent("lokahita:open-chat", { detail: { query } }));
  }

  const shown = rankMap ? filtered.filter((n) => rankMap.has(n.id)) : filtered;

  return (
    <div className="relative">
      {/* header */}
      <section className="relative overflow-hidden border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-32 pb-10 md:pt-40 md:pb-14">
        <div className="pointer-events-none absolute -top-20 right-[-6%] h-[22rem] w-[22rem] rounded-full bg-marigold/16 blur-3xl" />
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <SectionHeading
            overline="The Explorer"
            title={
              <>
                Every open need, <em className="display-italic text-saffron">ranked for you</em>.
              </>
            }
            sub="Filter by cause, urgency and how far you’re willing to reach — or describe your intent and let the multi-signal engine re-rank the whole grid."
          />
          <label htmlFor="intent-search" className="mt-8 block text-[0.68rem] font-semibold tracking-[0.2em] text-ink/50 uppercase">Describe what you want to support</label>
          <div className="mt-2 flex max-w-2xl flex-col gap-2 rounded-2xl border border-ink/12 bg-cream p-2 shadow-card sm:flex-row sm:items-center sm:rounded-full">
            <div className="flex min-w-0 flex-1 items-center gap-2 px-2">
              <Search className="h-4 w-4 shrink-0 text-ink/40" />
              <input
                id="intent-search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  if (!e.target.value.trim()) setRankMap(null);
                }}
                aria-label="Describe what you want to support"
                placeholder="Try 'blankets near Mumbai', 'teach math', 'medical fund'..."
                className="min-h-10 w-full bg-transparent text-[0.85rem] font-medium text-ink placeholder:text-ink/40 dark:placeholder:text-ink/55 outline-none"
                onKeyDown={(e) => e.key === "Enter" && rankGrid()}
              />
            </div>
            <button
              onClick={askLokahita}
              title="Ask Lokahita"
              className="shrink-0 rounded-full border border-ink/12 px-3.5 py-2 text-[0.75rem] font-semibold text-ink/70 transition-all hover:border-marigold hover:text-saffron"
            >
              Ask
            </button>
            <button
              onClick={rankGrid}
              disabled={ranking || !query.trim()}
              className="flex shrink-0 items-center gap-1.5 rounded-full bg-night px-5 py-2.5 text-[0.78rem] font-semibold text-foam transition-colors hover:bg-saffron disabled:opacity-40"
            >
              <Wand2 className={`h-3.5 w-3.5 ${ranking ? "animate-spin" : ""}`} />
              {ranking ? "Ranking…" : "Rank grid"}
            </button>
          </div>
          {rankMap && (
            <motion.button
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => { setRankMap(null); setQuery(""); }}
              className="mt-3 flex items-center gap-1.5 rounded-full bg-marigold/15 px-3.5 py-1.5 text-[0.7rem] font-bold text-saffron"
            >
              Smart matching active · {rankMap.size} matches — clear <X className="h-3 w-3" />
            </motion.button>
          )}
        </div>
      </section>

      {/* controls */}
      <section className="sticky top-[4.5rem] z-30 border-b border-ink/8 bg-paper/90 py-4 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-4 px-5 md:px-8">
          <div className="no-scrollbar flex gap-2 overflow-x-auto">
            <Tab active={category === "ALL"} onClick={() => setCategory("ALL")} icon={<LayoutGrid className="h-3.5 w-3.5" />} label="All" count={counts.ALL} />
            {CATEGORIES.map((c) => (
              <Tab
                key={c}
                active={category === c}
                onClick={() => setCategory(c)}
                icon={<CategoryIcon category={c} className="h-3.5 w-3.5" />}
                label={CATEGORY_META[c].singular}
                count={counts[c]}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {URGENCIES.map((u) => (
              <button
                key={u}
                onClick={() => setUrgency((v) => (v === u ? null : u))}
                className={`rounded-full px-3 py-1.5 text-[0.68rem] font-bold tracking-wider uppercase transition-all ${
                  urgency === u ? "shadow-card" : "hover:opacity-80"
                }`}
                style={{
                  background: urgency === u ? URGENCY_META[u].color : URGENCY_META[u].bg,
                  color: urgency === u ? "#FBF8F0" : URGENCY_META[u].color,
                }}
              >
                {URGENCY_META[u].label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* grid */}
      <section id="explore-grid" className="mx-auto max-w-7xl scroll-mt-32 px-5 py-12 md:px-8">
        {loading ? (
          <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-80 animate-pulse rounded-[1.4rem] bg-parch/80" />
            ))}
          </div>
        ) : shown.length === 0 ? (
          <div className="rounded-[1.4rem] border border-dashed border-ink/20 bg-cream/60 px-8 py-20 text-center">
            <Hourglass className="mx-auto h-8 w-8 text-ink/30" />
            <p className="font-display mt-4 text-2xl text-ink/60">No matching needs found.</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-ink/50">
              Clear the category or urgency filter — needs are arriving constantly.
            </p>
          </div>
        ) : (
          <>
            <p className="mb-6 text-[0.74rem] font-semibold tracking-widest text-ink/45 uppercase">
              {shown.length} need{shown.length === 1 ? "" : "s"} {rankMap ? "matched by the engine" : "within reach"}
            </p>
            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {shown.map((n, i) => {
                const r = rankMap?.get(n.id);
                return (
                  <NeedCard
                    key={n.id}
                    need={n}
                    index={i}
                    onDonate={setDonateNeed}
                    onVolunteer={setVolunteerNeed}
                    onPledge={setPledgeNeed}
                    isSaved={isSaved(n.id)}
                    onToggleSave={toggleSaved}
                    topSlot={
                      r ? (
                        <span className="rounded-full bg-night/85 px-2.5 py-1 text-[0.6rem] font-bold tracking-wider text-marigold uppercase backdrop-blur">
                          AI #{r.rank} · {Math.round(r.score * 100)}%
                        </span>
                      ) : undefined
                    }
                  />
                );
              })}
            </div>
          </>
        )}
      </section>

      <RazorpayCheckoutModal need={donateNeed} onClose={() => setDonateNeed(null)} onSuccess={load} />
      <InKindPledgeModal need={pledgeNeed} onClose={() => setPledgeNeed(null)} />
      <VolunteerModal
        need={volunteerNeed}
        onClose={() => setVolunteerNeed(null)}
        onDone={(msg) => {
          setVolunteerNeed(null);
          setToast(msg);
          load();
          setTimeout(() => setToast(""), 5000);
        }}
      />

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
    </div>
  );
}

function Tab({ active, onClick, icon, label, count }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string; count?: number }) {
  return (
    <button
      onClick={onClick}
      className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-[0.72rem] font-semibold whitespace-nowrap transition-all ${
        active
          ? "border-night bg-night text-foam shadow-card"
          : "border-ink/12 bg-cream text-ink/65 hover:border-ink/30"
      }`}
    >
      {icon}
      {label}
      {typeof count === "number" && (
        <span className={`rounded-full px-1.5 text-[0.62rem] font-bold ${active ? "bg-marigold text-night" : "bg-ink/8 text-ink/50"}`}>
          {count}
        </span>
      )}
    </button>
  );
}
