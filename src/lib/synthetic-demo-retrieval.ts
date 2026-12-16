import { readFileSync } from "node:fs";
import path from "node:path";
import type { NeedCategory } from "./constants";

export interface SyntheticDemoNeed {
  id: string;
  ngoId: string;
  ngoName: string;
  mission: string;
  category: NeedCategory;
  donationType: string;
  needTitle: string;
  description: string;
  quantityRequired: number;
  quantityFulfilled: number;
  unit: string;
  city: string;
  state: string;
  locality: string;
  status: "DEMO_OPEN";
  urgency: "HIGH" | "MEDIUM" | "LOW";
  isSynthetic: true;
  displayLabel: string;
  retrievalText: string;
}

let records: SyntheticDemoNeed[] | undefined;

function loadDemoRecords(): SyntheticDemoNeed[] {
  if (records) return records;
  try {
    const file = path.join(process.cwd(), "data", "rag", "ngos-needs-synthetic-demo.jsonl");
    records = readFileSync(file, "utf8").split(/\r?\n/).filter(Boolean)
      .map((line) => JSON.parse(line) as SyntheticDemoNeed);
  } catch {
    records = [];
  }
  return records;
}

function tokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g)?.filter((token) => token.length > 1).map((token) => {
    if (token.endsWith("ies") && token.length > 4) return `${token.slice(0, -3)}y`;
    if (token.endsWith("s") && token.length > 4) return token.slice(0, -1);
    return token;
  }) ?? [];
}

/** Small local-only search over explicitly fictional demo examples. */
export function retrieveSyntheticDemoNeeds(query: string, limit = 3): SyntheticDemoNeed[] {
  const queryTokens = [...new Set(tokens(query))];
  if (!queryTokens.length) return [];

  return loadDemoRecords().map((record) => {
    const text = tokens(`${record.retrievalText} ${record.city} ${record.locality} ${record.category}`);
    const uniqueText = new Set(text);
    const hits = queryTokens.filter((token) => uniqueText.has(token));
    const categoryHit = queryTokens.some((token) => token === record.category.toLowerCase());
    return { record, score: hits.length + (categoryHit ? 2 : 0) };
  })
    .filter(({ score }) => score >= 1)
    .sort((a, b) => b.score - a.score || a.record.id.localeCompare(b.record.id))
    .slice(0, limit)
    .map(({ record }) => record);
}
