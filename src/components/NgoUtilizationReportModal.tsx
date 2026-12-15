"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Camera, FileText, Landmark, MapPin, ShieldCheck, X } from "lucide-react";

export interface ReportNeed {
  id: string;
  title: string;
  quantityFulfilled: number;
  quantityRequired: number;
  unit: string;
  locationCity: string;
  proofInvoicesUrl: string[];
  proofPhotosUrl: string[];
  raisedInPaise?: number;
}

/** Read-only utilization report — the "proof on record" artifact donors see. */
export default function NgoUtilizationReportModal({ need, onClose }: { need: ReportNeed | null; onClose: () => void }) {
  return (
    <AnimatePresence>
      {need && (
        <motion.div
          className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-night/60 p-4 backdrop-blur-sm"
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
            className="w-full max-w-lg overflow-hidden rounded-[1.6rem] border border-ink/10 dark:border-ink/20 bg-cream shadow-lift"
          >
            <div className="relative bg-leaf px-6 pt-6 pb-14 text-foam">
              <div className="blockprint pointer-events-none absolute inset-0 text-foam/20" />
              <div className="relative flex items-start justify-between">
                <div>
                  <p className="flex items-center gap-2 text-[0.62rem] font-bold tracking-[0.28em] text-marigold-2 uppercase">
                    <ShieldCheck className="h-3.5 w-3.5" /> Utilization report · verified
                  </p>
                  <h3 className="font-display mt-2 text-xl leading-snug font-medium text-balance">{need.title}</h3>
                </div>
                <button onClick={onClose} className="rounded-full p-2 text-foam/70 hover:bg-foam/15">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="px-6 pb-6">
              <div className="-mt-8 grid grid-cols-3 gap-2">
                {[
                  [need.quantityFulfilled.toLocaleString("en-IN"), `${need.unit}s delivered`],
                  [`${Math.round((need.quantityFulfilled / Math.max(1, need.quantityRequired)) * 100)}%`, "of the ask"],
                  [`${need.proofInvoicesUrl.length + need.proofPhotosUrl.length}`, "evidence files"],
                ].map(([v, l]) => (
                  <div key={l} className="rounded-2xl border border-ink/10 bg-cream px-3 py-3 text-center shadow-card">
                    <p className="font-display text-[1.25rem] leading-none font-semibold">{v}</p>
                    <p className="mt-1 text-[0.56rem] font-bold tracking-widest text-ink/45 uppercase">{l}</p>
                  </div>
                ))}
              </div>

              <p className="mt-6 mb-2.5 flex items-center gap-2 text-[0.66rem] font-bold tracking-widest text-ink/45 uppercase">
                <Landmark className="h-3.5 w-3.5" /> Purchase invoices
              </p>
              <div className="space-y-2">
                {need.proofInvoicesUrl.map((u, i) => (
                  <a key={u} href={`/api/needs/${need.id}/evidence/${i}`} target="_blank" rel="noopener noreferrer" className="flex min-w-0 items-center justify-between gap-3 rounded-xl border border-ink/10 bg-paper px-4 py-3 transition-all hover:border-leaf/40 hover:shadow-card">
                    <span className="flex items-center gap-2.5 text-[0.82rem] font-semibold">
                      <span className="grid h-8 w-8 place-items-center rounded-lg bg-marigold/15 text-saffron">
                        <FileText className="h-4 w-4" />
                      </span>
                      Invoice #{i + 1}
                    </span>
                    <span className="font-mono text-[0.64rem] text-ink/40">{safeHost(u)}</span>
                  </a>
                ))}
              </div>

              <p className="mt-5 mb-2.5 flex items-center gap-2 text-[0.66rem] font-bold tracking-widest text-ink/45 uppercase">
                <Camera className="h-3.5 w-3.5" /> Distribution photos
              </p>
              <div className="grid grid-cols-3 gap-2">
                {need.proofPhotosUrl.map((u, i) => (
                  <div key={u} className="flex aspect-square flex-col items-center justify-center rounded-xl border border-dashed border-leaf/30 bg-leaf/5 text-center">
                    <Camera className="h-4 w-4 text-leaf" />
                    <p className="mt-1 text-[0.58rem] font-bold text-ink/50">Photo #{i + 1}</p>
                    <p className="flex items-center gap-0.5 text-[0.54rem] text-ink/35">
                      <MapPin className="h-2 w-2" /> {need.locationCity}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-6 rounded-xl bg-night px-4 py-3.5 text-foam">
                <p className="flex items-center gap-2 text-[0.62rem] font-bold tracking-widest text-marigold uppercase">
                  <BadgeCheck className="h-3.5 w-3.5" /> Ledger entry
                </p>
                <p className="font-mono mt-1.5 text-[0.64rem] leading-relaxed text-foam/55">
                  NEED_CLOSED_VERIFIED_PROOF_SUBMITTED · entity {need.id.slice(0, 8)}… · state CLOSED_VERIFIED · donors notified
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function safeHost(u: string): string {
  try {
    return new URL(u).hostname;
  } catch {
    return "attachment";
  }
}
