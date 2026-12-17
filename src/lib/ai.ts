import { CITIES, CATEGORY_LEXICON, CATEGORY_SKILLS, SKILL_KEYWORDS, type NeedCategory, type Urgency } from "./constants";
import { fuzzyNameScore } from "./fuzzy";

/* ================================================================== */
/* WORKFLOW STEP 2A — Automated NGO document pre-screening             */
/* ================================================================== */

export const PAN_REGEX = /^[A-Z]{3}[TACS][A-Z][0-9]{4}[A-Z]$/;
export const GENERAL_PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const DARPAN_REGEX = /^[A-Z]{2}\/[0-9]{4}\/[0-9]{7}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const VALID_DARPAN_STATES = new Set([
  "IN", "AP", "AR", "AS", "BR", "CG", "CH", "DD", "DL", "DN", "GA", "GJ",
  "HP", "HR", "JH", "JK", "KA", "KL", "LA", "LD", "MH", "ML", "MN", "MP",
  "MZ", "NL", "OD", "OR", "PB", "PY", "RJ", "SK", "TG", "TN", "TR", "TS",
  "UK", "UP", "UT", "WB",
]);

export interface PrescreenInput {
  registeredName: string;
  bankAccountHolderName: string;
  panNumber: string;
  darpanId: string;
  bankIfsc?: string;
  doc80gUrl?: string | null;
  docPanUrl?: string | null;
  docRegCertUrl?: string | null;
}

export interface PrescreenResult {
  is_valid_format: boolean;
  formats: { pan: boolean; darpan: boolean; ifsc: boolean; personal_pan: boolean };
  fuzzy_match_score: number;
  ocr_verified: boolean;
  ocr_text: string;
  risk_level: "LOW" | "HIGH";
  triage_lane: "GREEN" | "AMBER" | "RED";
  triage_reasons: string[];
}

export function prescreenNgoDocuments(input: PrescreenInput): PrescreenResult {
  const cleanPan = input.panNumber.trim().toUpperCase();
  const cleanDarpan = input.darpanId.trim().toUpperCase();
  const cleanIfsc = input.bankIfsc ? input.bankIfsc.trim().toUpperCase() : "";

  const isGeneralPan = GENERAL_PAN_REGEX.test(cleanPan);
  const personalPan = isGeneralPan && cleanPan[3] === "P";
  const pan = PAN_REGEX.test(cleanPan);

  const darpanSyntax = DARPAN_REGEX.test(cleanDarpan);
  const darpanParts = cleanDarpan.split("/");
  const darpanStateOk = darpanSyntax && VALID_DARPAN_STATES.has(darpanParts[0]);
  const darpanYear = Number(darpanParts[1]);
  const currentYear = new Date().getFullYear();
  const darpanYearOk = darpanSyntax && darpanYear >= 1950 && darpanYear <= currentYear;
  const darpan = darpanSyntax && darpanStateOk && darpanYearOk;

  const ifsc = cleanIfsc ? IFSC_REGEX.test(cleanIfsc) : true;
  const fuzzy = fuzzyNameScore(input.registeredName, input.bankAccountHolderName);
  const docsPresent = [input.doc80gUrl, input.docPanUrl, input.docRegCertUrl].filter(Boolean).length;

  const reasons: string[] = [];
  if (personalPan) reasons.push("Personal PAN (4th letter 'P') is not allowed for NGOs");
  else if (!pan) reasons.push("Invalid NGO PAN format (must be Trust 'T', AOP 'A', or Sec-8 'C')");
  if (!darpan) reasons.push("Invalid Darpan ID (expected valid State/Year/7-digit code, e.g. MH/2020/0012345)");
  if (!ifsc) reasons.push("Invalid IFSC code format");
  if (fuzzy < 65) reasons.push(`Low bank holder name match (${Math.round(fuzzy)}%)`);
  if (docsPresent < 2) reasons.push("Fewer than 2 supporting documents attached");

  const isValidFormat = pan && darpan && ifsc;
  const triage_lane: "GREEN" | "AMBER" | "RED" = !isValidFormat || fuzzy < 50
    ? "RED"
    : fuzzy >= 85 && docsPresent >= 2
      ? "GREEN"
      : "AMBER";

  const risk: "LOW" | "HIGH" = triage_lane === "GREEN" ? "LOW" : "HIGH";
  const ocrText =
    reasons.length > 0
      ? `Triage ${triage_lane}: ${reasons.join("; ")}.`
      : `Triage ${triage_lane}: Format & name gates passed (${Math.round(fuzzy)}% match).`;

  return {
    is_valid_format: isValidFormat,
    formats: { pan, darpan, ifsc, personal_pan: personalPan },
    fuzzy_match_score: Math.round(fuzzy * 10) / 10,
    ocr_verified: false,
    ocr_text: ocrText,
    risk_level: risk,
    triage_lane,
    triage_reasons: reasons,
  };
}

