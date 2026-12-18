"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  Clock,
  CreditCard,
  FileText,
  Landmark,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from "lucide-react";
import { CITIES } from "@/lib/constants";
import { formatDate } from "@/lib/format";
import { Reveal } from "./motion";

const PAN_REGEX = /^[A-Z]{3}[TACS][A-Z][0-9]{4}[A-Z]$/;
const DARPAN_REGEX = /^[A-Z]{2}\/[0-9]{4}\/[0-9]{7}$/;
const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const STEPS = ["Organisation", "Identity", "Documents", "Bank Details"];

type DocKind = "80g" | "pan" | "reg" | "darpan" | "passbook";

const DOC_LABELS: Record<DocKind, string> = {
  "80g": "80G certificate",
  pan: "NGO PAN card",
  reg: "Registration certificate",
  darpan: "Darpan certificate",
  passbook: "Bank passbook",
};

interface DocState {
  file: string;
  url: string;
  size: number;
  type: string;
  uploadedAt: string;
  done: boolean;
}

interface ExistingVerification {
  ngoName: string;
  isVerified: boolean;
  status: string;
  rejectionReason: string | null;
  createdAt: string | null;
  reviewedAt: string | null;
}

function formatBytes(bytes: number): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function fileTypeLabel(name: string, type: string): string {
  if (type === "application/pdf" || name.toLowerCase().endsWith(".pdf")) return "PDF";
  if (type.startsWith("image/")) return `Image (${type.replace("image/", "").toUpperCase()})`;
  return name.split(".").pop()?.toUpperCase() ?? "File";
}

