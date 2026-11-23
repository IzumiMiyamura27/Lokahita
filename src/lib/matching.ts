import { URGENCY_META, type Urgency } from "./constants";
import { cosineSimilarity } from "./embeddings";

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface MatchSignals {
  cosine: number;
  proximityKm: number;
  proximityScore: number;
  urgencyWeight: number;
  skillScore: number;
  finalScore: number;
}

/**
 * MODULE 2C — Multi-Signal Priority Formula:
 *
 *   Final = (0.5 · Cosine) + (0.2 · 1/(1+km)) + (0.2 · Urgency) + (0.1 · Skill)
 */
export function multiSignalScore(input: {
  needEmbedding: number[] | null;
  queryEmbedding: number[] | null;
  distanceKm: number | null;
  urgency: Urgency;
  requiredSkills: string[];
  userSkills: string[];
}): MatchSignals {
  const cosine =
    input.needEmbedding && input.queryEmbedding
      ? cosineSimilarity(input.needEmbedding, input.queryEmbedding)
      : 0;
  const km = input.distanceKm ?? 400;
  const proximityScore = 1 / (1 + km);
  const urgencyWeight = URGENCY_META[input.urgency].weight;
  const skillScore = computeSkillMatch(input.requiredSkills, input.userSkills);

  const finalScore =
    0.5 * cosine + 0.2 * proximityScore + 0.2 * urgencyWeight + 0.1 * skillScore;

  return {
    cosine,
    proximityKm: km,
    proximityScore,
    urgencyWeight,
    skillScore,
    finalScore: Math.round(finalScore * 1000) / 1000,
  };
}

export function computeSkillMatch(required: string[], have: string[]): number {
  if (!required || required.length === 0) return 0.5; // neutral — no skills demanded
  if (!have || have.length === 0) return 0;
  const norm = (s: string) => s.toLowerCase().trim();
  const haveSet = new Set(have.map(norm));
  let hits = 0;
  for (const r of required) {
    const rn = norm(r);
    if (haveSet.has(rn)) hits++;
    else {
      for (const h of haveSet) {
        if (h.includes(rn) || rn.includes(h)) {
          hits++;
          break;
        }
      }
    }
  }
  return hits / required.length;
}
