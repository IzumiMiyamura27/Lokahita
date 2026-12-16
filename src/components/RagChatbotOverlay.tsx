"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, RotateCcw, Send, X } from "lucide-react";
import Link from "next/link";
import { URGENCY_META, type Urgency } from "@/lib/constants";
import { ProgressBar } from "./ui-bits";
import type { SyntheticDemoNeed } from "@/lib/synthetic-demo-retrieval";

interface MatchCard {
  id: string;
  title: string;
  ngoName: string;
  urgency: Urgency;
  distanceKm: number | null;
  fulfillmentPct: number;
  remainingUnits: number;
  unit: string;
  locationCity: string;
  finalScore: number;
}

interface PublicAidRequestCard {
  id: string;
  title: string;
  location: string;
  buyer_type: string;
  request_type: string;
  quantity_text: string;
  details: string;
  deadline: string;
  status_at_snapshot: string;
  snapshot_date: string;
  source_url: string;
  catalog_url: string;
}

interface Message {
  role: "user" | "assistant";
  text: string;
  matches?: MatchCard[];
  publicAidRequests?: PublicAidRequestCard[];
  demoMatches?: SyntheticDemoNeed[];
}

const SUGGESTIONS = [
  "I’d like to find blankets near Mumbai",
  "Where can I volunteer as a teacher?",
  "I want to support a health camp",
  "Which food needs are urgent in Delhi?",
];

const GREETING: Message = {
  role: "assistant",
  text: "Hi, welcome to Lokahita! What kind of cause would you like to support? I can help you find ways to give or volunteer.",
};

