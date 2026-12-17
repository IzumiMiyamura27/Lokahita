/**
 * Deterministic 384-dimensional dense embeddings.
 *
 * The production AI service runs SentenceTransformer('all-MiniLM-L6-v2')
 * (384 dims) and upserts into ChromaDB. This module produces vectors of the
 * same dimensionality locally — hashed lexical features with synonym
 * expansion — so the vector store + k-NN retrieval flow is fully exercised
 * without a heavyweight Python runtime in the hot path.
 */

export const EMBEDDING_DIM = 384;

const SYNONYMS: Record<string, string[]> = {
  blanket: ["warm", "winter", "woollen", "bedding"],
  blankets: ["warm", "winter", "woollen", "bedding"],
  sweater: ["warm", "winter", "woollen", "jersey"],
  sweaters: ["warm", "winter", "woollen", "jersey"],
  jacket: ["warm", "winter", "coat"],
  rice: ["grain", "staple", "ration", "food"],
  wheat: ["grain", "staple", "ration", "food", "atta"],
  dal: ["lentil", "staple", "ration", "food"],
  ration: ["grocery", "staple", "kit", "food"],
  rations: ["grocery", "staple", "kit", "food"],
  meal: ["food", "kitchen", "khana"],
  meals: ["food", "kitchen", "khana"],
  book: ["school", "study", "library", "learning"],
  books: ["school", "study", "library", "learning"],
  phone: ["mobile", "smartphone", "device", "digital", "learning"],
  phones: ["mobile", "smartphones", "device", "digital", "learning"],
  smartphone: ["phone", "mobile", "device", "digital", "learning"],
  smartphones: ["phones", "mobile", "device", "digital", "learning"],
  notebook: ["stationery", "school", "study"],
  textbooks: ["school", "study", "learning"],
  medicine: ["medical", "pharma", "treatment", "health"],
  medicines: ["medical", "pharma", "treatment", "health"],
  vaccine: ["medical", "immunisation", "health"],
  surgery: ["medical", "operation", "hospital", "health"],
  camp: ["drive", "outreach", "event"],
  volunteer: ["hours", "time", "help", "manpower"],
  volunteers: ["hours", "time", "help", "manpower"],
  tutor: ["teach", "teaching", "mentor", "education"],
  teacher: ["teach", "teaching", "mentor", "education"],
  teach: ["tutor", "teaching", "education", "mentor"],
  wheelchair: ["mobility", "medical", "aid"],
  fee: ["funds", "money", "scholarship"],
  fees: ["funds", "money", "scholarship"],
  uniform: ["clothing", "school", "dress"],
  kits: ["pack", "bundle", "supplies"],
  kit: ["pack", "bundle", "supplies"],
  children: ["kids", "students", "girls", "boys"],
  kids: ["children", "students"],
  girls: ["children", "students", "women"],
  winter: ["cold", "season", "warm"],
  flood: ["disaster", "relief", "emergency"],
  relief: ["aid", "support", "help", "emergency"],
  shelter: ["home", "housing", "rescue"],
  oxygen: ["medical", "cylinder", "emergency", "health"],
  menstrual: ["hygiene", "health", "women"],
  sanitary: ["hygiene", "health", "women"],
  hygiene: ["health", "clean", "sanitary"],
  chawal: ["rice", "grain", "ration", "food"],
  khana: ["meal", "food", "kitchen", "ration"],
  kapde: ["clothes", "clothing", "garments"],
  dawai: ["medicine", "medical", "health"],
  kitab: ["book", "books", "school", "education"],
  footwear: ["shoes", "sandals", "clothing"],
  dialysis: ["medical", "hospital", "treatment", "health"],
  ambulance: ["medical", "emergency", "hospital"],
  scholarship: ["education", "fees", "tuition", "funds", "student"],
  laptop: ["computer", "device", "digital", "education", "learning"],
  laptops: ["computers", "devices", "digital", "education", "learning"],
};

function fnv1a(input: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

function expand(tokens: string[]): string[] {
  const out = [...tokens];
  for (const t of tokens) {
    const syns = SYNONYMS[t];
    if (syns) out.push(...syns);
    // light stemming: plural <-> singular to boost overlap ("blanket"~"blankets")
    if (t.endsWith("s") && t.length > 3) out.push(t.slice(0, -1));
    else out.push(`${t}s`);
  }
  return out;
}

export function embed(text: string): number[] {
  const vec = new Float64Array(EMBEDDING_DIM);
  const tokens = expand(tokenize(text));

  for (const t of tokens) {
    // word unigram
    addFeature(vec, `w:${t}`, 1.0);
    // char trigrams for morphology
    if (t.length >= 4) {
      for (let i = 0; i <= t.length - 3; i++) {
        addFeature(vec, `c:${t.slice(i, i + 3)}`, 0.35 / Math.max(1, t.length - 2));
      }
    }
  }
  // word bigrams capture phrases: "winter blankets", "medical camp"
  const base = tokenize(text);
  for (let i = 0; i + 1 < base.length; i++) {
    addFeature(vec, `b:${base[i]}_${base[i + 1]}`, 0.8);
  }

  // L2 normalize
  let norm = 0;
  for (let i = 0; i < EMBEDDING_DIM; i++) norm += vec[i] * vec[i];
  norm = Math.sqrt(norm) || 1;
  const out = new Array<number>(EMBEDDING_DIM);
  for (let i = 0; i < EMBEDDING_DIM; i++) out[i] = Math.round((vec[i] / norm) * 1e6) / 1e6;
  return out;
}

function addFeature(vec: Float64Array, feature: string, weight: number): void {
  const idx = fnv1a(feature, 0) % EMBEDDING_DIM;
  const sign = fnv1a(feature, 1337) % 2 === 0 ? 1 : -1;
  vec[idx] += sign * weight;
}

export function cosineSimilarity(a: number[] | null | undefined, b: number[] | null | undefined): number {
  if (!a || !b || a.length === 0 || b.length === 0) return 0;
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  const sim = dot / (Math.sqrt(na) * Math.sqrt(nb));
  // clamp into [0, 1] — features are signed but negative similarity is noise for retrieval
  return Math.max(0, Math.min(1, sim));
}

/** Canonical text used to embed a need into the `ngo_needs` vector collection. */
export function needEmbeddingText(parts: {
  title: string;
  rawText: string;
  category: string;
  locationCity: string;
  unit?: string | null;
  requiredSkills?: string[];
}): string {
  return [
    parts.title,
    parts.rawText,
    parts.category.toLowerCase().replace("_", " "),
    parts.locationCity,
    parts.unit ?? "",
    (parts.requiredSkills ?? []).join(" "),
  ].join(" ");
}
