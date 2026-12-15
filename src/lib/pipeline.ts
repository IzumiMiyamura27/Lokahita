/**
 * Edge mirror of the FastAPI RAG pipeline.
 *
 * Production path:  React → Spring Boot → FastAPI → (NLP → Sentiment →
 * SentenceTransformer → FAISS → Cosine → Recommender → RAG → Gemini).
 *
 * When BACKEND_URL / AI_SERVICE_URL are configured the Next.js route handlers
 * proxy to those services. Otherwise these functions execute the identical
 * stage sequence in-process so the product is always demonstrable.
 */

export interface SentimentResult {
  polarity: number;
  urgency_signal: number;
  intensity: number;
  label: "CRISIS" | "DISTRESS" | "NEUTRAL" | "POSITIVE";
}

const CRISIS = /urgent|urgently|emergency|immediately|asap|critical|dying|starving|crisis|disaster|flood|collapse|tonight/gi;
const DISTRESS = /struggl|suffer|desperate|shortage|lack|without|unable|hungry|cold|homeless|displaced|stranded/gi;
const POSITIVE = /thank|grateful|happy|success|celebrat|achieved|completed|delivered/gi;
const HOPE = /help|support|hope|together|rebuild|restore|care/gi;

function count(rx: RegExp, text: string): number {
  return (text.match(rx) ?? []).length;
}

/** Stage 2 — Sentiment AI: understand the meaning behind the words. */
export function analyseSentiment(text: string): SentimentResult {
  const clean = (text ?? "").trim();
  if (!clean) return { polarity: 0, urgency_signal: 0, intensity: 0, label: "NEUTRAL" };

  const crisis = count(CRISIS, clean);
  const distress = count(DISTRESS, clean);
  const positive = count(POSITIVE, clean);
  const hope = count(HOPE, clean);
  const exclamations = (clean.match(/!/g) ?? []).length;
  const shouted = clean.split(/\s+/).filter((w) => w.length > 3 && w === w.toUpperCase() && /[A-Z]/.test(w)).length;

  const urgency = Math.min(1, crisis * 0.42 + distress * 0.18 + exclamations * 0.08 + shouted * 0.1);
  const negativeWeight = crisis + distress;
  const positiveWeight = positive + hope * 0.5;
  const total = negativeWeight + positiveWeight;
  const polarity = total === 0 ? 0 : Math.round(((positiveWeight - negativeWeight) / total) * 1000) / 1000;
  const intensity = Math.min(1, Math.round(((negativeWeight + positiveWeight + exclamations) / 6) * 1000) / 1000);

  const label: SentimentResult["label"] =
    crisis >= 1 || urgency >= 0.5 ? "CRISIS" : distress >= 1 ? "DISTRESS" : polarity > 0.3 ? "POSITIVE" : "NEUTRAL";

  return {
    polarity,
    urgency_signal: Math.round(urgency * 1000) / 1000,
    intensity,
    label,
  };
}

export interface PipelineStage {
  stage: string;
  detail: string;
}

export function stage(name: string, detail: string): PipelineStage {
  return { stage: name, detail };
}

/** Remote service configuration — set in production deployments. */
export const SERVICES = {
  backendUrl: process.env.BACKEND_URL ?? "",
  aiServiceUrl: process.env.AI_SERVICE_URL ?? "",
};

export function remoteAiEnabled(): boolean {
  return Boolean(SERVICES.aiServiceUrl);
}

/**
 * Forward a request to the FastAPI service when it is configured.
 * Generates and propagates distributed tracing headers (x-request-id).
 * Returns null on any failure so callers fall back to the local pipeline.
 */
export async function callAiService<T>(
  path: string,
  body: unknown,
  options?: { requestId?: string; method?: "GET" | "POST" },
): Promise<T | null> {
  if (!SERVICES.aiServiceUrl) return null;
  try {
    const reqId = options?.requestId ?? `lk_req_${Math.random().toString(36).substring(2, 10)}`;
    const method = options?.method ?? "POST";
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-request-id": reqId,
    };

    const res = await fetch(`${SERVICES.aiServiceUrl}${path}`, {
      method,
      headers,
      body: method === "POST" ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
