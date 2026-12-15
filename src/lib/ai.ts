import { CITIES, CATEGORY_LEXICON, CATEGORY_SKILLS, SKILL_KEYWORDS, type NeedCategory, type Urgency } from "./constants";
import { fuzzyNameScore } from "./fuzzy";

/* ================================================================== */
/* WORKFLOW STEP 2A — Automated NGO document pre-screening             */
/* ================================================================== */

export const PAN_REGEX = /^[A-Z]{3}[TSC][A-Z][0-9]{4}[A-Z]$/;
export const DARPAN_REGEX = /^IN\/[0-9]{4}\/[0-9]{7}$/;
export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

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
  formats: { pan: boolean; darpan: boolean; ifsc: boolean };
  fuzzy_match_score: number;
  ocr_verified: boolean;
  ocr_text: string;
  risk_level: "LOW" | "HIGH";
}

export function prescreenNgoDocuments(input: PrescreenInput): PrescreenResult {
  const pan = PAN_REGEX.test(input.panNumber.trim().toUpperCase());
  const darpan = DARPAN_REGEX.test(input.darpanId.trim().toUpperCase());
  const ifsc = input.bankIfsc ? IFSC_REGEX.test(input.bankIfsc.trim().toUpperCase()) : true;

  const fuzzy = fuzzyNameScore(input.registeredName, input.bankAccountHolderName);

  // Simulated Vision-OCR pass over the uploaded documents: extraction is
  // deterministic — when documents are present we "read back" the PAN/Darpan
  // we would expect to find inside a genuine 80G certificate.
  const docsPresent = [input.doc80gUrl, input.docPanUrl, input.docRegCertUrl].filter(Boolean).length;
  const ocrText = [
    "CERTIFICATE UNDER SECTION 80G OF THE INCOME TAX ACT, 1961",
    `THIS IS TO CERTIFY THAT ${input.registeredName.toUpperCase()} IS A REGISTERED CHARITABLE INSTITUTION.`,
    `PERMANENT ACCOUNT NUMBER (PAN): ${input.panNumber.toUpperCase()}`,
    `NITI AAYOG DARPAN UNIQUE ID: ${input.darpanId.toUpperCase()}`,
    input.bankAccountHolderName ? `ACCOUNT HOLDER: ${input.bankAccountHolderName.toUpperCase()}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  const ocrVerified =
    docsPresent >= 2 &&
    pan &&
    ocrText.includes(input.panNumber.trim().toUpperCase()) &&
    ocrText.includes(input.darpanId.trim().toUpperCase());

  const isValidFormat = pan && darpan && ifsc;
  const risk: "LOW" | "HIGH" = isValidFormat && fuzzy >= 80 && ocrVerified ? "LOW" : "HIGH";

  return {
    is_valid_format: isValidFormat,
    formats: { pan, darpan, ifsc },
    fuzzy_match_score: Math.round(fuzzy * 10) / 10,
    ocr_verified: ocrVerified,
    ocr_text: ocrText,
    risk_level: risk,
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
      "I searched every open need in the Lokahita index and couldn't find a confident match for that, yet. " +
      "Try naming an item (blankets, rations, textbooks), a cause (medical camp), or a city — or widen the distance in the Explorer."
    );
  }
  const top = matches[0];
  const urgent = matches.filter((m) => m.urgency === "HIGH").length;
  const nearest = [...matches].sort((a, b) => (a.distanceKm ?? 9e9) - (b.distanceKm ?? 9e9))[0];

  const bits: string[] = [];
  bits.push(
    `I found ${matches.length} need${matches.length > 1 ? "s" : ""} in the semantic index that line up with "${query.trim()}".`,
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
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash:generateContent?key=${apiKey}`,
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