export default function VerifyClient() {
  const [step, setStep] = useState(0);
  const [orgName, setOrgName] = useState("");
  const [registeredName, setRegisteredName] = useState("");
  const [mission, setMission] = useState("");
  const [city, setCity] = useState("");
  const [pan, setPan] = useState("");
  const [darpan, setDarpan] = useState("");
  const [docs, setDocs] = useState<Record<DocKind, DocState | null>>({
    "80g": null,
    pan: null,
    reg: null,
    darpan: null,
    passbook: null,
  });
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [holder, setHolder] = useState("");
  const [submitted, setSubmitted] = useState<{ ngoId: string; verificationId: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [existing, setExisting] = useState<ExistingVerification | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [restart, setRestart] = useState(false);

  const panOk = PAN_REGEX.test(pan);
  const darpanOk = DARPAN_REGEX.test(darpan);
  const accountOk = BANK_ACCOUNT_REGEX.test(accountNumber);
  const ifscOk = IFSC_REGEX.test(ifsc);
  const docsReady = Boolean(docs["80g"]?.done && docs.pan?.done && docs.reg?.done && docs.darpan?.done);

  const canContinue = [
    orgName.trim().length >= 3 && registeredName.trim().length >= 3,
    panOk && darpanOk,
    docsReady,
    accountOk && ifscOk && holder.trim().length >= 3 && Boolean(docs.passbook?.done),
  ][step];

  // load the NGO's latest verification so returning NGOs see their status first
  useEffect(() => {
    let alive = true;
    fetch("/api/ngo/dashboard")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d?.ngo) return;
        setOrgName(d.ngo.name ?? "");
        setRegisteredName(d.ngo.registeredName ?? "");
        setMission(d.ngo.mission ?? "");
        if (d.ngo.city) setCity(d.ngo.city);
        if (d.verification) {
          setPan(d.verification.panNumber ?? "");
          setDarpan(d.verification.darpanId ?? "");
          setExisting({
            ngoName: d.ngo.name,
            isVerified: Boolean(d.ngo.isVerified),
            status: d.verification.status,
            rejectionReason: d.verification.rejectionReason ?? null,
            createdAt: d.verification.createdAt ?? null,
            reviewedAt: d.verification.reviewedAt ?? null,
          });
        }
      })
      .catch(() => {})
      .finally(() => alive && setStatusLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  async function uploadDoc(kind: DocKind, file: File) {
    setError("");
    setDocs((d) => ({ ...d, [kind]: { file: file.name, url: "", size: file.size, type: file.type, uploadedAt: "", done: false } }));
    try {
      const form = new FormData();
      form.set("kind", kind);
      form.set("file", file);
      const response = await fetch("/api/documents", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error ?? "Document upload failed");
      setDocs((d) => ({ ...d, [kind]: { file: data.name, url: data.url, size: data.size ?? file.size, type: file.type, uploadedAt: new Date().toISOString(), done: true } }));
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
          docPassbookUrl: docs.passbook?.url,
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
          <Sparkles className="h-9 w-9" />
        </motion.div>
        <h1 className="font-display mt-7 text-4xl font-medium text-balance">Thank you for registering on Lokahita!</h1>
        <p className="mt-4 max-w-md text-[0.95rem] leading-relaxed text-ink/70">
          Welcome aboard, <span className="font-semibold text-ink">{orgName}</span>. Your registration has been received successfully.
        </p>
        <span className="mt-6 inline-flex items-center gap-2 rounded-full bg-marigold/15 px-4 py-2 text-[0.72rem] font-bold tracking-[0.18em] text-saffron uppercase">
          <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-saffron" />
          Approval by admin awaited
        </span>
        <p className="mt-5 max-w-md text-sm leading-relaxed text-ink/60">
          Please wait for the verification process to complete. We will review your details and documents, and you can start posting needs once your NGO is approved.
        </p>
        <Link href="/" className="mt-9 rounded-full bg-night px-7 py-3 text-[0.82rem] font-semibold text-foam transition-all hover:bg-saffron">
          Go to home
        </Link>
      </section>
    );
  }

  if (statusLoading) {
    return (
      <div className="grid min-h-[70dvh] place-items-center pt-24">
        <div className="ring-track h-14 w-14 rounded-full" />
      </div>
    );
  }

  if (existing && !restart) {
    return (
      <VerificationStatusPanel
        existing={existing}
        onRestart={() => {
          setRestart(true);
          setStep(0);
        }}
      />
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
            {restart
              ? "Update your details and upload fresh documents. Your new submission goes to the admin team for review."
              : "Complete the four steps below. Our admin team reviews your details and documents before your NGO can post monetary requests."}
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
                        <input
                          type="text"
                          list="verify-cities"
                          value={city}
                          onChange={(e) => setCity(e.target.value)}
                          placeholder="Select or enter your city"
                          className="w-full rounded-xl border border-ink/10 bg-paper px-4 py-3 text-sm font-medium outline-none focus:border-marigold"
                        />
                        <datalist id="verify-cities">
                          {CITIES.map((c) => (
                            <option key={c.name} value={c.name} />
                          ))}
                        </datalist>
                      </div>
                      <Field label="Mission (one line)" value={mission} onChange={setMission} hint="Summarise the people or cause your organisation serves." />
                    </div>
                  </div>
                )}

                {step === 1 && (
                  <div className="space-y-5">
                    <StepTitle icon={<CreditCard className="h-4 w-4" />} title="NGO identity details" />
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
                    <DocUploader kind="80g" label="80G certificate" desc="Income-tax exemption proof · enables donor receipts (PDF or image)" doc={docs["80g"]} onPick={uploadDoc} />
                    <DocUploader kind="pan" label="NGO PAN card" desc="Organisation PAN card (PDF or image)" doc={docs.pan} onPick={uploadDoc} />
                    <DocUploader kind="reg" label="Registration certificate" desc="Society / trust / section-8 deed (PDF or image)" doc={docs.reg} onPick={uploadDoc} />
                    <DocUploader kind="darpan" label="NITI Aayog Darpan certificate" desc="OCR verifies your Darpan ID & NGO name directly inside the PDF or image" doc={docs.darpan} onPick={uploadDoc} />
                    <UploadedDocsSummary docs={docs} kinds={["80g", "pan", "reg", "darpan"]} />
                  </div>
                )}

                {step === 3 && (
                  <div className="space-y-5">
                    <StepTitle icon={<Landmark className="h-4 w-4" />} title="Bank Details" />
                    <div className="grid gap-5 sm:grid-cols-2">
                      <div>
                        <Field label="Account number" value={accountNumber} onChange={(v) => setAccountNumber(v.replace(/[^\d]/g, ""))} hint="Format: 9 to 18 numeric digits (e.g. 50200041829017)." mono />
                        <FormatNote ok={accountOk} touched={accountNumber.length > 0} okText="Valid bank account number (9–18 digits)" badText="Format: 9 to 18 numeric digits" />
                      </div>
                      <div>
                        <Field label="IFSC" value={ifsc} onChange={(v) => setIfsc(v.toUpperCase())} hint="Format: AAAA0XXXXXX (4 letters, 0, then 6 alphanumeric characters)." mono />
                        <FormatNote ok={ifscOk} touched={ifsc.length > 0} okText="Valid IFSC format — AAAA0XXXXXX" badText="Format: AAAA0XXXXXX (4 letters + 0 + 6 alphanumeric characters)" />
                      </div>
                    </div>
                    <Field label="Account holder name" value={holder} onChange={setHolder} hint="Enter the name exactly as printed in your bank passbook." />
                    <DocUploader kind="passbook" label="Bank passbook" desc="Front page of the passbook showing account number, IFSC and holder name (PDF or image)" doc={docs.passbook} onPick={uploadDoc} />
                    <UploadedDocsSummary docs={docs} kinds={["passbook"]} />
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
                  {restart ? "Submit re-verification" : "Submit for verification"}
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
}: {
  kind: DocKind;
  label: string;
  desc: string;
  doc: DocState | null;
  onPick: (kind: DocKind, file: File) => void;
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
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Uploading…
          </div>
        )}
      </div>
      {doc && !doc.done && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink/8">
          <div className="shimmer h-full w-1/2 rounded-full bg-marigold transition-all" />
        </div>
      )}
      {doc?.done && (
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-3 flex items-center gap-1.5 text-[0.7rem] font-medium text-leaf">
          <BadgeCheck className="h-3.5 w-3.5" />
          Uploaded securely — click to replace the file
        </motion.p>
      )}
    </label>
  );
}

