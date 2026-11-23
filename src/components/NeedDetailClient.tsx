"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, BadgeCheck, CalendarDays, HandHeart, ShieldCheck } from "lucide-react";
import { daysLeft, inrFromPaise } from "@/lib/format";
import NeedCard, { type NeedDTO } from "./NeedCard";
import RazorpayCheckoutModal from "./RazorpayCheckoutModal";
import VolunteerModal from "./VolunteerModal";
import { ProgressBar } from "./ui-bits";

export default function NeedDetailClient({ need, related }: { need: NeedDTO; related: NeedDTO[] }) {
  const [donateNeed, setDonateNeed] = useState<NeedDTO | null>(null);
  const [volunteerNeed, setVolunteerNeed] = useState<NeedDTO | null>(null);
  const [toast, setToast] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const actable = need.status === "OPEN" || need.status === "PARTIALLY_FULFILLED";
  const isVolunteer = need.category === "VOLUNTEER_TIME";
  const days = daysLeft(need.deadline ?? null);

  return (
    <div key={refreshKey}>
      {/* action card */}
      <div className="rounded-[1.4rem] border border-ink/10 bg-cream p-6 shadow-lift">
        <div className="flex items-baseline justify-between">
          <span className="font-display text-[2.6rem] leading-none font-medium">{need.fulfillmentPct}%</span>
          <span className="text-[0.72rem] font-semibold text-ink/50">
            {(need.quantityRequired - need.quantityFulfilled).toLocaleString("en-IN")} {need.unit}s to go
          </span>
        </div>
        <div className="mt-3">
          <ProgressBar pct={need.fulfillmentPct} tone={need.fulfillmentPct >= 85 ? "leaf" : "marigold"} />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-parch/70 px-2 py-2.5">
            <p className="font-display text-[1.05rem] font-semibold">{need.quantityFulfilled.toLocaleString("en-IN")}</p>
            <p className="text-[0.56rem] font-bold tracking-widest text-ink/45 uppercase">Fulfilled</p>
          </div>
          <div className="rounded-xl bg-parch/70 px-2 py-2.5">
            <p className="font-display text-[1.05rem] font-semibold">{inrFromPaise(need.raisedInPaise ?? 0)}</p>
            <p className="text-[0.56rem] font-bold tracking-widest text-ink/45 uppercase">Raised</p>
          </div>
          <div className="rounded-xl bg-parch/70 px-2 py-2.5">
            <p className="font-display text-[1.05rem] font-semibold">{days != null ? `${days}d` : "—"}</p>
            <p className="text-[0.56rem] font-bold tracking-widest text-ink/45 uppercase">Deadline</p>
          </div>
        </div>

        {actable ? (
          <div className="mt-5 space-y-2">
            {isVolunteer ? (
              <button
                onClick={() => setVolunteerNeed(need)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-leaf py-3.5 text-[0.88rem] font-semibold text-foam transition-all hover:bg-leaf-2 hover:shadow-lift"
              >
                <HandHeart className="h-4 w-4" /> Offer your time
              </button>
            ) : (
              <button
                onClick={() => setDonateNeed(need)}
                className="group flex w-full items-center justify-center gap-2 rounded-full bg-night py-3.5 text-[0.88rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift"
              >
                Donate now
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
            )}
            {isVolunteer && (
              <button
                onClick={() => setDonateNeed(need)}
                className="w-full rounded-full border border-ink/12 py-3 text-[0.8rem] font-semibold text-ink/60 transition-colors hover:border-ink/30"
              >
                Fund it instead
              </button>
            )}
            <p className="flex items-center justify-center gap-1.5 pt-1 text-[0.64rem] text-ink/40">
              <CalendarDays className="h-3 w-3" /> Every rupee is matched against the live quantity in real time
            </p>
          </div>
        ) : (
          <div className="mt-5 rounded-2xl bg-leaf/10 px-4 py-4 text-center">
            <p className="flex items-center justify-center gap-2 text-[0.8rem] font-bold text-leaf">
              <ShieldCheck className="h-4 w-4" />
              {need.status === "CLOSED_VERIFIED" ? "Closed & fully verified" : "Fully funded"}
            </p>
            <p className="mt-1 text-[0.68rem] text-ink/50">
              {need.status === "PROOF_PENDING"
                ? "100% reached — waiting for the NGO's utilization proof."
                : "Invoices and geo-tagged photos are on record below."}
            </p>
          </div>
        )}
      </div>

      {/* related */}
      {related.length > 0 && (
        <div className="mt-10 lg:col-span-2 lg:-mx-0">
          <h2 className="font-display text-[1.7rem] font-medium">
            Semantically <em className="display-italic text-saffron">adjacent</em> needs
          </h2>
          <p className="mt-1 text-[0.78rem] text-ink/45">k-NN over 384-dim embeddings — nearest by meaning.</p>
          <div className="mt-6 grid gap-6 md:grid-cols-3">
            {related.map((n, i) => (
              <NeedCard key={n.id} need={n} index={i} onDonate={setDonateNeed} onVolunteer={setVolunteerNeed} />
            ))}
          </div>
        </div>
      )}

      <RazorpayCheckoutModal need={donateNeed} onClose={() => setDonateNeed(null)} onSuccess={() => { setRefreshKey((k) => k + 1); }} />
      <VolunteerModal
        need={volunteerNeed}
        onClose={() => setVolunteerNeed(null)}
        onDone={(msg) => {
          setVolunteerNeed(null);
          setToast(msg);
          setRefreshKey((k) => k + 1);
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
