"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Globe, Loader2, Search } from "lucide-react";
import { LANGUAGES } from "@/lib/i18n/languages";
import { useI18n } from "./I18nProvider";

export default function LanguageSwitcher() {
  const { lang, setLang, translating } = useI18n();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const current = LANGUAGES.find((l) => l.code === lang) ?? LANGUAGES[0];
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return LANGUAGES;
    return LANGUAGES.filter(
      (l) =>
        l.name.toLowerCase().includes(q) ||
        l.nativeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q),
    );
  }, [filter]);

  return (
    <div className="relative" ref={wrapRef} data-no-translate>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Change language"
        aria-expanded={open}
        className="flex h-10 items-center gap-1.5 rounded-full border border-ink/12 bg-cream/90 px-3 text-[0.75rem] font-semibold text-ink transition-colors hover:border-marigold"
      >
        {translating ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-saffron" />
        ) : (
          <Globe className="h-3.5 w-3.5 text-saffron" />
        )}
        <span className="uppercase">{current.code.split("-")[0]}</span>
        <ChevronDown className={`h-3 w-3 text-ink/45 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-64 overflow-hidden rounded-2xl border border-ink/12 bg-cream shadow-lift">
          <div className="border-b border-ink/8 bg-paper p-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-ink/40" />
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Search any language…"
                className="w-full rounded-xl border border-ink/10 bg-cream py-1.5 pr-3 pl-8 text-xs text-ink placeholder:text-ink/40 outline-none focus:border-marigold"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto p-1.5">
            {filtered.map((opt) => {
              const active = opt.code === lang;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => {
                    setLang(opt.code);
                    setOpen(false);
                    setFilter("");
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                    active ? "bg-marigold/15 font-semibold text-ink" : "text-ink/80 hover:bg-ink/5"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span>{opt.nativeName}</span>
                    {opt.nativeName !== opt.name && (
                      <span className="text-[0.68rem] text-ink/45">({opt.name})</span>
                    )}
                  </span>
                  {active && <Check className="h-3.5 w-3.5 text-saffron" />}
                </button>
              );
            })}
            {filtered.length === 0 && (
              <p className="px-3 py-4 text-center text-xs text-ink/45">No matching language</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
