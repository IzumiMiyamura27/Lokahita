/**
 * Levenshtein-based fuzzy name matching — mirrors `thefuzz` token-set ratio
 * used by the AI pre-screening service.
 */

const ORG_NOISE_WORDS = new Set([
  "the", "of", "and", "for", "in", "a", "an",
  "trust", "foundation", "charitable", "charity", "ngo", "org", "organisation",
  "organization", "society", "sanstha", "seva", "sangh", "samiti", "welfare",
  "association", "pvt", "ltd", "private", "limited", "india", "indian",
  "registered", "regd", "reg", "foundationtrust", "kendra", "mandal",
]);

export function normalizeName(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 0 && !ORG_NOISE_WORDS.has(t))
    .sort()
    .join(" ")
    .trim();
}

export function nameTokens(raw: string): string[] {
  const n = normalizeName(raw);
  return n.length ? n.split(" ") : [];
}

export function levenshtein(a: string, b: string): number {
  const al = a.length;
  const bl = b.length;
  if (al === 0) return bl;
  if (bl === 0) return al;
  if (al > 250 || bl > 250) return Math.max(al, bl);
  let prev = new Array<number>(bl + 1);
  let curr = new Array<number>(bl + 1);
  for (let j = 0; j <= bl; j++) prev[j] = j;
  for (let i = 1; i <= al; i++) {
    curr[0] = i;
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[bl];
}

export function levenshteinRatio(a: string, b: string): number {
  if (!a && !b) return 100;
  const maxLen = Math.max(a.length, b.length, 1);
  const dist = levenshtein(a, b);
  return Math.max(0, Math.round((1 - dist / maxLen) * 1000) / 10);
}

function jaccard(a: string[], b: string[]): number {
  if (a.length === 0 && b.length === 0) return 1;
  const setB = new Set(b);
  const inter = a.filter((t) => setB.has(t)).length;
  const union = new Set([...a, ...b]).size;
  return union === 0 ? 0 : inter / union;
}

/**
 * Fuzzy score 0–100 between a registered NGO name and a bank account
 * holder name. Combines normalized Levenshtein similarity with a token-set
 * (thefuzz-style) ratio so word reordering is not penalised.
 */
export function fuzzyNameScore(registeredName: string, accountHolderName: string): number {
  const a = normalizeName(registeredName);
  const b = normalizeName(accountHolderName);
  if (!a || !b) return 0;
  const lev = levenshteinRatio(a, b);
  const tok = jaccard(nameTokens(registeredName), nameTokens(accountHolderName)) * 100;
  // containment boost: "asha kiran" ⊂ "asha kiran foundation trust"
  const containment = a.includes(b) || b.includes(a) ? 96 : 0;
  return Math.round(Math.max(lev, tok, containment) * 10) / 10;
}