export default function RagChatbotOverlay() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([GREETING]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const pathname = usePathname();
  // No AI assistant on auth pages
  const aiHidden = pathname === "/login" || pathname === "/register";

  useEffect(() => {
    if (aiHidden) setOpen(false);
  }, [aiHidden]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [open]);

  useEffect(() => {
    const handler = (e: Event) => {
      setOpen(true);
      const q = (e as CustomEvent<{ query?: string }>).detail?.query?.trim();
      if (q) {
        window.setTimeout(() => send(q), 350);
      }
    };
    window.addEventListener("lokahita:open-chat", handler);
    return () => window.removeEventListener("lokahita:open-chat", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy, open]);

  async function send(text: string) {
    const query = text.trim();
    if (!query || busy) return;
    setInput("");
    const newMessages: Message[] = [...messages, { role: "user", text: query }];
    setMessages(newMessages);
    setBusy(true);
    try {
      const res = await fetch("/api/ai/match-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          limit: 3,
          messages: newMessages.map((m) => ({ role: m.role, text: m.text })),
          conversation: messages.slice(-8).map(({ role, text, matches, demoMatches }) => ({
            role,
            text: [
              text,
              ...(matches ?? []).map((match) =>
                `Need shown: ${match.title} from ${match.ngoName}, in ${match.locationCity}, ${match.urgency.toLowerCase()} urgency, ${match.remainingUnits} ${match.unit} remaining.`,
              ),
              ...(demoMatches ?? []).map((match) =>
                `Fictional demo listing shown: ${match.needTitle} from ${match.ngoName} in ${match.city}. It is not a real NGO or request.`,
              ),
            ].join(" "),
          })),
        }),
      });
      if (!res.ok) throw new Error("Chat request failed");
      const data = await res.json();
      setMessages((m) => [...m, { role: "assistant", text: data.reply, matches: data.matches, publicAidRequests: data.publicAidRequests, demoMatches: data.demoMatches }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", text: "Sorry, I couldn’t get a reply just now. Please try again in a moment." }]);
    } finally {
      setBusy(false);
    }
  }

  // Auth pages get no AI assistant — no trigger, no panel
  if (aiHidden) return null;

  return (
    <>
      {/* Floating trigger */}
      <motion.button
        onClick={() => setOpen((v) => !v)}
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 1, type: "spring", damping: 14 }}
        className="group fixed right-5 bottom-5 z-[65] flex h-13 items-center gap-2.5 overflow-hidden rounded-2xl border border-marigold/45 bg-night px-4 text-foam shadow-lift transition-all hover:scale-105 hover:border-marigold md:right-8 md:bottom-8"
        aria-label="Ask Lokahita"
      >
        <span className="relative grid h-7 w-7 place-items-center rounded-lg bg-marigold text-[0.68rem] font-extrabold tracking-wider text-night">
          {open ? <X className="h-4 w-4" /> : "AI"}
          {!open && <span className="absolute -top-1 -right-1 h-2.5 w-2.5 animate-pulse-dot rounded-full border-2 border-night bg-leaf-2" />}
        </span>
        {!open && <span className="hidden pr-0.5 text-[0.78rem] font-semibold tracking-wide sm:inline">Ask Lokahita</span>}
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ type: "spring", damping: 24, stiffness: 300 }}
            className="fixed right-4 bottom-22 z-[66] flex h-[min(620px,calc(100dvh-7.5rem))] w-[min(400px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[1.6rem] border border-ink/10 bg-cream shadow-lift md:right-8 md:bottom-26"
          >
            {/* header */}
            <div className="flex items-center justify-between bg-night px-5 py-4 text-foam">
              <div className="flex items-center gap-3">
                <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-marigold/20 text-xs font-extrabold tracking-wider text-marigold">
                  AI
                  <span className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 animate-pulse-dot rounded-full bg-leaf-2" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Ask Lokahita</p>
                  <p className="text-[0.62rem] tracking-wider text-foam/50">Here to help you give with purpose</p>
                </div>
              </div>
              <button
                onClick={() => setMessages([GREETING])}
                className="rounded-full p-2 text-foam/50 transition-colors hover:bg-foam/10 hover:text-foam"
                title="Start a new conversation"
                aria-label="Start a new conversation"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* messages */}
            <div className="no-scrollbar flex-1 space-y-4 overflow-y-auto px-4 py-5">
              {messages.map((m, i) => (
                <motion.div key={i} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
                  {m.role === "user" ? (
                    <div className="ml-auto max-w-[85%] rounded-2xl rounded-br-sm bg-night px-4 py-2.5 text-sm text-foam">{m.text}</div>
                  ) : (
                    <div className="max-w-[92%]">
                      <div className="rounded-2xl rounded-bl-sm border border-ink/8 bg-paper px-4 py-3 text-[0.85rem] leading-relaxed text-ink/80 text-pretty">
                        {m.text}
                      </div>
                      {m.matches && m.matches.length > 0 && (
                        <div className="mt-2.5 space-y-2">
                          {m.matches.map((card) => (
                            <div key={card.id} className="rounded-2xl border border-ink/10 bg-cream p-3.5 shadow-card">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-[0.68rem] font-semibold text-ink/50">{card.ngoName}</span>
                                <span
                                  className="rounded-full px-2 py-0.5 text-[0.58rem] font-bold tracking-wider uppercase"
                                  style={{ background: URGENCY_META[card.urgency].bg, color: URGENCY_META[card.urgency].color }}
                                >
                                  {URGENCY_META[card.urgency].label}
                                </span>
                              </div>
                              <p className="font-display mt-1 text-[0.95rem] leading-snug font-medium text-balance">{card.title}</p>
                              <div className="mt-2 flex items-center gap-2">
                                <ProgressBar pct={card.fulfillmentPct} />
                                <span className="shrink-0 text-[0.66rem] font-semibold text-saffron">{card.fulfillmentPct}%</span>
                              </div>
                              <div className="mt-2.5 flex items-center justify-between text-[0.64rem] text-ink/45">
                                <span>
                                  {card.locationCity}
                                  {card.distanceKm != null && ` · ${card.distanceKm.toFixed(0)} km away`}
                                </span>
                                <Link
                                  href={`/needs/${card.id}`}
                                  onClick={() => setOpen(false)}
                                  className="flex items-center gap-0.5 font-semibold text-saffron hover:text-night"
                                >
                                  View need <ArrowUpRight className="h-3 w-3" />
                                </Link>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      {m.demoMatches && m.demoMatches.length > 0 && (
                        <div className="mt-2.5 space-y-2">
                          {m.demoMatches.map((demo) => (
                            <div key={demo.id} className="rounded-2xl border border-amber-500/40 bg-amber-50 p-3.5 shadow-card">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-[0.68rem] font-semibold text-ink/60">{demo.ngoName}</span>
                                <span className="rounded-full bg-amber-200 px-2 py-0.5 text-[0.58rem] font-bold tracking-wide text-amber-950">FICTIONAL DEMO</span>
                              </div>
                              <p className="font-display mt-1 text-[0.95rem] leading-snug font-medium text-balance">{demo.needTitle}</p>
                              <p className="mt-2 text-[0.68rem] leading-relaxed text-ink/70">{demo.description}</p>
                              <p className="mt-2 text-[0.64rem] font-semibold text-amber-950">Sample only. This organisation and request do not exist.</p>
                            </div>
                          ))}
                        </div>
                      )}
                      {m.publicAidRequests && m.publicAidRequests.length > 0 && (
                        <div className="mt-2.5 space-y-2">
                          {m.publicAidRequests.map((request) => (
                            <div key={request.id} className="rounded-2xl border border-ink/10 bg-cream p-3.5 shadow-card">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-[0.68rem] font-semibold text-ink/50">{request.buyer_type} · {request.request_type}</span>
                                <span className="rounded-full bg-marigold/20 px-2 py-0.5 text-[0.58rem] font-bold text-ink/70">{request.status_at_snapshot} when listed</span>
                              </div>
                              <p className="font-display mt-1 text-[0.95rem] leading-snug font-medium text-balance">{request.title} request</p>
                              <p className="mt-1 text-[0.7rem] text-ink/60">{request.location}{request.quantity_text ? ` · ${request.quantity_text}` : ""}</p>
                              {request.details && <p className="mt-1.5 text-[0.68rem] leading-relaxed text-ink/60">{request.details}</p>}
                              <p className="mt-2 text-[0.62rem] text-ink/45">Public listing snapshot: {request.snapshot_date}{request.deadline ? ` · Deadline: ${request.deadline}` : ""}. Check the original listing for current status.</p>
                              <div className="mt-2 flex gap-3 text-[0.68rem] font-semibold text-saffron">
                                <a href={request.source_url} target="_blank" rel="noreferrer" className="hover:text-night">Original source ↗</a>
                                <a href={request.catalog_url} target="_blank" rel="noreferrer" className="hover:text-night">Listing details ↗</a>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </motion.div>
              ))}
              {busy && (
                <div className="flex gap-1.5 px-2 py-1">
                  {[0, 1, 2].map((d) => (
                    <span key={d} className="h-2 w-2 animate-typing rounded-full bg-saffron" style={{ animationDelay: `${d * 0.18}s` }} />
                  ))}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* suggestions */}
            {messages.length === 1 && (
              <div className="flex flex-wrap gap-1.5 px-4 pb-2">
                {SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => send(s)}
                    className="rounded-full border border-ink/12 bg-paper px-3 py-1.5 text-[0.68rem] font-medium text-ink/65 transition-all hover:border-marigold hover:bg-marigold/15 hover:text-saffron"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* input footer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                send(input);
              }}
              className="shrink-0 border-t border-ink/15 bg-parch/80 p-3.5 backdrop-blur-sm dark:bg-cream/95"
            >
              <div className="relative flex items-center rounded-2xl border-2 border-ink/30 bg-white p-1 shadow-sm transition-all focus-within:border-marigold focus-within:ring-2 focus-within:ring-marigold/25 hover:border-ink/45 dark:border-ink/25 dark:bg-night">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask a question or type a cause..."
                  aria-label="Message the Lokahita matching assistant"
                  className="w-full bg-transparent px-3 py-2 text-[0.875rem] font-medium text-[#190922] placeholder:text-[#190922]/55 outline-none dark:text-foam dark:placeholder:text-foam/50"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || busy}
                  title="Send message"
                  className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-night text-marigold transition-all hover:bg-marigold hover:text-night disabled:cursor-not-allowed disabled:bg-ink/15 disabled:text-ink/35"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