function UploadedDocsSummary({ docs, kinds }: { docs: Record<DocKind, DocState | null>; kinds: DocKind[] }) {
  const uploaded = kinds.filter((k) => docs[k]?.done);
  return (
    <div className="mt-2 rounded-2xl border border-ink/10 bg-paper p-5">
      <div className="flex items-center justify-between">
        <p className="text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">Uploaded document details</p>
        <span className="text-[0.7rem] font-semibold text-ink/60">
          {uploaded.length} of {kinds.length} uploaded
        </span>
      </div>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full text-left text-[0.78rem]">
          <thead>
            <tr className="border-b border-ink/10 text-[0.65rem] tracking-wider text-ink/45 uppercase">
              <th className="py-2 pr-3 font-semibold">Document</th>
              <th className="py-2 pr-3 font-semibold">File name</th>
              <th className="py-2 pr-3 font-semibold">Type</th>
              <th className="py-2 pr-3 font-semibold">Size</th>
              <th className="py-2 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody>
            {kinds.map((k) => {
              const d = docs[k];
              return (
                <tr key={k} className="border-b border-ink/5 last:border-0">
                  <td className="py-2.5 pr-3 font-semibold text-ink">{DOC_LABELS[k]}</td>
                  <td className="max-w-[12rem] truncate py-2.5 pr-3 text-ink/70" title={d?.file}>{d?.file ?? "—"}</td>
                  <td className="py-2.5 pr-3 text-ink/70">{d ? fileTypeLabel(d.file, d.type) : "—"}</td>
                  <td className="py-2.5 pr-3 text-ink/70">{d ? formatBytes(d.size) : "—"}</td>
                  <td className="py-2.5">
                    {d?.done ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-leaf/10 px-2.5 py-1 text-[0.68rem] font-semibold text-leaf">
                        <Check className="h-3 w-3" /> Uploaded
                      </span>
                    ) : d ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-marigold/15 px-2.5 py-1 text-[0.68rem] font-semibold text-saffron">
                        <Loader2 className="h-3 w-3 animate-spin" /> Uploading
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-full bg-ink/5 px-2.5 py-1 text-[0.68rem] font-semibold text-ink/50">Not uploaded</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const STATUS_META: Record<string, { label: string; tone: string; text: string }> = {
  PENDING_VERIFICATION: {
    label: "Approval awaited",
    tone: "bg-marigold/15 text-saffron",
    text: "Your documents are with the admin team. Please wait for the verification process to complete.",
  },
  VERIFIED: {
    label: "Verified",
    tone: "bg-leaf/12 text-leaf",
    text: "Your NGO is verified. You can post needs and receive donations.",
  },
  RESUBMISSION_REQUIRED: {
    label: "Resubmission required",
    tone: "bg-terra/12 text-terra",
    text: "The admin team needs updated details or documents. Please start re-verification.",
  },
  REJECTED: {
    label: "Rejected",
    tone: "bg-terra/12 text-terra",
    text: "Your last submission was not approved. You can correct your details and apply again.",
  },
  DRAFT: {
    label: "Draft",
    tone: "bg-ink/8 text-ink/70",
    text: "Your verification has not been submitted yet.",
  },
};

function VerificationStatusPanel({ existing, onRestart }: { existing: ExistingVerification; onRestart: () => void }) {
  const status = existing.isVerified ? "VERIFIED" : existing.status;
  const meta = STATUS_META[status] ?? STATUS_META.DRAFT;
  const needsAction = status === "RESUBMISSION_REQUIRED" || status === "REJECTED";
  const Icon = status === "VERIFIED" ? BadgeCheck : needsAction ? ShieldAlert : Clock;
  return (
    <section className="mx-auto max-w-2xl px-5 pt-32 pb-24 md:pt-40">
      <Reveal>
        <p className="text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">NGO verification</p>
        <h1 className="font-display mt-3 text-[2.4rem] leading-[1.05] font-medium text-balance">Verification status</h1>
      </Reveal>
      <Reveal delay={0.1}>
        <div className="mt-8 rounded-[1.6rem] border border-ink/10 bg-cream p-7 shadow-card md:p-9">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className={`grid h-12 w-12 place-items-center rounded-xl ${meta.tone}`}>
                <Icon className="h-6 w-6" />
              </span>
              <div>
                <p className="text-[0.7rem] font-semibold tracking-widest text-ink/45 uppercase">Organisation</p>
                <p className="text-lg font-semibold text-ink">{existing.ngoName}</p>
              </div>
            </div>
            <span className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-[0.72rem] font-bold tracking-[0.14em] uppercase ${meta.tone}`}>
              {status === "PENDING_VERIFICATION" && <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-saffron" />}
              {meta.label}
            </span>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-ink/70">{meta.text}</p>
          {existing.rejectionReason && needsAction && (
            <p className="mt-4 rounded-xl border border-terra/25 bg-terra/8 px-4 py-3 text-[0.82rem] text-terra">
              <span className="font-semibold">Admin note:</span> {existing.rejectionReason}
            </p>
          )}
          <dl className="mt-6 grid gap-4 border-t border-ink/10 pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[0.66rem] font-semibold tracking-widest text-ink/45 uppercase">Submitted on</dt>
              <dd className="mt-1 font-medium text-ink">{existing.createdAt ? formatDate(existing.createdAt) : "—"}</dd>
            </div>
            <div>
              <dt className="text-[0.66rem] font-semibold tracking-widest text-ink/45 uppercase">Reviewed on</dt>
              <dd className="mt-1 font-medium text-ink">{existing.reviewedAt ? formatDate(existing.reviewedAt) : "Awaiting review"}</dd>
            </div>
          </dl>
          <div className="mt-8 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onRestart}
              className={`flex items-center gap-2 rounded-full px-6 py-3 text-[0.82rem] font-semibold transition-all ${needsAction ? "bg-terra text-foam hover:bg-terra/90" : "bg-night text-foam hover:bg-saffron"}`}
            >
              <RefreshCw className="h-4 w-4" /> Start re-verification
            </button>
            <Link href="/" className="rounded-full border border-ink/15 px-6 py-3 text-[0.82rem] font-semibold transition-colors hover:border-ink/35">
              Go to home
            </Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
