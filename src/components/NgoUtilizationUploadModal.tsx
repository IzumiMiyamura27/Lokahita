"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BadgeCheck, Camera, FileText, Loader2, MapPin, Timer, UploadCloud, X } from "lucide-react";
import { daysLeft } from "@/lib/format";

export interface ProofNeed {
  id: string;
  title: string;
  proofDueAt?: string | null;
  quantityFulfilled: number;
  quantityRequired: number;
  unit: string;
}

/** MODULE 4.1c — Utilization proof: invoices + geotagged distribution photos. */
export default function NgoUtilizationUploadModal({
  need,
  onClose,
  onUploaded,
}: {
  need: ProofNeed | null;
  onClose: () => void;
  onUploaded: () => void;
}) {
  const [invoices, setInvoices] = useState<File[]>([]);
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [geotag, setGeotag] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (need) {
      setInvoices([]);
      setPhotos([]);
      setDone(false);
      setError("");
    }
  }, [need]);

  const left = daysLeft(need?.proofDueAt ?? null);

  async function submit() {
    if (!need) return;
    setBusy(true);
    setError("");
    try {
      const upload = async (file: File, kind: "invoice" | "photo") => {
        const form = new FormData();
        form.set("kind", kind);
        form.set("needId", need.id);
        form.set("file", file);
        const response = await fetch("/api/documents", { method: "POST", body: form });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? "Evidence upload failed");
        return data.url as string;
      };
      const invoiceUrls = await Promise.all(invoices.map((file) => upload(file, "invoice")));
      const photoUrls = await Promise.all(photos.map((photo) => upload(photo.file, "photo")));
      let currentLocation: { lat: number; lng: number } | null = null;
      if (geotag) {
        if (!navigator.geolocation) throw new Error("This browser does not support location tagging");
        currentLocation = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(
          (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
          () => reject(new Error("Location access is needed for geo-tagged proof")),
          { enableHighAccuracy: true, timeout: 10000 },
        ));
      }
      const res = await fetch(`/api/needs/${need.id}/proof`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoices: invoiceUrls,
          photos: photoUrls,
          geotag: currentLocation,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Upload failed");
      setDone(true);
      onUploaded();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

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
            exit={{ opacity: 0, y: 30, scale: 0.97 }}
            transition={{ type: "spring", damping: 26, stiffness: 320 }}
            className="w-full max-w-lg overflow-hidden rounded-[1.6rem] border border-ink/10 dark:border-ink/20 bg-cream shadow-lift"
          >
            <div className="flex items-start justify-between bg-night px-6 pt-6 pb-5 text-foam">
              <div>
                <p className="text-[0.62rem] font-semibold tracking-[0.28em] text-marigold uppercase">Utilization proof</p>
                <h3 className="font-display mt-1.5 text-xl leading-snug font-medium text-balance">{need.title}</h3>
                <p className="mt-1 text-[0.72rem] text-foam/55">
                  {need.quantityFulfilled.toLocaleString("en-IN")} of {need.quantityRequired.toLocaleString("en-IN")} {need.unit}s delivered
                </p>
              </div>
              <button onClick={onClose} className="rounded-full p-2 text-foam/60 hover:bg-foam/10 hover:text-foam">
                <X className="h-4 w-4" />
              </button>
            </div>

            {!done ? (
              <div className="space-y-4 px-6 py-6">
                <div className="flex items-center justify-between rounded-xl bg-terra/10 px-4 py-3 text-[0.78rem] font-medium text-terra">
                  <span className="flex items-center gap-2">
                    <Timer className="h-4 w-4" />
                    {left != null ? `${left} day${left === 1 ? "" : "s"} left in the 14-day proof window` : "Proof window running"}
                  </span>
                </div>

                <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-ink/15 bg-paper p-5 transition-colors hover:border-marigold">
                  <input
                    type="file"
                    multiple
                    accept=".pdf,image/*"
                    className="hidden"
                    onChange={(e) => setInvoices(Array.from(e.target.files ?? []))}
                  />
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-marigold/15 text-saffron">
                      <FileText className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">Purchase invoices</p>
                      <p className="text-[0.72rem] text-ink/50">PDFs or photos of bills for the procured goods</p>
                    </div>
                  </div>
                  {invoices.length > 0 && (
                    <div className="mt-3 space-y-1">
                      {invoices.map((f) => (
                        <p key={f.name} className="flex items-center gap-2 text-[0.72rem] font-medium text-leaf">
                          <BadgeCheck className="h-3 w-3" /> {f.name}
                        </p>
                      ))}
                    </div>
                  )}
                </label>

                <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-ink/15 bg-paper p-5 transition-colors hover:border-marigold">
                  <input
                    type="file"
                    multiple
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      setPhotos(files.map((file) => ({ file, url: URL.createObjectURL(file) })));
                    }}
                  />
                  <div className="flex items-center gap-3">
                    <span className="grid h-10 w-10 place-items-center rounded-full bg-leaf/12 text-leaf">
                      <Camera className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-sm font-semibold">Distribution photos</p>
                      <p className="text-[0.72rem] text-ink/50">Geo-tagged field evidence of the handover</p>
                    </div>
                  </div>
                  {photos.length > 0 && (
                    <div className="mt-3 flex gap-2">
                      {photos.map((p) => (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img key={p.url} src={p.url} alt="" className="h-14 w-14 rounded-lg border border-ink/10 object-cover" />
                      ))}
                    </div>
                  )}
                </label>

                <button
                  onClick={() => setGeotag((v) => !v)}
                  className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-[0.78rem] font-medium transition-all ${
                    geotag ? "border-leaf/40 bg-leaf/10 text-leaf" : "border-ink/10 bg-paper text-ink/50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <MapPin className="h-4 w-4" />
                    Attach current location to this proof submission
                  </span>
                  <span className={`h-5 w-9 rounded-full p-0.5 transition-colors ${geotag ? "bg-leaf" : "bg-ink/20"}`}>
                    <span className={`block h-4 w-4 rounded-full bg-foam transition-transform ${geotag ? "translate-x-4" : ""}`} />
                  </span>
                </button>

                {error && <p className="text-[0.78rem] font-medium text-terra">{error}</p>}

                <button
                  onClick={submit}
                  disabled={busy || invoices.length === 0 || photos.length === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-full bg-night py-3.5 text-sm font-semibold text-foam transition-all hover:bg-leaf hover:shadow-lift disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                  Submit proof & close the loop
                </button>
              </div>
            ) : (
              <div className="px-6 py-10 text-center">
                <motion.div
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ type: "spring", damping: 12 }}
                  className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-leaf text-foam"
                >
                  <BadgeCheck className="h-8 w-8" />
                </motion.div>
                <h4 className="font-display mt-4 text-2xl font-medium">Loop closed — verified.</h4>
                <p className="mx-auto mt-2 max-w-xs text-sm text-ink/60">
                  This need is now <span className="font-semibold text-leaf">CLOSED_VERIFIED</span>. A utilization
                  report was published to every donor of this campaign.
                </p>
                <button onClick={onClose} className="mt-6 rounded-full bg-night px-8 py-3 text-sm font-semibold text-foam hover:bg-ink-2">
                  Back to dashboard
                </button>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
