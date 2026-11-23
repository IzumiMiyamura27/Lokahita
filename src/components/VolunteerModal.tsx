"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { HandHeart, Loader2, Lock, LogIn, UserPlus, X } from "lucide-react";
import type { NeedDTO } from "./NeedCard";

/** Shared volunteer match modal — SUGGESTED → ACCEPTED / COMPLETED with logged hours. */
export default function VolunteerModal({
  need,
  onClose,
  onDone,
}: {
  need: NeedDTO | null;
  onClose: () => void;
  onDone: (msg: string) => void;
}) {
  const [hours, setHours] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [authState, setAuthState] = useState<"unknown" | "signed-in" | "signed-out">("unknown");

  useEffect(() => {
    setHours(4);
    setError("");
    if (!need) return;
    setAuthState("unknown");
    fetch("/api/auth/me")
      .then((r) => setAuthState(r.ok ? "signed-in" : "signed-out"))
      .catch(() => setAuthState("signed-out"));
  }, [need]);

  async function submit(logHours: boolean) {
    if (!need) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/volunteer/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ needId: need.id, hours: logHours ? hours : 0 }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setAuthState("signed-out");
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "Could not create match");
      onDone(`Matched at ${Math.round(data.match.matchScore)}% — the NGO has been notified.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AnimatePresence>
      {need && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-start overflow-y-auto bg-night/60 p-3 backdrop-blur-sm sm:place-items-center sm:p-4"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            onClick={(e) => e.stopPropagation()}
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 30 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="w-full max-w-sm rounded-[1.6rem] bg-cream p-6 shadow-lift"
          >
            <div className="flex items-start justify-between">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-leaf/12 text-leaf">
                <HandHeart className="h-5 w-5" />
              </span>
              <button onClick={onClose} className="rounded-full p-2 text-ink/40 hover:bg-ink/5">
                <X className="h-4 w-4" />
              </button>
            </div>
            <h3 className="font-display mt-4 text-[1.35rem] leading-snug font-medium text-balance">{need.title}</h3>
            <p className="mt-1.5 text-[0.78rem] text-ink/55">
              {need.ngo?.name} · {need.locationCity}
              {need.requiredSkills && need.requiredSkills.length > 0 && ` · wants ${need.requiredSkills.join(", ")}`}
            </p>

            {authState === "unknown" && (
              <div className="mt-6 grid place-items-center py-6">
                <div className="ring-track h-9 w-9 rounded-full" />
              </div>
            )}

            {authState === "signed-out" && (
              <div className="mt-5 text-center">
                <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-marigold/15 text-saffron">
                  <Lock className="h-5 w-5" />
                </div>
                <p className="font-display mt-3 text-lg font-medium">Sign in to volunteer</p>
                <p className="mt-1.5 text-[0.78rem] leading-relaxed text-ink/55">
                  Volunteer matches are personal — the NGO needs to know who is coming.
                </p>
                <div className="mt-4 grid gap-2">
                  <Link href={`/login?next=/needs/${need.id}`} className="flex items-center justify-center gap-2 rounded-full bg-night py-3 text-[0.8rem] font-semibold text-cream hover:bg-saffron">
                    <LogIn className="h-4 w-4" /> Sign in
                  </Link>
                  <Link href={`/register?next=/needs/${need.id}`} className="flex items-center justify-center gap-2 rounded-full border border-ink/15 py-3 text-[0.8rem] font-semibold hover:border-ink/35">
                    <UserPlus className="h-4 w-4" /> Create account
                  </Link>
                </div>
              </div>
            )}

            {authState === "signed-in" && (
            <>
            <div className="mt-5">
              <p className="text-[0.66rem] font-semibold tracking-widest text-ink/45 uppercase">Hours you can give now</p>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {[2, 4, 6, 8].map((h) => (
                  <button
                    key={h}
                    onClick={() => setHours(h)}
                    className={`rounded-xl border px-2 py-2.5 text-sm font-bold transition-all ${
                      hours === h ? "border-leaf bg-leaf/12 text-leaf" : "border-ink/10 bg-paper text-ink/60 hover:border-ink/25"
                    }`}
                  >
                    {h}h
                  </button>
                ))}
              </div>
            </div>

            {error && <p className="mt-3 text-[0.76rem] font-medium text-terra">{error}</p>}

            <button
              onClick={() => submit(true)}
              disabled={busy}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-full bg-leaf py-3.5 text-sm font-semibold text-foam transition-all hover:bg-leaf-2 hover:shadow-lift disabled:opacity-40"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <HandHeart className="h-4 w-4" />}
              Log {hours} hours
            </button>
            <button
              onClick={() => submit(false)}
              disabled={busy}
              className="mt-2 w-full rounded-full border border-ink/12 py-3 text-[0.8rem] font-semibold text-ink/60 transition-colors hover:border-ink/30"
            >
              Just raise my hand
            </button>
            </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
