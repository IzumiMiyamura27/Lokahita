"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { CATEGORY_META, HERO_IMAGE, HERO_IMAGE_2 } from "@/lib/constants";
import { Logo } from "./Nav";
import { ThemeToggleButton } from "./theme-toggle";

const SLIDESHOW_PHOTOS = [
  {
    src: HERO_IMAGE_2,
    caption: "Every rupee and volunteer hour, verified from pledge to documented closure.",
  },
  {
    src: HERO_IMAGE,
    caption: "Direct local relief — matching verified NGOs with communities in real time.",
  },
  {
    src: CATEGORY_META.FOOD.images[0],
    caption: "Community kitchens and ration drives tracked with invoice and photo proof.",
  },
  {
    src: CATEGORY_META.EDUCATION.images[0],
    caption: "Digital classrooms, books and scholarships backed by transparent impact.",
  },
];

/**
 * Auth layout:
 * - "split" (Sign in): rotating slideshow photography on the left, form card on the right.
 * - "stacked" (Register): photography band above, form card in between, photography band below.
 */
export default function AuthShell({
  overline,
  heading,
  sub,
  children,
  footer,
  layout = "split",
}: {
  overline: string;
  heading: React.ReactNode;
  sub?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  layout?: "split" | "stacked";
}) {
  const [slide, setSlide] = useState(0);

  useEffect(() => {
    if (layout !== "split") return;
    const id = window.setInterval(() => {
      setSlide((i) => (i + 1) % SLIDESHOW_PHOTOS.length);
    }, 4000);
    return () => window.clearInterval(id);
  }, [layout]);

  const current = SLIDESHOW_PHOTOS[slide];

  return (
    <div className="relative flex min-h-[100dvh] w-full flex-col overflow-x-hidden bg-paper">
      {/* Subtle editorial vertical gridlines */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.04] dark:opacity-[0.06]"
        style={{
          backgroundImage: "linear-gradient(to right, var(--color-ink) 1px, transparent 1px)",
          backgroundSize: "96px 100%",
        }}
      />

      {/* top bar */}
      <div className="relative z-20 flex items-center justify-between px-5 py-4 sm:px-8">
        <Logo />
        <div className="flex items-center gap-3">
          <ThemeToggleButton />
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-full border border-ink/15 bg-cream/80 px-4 py-2 text-[0.74rem] font-semibold text-ink/70 transition-colors hover:border-ink/35 hover:text-ink"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Home
          </Link>
        </div>
      </div>

      {layout === "stacked" ? (
        <>
          {/* ---------- top photo band ---------- */}
          <PhotoBand src={HERO_IMAGE} alt="Volunteers distributing relief supplies" position="top" />

          {/* ---------- register form in between ---------- */}
          <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-8 sm:px-6">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 -z-10 h-80 -translate-y-1/2 bg-marigold/8 blur-3xl" />
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-lg rounded-[1.8rem] border border-ink/15 bg-cream px-6 py-9 shadow-lift sm:px-10 sm:py-10"
            >
              <FormHeader overline={overline} heading={heading} sub={sub} />
              {children}
            </motion.div>
          </main>

          {/* ---------- bottom photo band ---------- */}
          <PhotoBand src={HERO_IMAGE_2} alt="Community education and empowerment on Lokahita" position="bottom" />

          {footer && (
            <div className="relative z-20 px-5 py-5 text-center text-[0.78rem] text-ink/60">{footer}</div>
          )}
        </>
      ) : (
        <main className="relative z-10 mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-5 py-6 sm:px-8 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:py-10">
          {/* Desktop left rotating photo slideshow */}
          <div className="relative hidden h-[42rem] overflow-hidden rounded-[2rem] border border-ink/15 shadow-lift lg:block">
            <AnimatePresence mode="wait">
              <motion.img
                key={current.src}
                src={current.src}
                alt="Lokahita social impact in action"
                initial={{ opacity: 0, scale: 1.04 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
                className="absolute inset-0 h-full w-full object-cover"
              />
            </AnimatePresence>
            <div className="absolute inset-0 bg-gradient-to-t from-[#16071f]/95 via-[#16071f]/35 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-8 text-foam">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-marigold/40 bg-night/70 px-3 py-1 text-[0.65rem] font-bold tracking-[0.2em] text-marigold uppercase backdrop-blur">
                <ShieldCheck className="h-3.5 w-3.5" /> Public Trust Ledger
              </span>
              <AnimatePresence mode="wait">
                <motion.p
                  key={current.caption}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.4 }}
                  className="font-display mt-4 text-2xl leading-snug font-medium text-balance"
                >
                  {current.caption}
                </motion.p>
              </AnimatePresence>
              <div className="mt-5 flex items-center justify-between">
                <div className="h-1 w-14 rounded-full bg-marigold" />
                <div className="flex items-center gap-1.5">
                  {SLIDESHOW_PHOTOS.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlide(idx)}
                      aria-label={`View slide ${idx + 1}`}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === slide ? "w-6 bg-marigold" : "w-1.5 bg-foam/40 hover:bg-foam/70"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Form column */}
          <div className="flex flex-col items-center">
            {/* Mobile compact rotating photo banner */}
            <div className="relative mb-5 h-36 w-full max-w-lg overflow-hidden rounded-2xl border border-ink/15 shadow-card lg:hidden">
              <AnimatePresence mode="wait">
                <motion.img
                  key={current.src}
                  src={current.src}
                  alt="Lokahita social impact in action"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.6 }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </AnimatePresence>
              <div className="absolute inset-0 bg-gradient-to-t from-[#16071f]/80 via-[#16071f]/20 to-transparent" />
              <p className="font-display absolute bottom-3 left-4 text-sm font-medium text-foam">
                Verified giving · Public trust ledger
              </p>
            </div>

            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-lg rounded-[1.8rem] border border-ink/15 bg-cream px-6 py-9 shadow-lift sm:px-10 sm:py-10"
            >
              <FormHeader overline={overline} heading={heading} sub={sub} />
              {children}
            </motion.div>

            {footer && (
              <div className="relative z-20 px-5 pt-5 text-center text-[0.78rem] text-ink/60">{footer}</div>
            )}
          </div>
        </main>
      )}
    </div>
  );
}

function FormHeader({
  overline,
  heading,
  sub,
}: {
  overline: string;
  heading: React.ReactNode;
  sub?: string;
}) {
  return (
    <div className="text-center">
      <p className="flex items-center justify-center gap-3 text-[0.66rem] font-semibold tracking-[0.3em] text-saffron uppercase">
        <span className="h-px w-7 bg-saffron/40" />
        {overline}
        <span className="h-px w-7 bg-saffron/40" />
      </p>
      <h1 className="font-display mt-4 text-[2.1rem] leading-[1.06] font-medium text-balance sm:text-[2.5rem]">
        {heading}
      </h1>
      {sub && <p className="mx-auto mt-3.5 max-w-md text-[0.9rem] leading-relaxed text-ink/60 text-pretty">{sub}</p>}
    </div>
  );
}

function PhotoBand({ src, alt, position }: { src: string; alt: string; position: "top" | "bottom" }) {
  return (
    <div className="relative h-28 w-full shrink-0 overflow-hidden border-y border-ink/10 sm:h-36 lg:h-44">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="h-full w-full object-cover" />
      <div
        className={`absolute inset-0 ${
          position === "top"
            ? "bg-gradient-to-b from-[#16071f]/45 via-paper/15 to-paper"
            : "bg-gradient-to-t from-[#16071f]/45 via-paper/15 to-paper"
        }`}
      />
    </div>
  );
}
