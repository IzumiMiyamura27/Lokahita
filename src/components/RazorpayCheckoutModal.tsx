"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Check, Download, Loader2, Lock, LogIn, Receipt, ShieldCheck, UserPlus, X } from "lucide-react";
import { inr } from "@/lib/format";
import type { NeedDTO } from "./NeedCard";

const AMOUNT_PRESETS = [500, 1000, 2500, 5000];
const UNIT_COST: Record<string, number> = { FOOD: 50, CLOTHING: 250, EDUCATION: 300, MEDICAL: 200, FUNDS: 1, VOLUNTEER_TIME: 100 };

type Stage = "form" | "processing" | "success" | "failed";

const STAGE_LABELS = ["Creating Razorpay order", "Capturing payment", "Verifying HMAC-SHA256 signature", "Issuing 80G receipt"];

export default function RazorpayCheckoutModal({
  need,
  onClose,
  onSuccess,
}: {
  need: NeedDTO | null;
  onClose: () => void;
  onSuccess?: () => void;
}) {
  const [stage, setStage] = useState<Stage>("form");
  const [stageTick, setStageTick] = useState(0);
  const [amount, setAmount] = useState(1000);
  const [custom, setCustom] = useState("");
  const [donorName, setDonorName] = useState("Aarav Mehta");
  const [donorPan, setDonorPan] = useState("");
  const [error, setError] = useState("");
  const [authState, setAuthState] = useState<"unknown" | "signed-in" | "signed-out">("unknown");
  const [result, setResult] = useState<{ receiptNumber: string | null; is80gIssued: boolean; receiptUrl: string; needStatus: string } | null>(null);

  const effective = custom ? Math.max(1, Math.floor(Number(custom) || 0)) : amount;
  const remaining = need ? Math.max(1, need.quantityRequired - need.quantityFulfilled) : 1;
  const unitsEstimate = useMemo(() => {
    if (!need) return 0;
    if (need.unit === "rupee") return effective;
    const cost = UNIT_COST[need.category] ?? 100;
    return Math.min(remaining, Math.max(1, Math.floor(effective / cost)));
  }, [need, effective, remaining]);

  useEffect(() => {
    if (need) {
      setStage("form");
      setStageTick(0);
      setError("");
      setResult(null);
      setCustom("");
      setAmount(1000);
      setAuthState("unknown");
      // Donations are account-bound — check membership and prefill the name
      fetch("/api/auth/me")
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.user?.name) {
            setDonorName(data.user.name);
            setAuthState("signed-in");
          } else {
            setAuthState("signed-out");
          }
        })
        .catch(() => setAuthState("signed-out"));
    }
  }, [need]);

  async function pay() {
    if (!need) return;
    setStage("processing");
    setStageTick(0);
    setError("");
    try {
      const orderRes = await fetch("/api/donation/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ needId: need.id, amountRupees: effective, units: unitsEstimate, donorName, donorPan }),
      });
      const order = await orderRes.json();
      if (orderRes.status === 401) {
        setAuthState("signed-out");
        setStage("form");
        return;
      }
      if (!orderRes.ok) throw new Error(order.error ?? "Could not create order");
      setStageTick(1);
      await sleep(650);
      setStageTick(2);

      if (!order.paymentId || !order.signature) throw new Error("Gateway did not return a payment handle");
      const verifyRes = await fetch("/api/donation/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId: order.orderId, paymentId: order.paymentId, signature: order.signature }),
      });
      const verify = await verifyRes.json();
      if (!verifyRes.ok) throw new Error(verify.error ?? "Signature verification failed");
      setStageTick(3);
      await sleep(650);
      setStageTick(4);
      setResult(verify);
      setStage("success");
      onSuccess?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Payment failed");
      setStage("failed");
    }
  }

  return (
    <AnimatePresence>
      {need && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center bg-night/60 p-4 backdrop-blur-sm"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30, scale: 0.97 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="relative my-auto w-full max-w-md overflow-hidden rounded-[1.25rem] bg-cream shadow-lift sm:rounded-[1.6rem]"
          >
            <div className="bg-night px-6 pt-6 pb-5 text-foam">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[0.62rem] font-semibold tracking-[0.28em] text-marigold uppercase">Secure checkout</p>
                  <h3 className="font-display mt-1.5 text-xl leading-snug font-medium text-balance">{need.title}</h3>
                  <p className="mt-1 text-[0.72rem] text-foam/55">{need.ngo?.name}</p>
                </div>
                <button onClick={onClose} className="rounded-full p-2 text-foam/60 transition-colors hover:bg-foam/10 hover:text-foam">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {stage === "form" && authState === "unknown" && (
              <div className="grid place-items-center px-6 py-14">
                <div className="ring-track h-10 w-10 rounded-full" />
                <p className="mt-4 text-[0.74rem] font-medium text-ink/45">Checking your membership…</p>
              </div>
            )}

            {stage === "form" && authState === "signed-out" && (
              <div className="px-6 py-9 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-marigold/15 text-saffron">
                  <Lock className="h-6 w-6" />
                </div>
                <h4 className="font-display mt-4 text-[1.4rem] font-medium">Sign in to donate</h4>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink/60">
                  Donations are tied to your account so your 80G receipts and giving ledger stay yours.
                  Sign in, or create a free account in under a minute.
                </p>
                <div className="mt-6 grid gap-2 sm:grid-cols-2">
                  <Link
                    href={`/login?next=/needs/${need.id}`}
                    className="flex items-center justify-center gap-2 rounded-full bg-night py-3 text-[0.82rem] font-semibold text-cream transition-all hover:bg-saffron"
                  >
                    <LogIn className="h-4 w-4" /> Sign in
                  </Link>
                  <Link
                    href={`/register?next=/needs/${need.id}`}
                    className="flex items-center justify-center gap-2 rounded-full border border-ink/15 py-3 text-[0.82rem] font-semibold transition-colors hover:border-ink/35"
                  >
                    <UserPlus className="h-4 w-4" /> Create account
                  </Link>
                </div>
              </div>
            )}

            {stage === "form" && authState === "signed-in" && (
              <div className="space-y-5 px-6 py-6">
                <div>
                  <label className="text-[0.68rem] font-semibold tracking-widest text-ink/50 uppercase">Amount (INR)</label>
                  <div className="mt-2 grid grid-cols-4 gap-2">
                    {AMOUNT_PRESETS.map((p) => (
                      <button
                        key={p}
                        onClick={() => { setAmount(p); setCustom(""); }}
                        className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition-all ${
                          !custom && amount === p
                            ? "border-marigold bg-marigold/15 text-saffron shadow-card"
                            : "border-ink/10 bg-paper text-ink/70 hover:border-ink/25"
                        }`}
                      >
                        {inr(p)}
                      </button>
                    ))}
                  </div>
                  <label htmlFor="custom-amount" className="mt-3 block text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">Custom amount</label>
                  <input
                    id="custom-amount"
                    value={custom}
                    onChange={(e) => setCustom(e.target.value.replace(/[^\d]/g, ""))}
                    inputMode="numeric"
                    aria-label="Custom donation amount in rupees"
                    className="mt-1.5 w-full rounded-xl border border-ink/10 bg-paper px-4 py-2.5 text-sm font-medium outline-none transition-colors focus:border-marigold"
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="receipt-name" className="mb-1.5 block text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">Name on receipt</label>
                    <input
                      id="receipt-name"
                      value={donorName}
                      onChange={(e) => setDonorName(e.target.value)}
                      autoComplete="name"
                      className="w-full rounded-xl border border-ink/10 bg-paper px-4 py-2.5 text-sm font-medium outline-none focus:border-marigold"
                    />
                  </div>
                  <div>
                    <label htmlFor="donor-pan" className="mb-1.5 block text-[0.64rem] font-semibold tracking-widest text-ink/45 uppercase">PAN (optional)</label>
                    <input
                      id="donor-pan"
                      value={donorPan}
                      onChange={(e) => setDonorPan(e.target.value.toUpperCase().slice(0, 10))}
                      aria-label="Donor PAN, optional"
                      className="w-full rounded-xl border border-ink/10 bg-paper px-4 py-2.5 text-sm font-medium tracking-wider outline-none focus:border-marigold"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between rounded-xl bg-parch px-4 py-3 text-[0.78rem]">
                  <span className="text-ink/60">{need.unit === "rupee" ? "Towards the goal" : "Fulfils approximately"}</span>
                  <span className="font-semibold text-ink">
                    {need.unit === "rupee" ? inr(effective) : `${unitsEstimate} ${need.unit}${unitsEstimate === 1 ? "" : "s"}`}
                  </span>
                </div>

                <button
                  onClick={pay}
                  disabled={effective < 1 || !donorName.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-night py-3.5 text-sm font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Lock className="h-3.5 w-3.5" />
                  Pay {inr(effective)} securely
                </button>
                <p className="flex items-center justify-center gap-1.5 text-[0.66rem] text-ink/40">
                  <ShieldCheck className="h-3 w-3 text-leaf" />
                  Razorpay orders API · signature verified server-side via HMAC-SHA256
                </p>
              </div>
            )}

            {stage === "processing" && (
              <div className="space-y-4 px-6 py-8">
                {STAGE_LABELS.map((label, i) => (
                  <motion.div key={label} initial={{ opacity: 0.25 }} animate={{ opacity: stageTick >= i ? 1 : 0.25 }} className="flex items-center gap-3">
                    <span className={`grid h-6 w-6 place-items-center rounded-full text-[0.6rem] font-bold ${
                      stageTick > i ? "bg-leaf text-foam" : stageTick === i ? "bg-marigold text-night" : "bg-ink/10 text-ink/40"
                    }`}>
                      {stageTick > i ? <Check className="h-3 w-3" /> : stageTick === i ? <Loader2 className="h-3 w-3 animate-spin" /> : i + 1}
                    </span>
                    <span className={`text-sm ${stageTick === i ? "font-semibold text-ink" : "text-ink/55"}`}>{label}</span>
                  </motion.div>
                ))}
              </div>
            )}

            {stage === "success" && result && (
              <div className="px-6 py-8 text-center">
                <motion.div
                  initial={{ scale: 0, rotate: -30 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", damping: 12 }}
                  className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-leaf text-foam"
                >
                  <BadgeCheck className="h-8 w-8" />
                </motion.div>
                <h4 className="font-display mt-4 text-2xl font-medium">Dhanyavaad, {donorName.split(" ")[0]}.</h4>
                <p className="mx-auto mt-2 max-w-xs text-sm text-ink/60">
                  {inr(effective)} reached {need.ngo?.name}. The progress bar just moved in real time.
                  {result.needStatus === "PROOF_PENDING" && " This need is now fully funded and awaiting utilization proof."}
                </p>
                {result.is80gIssued && result.receiptNumber ? (
                  <div className="mt-5 rounded-2xl border border-marigold/40 bg-marigold/10 p-4">
                    <p className="flex items-center justify-center gap-2 text-[0.72rem] font-semibold tracking-widest text-saffron uppercase">
                      <Receipt className="h-3.5 w-3.5" /> 80G tax receipt issued
                    </p>
                    <p className="font-mono mt-1 text-sm font-semibold text-ink">{result.receiptNumber}</p>
                    <a
                      href={result.receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 inline-flex items-center gap-2 rounded-full bg-marigold px-5 py-2.5 text-[0.8rem] font-semibold text-night transition-all hover:bg-marigold-2 hover:shadow-lift"
                    >
                      <Download className="h-3.5 w-3.5" /> Download 80G PDF
                    </a>
                  </div>
                ) : (
                  <p className="mt-5 rounded-xl bg-parch px-4 py-3 text-[0.74rem] text-ink/60">
                    80G receipts activate once {need.ngo?.name} completes verification.
                  </p>
                )}
                <button onClick={onClose} className="mt-4 text-[0.78rem] font-semibold text-ink/50 underline underline-offset-4 hover:text-ink">
                  Done
                </button>
              </div>
            )}

            {stage === "failed" && (
              <div className="px-6 py-10 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-terra/15 text-terra">
                  <X className="h-6 w-6" />
                </div>
                <h4 className="font-display mt-4 text-xl font-medium">Payment could not be verified</h4>
                <p className="mx-auto mt-2 max-w-xs text-sm text-ink/55">{error}</p>
                <button onClick={() => setStage("form")} className="mt-5 rounded-full bg-night px-6 py-2.5 text-sm font-semibold text-foam hover:bg-ink-2">
                  Try again
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
