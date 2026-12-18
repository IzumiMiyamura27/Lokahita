"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  FileText,
  Loader2,
  MapPin,
  Minus,
  PenLine,
  Plus,
  QrCode,
  ScanSearch,
  Send,
  ShieldAlert,
  Sparkles,
  Users,
  Wand2,
  X,
} from "lucide-react";
import { CATEGORIES, CATEGORY_META, CITIES, URGENCY_META, type NeedCategory, type Urgency } from "@/lib/constants";
import { CategoryIcon } from "./ui-bits";
import { Reveal } from "./motion";
import LocationPicker from "./LocationPicker";

const EXAMPLES = [
  "Need 40 blankets and 20 sweaters in Andheri, Mumbai before Friday",
  "Urgently need 200 cooked meals for shelter residents in Okhla, Delhi tonight",
  "Looking for 6 volunteers to teach spoken English in Bandra this weekend",
  "We need 30 mathematics textbooks for class 8 students in Koramangala, Bengaluru this month",
];

interface Extraction {
  category: NeedCategory;
  urgency: Urgency;
  quantity: number;
  location: string;
  deadline_days: number;
  required_skills: string[];
}

interface AiResult {
  extraction: Extraction;
  title: string;
  unit: string;
  locality: string | null;
  confidence: number;
  vector: { dim: number; collection: string; preview: number[] };
}

const ANALYZE_STAGES = [
  "Reading your request…",
  "Identifying category & quantity…",
  "Checking urgency & location…",
  "Preparing your need card…",
];

type Phase = "draft" | "analyzing" | "preview" | "published";

