"use client";

import { useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Landmark,
  MessageSquareText,
  Radar,
  Receipt,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Waypoints,
} from "lucide-react";
import { CATEGORY_META, HERO_IMAGE, HERO_IMAGE_2 } from "@/lib/constants";
import NeedCard, { type NeedDTO } from "./NeedCard";
import RazorpayCheckoutModal from "./RazorpayCheckoutModal";
import TopoBackground from "./topo-background";
import { CountUp, Reveal, Stagger, staggerItem } from "./motion";
import { ProgressBar, SectionHeading } from "./ui-bits";

interface Stats {
  verifiedNgos: number;
  openNeeds: number;
  closedNeeds: number;
  raisedInPaise: number;
  donors: number;
  volunteerHours: number;
}

const STEPS = [
  {
    icon: MessageSquareText,
    num: "01",
    title: "Speak plainly",
    text: "An NGO types one honest sentence — “need 40 blankets in Andheri before Friday”. No forms, no friction.",
  },
  {
    icon: ScanSearch,
    num: "02",
    title: "AI structures it",
    text: "The extraction engine parses category, urgency, quantity, geo and skills, then embeds it into a 384-dim vector index.",
  },
  {
    icon: Waypoints,
    num: "03",
    title: "The match engine ranks",
    text: "0.5·meaning + 0.2·proximity + 0.2·urgency + 0.1·skills. Every donor and volunteer sees their highest-leverage acts first.",
  },
  {
    icon: BadgeCheck,
    num: "04",
    title: "Proof on record",
    text: "Razorpay settles the money, an 80G receipt lands instantly, and the need only closes with invoices and geo-tagged photos.",
  },
];

const PROBLEMS = [
  {
    icon: ShieldCheck,
    title: "You cannot tell who is real",
    problem:
      "Anyone can publish an appeal. Donors are asked to trust a logo, with no way to check registration, tax status or who actually controls the bank account.",
    answer:
      "Every organisation clears document and bank-identity checks before it can request money.",
  },
  {
    icon: MessageSquareText,
    title: "Needs are written for humans, not systems",
    problem:
      "Field staff describe needs in plain sentences. Platforms demand rigid forms, so the urgent and specific gets flattened into a generic campaign.",
    answer:
      "Write one honest sentence. The language model extracts category, quantity, location, urgency and skills.",
  },
  {
    icon: Waypoints,
    title: "Attention goes to the loudest, not the closest",
    problem:
      "Visibility is bought. A well-funded campaign outranks an urgent need two kilometres from a donor who would have helped immediately.",
    answer:
      "Matching is ranked by meaning, distance, urgency and skills — never by who paid for reach.",
  },
  {
    icon: BadgeCheck,
    title: "Giving ends at the receipt",
    problem:
      "Once a payment clears, the trail goes cold. Donors rarely learn whether anything was actually delivered to anyone.",
    answer:
      "A need cannot be closed without purchase invoices and geo-tagged distribution photographs.",
  },
];

