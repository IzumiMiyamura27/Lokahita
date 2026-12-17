"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, CheckCircle2, HandHeart, MapPin, Package, Quote, Sparkles, X } from "lucide-react";
import { pickGivingQuote } from "@/lib/donor-recognition";
import type { NeedDTO } from "./NeedCard";

interface InKindPledgeModalProps {
  need: NeedDTO | null;
  onClose: () => void;
}

export default function InKindPledgeModal({ need, onClose }: InKindPledgeModalProps) {
  const isVolunteer = need?.category === "VOLUNTEER_TIME";
  const [quantity, setQuantity] = useState(5);
  const [preferredDate, setPreferredDate] = useState(() => new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10));
  const [city, setCity] = useState(need?.locationCity ?? "Mumbai");
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (!need) return null;

  const quote = pickGivingQuote(need.id);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitted(true);
  }

  function handleResetAndClose() {
    setSubmitted(false);
    setNote("");
    onClose();
  }

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-night/60 p-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="relative w-full max-w-md overflow-hidden rounded-3xl border border-ink/15 bg-cream p-6 shadow-lift"
        >
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close pledge modal"
            className="absolute top-4 right-4 grid h-8 w-8 place-items-center rounded-full bg-paper text-ink/60 hover:bg-ink/10 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>

          {!submitted ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-10 w-10 place-items-center rounded-2xl bg-night text-marigold">
                  {isVolunteer ? <HandHeart className="h-5 w-5" /> : <Package className="h-5 w-5" />}
                </span>
                <div>
                  <p className="text-[0.65rem] font-bold tracking-widest text-saffron uppercase">
                    {isVolunteer ? "Volunteer Sign-Up" : "In-Kind Item Pledge"}
                  </p>
                  <h3 className="font-display text-lg font-medium text-ink line-clamp-1">{need.title}</h3>
                </div>
              </div>

              <p className="text-xs text-ink/65">
                Coordinating directly with <strong className="text-ink">{need.ngo?.name ?? "Verified NGO"}</strong> in {need.locationCity}.
              </p>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[0.65rem] font-semibold tracking-wider text-ink/55 uppercase">
                    {isVolunteer ? "Hours to pledge" : `Quantity (${need.unit})`}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={Math.max(1, need.quantityRequired - need.quantityFulfilled)}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-ink/15 bg-paper px-3 py-2 text-sm font-semibold text-ink outline-none focus:border-saffron"
                  />
                </div>
                <div>
                  <label className="mb-1 flex items-center gap-1 text-[0.65rem] font-semibold tracking-wider text-ink/55 uppercase">
                    <Calendar className="h-3 w-3" /> Preferred date
                  </label>
                  <input
                    type="date"
                    value={preferredDate}
                    onChange={(e) => setPreferredDate(e.target.value)}
                    className="w-full rounded-xl border border-ink/15 bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-saffron"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[0.65rem] font-semibold tracking-wider text-ink/55 uppercase">
                  <MapPin className="h-3 w-3" /> Drop-off / Meetup City
                </label>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                  className="w-full rounded-xl border border-ink/15 bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-saffron"
                />
              </div>

              <div>
                <label className="mb-1 block text-[0.65rem] font-semibold tracking-wider text-ink/55 uppercase">
                  Note for the NGO (optional)
                </label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder={isVolunteer ? "Skills, availability, or transport details..." : "Item condition, pickup/drop-off timing..."}
                  className="w-full rounded-xl border border-ink/15 bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-saffron"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-full bg-night py-3 text-sm font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift"
              >
                {isVolunteer ? "Confirm Volunteer Shift" : "Confirm Item Pledge"}
              </button>
            </form>
          ) : (
            <div className="py-4 text-center">
              <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-leaf text-foam">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <h4 className="font-display mt-3 text-2xl font-medium text-ink">
                {isVolunteer ? "Shift Scheduled!" : "Pledge Recorded!"}
              </h4>
              <p className="mt-1.5 text-xs text-ink/65">
                You pledged <strong>{quantity} {isVolunteer ? "hours" : need.unit}</strong> for <strong>{need.ngo?.name ?? "this NGO"}</strong> on {preferredDate} ({city}).
              </p>

              <div className="mt-4 rounded-2xl border border-leaf/25 bg-leaf/5 p-4 text-left">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-leaf/15 px-3 py-1 text-[0.68rem] font-bold tracking-wider text-leaf uppercase">
                  <Sparkles className="h-3 w-3" /> {isVolunteer ? "Seva Volunteer Badge" : "In-Kind Supporter Badge"}
                </div>
                <p className="mt-2.5 flex items-start gap-2 text-xs leading-relaxed text-ink/75 italic">
                  <Quote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron" />
                  <span>
                    “{quote.text}” <span className="not-italic font-semibold text-ink/60">— {quote.author}</span>
                  </span>
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetAndClose}
                className="mt-5 rounded-full bg-night px-6 py-2.5 text-sm font-semibold text-foam hover:bg-saffron"
              >
                Done
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