/* ================================================================== */
/* WORKFLOW STEP 2B — Plain-text need parsing                          */
/* ================================================================== */

export interface NeedExtraction {
  category: NeedCategory;
  urgency: Urgency;
  quantity: number;
  unit: string;
  location: string;
  locality: string | null;
  lat: number;
  lng: number;
  deadline_days: number;
  required_skills: string[];
  suggested_title: string;
  confidence: number;
}

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18,
  nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  hundred: 100,
};

const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
};

function parseNumberWord(text: string): number | null {
  const words = text.toLowerCase().replace(/-/g, " ").split(/\s+/);
  let total = 0;
  let current = 0;
  let used = false;
  for (const w of words) {
    if (w in NUMBER_WORDS) {
      const v = NUMBER_WORDS[w];
      if (v === 100) current = Math.max(1, current) * 100;
      else current += v;
      used = true;
    } else if (w === "and") continue;
    else if (used) break;
  }
  total += current;
  return used && total > 0 ? total : null;
}

const STOP_ITEM_WORDS = new Set([
  "in", "at", "before", "by", "within", "for", "and", "the", "of", "to", "from", "near", "around",
  "need", "needs", "needed", "require", "required", "urgently", "urgent", "please", "this", "next",
  "asap", "immediately", "week", "weekend", "today", "tomorrow", "tonight", "we", "our", "ngo",
]);

function extractQuantityAndUnit(raw: string): { quantity: number; unit: string } {
  const lower = raw.toLowerCase();
  // digit-led: "40 blankets", "2,000 notebooks"
  const digit = /(\d[\d,]*)\s*([a-zA-Z]+)?/i.exec(lower);
  if (digit) {
    const qty = parseInt(digit[1].replace(/,/g, ""), 10);
    let unit = (digit[2] ?? "").toLowerCase();
    if (!unit || STOP_ITEM_WORDS.has(unit)) unit = "";
    return { quantity: qty, unit: unit ? singularize(unit) : pickDefaultUnit(lower) };
  }
  // word-led: "forty blankets"
  const m = /([a-z\s-]{3,24}?)\s+([a-z]+)\s+(?:in|at|for|before|by)/i.exec(lower);
  if (m) {
    const words = `${m[1]}`.trim().split(/\s+/);
    for (let i = words.length - 1; i >= 0; i--) {
      const candidate = words.slice(i).join(" ");
      const n = parseNumberWord(candidate);
      if (n) return { quantity: n, unit: singularize(m[2]) };
    }
  }
  return { quantity: 100, unit: pickDefaultUnit(lower) };
}

function singularize(word: string): string {
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("s") && !word.endsWith("ss") && word.length > 3) return word.slice(0, -1);
  return word;
}

function pickDefaultUnit(lower: string): string {
  if (/hour|volunteer/i.test(lower)) return "volunteer-hour";
  if (/₹|lakh|crore|fund|money/i.test(lower)) return "rupee";
  if (/meal/i.test(lower)) return "meal";
  return "unit";
}

