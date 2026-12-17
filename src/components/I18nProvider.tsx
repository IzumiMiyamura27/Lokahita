"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { LANGUAGES } from "@/lib/i18n/languages";

interface I18nContextValue {
  lang: string;
  setLang: (code: string) => void;
  translating: boolean;
}

const I18nContext = createContext<I18nContextValue>({
  lang: "en",
  setLang: () => {},
  translating: false,
});

export function useI18n() {
  return useContext(I18nContext);
}

const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "CODE", "PRE", "TEXTAREA", "SVG"]);
const SKIP_EXACT = new Set(["Lokahita", "लोकहिताय · FOR ALL"]);

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  if (el.closest("[data-no-translate], .font-mono, code, pre")) return true;
  return false;
}

function isTranslatableText(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 2) return false;
  if (SKIP_EXACT.has(trimmed)) return false;
  if (/^[\d\s.,:%₹$€£+\-–—/·•()!?|]+$/.test(trimmed)) return false;
  if (/^(https?:\/\/|mailto:)/i.test(trimmed)) return false;
  return /[a-zA-Z]/.test(trimmed);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<string>("en");
  const [translating, setTranslating] = useState(false);

  const originalsRef = useRef<WeakMap<Text, string>>(new WeakMap());
  const placeholderOriginalsRef = useRef<WeakMap<Element, string>>(new WeakMap());
  const cacheRef = useRef<Record<string, Record<string, string>>>({});
  const inFlightRef = useRef<Set<string>>(new Set());
  const applyingRef = useRef(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("lokahita_lang");
      if (saved && saved !== "en") {
        setLangState(saved);
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const setLang = useCallback((code: string) => {
    setLangState(code);
    try {
      window.localStorage.setItem("lokahita_lang", code);
    } catch {
      // Ignore
    }
  }, []);

  const getLangCache = useCallback((target: string): Record<string, string> => {
    if (cacheRef.current[target]) return cacheRef.current[target];
    try {
      const raw = window.localStorage.getItem(`lokahita_i18n_${target}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        const cleaned: Record<string, string> = {};
        for (const [k, v] of Object.entries(parsed)) {
          if (v && v !== k) cleaned[k] = v;
        }
        cacheRef.current[target] = cleaned;
        return cleaned;
      }
    } catch {
      // Ignore
    }
    cacheRef.current[target] = {};
    return cacheRef.current[target];
  }, []);

  const saveLangCache = useCallback((target: string, map: Record<string, string>) => {
    try {
      const entries = Object.entries(map).slice(-2000);
      window.localStorage.setItem(`lokahita_i18n_${target}`, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // Ignore quota errors
    }
  }, []);

  useEffect(() => {
    const meta = LANGUAGES.find((l) => l.code === lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = meta?.rtl ? "rtl" : "ltr";

    const restoreEnglish = () => {
      applyingRef.current = true;
      try {
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode() as Text | null;
        while (node) {
          const orig = originalsRef.current.get(node);
          if (orig !== undefined && node.nodeValue !== orig) {
            node.nodeValue = orig;
          }
          node = walker.nextNode() as Text | null;
        }
        document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
          const origPh = placeholderOriginalsRef.current.get(el);
          if (origPh !== undefined && el.getAttribute("placeholder") !== origPh) {
            el.setAttribute("placeholder", origPh);
          }
        });
      } finally {
        applyingRef.current = false;
      }
    };

    if (lang === "en") {
      restoreEnglish();
      setTranslating(false);
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const collectAndApply = (langCache: Record<string, string>) => {
      const nodes: Array<{ node: Text; orig: string; core: string; leading: string; trailing: string }> = [];
      const placeholders: Array<{ el: Element; orig: string }> = [];
      const toFetch: string[] = [];

      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let cur = walker.nextNode() as Text | null;
      while (cur) {
        if (!shouldSkipElement(cur.parentElement)) {
          let orig = originalsRef.current.get(cur);
          if (orig === undefined) {
            const val = cur.nodeValue ?? "";
            if (isTranslatableText(val)) {
              orig = val;
              originalsRef.current.set(cur, orig);
            }
          }
          if (orig !== undefined) {
            const match = orig.match(/^(\s*)([\s\S]*?)(\s*)$/);
            const leading = match?.[1] ?? "";
            const core = match?.[2] ?? orig.trim();
            const trailing = match?.[3] ?? "";
            if (isTranslatableText(core)) {
              nodes.push({ node: cur, orig, core, leading, trailing });
              if (!langCache[core] && !inFlightRef.current.has(`${lang}::${core}`)) {
                toFetch.push(core);
              }
            }
          }
        }
        cur = walker.nextNode() as Text | null;
      }

      document.querySelectorAll("input[placeholder], textarea[placeholder]").forEach((el) => {
        if (el.closest("[data-no-translate]")) return;
        let origPh = placeholderOriginalsRef.current.get(el);
        if (origPh === undefined) {
          const val = (el.getAttribute("placeholder") ?? "").trim();
          if (isTranslatableText(val)) {
            origPh = val;
            placeholderOriginalsRef.current.set(el, origPh);
          }
        }
        if (origPh !== undefined) {
          placeholders.push({ el, orig: origPh });
          if (!langCache[origPh] && !inFlightRef.current.has(`${lang}::${origPh}`)) {
            toFetch.push(origPh);
          }
        }
      });

      applyingRef.current = true;
      try {
        for (const item of nodes) {
          const hit = langCache[item.core];
          if (hit) {
            const nextVal = `${item.leading}${hit}${item.trailing}`;
            if (item.node.nodeValue !== nextVal) {
              item.node.nodeValue = nextVal;
            }
          }
        }
        for (const ph of placeholders) {
          const hit = langCache[ph.orig];
          if (hit && ph.el.getAttribute("placeholder") !== hit) {
            ph.el.setAttribute("placeholder", hit);
          }
        }
      } finally {
        applyingRef.current = false;
      }

      return [...new Set(toFetch)];
    };

    const processDom = async () => {
      if (cancelled || applyingRef.current) return;
      const langCache = getLangCache(lang);
      const uniqueMissing = collectAndApply(langCache);
      if (uniqueMissing.length === 0) return;

      // Translate the ENTIRE page in sequential batches of 45 strings so every section translates reliably
      const batches: string[][] = [];
      for (let i = 0; i < uniqueMissing.length; i += 45) {
        batches.push(uniqueMissing.slice(i, i + 45));
      }

      for (const s of uniqueMissing) inFlightRef.current.add(`${lang}::${s}`);
      setTranslating(true);
      try {
        for (const batch of batches) {
          if (cancelled) break;
          const res = await fetch("/api/i18n/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ target: lang, texts: batch }),
          });
          if (res.ok && !cancelled) {
            const data = (await res.json()) as { translations?: Record<string, string> };
            for (const [k, v] of Object.entries(data.translations ?? {})) {
              if (v && v !== k) langCache[k] = v;
            }
            collectAndApply(langCache);
          }
        }
        if (!cancelled) {
          saveLangCache(lang, langCache);
        }
      } catch {
        // Ignore transient translation failures
      } finally {
        for (const s of uniqueMissing) inFlightRef.current.delete(`${lang}::${s}`);
        if (!cancelled) setTranslating(false);
      }
    };

    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(processDom, 100);
    };

    processDom();

    const observer = new MutationObserver((mutations) => {
      if (applyingRef.current) return;
      const hasRelevant = mutations.some(
        (m) =>
          (m.type === "childList" && m.addedNodes.length > 0) ||
          (m.type === "characterData" && !shouldSkipElement((m.target as Text).parentElement)),
      );
      if (hasRelevant) schedule();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      observer.disconnect();
    };
  }, [lang, getLangCache, saveLangCache]);

  return (
    <I18nContext.Provider value={{ lang, setLang, translating }}>
      {children}
    </I18nContext.Provider>
  );
}
