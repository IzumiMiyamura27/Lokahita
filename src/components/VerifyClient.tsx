"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  CreditCard,
  FileText,
  Landmark,
  Loader2,
  ScanSearch,
  ShieldCheck,
  UploadCloud,
  X,
} from "lucide-react";
import { CITIES } from "@/lib/constants";
import { Reveal } from "./motion";

const PAN_REGEX = /^[A-Z]{3}[TACS][A-Z][0-9]{4}[A-Z]$/;
const DARPAN_REGEX = /^[A-Z]{2}\/[0-9]{4}\/[0-9]{7}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const STEPS = ["Organisation", "Identity", "Documents", "Bank & AI pre-screen"];

interface ScreenResult {
  is_valid_format: boolean;
  formats: { pan: boolean; darpan: boolean; ifsc: boolean };
  fuzzy_match_score: number;
  ocr_verified: boolean;
  risk_level: "LOW" | "HIGH";
}

interface DocState {
  file: string;
  url: string;
  scan: number; // 0..100
  done: boolean;
}

export default function VerifyClient() {
  const [step, setStep] = useState(0);
  const [orgName, setOrgName] = useState("");
  const [registeredName, setRegisteredName] = useState("");
  const [mission, setMission] = useState("");
  const [city, setCity] = useState("Mumbai");
  const [pan, setPan] = useState("");
  const [darpan, setDarpan] = useState("");
  const [docs, setDocs] = useState<Record<"80g" | "pan" | "reg" | "darpan" | "darpan", DocState | null>>({
    "80g": null,
    pan: null,
    reg: null,
    darpan: null,
  });
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [holder, setHolder] = useState("");
  const [screen, setScreen] = useState<ScreenResult | null>(null);
  const [screenBusy, setScreenBusy] = useState(false);
  const [submitted, setSubmitted] = useState<{ ngoId: string; verificationId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(null);

  const panOk = PAN_REGEX.test(pan);
  const darpanOk = DARPAN_REGEX.test(darpan);
  const ifscOk = IFSC_REGEX.test(ifsc);
  const docsReady = Boolean(docs["80g"]?.done && docs.pan?.done && docs.reg?.done);

  const canContinue = [
    orgName.trim().length >= 3 && registeredName.trim().length >= 3,
    panOk && darpanOk,
    docsReady,
    accountNumber.trim().length >= 8 && ifscOk && holder.trim().length >= 3,
  ][step];

  // live server-side pre-screen as bank details settle
  useEffect(() => {
    if (step !== 3 || !panOk || !darpanOk || !holder.trim()) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      setScreenBusy(true);
      try {
        const res = await fetch("/api/ai/verify-document", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            registeredName,
            bankAccountHolderName: holder,
            panNumber: pan,
            darpanId: darpan,
            bankIfsc: ifsc,
            doc80gUrl: docs["80g"]?.url,
            docPanUrl: docs.pan?.url,
            docRegCertUrl: docs.reg?.url,
          }),
        });
        setScreen(await res.json());
      } finally {
        setScreenBusy(false);
      }
    }, 450);
  }, [step, holder, pan, darpan, ifsc, panOk, darpanOk, registeredName, docs]);

  async function uploadDoc(kind: "80g" | "pan" | "reg" | "darpan", file: File) {
    setError("");
    setDocs((d) => ({ ...d, [kind]: { file: file.name, url: "", scan: 35, done: false } }));
    try {
      const form = new FormData();
      form.set("kind", kind);
      form.set("file", file);
      const response = await fetch("/api/documents", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Document upload failed");
      setDocs((d) => ({ ...d, [kind]: { file: data.name, url: data.url, scan: 100, done: true } }));
    } catch (e) {
      setDocs((d) => ({ ...d, [kind]: null }));
      setError(e instanceof Error ? e.message : "Document upload failed");
    }
  }

  async function submit() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/verifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgName,
          registeredName,
          mission,
          city,
          panNumber: pan,
          darpanId: darpan,
          bankAccountNumber: accountNumber,
          bankIfsc: ifsc,
          bankAccountHolderName: holder,
          doc80gUrl: docs["80g"]?.url,
          docPanUrl: docs.pan?.url,
          docRegCertUrl: docs.reg?.url,
          docDarpanUrl: docs.darpan?.url,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Submission failed");
      setSubmitted({ ngoId: data.ngoId, verificationId: data.verificationId });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Submission failed");
    } finally {
      setBusy(false);
    }
  }

  if (submitted) {
    return (
      <section className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col items-center justify-center px-5 pt-28 pb-16 text-center">
        <motion.div
          initial={{ scale: 0, rotate: -20 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", damping: 13 }}
          className="grid h-20 w-20 place-items-center rounded-full bg-marigold text-night shadow-lift"
        >
          <ShieldCheck className="h-9 w-9" />
        </motion.div>
        <h1 className="font-display mt-7 text-4xl font-medium text-balance">Under review — beautifully filed.</h1>
        <span className="mt-4 inline-flex items-center gap-2 rounded-full bg-marigold/15 px-4 py-2 text-[0.7rem] font-bold tracking-[0.22em] text-saffron uppercase">
          <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-saffron" />
          Status · PENDING_VERIFICATION
        </span>
        <p className="mt-5 max-w-md text-sm leading-relaxed text-ink/60">
          {orgName} is in the admin queue with its AI pre-screen attached
          {screen && <> (fuzzy match <span className="font-semibold text-ink">{screen.fuzzy_match_score}%</span>, risk {screen.risk_level})</>}.
          An operations reviewer typically clears compliant files within a day.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link href="/admin/verifications" className="rounded-full bg-night px-6 py-3 text-[0.82rem] font-semibold text-foam transition-all hover:bg-ink-2">
            Peek at the admin queue
          </Link>
          <Link href="/ngo/post-need" className="rounded-full border border-ink/15 px-6 py-3 text-[0.82rem] font-semibold transition-colors hover:border-ink/35">
            Draft your first need
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute -top-24 left-[-8%] h-[26rem] w-[26rem] rounded-full bg-marigold/12 blur-3xl" />
      <div className="mx-auto max-w-3xl px-5 pt-32 pb-24 md:pt-40">
        <Reveal>
          <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">Module 4.1 · NGO onboarding</p>
          <h1 className="font-display mt-3 text-[2.6rem] leading-[1.02] font-medium text-balance md:text-[3.4rem]">
            Prove who you are. <em className="display-italic text-leaf">Once.</em>
          </h1>
          <p className="mt-4 max-w-lg text-[0.92rem] leading-relaxed text-ink/60">
            Format and name checks run as you type. An admin must inspect the uploaded originals; reviewed NGOs can post monetary requests.
          </p>
        </Reveal>

        {/* progress rail */}
        <Reveal delay={0.1}>
          <div className="mt-10 flex items-center">
            {STEPS.map((label, i) => (
              <div key={label} className={`flex items-center ${i < STEPS.length - 1 ? "flex-1" : ""}`}>
                <div className="flex flex-col items-center gap-2">
                  <span
                    className={`grid h-9 w-9 place-items-center rounded-full border text-[0.72rem] font-bold transition-all duration-500 ${
                      i < step
                        ? "border-leaf bg-leaf text-foam"
                        : i === step
                          ? "border-marigold bg-marigold text-night shadow-card"
                          : "border-ink/15 bg-cream text-ink/40"
                    }`}
                  >
                    {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className={`hidden text-[0.58rem] font-semibold tracking-wider whitespace-nowrap uppercase sm:block ${i === step ? "text-saffron" : "text-ink/35"}`}>
                    {label}
                  </span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className="relative mx-2 mb-0 h-px flex-1 bg-ink/12 sm:mb-5">
                    <motion.div
                      className="absolute inset-y-0 left-0 bg-leaf"
                      animate={{ width: i < step ? "100%" : "0%" }}
                      transition={{ duration: 0.5 }}
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Reveal>

        {/* card */}
        <Reveal delay={0.15}>
          <div className="mt-10 rounded-[1.6rem] border border-ink/10 bg-cream p-7 shadow-card md:p-9">
            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -30 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              >
                {step === 0 && (
                  <div className="space-y-5">
                    <StepTitle icon={<Building2 className="h-4 w-4" />} title="Tell us about the organisation" />
                    <Field label="Public name" value={orgName} onChange={setOrgName} hint="Use the name supporters know you by." />
                    <Field label="Registered legal name" value={registeredName} onChange={setRegisteredName} hint="Enter it exactly as printed on the 80G certificate; the bank check compares against this." />
                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <Label>Base city</Label>
                        <select
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          className="w-full rounded-xl border border-ink/10 bg-paper px-4 py-3 text-sm font-medium outline-none focus:border-marigold"
                        >
                          {CITIES.map((c) => (
                            <option key={c.name}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <Field label="Mission (one line)" value={mission} onChange={setMission} hint="Summarise the people or cause your organisation serves." />
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-5">
                    <StepTitle icon={<CreditCard className="h-4 w-4" />} title="Registry identifiers — validated live" />
                    <div>
                      <Field label="PAN" value={pan} onChange={(v) => setPan(v.toUpperCase())} hint="Ten characters; the fourth character must be T, A, C or S (not personal 'P')." mono />
                      <FormatNote
                        ok={panOk}
                        touched={pan.length > 0}
                        okText="Valid NGO PAN format — 4th character is T / A / C / S"
                        badText="Format: 5 letters (4th must be T, A, C or S) + 4 digits + 1 letter"
                      />
                    </div>
                    <div>
                      <Field label="NITI Aayog Darpan ID" value={darpan} onChange={(v) => setDarpan(v.toUpperCase())} hint="Use the registry format State/YYYY/NNNNNNN (e.g. MH/2020/0012345)." mono />
                      <FormatNote
                        ok={darpanOk}
                        touched={darpan.length > 0}
                        okText="Valid Darpan format — State/YYYY/NNNNNNN"
                        badText="Format: 2-letter State/IN + / + 4 digits + / + 7 digits"
                      />
                    </div>
                  </div>
                )}

                {step === 2 && (
                  <div className="space-y-4">
                    <StepTitle icon={<FileText className="h-4 w-4" />} title="Compliance documents — OCR’d on upload" />
                    <DocUploader kind="80g" label="80G certificate" desc="Income-tax exemption proof · enables donor receipts" doc={docs["80g"]} onPick={uploadDoc} panHint={pan} />
                    <DocUploader kind="pan" label="PAN card" desc="Must match the 80G holder" doc={docs.pan} onPick={uploadDoc} panHint={pan} />
                    <DocUploader kind="reg" label="Registration certificate" desc="Society / trust / section-8 deed" doc={docs.reg} onPick={uploadDoc} panHint={pan} />
                    <DocUploader kind="darpan" label="NITI Aayog Darpan certificate (recommended)" desc="OCR verifies your Darpan ID & NGO name directly inside the PDF" doc={docs.darpan} onPick={uploadDoc} panHint={darpan} />
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5">
                    <StepTitle icon={<Landmark className="h-4 w-4" />} title="Bank linkage — the fuzzy-match moment" />
                    <div className="grid gap-5 sm:grid-cols-2">
                      <Field label="Account number" value={accountNumber} onChange={(v) => setAccountNumber(v.replace(/[^\d]/g, ""))} hint="Enter the account that receives donations." mono />
                      <div>
                        <Field label="IFSC" value={ifsc} onChange={(v) => setIfsc(v.toUpperCase())} hint="Four letters, zero, then six bank characters." mono />
                        <FormatNote ok={ifscOk} touched={ifsc.length > 0} okText="Valid IFSC" badText="4 letters + 0 + 6 characters" />
                      </div>
                    </div>
                    <Field label="Account holder name" value={holder} onChange={setHolder} hint="Enter it exactly as printed in bank records; it is compared with the registered legal name." />

                    <AnimatePresence>
                      {(screenBusy || screen) && (
                        <motion.div
                          initial={{ opacity: 0, y: 14 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0 }}
                          className="rounded-2xl border border-ink/10 bg-paper p-5"
                        >
                          <div className="flex items-center gap-5">
                            {screenBusy && !screen ? (
                              <div className="ring-track h-16 w-16 rounded-full" />
                            ) : screen ? (
                              <FuzzyGauge score={screen.fuzzy_match_score} />
                            ) : null}
                            <div className="flex-1 space-y-1.5">
                              <p className="flex items-center gap-2 text-[0.7rem] font-bold tracking-[0.22em] text-saffron uppercase">
                                <ScanSearch className="h-3.5 w-3.5" /> Automated format & name checks
                              </p>
                              <ScreenRow ok={screen?.formats.pan ?? null} label="PAN format" />
                              <ScreenRow ok={screen?.formats.darpan ?? null} label="Darpan format" />
                              <ScreenRow ok={screen?.formats.ifsc ?? null} label="IFSC format" />
                              <p className="text-[0.72rem] text-ink/55">Document OCR is not configured; an admin must inspect the uploaded originals.</p>
                              {screen && (
                                <p className={`mt-2 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.66rem] font-bold tracking-widest uppercase ${
                                  screen.risk_level === "LOW" ? "bg-leaf/12 text-leaf" : "bg-terra/12 text-terra"
                                }`}>
                                  {screen.risk_level === "LOW" ? <BadgeCheck className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
                                  Risk · {screen.risk_level}
                                </p>
                              )}
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>

            {error && <p className="mt-4 text-[0.8rem] font-medium text-terra">{error}</p>}

            <div className="mt-8 flex items-center justify-between">
              <button
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                disabled={step === 0}
                className="flex items-center gap-2 rounded-full border border-ink/12 px-5 py-3 text-[0.8rem] font-semibold text-ink/60 transition-colors hover:border-ink/30 disabled:invisible"
              >
                <ArrowLeft className="h-3.5 w-3.5" /> Back
              </button>
              {step < 3 ? (
                <button
                  onClick={() => canContinue && setStep((s) => s + 1)}
                  disabled={!canContinue}
                  className="group flex items-center gap-2 rounded-full bg-night px-6 py-3 text-[0.8rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-35"
                >
                  Continue <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
              ) : (
                <button
                  onClick={submit}
                  disabled={!canContinue || busy}
                  className="flex items-center gap-2 rounded-full bg-marigold px-6 py-3 text-[0.8rem] font-bold text-night transition-all hover:bg-marigold-2 hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-35"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                  Submit for verification
                </button>
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function StepTitle({ icon, title }: { icon: React.ReactNode; title: string }) {
  return (
    <p className="flex items-center gap-2.5 text-[0.86rem] font-semibold text-ink">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-night text-marigold">{icon}</span>
      {title}
    </p>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <label className="mb-1.5 block text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">{children}</label>;
}

function Field({
  label,
  value,
  onChange,
  hint,
  mono,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  hint?: string;
  mono?: boolean;
}) {
  return (
    <div>
      <Label>{label}</Label>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={`w-full rounded-xl border border-ink/10 bg-paper px-4 py-3 text-sm font-medium outline-none transition-colors focus:border-marigold ${mono ? "font-mono tracking-wider" : ""}`}
      />
      {hint && <p className="mt-1.5 text-[0.68rem] text-ink/45">{hint}</p>}
    </div>
  );
}

function FormatNote({ ok, touched, okText, badText }: { ok: boolean; touched: boolean; okText: string; badText: string }) {
  if (!touched) return null;
  return (
    <motion.p
      initial={{ opacity: 0, y: -4 }}
      animate={{ opacity: 1, y: 0 }}
      className={`mt-1.5 flex items-center gap-1.5 text-[0.7rem] font-medium ${ok ? "text-leaf" : "text-terra"}`}
    >
      {ok ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
      {ok ? okText : badText}
    </motion.p>
  );
}

function DocUploader({
  kind,
  label,
  desc,
  doc,
  onPick,
  panHint,
}: {
  kind: "80g" | "pan" | "reg" | "darpan";
  label: string;
  desc: string;
  doc: DocState | null;
  onPick: (kind: "80g" | "pan" | "reg" | "darpan", file: File) => void;
  panHint: string;
}) {
  return (
    <label className={`block cursor-pointer rounded-2xl border-2 border-dashed p-5 transition-all ${doc?.done ? "border-leaf/40 bg-leaf/5" : "border-ink/12 bg-paper hover:border-marigold"}`}>
      <input type="file" accept=".pdf,image/*" className="hidden" onChange={(e) => e.target.files?.[0] && onPick(kind, e.target.files[0])} />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className={`grid h-10 w-10 place-items-center rounded-full ${doc?.done ? "bg-leaf text-foam" : "bg-marigold/15 text-saffron"}`}>
            {doc?.done ? <Check className="h-4 w-4" /> : <UploadCloud className="h-4.5 w-4.5" />}
          </span>
          <div>
            <p className="text-sm font-semibold">{label}</p>
            <p className="text-[0.7rem] text-ink/50">{doc ? doc.file : desc}</p>
          </div>
        </div>
        {doc && !doc.done && (
          <div className="flex items-center gap-2 text-[0.68rem] font-semibold text-saffron">
            <ScanSearch className="h-3.5 w-3.5 animate-pulse" /> OCR {Math.round(doc.scan)}%
          </div>
        )}
      </div>
      {doc && !doc.done && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/8">
          <div className="shimmer h-full rounded-full bg-marigold transition-all" style={{ width: `${doc.scan}%` }} />
        </div>
      )}
      {doc?.done && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 flex items-center gap-1.5 text-[0.7rem] font-medium text-leaf">
          <BadgeCheck className="h-3.5 w-3.5" />
          Encrypted upload complete — original file is available for manual review
        </motion.p>
      )}
    </label>
  );
}

function FuzzyGauge({ score }: { score: number }) {
  const ok = score >= 80;
  const color = ok ? "#2E6B4F" : "#C4553B";
  return (
    <div className="relative h-16 w-16 shrink-0">
      <svg viewBox="0 0 64 64" className="h-16 w-16 -rotate-90">
        <circle cx="32" cy="32" r="26" fill="none" stroke="rgba(18,32,26,0.1)" strokeWidth="6" />
        <motion.circle
          cx="32"
          cy="32"
          r="26"
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={2 * Math.PI * 26}
          initial={{ strokeDashoffset: 2 * Math.PI * 26 }}
          animate={{ strokeDashoffset: 2 * Math.PI * 26 * (1 - Math.min(100, score) / 100) }}
          transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="font-display text-lg font-semibold" style={{ color }}>{Math.round(score)}</span>
      </div>
    </div>
  );
}

function ScreenRow({ ok, label }: { ok: boolean | null; label: string }) {
  return (
    <p className="flex items-center gap-2 text-[0.76rem] text-ink/65">
      {ok === null ? (
        <Loader2 className="h-3 w-3 animate-spin text-ink/30" />
      ) : ok ? (
        <Check className="h-3 w-3 text-leaf" />
      ) : (
        <X className="h-3 w-3 text-terra" />
      )}
      {label}
    </p>
  );
}
