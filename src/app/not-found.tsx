import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Compass, Search } from "lucide-react";

export const metadata: Metadata = {
  title: "Page Not Found",
  description: "The requested Lokahita page could not be found. Browse verified NGO needs that are open now.",
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <section className="relative grid min-h-[100dvh] place-items-center overflow-hidden px-5 py-28 text-center">
      <div className="blockprint pointer-events-none absolute inset-0 text-marigold/20" />
      <div className="pointer-events-none absolute top-1/4 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-marigold/15 blur-3xl" />
      <div className="relative max-w-xl">
        <div className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-night text-marigold shadow-lift">
          <Compass className="h-7 w-7" />
        </div>
        <p className="mt-7 text-[0.7rem] font-semibold tracking-[0.3em] text-saffron uppercase">Error 404</p>
        <h1 className="font-display mt-3 text-4xl leading-tight font-medium text-balance sm:text-5xl">
          This path does not lead to a <em className="display-italic text-saffron">live need</em>.
        </h1>
        <p className="mx-auto mt-5 max-w-md text-sm leading-relaxed text-ink/60">
          The page may have moved, or the link may be incomplete. Return home or browse needs that are open now.
        </p>
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link href="/" className="flex items-center justify-center gap-2 rounded-full border border-ink/15 bg-cream px-6 py-3.5 text-sm font-semibold transition-colors hover:border-ink/35">
            <ArrowLeft className="h-4 w-4" /> Return home
          </Link>
          <Link href="/explore" className="flex items-center justify-center gap-2 rounded-full bg-night px-6 py-3.5 text-sm font-semibold text-foam transition-all hover:bg-saffron hover:shadow-lift">
            <Search className="h-4 w-4" /> Explore live needs
          </Link>
        </div>
        <a href="mailto:support@lokahita.in" className="mt-7 inline-block text-[0.75rem] font-semibold text-ink/45 underline underline-offset-4 hover:text-saffron">
          Report a broken link
        </a>
      </div>
    </section>
  );
}