export default function PostNeedClient() {
  const [raw, setRaw] = useState("");
  const [phase, setPhase] = useState<Phase>("draft");
  const [stageIdx, setStageIdx] = useState(0);
  const [ai, setAi] = useState<AiResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // editable extraction
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<NeedCategory>("FOOD");
  const [urgency, setUrgency] = useState<Urgency>("MEDIUM");
  const [quantity, setQuantity] = useState(50);
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState(19.076);
  const [lng, setLng] = useState(72.8777);
  const [deadlineDays, setDeadlineDays] = useState(14);
  const [skills, setSkills] = useState<string[]>([]);
  const [published, setPublished] = useState<{ id: string; status: string } | null>(null);

  // NGO verification and payment settings
  const [ngo, setNgo] = useState<{ id: string; name: string; isVerified: boolean } | null>(null);
  const [upiId, setUpiId] = useState("");
  const [upiQrUrl, setUpiQrUrl] = useState("");
  const [uploadingQr, setUploadingQr] = useState(false);

  useEffect(() => {
    async function loadMe() {
      try {
        const res = await fetch("/api/auth/me");
        if (res.ok) {
          const data = await res.json();
          if (data.ngo) setNgo(data.ngo);
          if (data.user?.city) setCity(data.user.city);
          if (typeof data.user?.lat === "number") setLat(data.user.lat);
          if (typeof data.user?.lng === "number") setLng(data.user.lng);
        }
      } catch {
        // ignore
      }
    }
    loadMe();
  }, []);

  useEffect(() => {
    if (phase !== "analyzing") return;
    const id = setInterval(() => setStageIdx((i) => Math.min(i + 1, ANALYZE_STAGES.length - 1)), 700);
    return () => clearInterval(id);
  }, [phase]);

  async function analyze() {
    if (raw.trim().length < 12) return;
    setPhase("analyzing");
    setStageIdx(0);
    setError(null);
    try {
      const [res] = await Promise.all([
        fetch("/api/ai/extract", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rawText: raw }),
        }),
        new Promise((r) => setTimeout(r, 2600)),
      ]);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Extraction failed");
      setAi(data as AiResult);
      setTitle(data.title);
      setCategory(data.extraction.category);
      setUrgency(data.extraction.urgency);
      setQuantity(data.extraction.quantity);
      setCity(data.extraction.location);
      setDeadlineDays(data.extraction.deadline_days);
      setSkills(data.extraction.required_skills);
      setPhase("preview");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Extraction failed");
      setPhase("draft");
    }
  }

  async function publish() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/needs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          rawText: raw,
          category,
          urgency,
          quantity,
          unit: ai?.unit ?? "unit",
          locationCity: city,
          latitude: lat,
          longitude: lng,
          deadlineDays,
          requiredSkills: skills,
          aiExtraction: ai ? JSON.parse(JSON.stringify(ai.extraction)) : undefined,
          upiId: category === "FUNDS" ? upiId : undefined,
          upiQrUrl: category === "FUNDS" ? upiQrUrl : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Publish failed");
      setPublished({ id: data.need.id, status: data.need.status });
      setPhase("published");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publish failed");
    } finally {
      setBusy(false);
    }
  }

  function reset() {
    setRaw("");
    setAi(null);
    setPhase("draft");
    setPublished(null);
    setError(null);
  }

  if (phase === "published" && published) {
    return (
      <section className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col items-center justify-center px-5 pt-28 pb-16 text-center">
        <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", damping: 13 }}
          className="grid h-20 w-20 place-items-center rounded-full bg-leaf text-foam shadow-lift">
          <Send className="h-8 w-8" />
        </motion.div>
        <h1 className="font-display mt-7 text-4xl font-medium text-balance">Live. Indexed. Findable.</h1>
        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink/60">
          <span className="font-semibold text-ink">{title}</span> is now <span className="font-mono text-[0.8rem] font-bold text-leaf">OPEN</span>,
          embedded into the <span className="font-mono text-[0.8rem]">ngo_needs</span> collection and reaching matched donors within seconds.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/explore" className="rounded-full bg-night px-6 py-3 text-[0.82rem] font-semibold text-foam hover:bg-ink-2">See it in the explorer</Link>
          <Link href="/ngo/dashboard" className="rounded-full border border-ink/15 px-6 py-3 text-[0.82rem] font-semibold hover:border-ink/35">Track it on the dashboard</Link>
          <button onClick={reset} className="rounded-full border border-ink/15 px-6 py-3 text-[0.82rem] font-semibold hover:border-ink/35">Post another</button>
        </div>
      </section>
    );
  }

  if (ngo && !ngo.isVerified) {
    return (
      <section className="mx-auto max-w-2xl px-5 pt-36 pb-24 text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-marigold/15 text-saffron">
          <ShieldAlert className="h-9 w-9" />
        </div>
        <p className="mt-6 text-[0.7rem] font-semibold tracking-[0.28em] text-saffron uppercase">Verification Awaited</p>
        <h1 className="font-display mt-3 text-[2.2rem] font-medium">Your NGO verification is awaited</h1>
        <p className="mx-auto mt-3 max-w-md text-[0.9rem] leading-relaxed text-ink/60">
          {ngo.name} cannot post needs until verification is completed and approved. Submit your compliance documents or check your review status to unlock publishing.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/ngo/verify" className="rounded-full bg-night px-6 py-3 text-[0.82rem] font-semibold text-foam hover:bg-saffron">
            Complete verification
          </Link>
          <Link href="/ngo/dashboard" className="rounded-full border border-ink/15 px-6 py-3 text-[0.82rem] font-semibold hover:border-ink/35">
            Back to dashboard
          </Link>
        </div>
      </section>
    );
  }

  if (ngo && !ngo.isVerified) {
    return (
      <section className="mx-auto max-w-2xl px-5 pt-36 pb-24 text-center">
        <div className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-marigold/15 text-saffron">
          <ShieldAlert className="h-9 w-9" />
        </div>
        <p className="mt-6 text-[0.7rem] font-semibold tracking-[0.28em] text-saffron uppercase">Verification Awaited</p>
        <h1 className="font-display mt-3 text-[2.2rem] font-medium">Your NGO verification is awaited</h1>
        <p className="mx-auto mt-3 max-w-md text-[0.9rem] leading-relaxed text-ink/60">
          {ngo.name} cannot post needs until verification is completed and approved. Submit your compliance documents or check your review status to unlock publishing.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/ngo/verify" className="rounded-full bg-night px-6 py-3 text-[0.82rem] font-semibold text-foam hover:bg-saffron">
            Complete verification
          </Link>
          <Link href="/ngo/dashboard" className="rounded-full border border-ink/15 px-6 py-3 text-[0.82rem] font-semibold hover:border-ink/35">
            Back to dashboard
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-20 right-[-6%] h-[24rem] w-[24rem] rounded-full bg-leaf/10 blur-3xl" />
      <div className="mx-auto max-w-5xl px-5 pt-32 pb-24 md:pt-40">
        <Reveal>
          <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">Module 4.1 · AI need wizard</p>
          <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] font-medium text-balance md:text-[3.4rem]">
            Say it in <em className="display-italic text-saffron">one sentence</em>.<br />
            We handle the rest.
          </h1>
        </Reveal>

        <div className="mt-12 grid gap-8 lg:grid-cols-[1.05fr_0.95fr]">
          {/* ------- input column ------- */}
          <Reveal delay={0.08}>
            <div className="rounded-[1.6rem] border border-ink/10 bg-cream p-7 shadow-card">
              <label htmlFor="need-description" className="flex items-center gap-2 text-[0.72rem] font-bold tracking-[0.2em] text-ink/50 uppercase">
                <PenLine className="h-3.5 w-3.5 text-saffron" /> Describe the need in one sentence
              </label>
              <p className="mt-2 text-[0.72rem] leading-relaxed text-ink/45">Include the item or skill, quantity, location and deadline. Example prompts are available below.</p>
              <textarea
                id="need-description"
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
                rows={5}
                aria-describedby="need-description-help"
                className="mt-4 w-full resize-none rounded-2xl border border-ink/10 bg-paper p-5 text-[0.95rem] leading-relaxed font-medium outline-none focus:border-marigold"
              />
              <div className="mt-3 flex flex-wrap gap-1.5">
                {EXAMPLES.map((ex) => (
                  <button key={ex} onClick={() => setRaw(ex)}
                    className="rounded-full border border-ink/10 bg-paper px-3 py-1.5 text-left text-[0.64rem] font-medium text-ink/55 transition-all hover:border-marigold hover:text-saffron">
                    {ex.length > 46 ? `${ex.slice(0, 46)}…` : ex}
                  </button>
                ))}
              </div>
              <button
                onClick={analyze}
                disabled={raw.trim().length < 12 || phase === "analyzing"}
                className="group mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-night py-4 text-[0.88rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Wand2 className="h-4 w-4" />
                Analyze with AI
              </button>
              {error && (
                <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex items-start gap-2 rounded-xl bg-terra/10 px-4 py-3 text-[0.78rem] font-medium text-terra">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                </motion.p>
              )}
              <p className="mt-4 text-center text-[0.66rem] text-ink/40">
                Only verified NGOs can publish needs on Lokahita.
              </p>
            </div>
          </Reveal>

          {/* ------- output column ------- */}
          <div>
            <AnimatePresence mode="wait">
              {phase === "analyzing" && (
                <motion.div
                  key="analyzing"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -20 }}
                  className="flex h-full min-h-[24rem] flex-col items-center justify-center rounded-[1.6rem] border border-ink/10 bg-night p-10 text-foam"
                >
                  <div className="ring-track h-16 w-16 rounded-full" />
                  <div className="mt-8 space-y-2.5">
                    {ANALYZE_STAGES.map((s, i) => (
                      <motion.p
                        key={s}
                        animate={{ opacity: stageIdx >= i ? 1 : 0.25 }}
                        className={`flex items-center gap-2.5 text-[0.82rem] ${stageIdx === i ? "font-semibold text-marigold" : "text-foam/60"}`}
                      >
                        <span className={`grid h-4 w-4 place-items-center rounded-full text-[0.5rem] font-bold ${stageIdx > i ? "bg-leaf" : "bg-foam/15"}`}>
                          {stageIdx > i ? <Check className="h-2.5 w-2.5" /> : i + 1}
                        </span>
                        {s}
                      </motion.p>
                    ))}
                  </div>
                </motion.div>
              )}

              {phase === "preview" && ai && (
                <motion.div
                  key="preview"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-[1.6rem] border border-marigold/40 bg-cream p-7 shadow-lift"
                >
                  <div className="flex items-center justify-between">
                    <p className="flex items-center gap-2 text-[0.72rem] font-bold tracking-[0.2em] text-saffron uppercase">
                      <ScanSearch className="h-3.5 w-3.5" /> Extraction preview
                    </p>
                    <span className="rounded-full bg-leaf/12 px-3 py-1 text-[0.64rem] font-bold text-leaf">
                      confidence {Math.round(ai.confidence * 100)}%
                    </span>
                  </div>

                  <input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="font-display mt-4 w-full rounded-xl border border-ink/10 bg-paper px-4 py-3 text-[1.15rem] font-medium outline-none focus:border-marigold"
                  />

                  {/* category chips */}
                  <p className="mt-5 mb-2 text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">Category</p>
                  <div className="flex flex-wrap gap-1.5">
                    {CATEGORIES.map((c) => (
                      <button
                        key={c}
                        onClick={() => setCategory(c)}
                        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[0.68rem] font-semibold transition-all ${
                          category === c ? "border-night bg-night text-foam" : "border-ink/12 bg-paper text-ink/60 hover:border-ink/30"
                        }`}
                      >
                        <CategoryIcon category={c} className="h-3 w-3" />
                        {CATEGORY_META[c].singular}
                      </button>
                    ))}
                  </div>

                  {/* urgency */}
                  <p className="mt-5 mb-2 text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">Urgency</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(Object.keys(URGENCY_META) as Urgency[]).map((u) => (
                      <button
                        key={u}
                        onClick={() => setUrgency(u)}
                        className={`rounded-xl border px-2 py-2.5 text-[0.7rem] font-bold tracking-wider uppercase transition-all ${
                          urgency === u ? "shadow-card" : "border-ink/10 bg-paper opacity-60 hover:opacity-100"
                        }`}
                        style={
                          urgency === u
                            ? { background: URGENCY_META[u].color, color: "#FBF8F0", borderColor: URGENCY_META[u].color }
                            : { color: URGENCY_META[u].color, background: URGENCY_META[u].bg }
                        }
                      >
                        {URGENCY_META[u].label}
                      </button>
                    ))}
                  </div>

                  {/* quantity / city / deadline */}
                  <div className="mt-5 grid grid-cols-3 gap-3">
                    <div className="rounded-xl border border-ink/10 bg-paper p-3">
                      <p className="text-[0.6rem] font-semibold tracking-widest text-ink/45 uppercase">Quantity</p>
                      <div className="mt-1.5 flex items-center justify-between">
                        <button onClick={() => setQuantity((q) => Math.max(1, q - (q > 100 ? 10 : 1)))} className="rounded-full bg-ink/8 p-1 hover:bg-ink/15"><Minus className="h-3 w-3" /></button>
                        <span className="font-display text-lg font-semibold">{quantity.toLocaleString("en-IN")}</span>
                        <button onClick={() => setQuantity((q) => q + (q >= 100 ? 10 : 1))} className="rounded-full bg-ink/8 p-1 hover:bg-ink/15"><Plus className="h-3 w-3" /></button>
                      </div>
                      <p className="mt-1 text-center text-[0.62rem] text-ink/45">{ai.unit}s</p>
                    </div>
                    <div className="rounded-xl border border-ink/10 bg-paper p-3">
                      <p className="flex items-center gap-1 text-[0.6rem] font-semibold tracking-widest text-ink/45 uppercase"><MapPin className="h-2.5 w-2.5" /> City</p>
                      <select value={city} onChange={(e) => setCity(e.target.value)} className="mt-1.5 w-full bg-transparent text-[0.85rem] font-semibold outline-none">
                        {CITIES.map((c) => <option key={c.name}>{c.name}</option>)}
                      </select>
                      {ai.locality && <p className="text-[0.62rem] text-ink/45">{ai.locality} detected</p>}
                    </div>
                    <div className="rounded-xl border border-ink/10 bg-paper p-3">
                      <p className="flex items-center gap-1 text-[0.6rem] font-semibold tracking-widest text-ink/45 uppercase"><CalendarDays className="h-2.5 w-2.5" /> Deadline</p>
                      <div className="mt-1.5 flex items-center justify-between">
                        <button onClick={() => setDeadlineDays((d) => Math.max(1, d - 1))} className="rounded-full bg-ink/8 p-1 hover:bg-ink/15"><Minus className="h-3 w-3" /></button>
                        <span className="font-display text-lg font-semibold">{deadlineDays}d</span>
                        <button onClick={() => setDeadlineDays((d) => Math.min(120, d + 1))} className="rounded-full bg-ink/8 p-1 hover:bg-ink/15"><Plus className="h-3 w-3" /></button>
                      </div>
                      <p className="mt-1 text-center text-[0.62rem] text-ink/45">from today</p>
                    </div>
                  </div>

                  {/* location picker */}
                  <div className="mt-5">
                    <p className="mb-2 flex items-center gap-1.5 text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">
                      <MapPin className="h-3 w-3" /> Pin exact delivery / need location
                    </p>
                    <LocationPicker
                      address={address}
                      city={city}
                      lat={lat}
                      lng={lng}
                      mapHeightClass="h-44"
                      onChange={(picked) => {
                        setAddress(picked.address);
                        setCity(picked.city);
                        setLat(picked.lat);
                        setLng(picked.lng);
                      }}
                    />
                  </div>

                  {/* skills */}
                  <p className="mt-5 mb-2 flex items-center gap-1.5 text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">
                    <Users className="h-3 w-3" /> Skills that help
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {skills.map((s) => (
                      <span key={s} className="flex items-center gap-1.5 rounded-full bg-leaf/10 px-3 py-1.5 text-[0.68rem] font-semibold text-leaf">
                        {s}
                        <button onClick={() => setSkills(skills.filter((x) => x !== s))}><X className="h-3 w-3" /></button>
                      </span>
                    ))}
                    {skills.length === 0 && <span className="text-[0.72rem] text-ink/40">None required</span>}
                  </div>

                  {/* Monetary (FUNDS) Campaign Verification Guard & Direct UPI Settings */}
                  {category === "FUNDS" && ngo && !ngo.isVerified && (
                    <div className="mt-5 rounded-2xl border border-terra/30 bg-terra/10 p-4 text-xs">
                      <p className="flex items-center gap-1.5 font-bold text-terra">
                        <ShieldAlert className="h-4 w-4" /> Monetary (FUNDS) Campaigns Restricted
                      </p>
                      <p className="mt-1 text-ink/75 leading-relaxed">
                        Only verified NGOs can raise monetary funds. Your NGO account is currently unverified.
                        You can select another category (Food, Clothing, Education, Medical, Volunteer Time) or complete verification first.
                      </p>
                      <Link
                        href="/ngo/verify"
                        className="mt-3 inline-flex items-center gap-1 rounded-full bg-terra px-4 py-1.5 text-[0.72rem] font-bold text-foam hover:opacity-90 shadow-sm"
                      >
                        Start NGO Verification <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )}

                  {category === "FUNDS" && ngo && ngo.isVerified && (
                    <div className="mt-5 rounded-2xl border border-marigold/30 bg-marigold/10 p-4">
                      <p className="text-[0.68rem] font-bold tracking-widest text-saffron uppercase flex items-center gap-1.5">
                        <QrCode className="h-4 w-4" /> Direct Bank UPI QR Settings (0% Fee)
                      </p>
                      <p className="mt-1 text-[0.72rem] text-ink/65 leading-relaxed">
                        Donors can pay directly to your NGO bank account without gateway fees.
                      </p>
                      <div className="mt-3 space-y-3">
                        <div>
                          <label className="text-[0.62rem] font-bold uppercase tracking-wider text-ink/50">
                            NGO UPI ID (VPA)
                          </label>
                          <input
                            value={upiId}
                            onChange={(e) => setUpiId(e.target.value)}
                            placeholder="e.g. yourorg@sbi"
                            className="mt-1 w-full rounded-xl border border-ink/15 dark:border-ink/25 bg-white dark:bg-night/90 px-3 py-2 text-xs font-mono font-semibold text-ink outline-none focus:border-marigold"
                          />
                        </div>
                        <div>
                          <label className="text-[0.62rem] font-bold uppercase tracking-wider text-ink/50">
                            Upload Official Bank UPI QR Code Image
                          </label>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={uploadingQr}
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setUploadingQr(true);
                              try {
                                const fd = new FormData();
                                fd.append("file", file);
                                fd.append("category", "verification");
                                const res = await fetch("/api/upload", { method: "POST", body: fd });
                                const d = await res.json();
                                if (res.ok && d.url) setUpiQrUrl(d.url);
                              } catch (err) {
                                console.error("QR upload error", err);
                              } finally {
                                setUploadingQr(false);
                              }
                            }}
                            className="mt-1 block w-full text-xs text-ink/70 file:mr-2 file:rounded-full file:border-0 file:bg-night file:px-3 file:py-1 file:text-xs file:font-semibold file:text-foam"
                          />
                          {uploadingQr && <p className="mt-1 text-[0.65rem] text-ink/50">Uploading QR image…</p>}
                          {upiQrUrl && <p className="mt-1 text-[0.65rem] text-leaf font-semibold">✓ QR code image attached successfully</p>}
                        </div>
                      </div>
                    </div>
                  )}

                  {error && (
                    <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-4 flex items-start gap-2 rounded-xl bg-terra/10 px-4 py-3 text-[0.78rem] font-medium text-terra">
                      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> {error}
                    </motion.p>
                  )}

                  <button
                    onClick={publish}
                    disabled={busy || !title.trim() || (category === "FUNDS" && ngo !== null && !ngo.isVerified)}
                    className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-marigold py-4 text-[0.9rem] font-bold text-night transition-all hover:bg-marigold-2 hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4" />}
                    Publish live — status OPEN
                  </button>
                  <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-[0.64rem] text-ink/40">
                    <FileText className="h-3 w-3" /> Transition DRAFT → OPEN is guarded by the need lifecycle engine
                  </p>
                </motion.div>
              )}

              {phase === "draft" && (
                <motion.div
                  key="idle"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="flex h-full min-h-[24rem] flex-col items-center justify-center rounded-[1.6rem] border border-dashed border-ink/15 bg-parch/40 p-10 text-center"
                >
                  <Sparkles className="h-8 w-8 text-ink/25" />
                  <p className="font-display mt-4 max-w-xs text-xl leading-snug text-ink/45 text-balance">
                    Your structured need card appears here after AI analysis.
                  </p>
                  <p className="mt-3 flex items-center gap-2 text-[0.68rem] text-ink/35">
                    Category · urgency · quantity · location · deadline · skills
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
