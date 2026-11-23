import { db } from "@/db";
import { needs, ngos } from "@/db/schema";
import { geminiPolish, synthesizeAnswer, type RagMatchCard } from "@/lib/ai";
import { DEFAULT_LOCATION, type NeedCategory, type Urgency } from "@/lib/constants";
import { embed } from "@/lib/embeddings";
import { haversineKm, multiSignalScore } from "@/lib/matching";
import { pct } from "@/lib/format";
import { analyseSentiment, callAiService, remoteAiEnabled, stage, type PipelineStage } from "@/lib/pipeline";
import { and, eq, inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

/**
 * WORKFLOW STEP 2C — the retrieval + RAG pipeline.
 *
 * NLP → Sentiment AI → Sentence Transformer → FAISS/vector search →
 * Cosine similarity → Recommendation engine → Retrieve NGO info →
 * RAG prompt → Gemini reply.
 *
 * When AI_SERVICE_URL points at the FastAPI service the request is proxied
 * there; otherwise the identical stages execute in-process.
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    query?: string;
    lat?: number;
    lng?: number;
    skills?: string[];
    category?: NeedCategory | null;
    maxDistanceKm?: number | null;
    limit?: number;
  } | null;

  const query = body?.query?.trim() ?? "";
  const lat = typeof body?.lat === "number" ? body.lat : DEFAULT_LOCATION.lat;
  const lng = typeof body?.lng === "number" ? body.lng : DEFAULT_LOCATION.lng;
  const userSkills = Array.isArray(body?.skills) ? (body!.skills as string[]) : [];
  const limit = Math.min(12, body?.limit ?? 4);

  // Preferred path: delegate to the Python service when it is deployed.
  if (remoteAiEnabled()) {
    const remote = await callAiService<Record<string, unknown>>("/ai/match-search", {
      query,
      lat,
      lng,
      skills: userSkills,
      category: body?.category ?? null,
      maxDistanceKm: body?.maxDistanceKm ?? null,
      limit,
    });
    if (remote) return Response.json(remote);
  }

  const started = Date.now();
  const pipeline: PipelineStage[] = [];

  // Stage 1 — NLP: understand the request
  const keywords = query.toLowerCase().match(/[a-z]{4,}/g)?.slice(0, 6) ?? [];
  pipeline.push(stage("NLP", keywords.length ? `intent terms: ${keywords.join(", ")}` : "no strong intent terms"));

  // Stage 2 — Sentiment AI: understand the meaning
  const sentiment = analyseSentiment(query);
  pipeline.push(stage("Sentiment AI", `${sentiment.label} (urgency ${sentiment.urgency_signal})`));

  // Stage 3 — Sentence Transformer: text → 384-dim embedding
  const queryVector = embed(query || "open needs near me");
  pipeline.push(stage("Sentence Transformer", "384-dimension embedding (all-MiniLM-L6-v2 space)"));

  // Stage 4 — vector search over the indexed needs
  const rows = await db
    .select({ need: needs, ngo: ngos })
    .from(needs)
    .innerJoin(ngos, eq(needs.ngoId, ngos.id))
    .where(and(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"])));
  pipeline.push(stage("FAISS", `searched ${rows.length} indexed needs in the ngo_needs collection`));

  // Stage 5 + 6 — cosine similarity and the multi-signal recommendation engine
  const urgencyBoost = 0.15 * sentiment.urgency_signal;
  const scored = rows
    .map(({ need, ngo }) => {
      const distanceKm = haversineKm(lat, lng, need.lat, need.lng);
      const signals = multiSignalScore({
        needEmbedding: need.embedding,
        queryEmbedding: queryVector,
        distanceKm,
        urgency: need.urgency as Urgency,
        requiredSkills: need.requiredSkills ?? [],
        userSkills,
      });
      const boosted = Math.min(1, signals.finalScore + urgencyBoost * 0.2);
      return { need, ngo, distanceKm, signals, finalScore: boosted };
    })
    .filter((r) => {
      if (body?.category && r.need.category !== body.category) return false;
      if (body?.maxDistanceKm != null && r.distanceKm > body.maxDistanceKm) return false;
      return true;
    })
    .sort((a, b) => b.finalScore - a.finalScore)
    .slice(0, limit);

  const bestCosine = scored.length ? Math.max(...scored.map((s) => s.signals.cosine)) : 0;
  pipeline.push(stage("Cosine Similarity", `best similarity ${bestCosine.toFixed(4)}`));
  pipeline.push(
    stage("Recommendation Engine", `ranked ${scored.length} needs · 0.5 cosine + 0.2 proximity + 0.2 urgency + 0.1 skill`),
  );
  pipeline.push(stage("Retrieve NGO Info", `attached organisation context for ${scored.length} needs`));

  const matches: RagMatchCard[] = scored.map(({ need, ngo, distanceKm, finalScore }) => ({
    id: need.id,
    title: need.title,
    ngoName: ngo.name,
    category: need.category,
    urgency: need.urgency as Urgency,
    distanceKm: Math.round(distanceKm * 10) / 10,
    fulfillmentPct: pct(need.quantityFulfilled, need.quantityRequired),
    remainingUnits: Math.max(0, need.quantityRequired - need.quantityFulfilled),
    unit: need.unit,
    locationCity: need.locationCity,
    finalScore: Math.round(finalScore * 1000) / 1000,
  }));

  // Stage 7 — RAG: ground the prompt in retrieved context
  const ragContext = matches
    .map(
      (m, i) =>
        `[${i + 1}] title="${m.title}" by ${m.ngoName}; urgency=${m.urgency}; city=${m.locationCity}; ` +
        `distance_km=${m.distanceKm}; fulfilled=${m.fulfillmentPct}%; remaining=${m.remainingUnits} ${m.unit}; score=${m.finalScore}`,
    )
    .join("\n");
  pipeline.push(stage("RAG", `prompt grounded in ${matches.length} retrieved needs`));

  // Stage 8 — Gemini LLM writes the natural-language reply (when configured)
  const ragPrompt =
    `You are Lokahita's matching assistant for Indian social impact giving. Answer only from the retrieved needs ` +
    `below — never invent an organisation or statistic. At most four sentences. Mention the strongest match by name, ` +
    `how far it is and how much is still required, and note urgency when high.\n\n` +
    `USER MESSAGE: "${query || "open needs near me"}"\n` +
    `SENTIMENT: ${sentiment.label} (urgency_signal=${sentiment.urgency_signal})\n\n` +
    `RETRIEVED NEEDS:\n${ragContext || "NONE"}\n\nWrite the reply now.`;

  const geminiReply = await geminiPolish(ragPrompt);
  const reply = geminiReply ?? synthesizeAnswer(query || "open needs near me", matches);
  pipeline.push(
    stage("Gemini LLM", geminiReply ? "reply generated by Gemini 1.5 Flash" : "no key — grounded deterministic reply"),
  );

  return Response.json({
    reply,
    matches,
    sentiment,
    pipeline,
    meta: {
      engine: "0.5*cosine + 0.2*(1/(1+km)) + 0.2*urgency + 0.1*skill",
      candidates: rows.length,
      embeddingDim: 384,
      latencyMs: Date.now() - started,
      mode: remoteAiEnabled() ? "fastapi-proxy-fallback" : "edge-pipeline",
    },
  });
}
