import { readFileSync } from "node:fs";
import path from "node:path";

export interface PublicAidRequest {
  id: string;
  title: string;
  country: string;
  location: string;
  buyer_type: string;
  request_type: string;
  quantity: string;
  quantity_text: string;
  details: string;
  published: string;
  deadline: string;
  status_at_snapshot: string;
  source_url: string;
  catalog_url: string;
  snapshot_date: string;
  retrieval_text: string;
  relevance?: number;
}

let cached: PublicAidRequest[] | undefined;

function loadRequests(): PublicAidRequest[] {
  if (cached) return cached;
  try {
    const file = path.join(process.cwd(), "data", "rag", "rescuecatalog-india-aid-requests.jsonl");
    cached = readFileSync(file, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line) as PublicAidRequest);
  } catch {
    cached = [];
  }
  return cached;
}

function tokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z0-9]+/g)?.filter((token) => token.length > 1)
    .map((token) => token.endsWith("ies") && token.length > 4
      ? `${token.slice(0, -3)}y`
      : token.endsWith("s") && token.length > 4
        ? token.slice(0, -1)
        : token) ?? [];
}

/** Small-corpus BM25 retrieval; deliberately keeps public request records separate from verified NGO needs. */
export function retrievePublicAidRequests(query: string, limit = 3): PublicAidRequest[] {
  const terms = [...new Set(tokens(query))];
  if (!terms.length) return [];
  const records = loadRequests();
  if (!records.length) return [];

  const docs = records.map((record) => tokens(record.retrieval_text));
  const avgLength = docs.reduce((sum, doc) => sum + doc.length, 0) / docs.length || 1;
  const scored = records.map((record, index) => {
    const doc = docs[index];
    let score = 0;
    for (const term of terms) {
      const frequency = doc.filter((token) => token === term).length;
      if (!frequency) continue;
      const documentFrequency = docs.filter((candidate) => candidate.includes(term)).length;
      const inverseFrequency = Math.log(1 + (docs.length - documentFrequency + 0.5) / (documentFrequency + 0.5));
      score += inverseFrequency * (frequency * 2.2) / (frequency + 1.2 * (0.25 + 0.75 * doc.length / avgLength));
    }
    return { record, score };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0]?.score ?? 0;
  if (best < 0.45) return [];
  return scored.filter(({ score }) => score >= Math.max(0.45, best * 0.45)).slice(0, limit)
    .map(({ record, score }) => ({ ...record, relevance: Math.round(score * 100) / 100 }));
}

export function formatPublicAidContext(records: PublicAidRequest[]): string {
  if (!records.length) return "No public aid-request records matched this message.";
  return records.map((record, index) =>
    `[${index + 1}] ID ${record.id}; ${record.title}; ${record.buyer_type} ${record.request_type}; ` +
    `${record.location}, ${record.country}; quantity ${record.quantity_text || record.quantity || "not stated"}; ` +
    `details: ${record.details || "not stated"}; status at ${record.snapshot_date}: ${record.status_at_snapshot}; ` +
    `deadline: ${record.deadline || "not stated"}; original source: ${record.source_url}; catalog page: ${record.catalog_url}`,
  ).join("\n");
}
