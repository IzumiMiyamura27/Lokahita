"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Mail, MapPin, Phone } from "lucide-react";
import { Logo } from "./Nav";

const COPYRIGHT_YEAR = 2026;

const COLS = [
  {
    title: "Platform",
    links: [
      ["Explore live needs", "/explore"],
      ["Proximity radar", "/radar"],
      ["Organisation directory", "/ngos"],
      ["My giving ledger", "/giving"],
    ],
  },
  {
    title: "For NGOs",
    links: [
      ["Create an NGO account", "/register"],
      ["Complete verification", "/ngo/verify"],
      ["Post a need", "/ngo/post-need"],
      ["Open NGO dashboard", "/ngo/dashboard"],
    ],
  },
  {
    title: "Account",
    links: [
      ["Sign in", "/login"],
      ["Create account", "/register"],
      ["About Lokahita", "/about"],
      ["How it works", "/#how"],
    ],
  },
] as const;

export default function Footer() {
  const pathname = usePathname();
  if (pathname === "/login" || pathname === "/register") return null;

  return (
    <footer className="relative overflow-hidden bg-night text-foam">
      <div className="blockprint pointer-events-none absolute inset-0 text-marigold/20" />
      <div className="relative mx-auto max-w-7xl px-5 py-14 sm:px-6 md:px-8 md:py-20">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr] lg:gap-12">
          <div className="sm:col-span-2 lg:col-span-1">
            <Logo dark />
            <p className="mt-5 max-w-sm text-sm leading-relaxed text-foam/60 text-pretty">
              Verified organisations, transparent payments and proof-backed closure for every contribution.
            </p>
            <address className="mt-6 space-y-2 not-italic">
              <a href="mailto:support@lokahita.in" className="flex w-fit items-center gap-2 text-sm text-foam/65 transition-colors hover:text-marigold">
                <Mail className="h-3.5 w-3.5 text-marigold" /> support@lokahita.in
              </a>
              <a href="tel:+912240017080" className="flex w-fit items-center gap-2 text-sm text-foam/65 transition-colors hover:text-marigold">
                <Phone className="h-3.5 w-3.5 text-marigold" /> +91 22 4001 7080
              </a>
            </address>
          </div>

          {COLS.map((col) => (
            <div key={col.title}>
              <h2 className="text-[0.7rem] font-semibold tracking-[0.24em] text-marigold uppercase">{col.title}</h2>
              <ul className="mt-4 space-y-2.5">
                {col.links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="group inline-flex items-center gap-1 text-sm text-foam/70 transition-colors hover:text-marigold">
                      {label}
                      <ArrowUpRight className="h-3 w-3 opacity-0 transition-opacity group-hover:opacity-100" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-foam/10 pt-6 text-[0.72rem] text-foam/45 sm:flex-row sm:items-center">
          <span>© {COPYRIGHT_YEAR} Lokahita Foundation. All rights reserved.</span>
          <span className="flex items-center gap-1.5">
            <MapPin className="h-3 w-3 text-marigold" /> Mumbai, India
          </span>
        </div>
      </div>
    </footer>
  );
}