export default function HomePage({ stats, featuredNeeds }: { stats: Stats; featuredNeeds: NeedDTO[] }) {
  const [donateNeed, setDonateNeed] = useState<NeedDTO | null>(null);
  const featured = featuredNeeds[0];

  return (
    <div className="relative overflow-clip">
      {/* ======================= HERO ======================= */}
      <section className="relative">
        {/* ThreeUI Topo Field — elevation bands in marigold on night */}
        <TopoBackground hue={36} saturation={1.2} speed={0.85} />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-paper/88 via-paper/62 to-paper" />
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 right-[-10%] h-[34rem] w-[34rem] rounded-full bg-marigold/14 blur-3xl" />
          <div className="absolute bottom-[-20%] left-[-8%] h-[28rem] w-[28rem] rounded-full bg-leaf/10 blur-3xl" />
        </div>

        <div className="relative mx-auto grid max-w-7xl gap-14 px-5 pt-32 pb-10 md:px-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:pt-40">
          <div>
            <Reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-ink/12 bg-cream/80 px-4 py-2 text-[0.7rem] font-semibold tracking-[0.22em] text-saffron uppercase backdrop-blur">
                <span className="h-1.5 w-1.5 animate-pulse-dot rounded-full bg-leaf" />
                AI-powered social impact · {stats.verifiedNgos > 0 ? `${stats.verifiedNgos} verified NGOs live` : "India"}
              </span>
            </Reveal>

            <Reveal delay={0.08}>
              <h1 className="font-display mt-7 text-[3.4rem] leading-[0.98] font-medium tracking-tight text-balance md:text-[5.4rem]">
                Giving that{" "}
                <span className="relative inline-block">
                  <em className="display-italic text-saffron">finds its way</em>
                  <svg viewBox="0 0 320 14" className="absolute -bottom-2 left-0 w-full text-marigold" preserveAspectRatio="none">
                    <path d="M3 11C60 4 160 2 317 8" stroke="currentColor" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.55" />
                  </svg>
                </span>{" "}
                home.
              </h1>
            </Reveal>

            <Reveal delay={0.16}>
              <p className="mt-8 max-w-xl text-[1.02rem] leading-relaxed text-ink/65 text-pretty">
                Lokahita hears an NGO&apos;s need in plain language, verifies their identity with document
                intelligence, and matches every rupee and hour to where it compounds — then demands proof.
              </p>
            </Reveal>

            <Reveal delay={0.24}>
              <div className="mt-9 flex flex-wrap items-center gap-4">
                <Link
                  href="/explore"
                  className="group flex items-center gap-2.5 rounded-full bg-night px-7 py-4 text-[0.9rem] font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift"
                >
                  Explore live needs
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
                <Link
                  href="/radar"
                  className="flex items-center gap-2.5 rounded-full border border-ink/15 bg-cream/70 px-7 py-4 text-[0.9rem] font-semibold text-ink transition-all hover:border-marigold hover:bg-marigold/15"
                >
                  <Radar className="h-4 w-4 text-saffron" />
                  Find needs near me
                </Link>
              </div>
            </Reveal>

            <Reveal delay={0.32}>
              <div className="mt-12 flex flex-wrap items-center gap-x-9 gap-y-4">
                <Stat figure={<CountUp to={Math.round(stats.raisedInPaise / 100000)} suffix=" L" prefix="₹" />} label="Routed with proof" />
                <Stat figure={<CountUp to={stats.closedNeeds} />} label="Needs closed & verified" />
                <Stat figure={<CountUp to={stats.volunteerHours} suffix="h" />} label="Volunteer time logged" />
              </div>
            </Reveal>
          </div>

          {/* Visual */}
          <Reveal delay={0.2} className="relative hidden lg:block" y={40}>
            <div className="relative ml-auto w-[26rem]">
              <div className="henna-frame absolute -top-5 -right-5 h-full w-full rounded-t-[13rem] rounded-b-[2rem] text-marigold/50" />
              <div className="relative overflow-hidden rounded-t-[13rem] rounded-b-[2rem] border border-ink/10 shadow-lift">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={HERO_IMAGE} alt="Volunteers moving relief supplies" className="h-[30rem] w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-t from-night/50 via-transparent to-transparent" />
              </div>

              {/* floating: live need */}
              <motion.div
                initial={{ opacity: 0, x: -30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.7, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="absolute top-16 -left-24 w-60 animate-float rounded-2xl border border-ink/10 bg-cream/95 p-4 shadow-lift backdrop-blur"
                style={{ ["--fl-rot" as never]: "-4deg" }}
              >
                <p className="text-[0.6rem] font-bold tracking-[0.24em] text-saffron uppercase">Live match · 94%</p>
                <p className="font-display mt-1.5 text-[0.98rem] leading-snug font-medium">
                  {featured ? featured.title : "Blankets for shelter families in Andheri"}
                </p>
                <div className="mt-2.5 flex items-center gap-2">
                  <ProgressBar pct={featured?.fulfillmentPct ?? 53} />
                  <span className="text-[0.66rem] font-bold text-saffron">{featured?.fulfillmentPct ?? 53}%</span>
                </div>
              </motion.div>

              {/* floating: 80G receipt */}
              <motion.div
                initial={{ opacity: 0, x: 30 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.95, duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="absolute -right-10 bottom-20 w-52 animate-float rounded-2xl border border-ink/10 bg-night p-4 text-foam shadow-lift"
                style={{ ["--fl-rot" as never]: "5deg", animationDelay: "1.2s" }}
              >
                <div className="flex items-center gap-2">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-marigold text-night">
                    <Receipt className="h-3.5 w-3.5" />
                  </span>
                  <p className="text-[0.66rem] font-semibold tracking-wider uppercase">80G issued instantly</p>
                </div>
                <p className="font-mono mt-2 text-[0.72rem] text-marigold">80G/2026-27/00037</p>
                <p className="mt-1 text-[0.66rem] text-foam/50">HMAC-verified · on payment success</p>
              </motion.div>
            </div>
          </Reveal>
        </div>

      </section>

      {/* ======================= WHY THIS EXISTS ======================= */}
      <section id="why" className="relative border-y border-ink/10 bg-cream/70 py-24 md:py-32">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div className="grid gap-14 lg:grid-cols-[0.95fr_1.05fr] lg:items-start">
            <div className="lg:sticky lg:top-28">
              <SectionHeading
                overline="Why Lokahita was built"
                title={
                  <>
                    Generosity is not scarce. <em className="display-italic text-saffron">Direction</em> is.
                  </>
                }
              />
              <p className="mt-6 max-w-lg text-[0.98rem] leading-relaxed text-ink/65 text-pretty">
                India gives enormously — and still a shelter runs out of blankets in the same week a donor
                funds a cause three states away. The money is not missing. The routing is.
              </p>
              <p className="mt-4 max-w-lg text-[0.98rem] leading-relaxed text-ink/65 text-pretty">
                Lokahita was built to close four gaps that break giving: nobody can tell which organisations
                are real, needs are written as paragraphs that no system can read, contributions are matched
                by advertising budget instead of urgency, and almost nothing is ever proven after the
                transaction clears.
              </p>
              <p className="mt-6 max-w-lg text-[1.02rem] leading-relaxed font-medium text-ink text-pretty">
                So we built the layer in between: identity checked before money moves, needs understood as
                structured data, contributions ranked by meaning and distance, and nothing marked complete
                without invoices and photographs from the field.
              </p>
            </div>

            <Stagger className="grid gap-4 sm:grid-cols-2">
              {PROBLEMS.map((p) => (
                <motion.div
                  key={p.title}
                  variants={staggerItem}
                  className="rounded-[1.4rem] border border-ink/10 bg-paper p-7 shadow-card"
                >
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-terra/12 text-terra">
                    <p.icon className="h-5 w-5" />
                  </span>
                  <p className="mt-5 text-[0.62rem] font-bold tracking-[0.22em] text-terra uppercase">The problem</p>
                  <h3 className="font-display mt-1.5 text-[1.3rem] leading-snug font-medium">{p.title}</h3>
                  <p className="mt-2.5 text-[0.85rem] leading-relaxed text-ink/60 text-pretty">{p.problem}</p>
                  <div className="mt-5 flex items-start gap-2.5 border-t border-ink/8 pt-4">
                    <ArrowRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-leaf" />
                    <p className="text-[0.85rem] leading-relaxed font-medium text-ink/80 text-pretty">
                      <span className="font-semibold text-leaf">Our answer. </span>
                      {p.answer}
                    </p>
                  </div>
                </motion.div>
              ))}
            </Stagger>
          </div>
        </div>
      </section>

      {/* ======================= HOW IT WORKS ======================= */}
      <section id="how" className="relative mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-32">
        <SectionHeading
          overline="The workflow engine"
          title={
            <>
              Every lifecycle is a <em className="display-italic text-leaf">state machine</em>, not a promise.
            </>
          }
          sub="Four constrained lifecycles — verification, needs, donations, volunteer matches — each with guards at every transition. Nothing skips a state; everything leaves an audit trail."
        />
        <Stagger className="mt-16 grid gap-6 md:grid-cols-2 xl:grid-cols-4">
          {STEPS.map((s) => (
            <motion.div
              key={s.num}
              variants={staggerItem}
              whileHover={{ y: -8 }}
              className="group relative overflow-hidden rounded-[1.4rem] border border-ink/10 bg-cream p-7 shadow-card"
            >
              <div className="flex items-start justify-between">
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-night text-marigold transition-colors duration-500 group-hover:bg-saffron group-hover:text-night">
                  <s.icon className="h-5 w-5" />
                </span>
                <span className="font-display text-[2.6rem] leading-none font-light text-ink/12 transition-colors duration-500 group-hover:text-marigold/60">
                  {s.num}
                </span>
              </div>
              <h3 className="font-display mt-6 text-[1.4rem] font-medium">{s.title}</h3>
              <p className="mt-3 text-[0.86rem] leading-relaxed text-ink/60 text-pretty">{s.text}</p>
            </motion.div>
          ))}
        </Stagger>
      </section>

      {/* ======================= LIVE NEEDS ======================= */}
      <section className="relative bg-parch/60 py-24 md:py-32">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <SectionHeading
              overline="Open right now"
              title={
                <>
                  Needs with their <em className="display-italic text-saffron">progress on display</em>
                </>
              }
            />
            <Link href="/explore" className="group flex items-center gap-2 rounded-full border border-ink/15 bg-cream px-6 py-3.5 text-[0.85rem] font-semibold transition-all hover:border-night hover:bg-night hover:text-foam">
              Open the explorer
              <ArrowUpRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          {featuredNeeds.length > 0 ? (
            <div className="mt-14 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {featuredNeeds.slice(0, 3).map((n, i) => (
                <NeedCard key={n.id} need={n} index={i} onDonate={setDonateNeed} />
              ))}
            </div>
          ) : (
            <Reveal className="mt-14 rounded-[1.4rem] border border-dashed border-ink/20 bg-cream/60 p-14 text-center">
              <p className="font-display text-2xl text-ink/50">The index is warming up — run the seed to light the first needs.</p>
            </Reveal>
          )}
        </div>
      </section>

      {/* ======================= FIELD NOTES ======================= */}
      <section className="mx-auto max-w-7xl px-5 py-24 md:px-8 md:py-32">
        <SectionHeading
          center
          overline="Field notes"
          title={
            <>
              Proof looks like <em className="display-italic text-marigold">this</em>
            </>
          }
          sub="Every closed need ends with invoices and geo-tagged photos on record. A few moments captured from the field."
        />
        <Stagger className="mt-14 grid gap-6 md:grid-cols-3">
          {[
            {
              img: CATEGORY_META.EDUCATION.images[0],
              quote: "Forty tablets, one classroom of first-generation learners.",
              place: "Koramangala, Bengaluru",
              tag: "Education · closed & verified",
            },
            {
              img: CATEGORY_META.FOOD.images[2],
              quote: "Six hundred meal kits a day — no one sleeps hungry at Saket.",
              place: "Saket, Delhi",
              tag: "Food & rations · in progress",
            },
            {
              img: CATEGORY_META.CLOTHING.images[0],
              quote: "Blankets counted on camera before the first cold night.",
              place: "Andheri, Mumbai",
              tag: "Clothing & warmth · proof on record",
            },
          ].map((s, i) => (
            <motion.figure
              key={s.place}
              variants={staggerItem}
              whileHover={{ y: -8 }}
              className={`group relative overflow-hidden rounded-[1.6rem] border border-ink/10 shadow-card transition-shadow duration-500 hover:shadow-lift ${i === 1 ? "md:mt-10" : ""}`}
            >
              <div className="relative h-80 overflow-hidden">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={s.img} alt={s.tag} loading="lazy" className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-night/85 via-night/15 to-transparent" />
              </div>
              <figcaption className="absolute inset-x-0 bottom-0 p-6">
                <p className="display-italic text-[1.15rem] leading-snug text-foam text-balance">{s.quote}</p>
                <div className="mt-3 flex items-center justify-between">
                  <span className="text-[0.68rem] font-semibold tracking-widest text-foam/60 uppercase">{s.place}</span>
                  <span className="rounded-full bg-marigold/20 px-2.5 py-1 text-[0.58rem] font-bold tracking-wider text-marigold-2 uppercase backdrop-blur">
                    {s.tag}
                  </span>
                </div>
              </figcaption>
            </motion.figure>
          ))}
        </Stagger>
      </section>

      {/* ======================= IMPACT BAND ======================= */}
      <section id="impact" className="relative overflow-hidden bg-night py-24 text-foam md:py-32">
        <div className="blockprint pointer-events-none absolute inset-0 text-marigold/25" />
        <div className="pointer-events-none absolute -top-1/3 left-1/2 h-[40rem] w-[40rem] -translate-x-1/2 rounded-full bg-marigold/10 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <div className="grid gap-14 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
            <div>
              <SectionHeading
                dark
                overline="The trust ledger"
                title={
                  <>
                    Numbers we show our <em className="display-italic text-marigold">work</em> for.
                  </>
                }
                sub="Counters read straight from the operational database — no marketing layer. When a donation clears, these move."
              />
              <div className="relative mt-10 hidden overflow-hidden rounded-[1.6rem] border border-foam/10 lg:block">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={HERO_IMAGE_2} alt="Students in a supported classroom" className="h-64 w-full object-cover opacity-80" />
                <div className="absolute inset-0 bg-gradient-to-t from-night/70 to-transparent" />
                <p className="display-italic absolute bottom-4 left-5 text-lg text-foam/90">
                  “Measure what moved, not what was promised.”
                </p>
              </div>
            </div>
            <Stagger className="grid grid-cols-2 gap-px overflow-hidden rounded-[1.6rem] border border-foam/10 bg-foam/10">
              {[
                { v: Math.round(stats.raisedInPaise / 100), p: "₹", s: "", label: "Settled via Razorpay", icon: Landmark },
                { v: stats.openNeeds, p: "", s: "", label: "Needs open for giving", icon: Sparkles },
                { v: stats.closedNeeds, p: "", s: "", label: "Closed with proof", icon: ShieldCheck },
                { v: Math.round(stats.volunteerHours), p: "", s: "h", label: "Skilled hours matched", icon: BadgeCheck },
              ].map((t) => (
                <motion.div key={t.label} variants={staggerItem} className="bg-night-2/90 p-8 backdrop-blur">
                  <t.icon className="h-5 w-5 text-marigold" />
                  <p className="font-display mt-4 text-[2.6rem] leading-none font-medium">
                    <CountUp to={t.v} prefix={t.p} suffix={t.s} />
                  </p>
                  <p className="mt-2 text-[0.72rem] font-medium tracking-wider text-foam/50 uppercase">{t.label}</p>
                </motion.div>
              ))}
            </Stagger>
          </div>
        </div>
      </section>

      {/* ======================= CTA ======================= */}
      <section className="relative overflow-hidden bg-marigold py-20 text-night md:py-28">
        <div className="henna-frame pointer-events-none absolute inset-0 text-night/12" />
        <div className="relative mx-auto max-w-5xl px-5 text-center md:px-8">
          <Reveal>
            <h2 className="font-display text-[2.6rem] leading-[1.02] font-medium text-balance md:text-[4.2rem]">
              Be someone&apos;s <em className="display-italic">headline</em> today.
            </h2>
          </Reveal>
          <Reveal delay={0.1}>
            <p className="mx-auto mt-6 max-w-xl text-[0.95rem] font-medium text-night/70">
              Give money, give goods, give an afternoon. The engine routes it, the state machine guards it, the proof confirms it.
            </p>
          </Reveal>
          <Reveal delay={0.18}>
            <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
              <Link href="/explore" className="rounded-full bg-night px-8 py-4 text-[0.9rem] font-semibold text-foam transition-all hover:bg-ink-2 hover:shadow-lift">
                Start giving
              </Link>
              <Link href="/ngo/verify" className="rounded-full border-2 border-night/70 px-8 py-[0.9rem] text-[0.9rem] font-semibold transition-all hover:bg-night/10">
                I run an NGO
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <RazorpayCheckoutModal need={donateNeed} onClose={() => setDonateNeed(null)} />
    </div>
  );
}

function Stat({ figure, label }: { figure: React.ReactNode; label: string }) {
  return (
    <div>
      <p className="font-display text-[1.9rem] leading-none font-medium">{figure}</p>
      <p className="mt-1.5 text-[0.66rem] font-semibold tracking-[0.18em] text-ink/45 uppercase">{label}</p>
    </div>
  );
}
