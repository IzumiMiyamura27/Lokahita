"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { Logo } from "./Nav";
import { ThemeToggleButton } from "./theme-toggle";

/**
 * Stacked auth layout: decorative frieze above, the form centred in the
 * middle column, and a second frieze below.
 */
export default function AuthShell({
  overline,
  heading,
  sub,
  children,
  footer,
}: {
  overline: string;
  heading: React.ReactNode;
  sub?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-paper">
      {/* top bar */}
      <div className="relative z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <div className="flex items-center gap-3">
          <ThemeToggleButton />
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-full border border-ink/12 bg-cream/70 px-4 py-2 text-[0.74rem] font-semibold text-ink/60 transition-colors hover:border-ink/30 hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
        </div>
      </div>

      {/* ---------- decorative frieze above ---------- */}
      <Frieze position="top" />

      {/* ---------- form in the middle ---------- */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10 sm:px-6">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 h-80 -translate-y-1/2 bg-marigold/8 blur-3xl" />
        <motion.div
          initial={{ opacity: 0, y: 26 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-lg rounded-[1.8rem] border border-ink/10 bg-cream px-6 py-9 shadow-lift sm:px-10 sm:py-11"
        >
          <div className="text-center">
            <p className="flex items-center justify-center gap-3 text-[0.66rem] font-semibold tracking-[0.3em] text-saffron uppercase">
              <span className="h-px w-7 bg-saffron/40" />
              {overline}
              <span className="h-px w-7 bg-saffron/40" />
            </p>
            <h1 className="font-display mt-4 text-[2.1rem] leading-[1.06] font-medium text-balance sm:text-[2.6rem]">
              {heading}
            </h1>
            {sub && <p className="mx-auto mt-3.5 max-w-md text-[0.9rem] leading-relaxed text-ink/60 text-pretty">{sub}</p>}
          </div>

          {children}
        </motion.div>
      </main>

      {/* ---------- decorative frieze below ---------- */}
      <Frieze position="bottom" />

      {footer && (
        <div className="relative z-20 px-5 py-6 text-center text-[0.78rem] text-ink/55">{footer}</div>
      )}
    </div>
  );
}

function Frieze({ position }: { position: "top" | "bottom" }) {
  return (
    <div aria-hidden="true" className="relative h-20 w-full shrink-0 overflow-hidden sm:h-24">
      {/* Editorial Deep Aubergine gridlines */}
      <div
        className="absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage: "linear-gradient(to right, var(--color-ink) 1px, transparent 1px)",
          backgroundSize: "72px 100%",
        }}
      />
      {/* Repeating Deep Aubergine & Marigold lotus-arch motif */}
      <svg
        viewBox="0 0 1200 96"
        preserveAspectRatio="xMidYMid slice"
        className="h-full w-full text-ink/15 dark:text-marigold/15"
      >
        <defs>
          <pattern id={`lokahita-frieze-${position}`} width="120" height="96" patternUnits="userSpaceOnUse">
            <path d="M0 48 Q30 14 60 48 T120 48" fill="none" stroke="currentColor" strokeWidth="1.2" />
            <path d="M60 22c5 6 8 11 8 17 0 4.5-3.5 8.5-8 9.5-4.5-1-8-5-8-9.5 0-6 3-11 8-17Z" fill="#d98214" fillOpacity="0.18" />
            <circle cx="60" cy="72" r="2.2" fill="#d98214" fillOpacity="0.45" />
            <circle cx="0" cy="48" r="2" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="1200" height="96" fill={`url(#lokahita-frieze-${position})`} />
      </svg>
      <div
        className={`absolute inset-0 ${
          position === "top"
            ? "bg-gradient-to-b from-parch/40 via-transparent to-paper"
            : "bg-gradient-to-t from-parch/40 via-transparent to-paper"
        }`}
      />
    </div>
  );
}
