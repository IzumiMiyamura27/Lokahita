"use client";

import { motion } from "framer-motion";
import {
  BookOpen,
  Clock,
  Flame,
  HandHeart,
  IndianRupee,
  Leaf,
  MapPin,
  ShieldCheck,
  Shirt,
  Stethoscope,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { CATEGORY_META, NEED_STATUS_META, URGENCY_META, type NeedCategory, type NeedStatus, type Urgency } from "@/lib/constants";

const ICONS: Record<string, LucideIcon> = {
  wheat: Wheat,
  shirt: Shirt,
  "book-open": BookOpen,
  stethoscope: Stethoscope,
  "indian-rupee": IndianRupee,
  "hand-heart": HandHeart,
};

export function CategoryIcon({ category, className }: { category: NeedCategory; className?: string }) {
  const Icon = ICONS[CATEGORY_META[category].icon] ?? HandHeart;
  return <Icon className={className ?? "h-4 w-4"} />;
}

export function UrgencyBadge({ urgency, size = "sm" }: { urgency: Urgency; size?: "sm" | "md" }) {
  const meta = URGENCY_META[urgency];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold tracking-wide uppercase ${
        size === "sm" ? "px-2.5 py-1 text-[0.62rem]" : "px-3 py-1.5 text-[0.68rem]"
      }`}
      style={{ background: meta.bg, color: meta.color }}
    >
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute h-full w-full animate-pulse-dot rounded-full" style={{ background: meta.color }} />
      </span>
      {urgency === "HIGH" ? <Flame className="h-3 w-3" /> : urgency === "MEDIUM" ? <Clock className="h-3 w-3" /> : <Leaf className="h-3 w-3" />}
      {meta.label}
    </span>
  );
}

export function StatusPill({ status }: { status: NeedStatus }) {
  const meta = NEED_STATUS_META[status];
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[0.62rem] font-semibold tracking-wide uppercase"
      style={{ borderColor: `${meta.color}55`, color: meta.color, background: `${meta.color}14` }}
    >
      <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.color }} />
      {meta.label}
    </span>
  );
}

export function VerifiedChip({ verified, badge }: { verified: boolean; badge?: string }) {
  if (!verified) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-ink/8 px-2 py-0.5 text-[0.62rem] font-semibold text-ink/50 uppercase tracking-wide">
        Awaiting verification
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-leaf/10 px-2 py-0.5 text-[0.62rem] font-semibold text-leaf uppercase tracking-wide">
      <ShieldCheck className="h-3 w-3" /> Verified{badge === "GOLD" ? " Gold" : ""}
    </span>
  );
}

export function ProgressBar({ pct, tone = "marigold" }: { pct: number; tone?: "marigold" | "leaf" }) {
  const color = tone === "marigold" ? "bg-marigold" : "bg-leaf";
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
      <motion.div
        className={`relative h-full rounded-full ${color}`}
        initial={{ width: 0 }}
        whileInView={{ width: `${Math.max(2, pct)}%` }}
        viewport={{ once: true }}
        transition={{ duration: 1.2, ease: [0.22, 1, 0.36, 1] }}
      >
        <span className="shimmer absolute inset-0" />
      </motion.div>
    </div>
  );
}

export function LocationChip({ city, km }: { city: string; km?: number | null }) {
  return (
    <span className="inline-flex items-center gap-1 text-[0.72rem] font-medium text-ink/55">
      <MapPin className="h-3 w-3 text-saffron" />
      {city}
      {km != null && <span className="text-ink/35">· {km < 10 ? km.toFixed(1) : Math.round(km)} km</span>}
    </span>
  );
}

/** SVG gauge for AI fuzzy scores — green ≥ 80, red below. */
export function ScoreRing({ score, size = 72 }: { score: number; size?: number }) {
  const r = size / 2 - 6;
  const c = 2 * Math.PI * r;
  const ok = score >= 80;
  const color = ok ? "#2E6B4F" : "#C4553B";
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(138,126,102,0.28)" strokeWidth={6} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c - (c * Math.min(100, score)) / 100 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-display text-lg leading-none font-semibold" style={{ color }}>
          {Math.round(score)}
        </span>
        <span className="text-[0.5rem] font-semibold tracking-widest text-ink/40 uppercase">match</span>
      </div>
    </div>
  );
}

export function SectionHeading({
  overline,
  title,
  sub,
  dark = false,
  center = false,
}: {
  overline: string;
  title: React.ReactNode;
  sub?: string;
  dark?: boolean;
  center?: boolean;
}) {
  return (
    <div className={`${center ? "text-center mx-auto" : ""} max-w-3xl`}>
      <p className={`flex items-center gap-3 text-[0.7rem] font-semibold tracking-[0.32em] uppercase ${center ? "justify-center" : ""} ${dark ? "text-marigold" : "text-saffron"}`}>
        <span className={`h-px w-8 ${dark ? "bg-marigold/60" : "bg-saffron/50"} ${center ? "hidden" : ""}`} />
        {overline}
      </p>
      <h2 className={`font-display mt-4 text-4xl leading-[1.06] font-medium text-balance md:text-[3.4rem] ${dark ? "text-foam" : "text-ink"}`}>
        {title}
      </h2>
      {sub && <p className={`mt-5 text-[0.98rem] leading-relaxed text-pretty ${dark ? "text-foam/60" : "text-ink/60"}`}>{sub}</p>}
    </div>
  );
}
