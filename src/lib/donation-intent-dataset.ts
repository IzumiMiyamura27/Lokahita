import { readFileSync } from "node:fs";
import path from "node:path";
import type { NeedCategory } from "./constants";

export type DonationType = "goods" | "goods_or_service" | "money" | "time_or_skill";

interface DonationIntentRecord {
  intent: string;
  donation_type: DonationType;
  category: NeedCategory;
  label: string;
  keywords: string[];
  example_messages: string[];
  follow_up: string;
}

export interface DonationIntentMatch {
  donationType: DonationType;
  category: NeedCategory;
  label: string;
  confidence: number;
  followUp: string;
}

let records: DonationIntentRecord[] | undefined;

function loadDataset(): DonationIntentRecord[] {
  if (records) return records;
  try {
    const file = path.join(process.cwd(), "data", "rag", "donation-category-intents.jsonl");
    records = readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean)
      .map((line) => JSON.parse(line) as DonationIntentRecord);
  } catch {
    records = [];
  }
  return records;
}

function normalize(text: string): string {
  const words = text.toLowerCase().replace(/₹/g, " rupees ").match(/[a-z0-9]+/g) ?? [];
  const normalized = words.map((word) => {
    if (word === "clothes") return word;
    if (word.endsWith("ies") && word.length > 4) return `${word.slice(0, -3)}y`;
    if (word.endsWith("s") && word.length > 4) return word.slice(0, -1);
    return word;
  });
  return ` ${normalized.join(" ")} `;
}

/** Match a visitor's donation offer to the app's supported type and category labels. */
export function classifyDonationIntent(text: string): DonationIntentMatch | null {
  const query = normalize(text);
  let best: { record: DonationIntentRecord; score: number } | null = null;

  for (const record of loadDataset()) {
    let score = 0;
    for (const rawKeyword of record.keywords) {
      const keyword = normalize(rawKeyword);
      if (keyword.trim().length < 3) continue;
      if (query.includes(keyword)) score += keyword.trim().includes(" ") ? 2 : 1;
    }
    if (!best || score > best.score) best = { record, score };
  }

  if (!best || best.score === 0) return null;
  return {
    donationType: best.record.donation_type,
    category: best.record.category,
    label: best.record.label,
    confidence: Math.min(1, best.score / 2),
    followUp: best.record.follow_up,
  };
}
