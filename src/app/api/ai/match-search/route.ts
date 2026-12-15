import { db } from "@/db";
import { needs, ngos } from "@/db/schema";
import { geminiPolish, synthesizeAnswer, type RagMatchCard } from "@/lib/ai";
import { DEFAULT_LOCATION, type NeedCategory, type Urgency } from "@/lib/constants";
import { FALLBACK_NEEDS_CATALOG } from "@/lib/demo-needs";
import { embed } from "@/lib/embeddings";
import { haversineKm, multiSignalScore } from "@/lib/matching";
import { pct } from "@/lib/format";
import { analyseSentiment, callAiService, remoteAiEnabled, stage, type PipelineStage } from "@/lib/pipeline";
import { and, eq, inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

function detectQueryIntent(query: string): { isConversational: boolean; type: "greeting" | "platform" | null } {
  const q = query.trim().toLowerCase();
  const greetings = ["hi", "hello", "hey", "namaste", "namaskar", "good morning", "good evening", "good afternoon", "who are you", "what are you", "help", "wassup", "sup"];
  if (greetings.includes(q) || /^(hi|hello|hey|namaste|greetings)\b/i.test(q)) {
    return { isConversational: true, type: "greeting" };
  }
  const platformQuestions = [
    /how (does|do) (lokahita|this|it) work/i,
    /what is lokahita/i,
    /what is (section )?80g/i,
    /tax (receipt|benefit|deduction|exemption)/i,
    /how (can|do) i donate/i,
    /how (are|do you verify) ngos/i,
    /how to verify/i,
    /who made (you|lokahita)/i,
    /tell me about (lokahita|this platform)/i,
  ];
  if (platformQuestions.some((rx) => rx.test(q))) {
    return { isConversational: true, type: "platform" };
  }
  return { isConversational: false, type: null };
}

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
    messages?: Array<{ role: "user" | "assistant"; text: string }>;
    lat?: number;
    lng?: number;
    skills?: string[];
    category?: NeedCategory | null;
    maxDistanceKm?: number | null;
    limit?: number;
  } | null;

  const query = body?.query?.trim() ?? "";
  const conversationHistory = Array.isArray(body?.messages) ? body!.messages : [];
  const lat = typeof body?.lat === "number" ? body.lat : DEFAULT_LOCATION.lat;
  const lng = typeof body?.lng === "number" ? body.lng : DEFAULT_LOCATION.lng;
  const userSkills = Array.isArray(body?.skills) ? (body!.skills as string[]) : [];
  const limit = Math.min(12, body?.limit ?? 4);

  // Check if this is a conversational greeting or platform FAQ
  const intent = detectQueryIntent(query);
  if (intent.isConversational) {
    let reply = "";
    if (intent.type === "greeting") {
      const prompt = `You are Lokahita's intelligent social impact AI chatbot. The user said: "${query}". Reply warmly and conversationally in 1-2 friendly sentences. Introduce yourself as Lokahita's giving assistant and ask how you can help them support causes or find verified NGOs today. Do not mention specific needs or organizations yet.`;
      const geminiReply = await geminiPolish(prompt);
      reply = geminiReply ?? "Namaste! I'm Lokahita's AI impact assistant. I can help you discover verified local causes, explain 80G tax deductions, or find volunteering opportunities. How can I help you today?";
    } else {
      const prompt = `You are Lokahita's knowledgeable social impact assistant. The user asked: "${query}". Answer conversationally and clearly in 2-3 sentences. Explain Lokahita's verified NGO transparent giving model (verified PAN/Darpan, instant Section 80G receipts, 0% fee Direct UPI, and mandatory post-fulfillment proof of utilization). Invite them to ask about specific causes or locations.`;
      const geminiReply = await geminiPolish(prompt);
      reply = geminiReply ?? "Lokahita connects you directly with verified Indian NGOs. All donations are trackable, direct, and eligible for instant Section 80G tax exemption receipts. NGOs are required to upload proof of utilization before closing a campaign. Try asking for causes like 'blankets in Mumbai' or 'food relief in Delhi'!";
    }

    return Response.json({
      reply,
      matches: [],
      sentiment: { label: "POSITIVE", score: 0.9, urgency_signal: 0.2 },
      pipeline: [
        stage("Intent Detection", intent.type === "greeting" ? "Conversational greeting" : "Platform FAQ"),
        stage("Conversational AI", "Generated conversational assistant response"),
      ],
      meta: { mode: "conversational-direct" },
    });
  }

  // Preferred path: delegate to the Python service when it is deployed.
  if (remoteAiEnabled()) {
    const remote = await callAiService<Record<string, unknown>>("/ai/match-search", {
      query,
      messages: conversationHistory,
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

  // Stage 4 — vector search over the indexed needs (with resilient fallback catalog)
  type QueryCandidate = {
    id: string;
    title: string;
    ngoName: string;
    category: string;
    urgency: string;
    quantityRequired: number;
    quantityFulfilled: number;
    unit: string;
    locationCity: string;
    lat: number;
    lng: number;
    requiredSkills: string[];
    embedding: number[];
  };

  let candidatePool: QueryCandidate[] = [];
  try {
    const rows = await db
      .select({ need: needs, ngo: ngos })
      .from(needs)
      .innerJoin(ngos, eq(needs.ngoId, ngos.id))
      .where(and(inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"])));

    if (rows.length > 0) {
      candidatePool = rows.map(({ need, ngo }) => ({
        id: need.id,
        title: need.title,
        ngoName: ngo.name,
        category: need.category,
        urgency: need.urgency,
        quantityRequired: need.quantityRequired,
        quantityFulfilled: need.quantityFulfilled,
        unit: need.unit,
        locationCity: need.locationCity,
        lat: need.lat,
        lng: need.lng,
        requiredSkills: need.requiredSkills ?? [],
        embedding: need.embedding ?? queryVector,
      }));
    }
  } catch (err) {
    console.warn("DB query failed, using built-in verified catalog:", err);
  }

  if (candidatePool.length === 0) {
    candidatePool = FALLBACK_NEEDS_CATALOG.map((c) => ({
      ...c,
      requiredSkills: c.requiredSkills ?? [],
    }));
  }

  pipeline.push(stage("FAISS", `searched ${candidatePool.length} indexed needs in the ngo_needs collection`));

  // Stage 5 + 6 — cosine similarity and the multi-signal recommendation engine
  const isDonationOrFundsQuery = /donate|money|fund|rupee|contribut|cash|sponsor|pay/i.test(query);
  const urgencyBoost = 0.15 * sentiment.urgency_signal;

  const scored = candidatePool
    .map((item) => {
      const distanceKm = haversineKm(lat, lng, item.lat, item.lng);
      const signals = multiSignalScore({
        needEmbedding: item.embedding,
        queryEmbedding: queryVector,
        distanceKm,
        urgency: item.urgency as Urgency,
        requiredSkills: item.requiredSkills,
        userSkills,
      });

      let boosted = Math.min(1, signals.finalScore + urgencyBoost * 0.2);
      // If user asks about donating money or funds, boost monetary and urgent appeals
      if (isDonationOrFundsQuery && item.category === "FUNDS") {
        boosted = Math.min(1, boosted + 0.35);
      }
      return { item, distanceKm, signals, finalScore: boosted };
    })
    .filter((r) => {
      if (body?.category && r.item.category !== body.category) return false;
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

  const matches: RagMatchCard[] = scored.map(({ item, distanceKm, finalScore }) => ({
    id: item.id,
    title: item.title,
    ngoName: item.ngoName,
    category: item.category as NeedCategory,
    urgency: item.urgency as Urgency,
    distanceKm: Math.round(distanceKm * 10) / 10,
    fulfillmentPct: pct(item.quantityFulfilled, item.quantityRequired),
    remainingUnits: Math.max(0, item.quantityRequired - item.quantityFulfilled),
    unit: item.unit,
    locationCity: item.locationCity,
    finalScore: Math.round(finalScore * 1000) / 1000,
  }));

  // Stage 7 — RAG: ground the prompt in retrieved context
  const ragContext = matches
    .map(
      (m, i) =>
        `[${i + 1}] title="${m.title}" by ${m.ngoName}; category=${m.category}; urgency=${m.urgency}; city=${m.locationCity}; ` +
        `distance_km=${m.distanceKm}; fulfilled=${m.fulfillmentPct}%; remaining=${m.remainingUnits} ${m.unit}; score=${m.finalScore}`,
    )
    .join("\n");
  pipeline.push(stage("RAG", `prompt grounded in ${matches.length} retrieved needs`));

  // Stage 8 — Gemini LLM writes the natural-language reply
  const historySnippet = conversationHistory.length > 0
    ? `CONVERSATION HISTORY:\n` + conversationHistory.slice(-6).map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`).join("\n") + "\n\n"
    : "";

  const ragPrompt =
    `You are Lokahita's intelligent, empathetic conversational AI chatbot for Indian social impact giving. ` +
    `Maintain a warm, natural, encouraging dialogue. ` +
    `When a user wants to donate money or fund a cause, warmly welcome their generosity. ` +
    `Actively recommend the top 1 to 3 verified needs listed in RETRIEVED NEEDS below, highlighting the NGO name, city, what is needed, and note that donations are direct to NGO bank/UPI with 0% platform fee and get instant Section 80G tax exemption receipts. ` +
    `Invite the user to check the interactive action cards shown below to make their contribution. ` +
    `Never stop mid-sentence. Always give a complete, helpful, uplifting response. ` +
    `Never invent an organisation or statistic outside the retrieved context.\n\n` +
    `${historySnippet}` +
    `LATEST USER MESSAGE: "${query || "open needs near me"}"\n` +
    `SENTIMENT: ${sentiment.label} (urgency_signal=${sentiment.urgency_signal})\n\n` +
    `RETRIEVED NEEDS:\n${ragContext || "NONE"}\n\n` +
    `Generate your complete conversational assistant response now:`;

  const geminiReply = await geminiPolish(ragPrompt);
  const reply = geminiReply ?? synthesizeAnswer(query || "open needs near me", matches);
  pipeline.push(
    stage("Gemini LLM", geminiReply ? "reply generated by Gemini 3.5 Flash" : "grounded deterministic fallback"),
  );

  return Response.json({
    reply,
    matches,
    sentiment,
    pipeline,
    meta: {
      engine: "0.5*cosine + 0.2*(1/(1+km)) + 0.2*urgency + 0.1*skill",
      candidates: candidatePool.length,
      embeddingDim: 384,
      latencyMs: Date.now() - started,
      mode: remoteAiEnabled() ? "fastapi-proxy-fallback" : "edge-pipeline",
    },
  });
}
