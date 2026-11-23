import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgeCheck, MessageSquareText, Radar, ShieldCheck, Waypoints } from "lucide-react";
import { SectionHeading } from "@/components/ui-bits";

export const metadata: Metadata = {
  title: "About",
  description: "Why Lokahita exists, how the matching engine works, and what we promise donors and organisations.",
  alternates: { canonical: "/about" },
};

const PRINCIPLES = [
  {
    icon: ShieldCheck,
    title: "Identity before money",
    body: "An organisation clears PAN, NITI Darpan, 80G and bank-account checks before it can request a rupee. Unverified organisations may still ask for goods and volunteers — never cash.",
  },
  {
    icon: MessageSquareText,
    title: "Needs in plain language",
    body: "Field staff write one sentence. The language pipeline extracts category, quantity, location, urgency and skills, then embeds it so the right people can find it.",
  },
  {
    icon: Waypoints,
    title: "Ranking you can audit",
    body: "Every match is scored as 0.5 × meaning + 0.2 × proximity + 0.2 × urgency + 0.1 × skills. No placement is ever sold, and the assistant shows each retrieval stage.",
  },
  {
    icon: BadgeCheck,
    title: "Closure requires proof",
    body: "Reaching 100% does not close a need. The organisation has fourteen days to upload purchase invoices and geo-tagged distribution photographs before it is marked verified.",
  },
];

export default function AboutPage() {
  return (
    <div>
      <section className="relative overflow-hidden border-b border-ink/10 bg-gradient-to-b from-parch/70 to-paper pt-32 pb-16 md:pt-40">
        <div className="pointer-events-none absolute -top-24 right-[-8%] h-[26rem] w-[26rem] rounded-full bg-marigold/12 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-5 md:px-8">
          <SectionHeading
            overline="About Lokahita"
            title={
              <>
                Built so generosity <em className="display-italic text-saffron">lands</em>.
              </>
            }
            sub="Lokahita is an intelligence layer between people who want to help and organisations doing the work. It exists because the shortfall in Indian giving is rarely money — it is routing, verification and proof."
          />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-20 md:px-8">
        <div className="grid gap-5 md:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="rounded-[1.4rem] border border-ink/10 bg-cream p-7 shadow-card">
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-night text-marigold">
                <p.icon className="h-5 w-5" />
              </span>
              <h2 className="font-display mt-5 text-[1.35rem] font-medium">{p.title}</h2>
              <p className="mt-2.5 text-[0.88rem] leading-relaxed text-ink/60 text-pretty">{p.body}</p>
            </div>
          ))}
        </div>

        <div className="mt-16 overflow-hidden rounded-[1.6rem] bg-night p-8 text-foam md:p-12">
          <div className="blockprint pointer-events-none absolute inset-0 text-marigold/10" />
          <h2 className="font-display text-[2rem] leading-tight font-medium md:text-[2.6rem]">
            How a request travels
          </h2>
          <p className="mt-3 max-w-2xl text-[0.92rem] text-foam/60">
            Your message runs through a documented pipeline. Nothing is invented — the assistant can only answer from needs
            that actually exist in the index.
          </p>
          <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              "Language understanding",
              "Sentiment and urgency",
              "384-dimension embedding",
              "Vector search across open needs",
              "Cosine similarity ranking",
              "Multi-signal recommendation",
              "Organisation context retrieval",
              "Grounded prompt construction",
              "Natural-language reply",
            ].map((step, i) => (
              <li key={step} className="flex items-start gap-3 rounded-xl bg-foam/5 px-4 py-3">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-marigold text-[0.65rem] font-bold text-night">
                  {i + 1}
                </span>
                <span className="text-[0.84rem] leading-snug text-foam/80">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="mt-14 flex flex-col items-center gap-4 text-center">
          <h2 className="font-display text-[1.8rem] font-medium">Start where you are</h2>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href="/radar" className="flex items-center gap-2 rounded-full bg-night px-6 py-3.5 text-sm font-semibold text-foam hover:bg-saffron">
              <Radar className="h-4 w-4" /> Scan near me
            </Link>
            <Link href="/explore" className="flex items-center gap-2 rounded-full border border-ink/15 px-6 py-3.5 text-sm font-semibold hover:border-ink/35">
              Browse all needs <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
