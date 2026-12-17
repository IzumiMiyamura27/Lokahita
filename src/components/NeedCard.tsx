"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Bookmark, CalendarDays, HandHeart, Package } from "lucide-react";
import { CATEGORY_META, type NeedCategory, type NeedStatus, type Urgency } from "@/lib/constants";
import { daysLeft, inrFromPaise } from "@/lib/format";
import { needImage } from "@/lib/images";
import { CategoryIcon, LocationChip, ProgressBar, UrgencyBadge } from "./ui-bits";

export interface NeedDTO {
  id: string;
  title: string;
  category: NeedCategory;
  urgency: Urgency;
  status: NeedStatus;
  quantityRequired: number;
  quantityFulfilled: number;
  unit: string;
  fulfillmentPct: number;
  locationCity: string;
  distanceKm?: number | null;
  deadline?: string | null;
  raisedInPaise?: number;
  requiredSkills?: string[];
  ngo?: { id: string; name: string; city: string; isVerified: boolean; badge: string; upiId?: string | null; upiQrUrl?: string | null };
}

export default function NeedCard({
  need,
  onDonate,
  onVolunteer,
  onPledge,
  isSaved = false,
  onToggleSave,
  index = 0,
  topSlot,
}: {
  need: NeedDTO;
  onDonate?: (need: NeedDTO) => void;
  onVolunteer?: (need: NeedDTO) => void;
  onPledge?: (need: NeedDTO) => void;
  isSaved?: boolean;
  onToggleSave?: (needId: string) => void;
  index?: number;
  topSlot?: React.ReactNode;
}) {
  const days = daysLeft(need.deadline ?? null);
  const isVolunteer = need.category === "VOLUNTEER_TIME";
  const nearDone = need.fulfillmentPct >= 85;
  const actable = need.status === "OPEN" || need.status === "PARTIALLY_FULFILLED";

  return (
    <motion.article
      initial={{ opacity: 0, y: 30 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.7, delay: (index % 6) * 0.06, ease: [0.22, 1, 0.36, 1] }}
      whileHover={{ y: -6 }}
      className="group relative flex flex-col overflow-hidden rounded-[1.4rem] border border-ink/10 bg-cream shadow-card transition-shadow duration-500 hover:shadow-lift"
    >
      <div className="relative h-44 overflow-hidden">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={needImage(need)}
          alt={CATEGORY_META[need.category].label}
          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-night/70 via-night/10 to-transparent" />
        <div className="absolute top-3 left-3 right-3 flex items-start justify-between">
          <UrgencyBadge urgency={need.urgency} />
          <span className="flex items-center gap-1.5 rounded-full bg-paper/90 px-2.5 py-1 text-[0.62rem] font-semibold tracking-wide text-ink uppercase backdrop-blur">
            <CategoryIcon category={need.category} className="h-3 w-3 text-saffron" />
            {CATEGORY_META[need.category].singular}
          </span>
        </div>
        {topSlot && (
          <div className="absolute top-11 left-3">
            {topSlot}
          </div>
        )}
        <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between">
          <LocationChip city={need.locationCity} km={need.distanceKm ?? null} />
          {days != null && (
            <span className="flex items-center gap-1 text-[0.68rem] font-medium text-foam/85">
              <CalendarDays className="h-3 w-3" />
              {days === 0 ? "Ends today" : `${days}d left`}
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-5">
        <span className="truncate text-[0.74rem] font-semibold text-ink/60">{need.ngo?.name ?? "Lokahita"}</span>

        <Link href={`/needs/${need.id}`} className="group/title">
          <h3 className="font-display text-[1.28rem] leading-snug font-medium text-ink text-balance transition-colors group-hover/title:text-saffron">
            {need.title}
            <ArrowUpRight className="mb-0.5 ml-1 inline h-3.5 w-3.5 opacity-0 transition-all group-hover/title:inline group-hover/title:opacity-100" />
          </h3>
        </Link>

        <div className="mt-auto space-y-2">
          <div className="flex items-baseline justify-between text-[0.72rem] font-medium">
            <span className="text-ink/60">
              <span className="font-display text-[1.05rem] font-semibold text-ink">{need.quantityFulfilled.toLocaleString("en-IN")}</span>
              {" / "}
              {need.quantityRequired.toLocaleString("en-IN")} {need.unit}s
            </span>
            <span className={`font-semibold ${nearDone ? "text-leaf" : "text-saffron"}`}>{need.fulfillmentPct}%</span>
          </div>
          <ProgressBar pct={need.fulfillmentPct} tone={nearDone ? "leaf" : "marigold"} />
        </div>

        <div className="mt-2 flex items-center justify-between border-t border-ink/8 pt-3.5">
          <span className="text-[0.72rem] text-ink/50">
            {(need.raisedInPaise ?? 0) > 0 ? (
              <>
                <span className="font-semibold text-ink">{inrFromPaise(need.raisedInPaise!)}</span> raised
              </>
            ) : (
              <span>Be the first to give</span>
            )}
          </span>
          {actable ? (
            isVolunteer ? (
              onVolunteer ? (
                <button
                  type="button"
                  onClick={() => onVolunteer(need)}
                  className="flex items-center gap-1.5 rounded-full bg-leaf px-4 py-2 text-[0.74rem] font-semibold text-foam transition-all hover:bg-leaf-2 hover:shadow-lift"
                >
                  <HandHeart className="h-3.5 w-3.5" /> Volunteer
                </button>
              ) : (
                <Link href={`/needs/${need.id}`} className="flex items-center gap-1.5 rounded-full bg-leaf px-4 py-2 text-[0.74rem] font-semibold text-foam transition-all hover:bg-leaf-2 hover:shadow-lift">
                  <HandHeart className="h-3.5 w-3.5" /> Volunteer
                </Link>
              )
            ) : onDonate ? (
              <div className="flex items-center gap-1.5">
                {onToggleSave && (
                  <button
                    type="button"
                    onClick={() => onToggleSave(need.id)}
                    aria-label={isSaved ? "Remove from saved needs" : "Save need"}
                    title={isSaved ? "Saved" : "Save need"}
                    className={`grid h-8 w-8 place-items-center rounded-full border transition-all ${
                      isSaved
                        ? "border-saffron bg-saffron/15 text-saffron"
                        : "border-ink/15 bg-paper text-ink/50 hover:border-ink/30 hover:text-ink"
                    }`}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-current" : ""}`} />
                  </button>
                )}
                {onPledge && need.category !== "FUNDS" && (
                  <button
                    type="button"
                    onClick={() => onPledge(need)}
                    title="Pledge items"
                    className="flex items-center gap-1 rounded-full border border-ink/15 bg-paper px-3 py-2 text-[0.72rem] font-semibold text-ink/75 transition-all hover:border-saffron hover:text-saffron"
                  >
                    <Package className="h-3.5 w-3.5" /> Pledge
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDonate(need)}
                  className="group/btn flex items-center gap-1.5 rounded-full bg-night px-4 py-2 text-[0.74rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift"
                >
                  Donate
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
                </button>
              </div>
            ) : (
              <Link href={`/needs/${need.id}`} className="group/btn flex items-center gap-1.5 rounded-full bg-night px-4 py-2 text-[0.74rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift">
                Donate
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/btn:translate-x-0.5" />
              </Link>
            )
          ) : (
            <Link href={`/needs/${need.id}`} className="text-[0.74rem] font-semibold text-leaf hover:underline">
              Proof on record →
            </Link>
          )}
        </div>
      </div>
    </motion.article>
  );
}
