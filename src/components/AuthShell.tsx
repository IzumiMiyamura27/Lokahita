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

      {/* ---------- frieze above ---------- */}
      <Frieze src="/images/auth-band-top.webp" alt="Block-print frieze of figures carrying relief supplies" position="top" />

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

      {/* ---------- frieze below ---------- */}
      <Frieze src="/images/auth-band-bottom.webp" alt="Block-print frieze of lotus flowers and village rooftops" position="bottom" />

      {footer && (
        <div className="relative z-20 px-5 py-6 text-center text-[0.78rem] text-ink/55">{footer}</div>
      )}
    </div>
  );
}

function Frieze({ src, alt, position }: { src: string; alt: string; position: "top" | "bottom" }) {
  return (
    <div className="relative h-24 w-full shrink-0 overflow-hidden sm:h-32 lg:h-40">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} width={1600} height={420} className="h-full w-full object-cover" />
      <div
        className={`absolute inset-0 ${
          position === "top"
            ? "bg-gradient-to-b from-paper/25 via-paper/5 to-paper"
            : "bg-gradient-to-t from-paper/25 via-paper/5 to-paper"
        }`}
      />
    </div>
  );
}