function scoreCategories(raw: string): { category: NeedCategory; score: number } {
  let best: NeedCategory = "FUNDS";
  let bestScore = 0;
  for (const [category, rx] of CATEGORY_LEXICON) {
    const hits = raw.match(new RegExp(rx.source, "gi"))?.length ?? 0;
    const score = hits * (category === "VOLUNTEER_TIME" ? 1.2 : 1);
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return { category: best, score: bestScore };
}

function extractLocation(raw: string): { city: string; locality: string | null; lat: number; lng: number } {
  const lower = raw.toLowerCase();
  for (const city of CITIES) {
    for (const loc of city.localities) {
      if (lower.includes(loc.toLowerCase())) {
        // deterministic per-locality offset so pins differ within a city
        const h = Array.from(loc).reduce((a, c) => a + c.charCodeAt(0), 0);
        return {
          city: city.name,
          locality: loc,
          lat: round4(city.lat + (((h % 17) - 8) / 100)),
          lng: round4(city.lng + (((h % 13) - 6) / 100)),
        };
      }
    }
  }
  for (const city of CITIES) {
    if (lower.includes(city.name.toLowerCase())) {
      return { city: city.name, locality: null, lat: city.lat, lng: city.lng };
    }
  }
  return { city: "Mumbai", locality: null, lat: 19.076, lng: 72.8777 };
}

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function extractDeadlineDays(raw: string): number {
  const lower = raw.toLowerCase();
  const inDays = /(?:in|within|next)\s+(\d+)\s*days?/i.exec(lower);
  if (inDays) return Math.max(1, parseInt(inDays[1], 10));
  if (/tonight|today|immediately|asap|right now/.test(lower)) return 1;
  if (/tomorrow/.test(lower)) return 2;
  if (/this weekend|by weekend|before (?:the )?weekend/.test(lower)) return Math.max(1, 6 - new Date().getDay() + 1);
  const weekday = /(?:before|by|till)\s+(sunday|monday|tuesday|wednesday|thursday|friday|saturday)/i.exec(lower);
  if (weekday) {
    const target = WEEKDAYS[weekday[1].toLowerCase()];
    const today = new Date().getDay();
    let diff = target - today;
    if (diff <= 0) diff += 7;
    return diff;
  }
  if (/this week|within a week|in a week/.test(lower)) return 7;
  if (/next week/.test(lower)) return 10;
  if (/this month/.test(lower)) return 30;
  return 14;
}

function deriveUrgency(raw: string, deadlineDays: number): Urgency {
  const lower = raw.toLowerCase();
  if (/urgent|urgently|emergency|immediately|asap|critical|tonight/.test(lower)) return "HIGH";
  if (deadlineDays <= 3) return "HIGH";
  if (deadlineDays <= 10) return "MEDIUM";
  return "LOW";
}

function extractSkills(raw: string, category: NeedCategory): string[] {
  const found = new Set<string>(CATEGORY_SKILLS[category]);
  for (const [rx, skill] of SKILL_KEYWORDS) {
    if (rx.test(raw)) found.add(skill);
  }
  return Array.from(found).slice(0, 3);
}

function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

export function extractNeedFromText(rawText: string): NeedExtraction {
  const raw = rawText.trim().slice(0, 2000);
  const { category, score } = scoreCategories(raw);
  const { quantity, unit } = extractQuantityAndUnit(raw);
  const loc = extractLocation(raw);
  const deadlineDays = extractDeadlineDays(raw);
  const urgency = deriveUrgency(raw, deadlineDays);
  const skills = extractSkills(raw, category);
  const place = loc.locality ? `${loc.locality}, ${loc.city}` : loc.city;

  const qtyLabel = unit === "rupee"
    ? `₹${quantity.toLocaleString("en-IN")}`
    : `${quantity} ${unit}${quantity === 1 ? "" : "s"}`;
  const suggested_title = titleCase(`${qtyLabel} needed in ${place}`);

  const confidence = Math.min(0.97, 0.55 + score * 0.09 + (quantity !== 100 ? 0.12 : 0) + (loc.locality ? 0.08 : 0));

  return {
    category,
    urgency,
    quantity,
    unit,
    location: loc.city,
    locality: loc.locality,
    lat: loc.lat,
    lng: loc.lng,
    deadline_days: deadlineDays,
    required_skills: skills,
    suggested_title,
    confidence: Math.round(confidence * 100) / 100,
  };
}

/* ================================================================== */
/* WORKFLOW STEP 2C — RAG response synthesis                           */
/* ================================================================== */

export interface RagMatchCard {
  id: string;
  title: string;
  ngoName: string;
  category: string;
  urgency: Urgency;
  distanceKm: number | null;
  fulfillmentPct: number;
  remainingUnits: number;
  unit: string;
  locationCity: string;
  finalScore: number;
}

export function synthesizeAnswer(query: string, matches: RagMatchCard[]): string {
  if (matches.length === 0) {
    return (
      "I couldn’t find a close match for that yet. " +
      "Could you tell me which cause or city you have in mind?"
    );
  }
  const top = matches[0];
  const urgent = matches.filter((m) => m.urgency === "HIGH").length;
  const nearest = [...matches].sort((a, b) => (a.distanceKm ?? 9e9) - (b.distanceKm ?? 9e9))[0];

  const bits: string[] = [];
  bits.push(
    `I found ${matches.length} need${matches.length > 1 ? "s" : ""} that may fit what you’re looking for.`,
  );
  bits.push(
    `The strongest match is “${top.title}” by ${top.ngoName}` +
      (top.distanceKm != null ? ` — just ${top.distanceKm.toFixed(1)} km from you` : "") +
      `, ${top.fulfillmentPct}% funded with ${top.remainingUnits} ${top.unit}${top.remainingUnits === 1 ? "" : "s"} still to go.`,
  );
  if (urgent > 0 && matches.length > 1) {
    bits.push(`${urgent} of ${matches.length > 2 ? "these" : "them"} ${urgent > 1 ? "are" : "is"} flagged urgent, so hours matter more than rupees right now.`);
  }
  if (nearest && nearest.id !== top.id) {
    bits.push(`If proximity is what you care about, “${nearest.title}” is the closest at ${nearest.distanceKm?.toFixed(1)} km.`);
  }
  bits.push("Every contribution moves the progress bar below in real time — pick a card to act on it.");
  return bits.join(" ");
}

/** Optional Gemini polish — only when a key is configured, never blocking. */
export async function geminiPolish(prompt: string): Promise<string | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL ?? "gemini-3.8-flash";
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
        }),
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ?? null;
  } catch {
    return null;
  }
}
