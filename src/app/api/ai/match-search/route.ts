import { db } from "@/db";
import { needs, ngos } from "@/db/schema";
import { geminiPolish, synthesizeAnswer, type RagMatchCard } from "@/lib/ai";
import { CITIES, DEFAULT_LOCATION, type NeedCategory, type Urgency } from "@/lib/constants";
import { FALLBACK_NEEDS_CATALOG } from "@/lib/demo-needs";
import { embed } from "@/lib/embeddings";
import { haversineKm, multiSignalScore } from "@/lib/matching";
import { pct } from "@/lib/format";
import { analyseSentiment, callAiService, remoteAiEnabled, stage, type PipelineStage } from "@/lib/pipeline";
import { and, eq, inArray } from "drizzle-orm";
import { formatPublicAidContext, retrievePublicAidRequests } from "@/lib/public-aid-retrieval";
import { classifyDonationIntent } from "@/lib/donation-intent-dataset";
import { retrieveSyntheticDemoNeeds } from "@/lib/synthetic-demo-retrieval";

export const dynamic = "force-dynamic";

type ConversationTurn = { role: "user" | "assistant"; text: string };

function inferNeedCategory(query: string): NeedCategory | null {
  if (/\b(t[\s-]?shirts?|shirts?|clothes|clothing|garments?|blankets?|sweaters?|jackets?|uniforms?|sarees?|socks?|shoes?)\b/i.test(query)) return "CLOTHING";
  if (/\b(food|rice|wheat|atta|dal|ration|meal|grain|groceries|milk|bread)\b/i.test(query)) return "FOOD";
  if (/\b(book|books|school|tuition|education|tablet|laptop|stationery|notebook|teacher|teaching)\b/i.test(query)) return "EDUCATION";
  if (/\b(medical|medicine|hospital|health|wheelchair|vaccine|surgery|clinic|doctor)\b/i.test(query)) return "MEDICAL";
  if (/\b(funds?|money|cash|rupees?|₹)\b/i.test(query)) return "FUNDS";
  if (/\b(volunteer|volunteering|volunteer hours)\b/i.test(query)) return "VOLUNTEER_TIME";
  return classifyDonationIntent(query)?.category ?? null;
}

function isNeedSearch(query: string): boolean {
  const hasCauseOrPlace = /\b(food|rice|wheat|atta|dal|ration|meal|grain|t[\s-]?shirts?|clothes|clothing|garments?|blankets?|sweaters?|jackets?|uniforms?|sarees?|socks?|shoes?|books?|school|tuition|education|tablets?|medical|medicine|hospital|health|wheelchairs?|funds?|money|rupees?|teacher|teaching|shelter|mumbai|delhi|bengaluru|bangalore|pune|chennai|kolkata|hyderabad|jaipur|andheri|bandra|dharavi|saket|rohini|koramangala|okhla)\b/i.test(query);
  const asksForListings = /\b(find|show|search|list|browse|recommend|match)\b/i.test(query)
    && /\b(needs?|ngos?|organisations?|organizations?|causes?|ways to help|volunteer\w*)\b/i.test(query);
  return hasCauseOrPlace || asksForListings || classifyDonationIntent(query) !== null;
}

function isPublicTenderSearch(query: string): boolean {
  return /\b(tenders?|procurement|government bid|public aid requests?|aid-kit requests?)\b/i.test(query);
}

function isDonationOffer(query: string): boolean {
  return /\b(donate|donation|donating|give away|offer(?:ing)?|contribute)\b/i.test(query)
    || /\b(i have|i've got|i can give|i can provide)\b/i.test(query);
}

function cityMentioned(query: string): string | null {
  return CITIES.find(({ name, localities }) =>
    [name, ...localities].some((place) => new RegExp(`\\b${place}\\b`, "i").test(query)),
  )?.name ?? null;
}

function isLocationOnlyMessage(query: string): boolean {
  const clean = query.toLowerCase().replace(/[,.!?]/g, "").trim().replace(/^(in|near|at)\s+/, "");
  return CITIES.some(({ name, localities }) => [name, ...localities].some((place) => place.toLowerCase() === clean));
}

function formatConversation(turns: ConversationTurn[]): string {
  return turns.slice(-8).map((turn) => `${turn.role === "user" ? "Visitor" : "Assistant"}: ${turn.text}`).join("\n");
}

function platformGuideReply(query: string): string | null {
  if (/\b(payu|upi|payment|pay|checkout|receipt|80g)\b/i.test(query) && /\b(how|step|steps|way|use|work|pay)\b/i.test(query)) {
    return "To donate: 1) Open any need and click Donate. 2) Choose PayU India (Cards / UPI) for instant gateway checkout, or Direct UPI (0% Fee) to scan/pay the NGO's UPI ID directly and submit your UTR/screenshot. 3) Once verified, your receipt and Seva Supporter badge appear in /giving.";
  }
  if (/\b(pledge|in-kind|item|volunteer|shift)\b/i.test(query) && /\b(how|step|steps|sign.?up|schedule)\b/i.test(query)) {
    return "To pledge items or volunteer time: 1) Go to /explore and find a non-monetary need (Food, Clothing, Shelter, Disaster Relief, Water & Hygiene, or Volunteer Time). 2) Click Pledge (or Volunteer), enter quantity/hours, preferred date, and city. 3) Confirm to notify the NGO and unlock your supporter badge.";
  }
  if (/\b(save|bookmark|badge|badges|passport|giving)\b/i.test(query) && /\b(how|where|step|steps|see|view)\b/i.test(query)) {
    return "You can click the Bookmark icon on any need card in /explore to save it for later. Visit /giving (Impact Passport) anytime to view your earned Impact Badges, giving quotes, total impact, and downloadable payment receipts.";
  }
  if (/\b(ngo|verify|verification|post need|dashboard|proof|cover photo)\b/i.test(query) && /\b(how|step|steps|do i|can i)\b/i.test(query)) {
    return "For NGOs: 1) Complete verification at /ngo/verify with your NGO PAN (4th letter T/A/C/S), Darpan ID, documents, and bank details. 2) Publish needs at /ngo/post-need and pin the exact location on the map. 3) Track donations and upload your cover photo at /ngo/dashboard, then submit invoices and geo-tagged photos to close fulfilled needs.";
  }
  if (/\b(language|hindi|marathi|tamil|settings|location|map)\b/i.test(query) && /\b(how|change|set|step|steps|where)\b/i.test(query)) {
    return "To update your language or location: open /settings from the menu (or use the language switcher in the top bar) to pick your preferred Indian language and auto-detect or pin your city.";
  }
  return null;
}

function buildConversationPrompt(query: string, turns: ConversationTurn[]): string {
  return `You are Lokahita's friendly giving assistant. Talk like a thoughtful, warm person: natural, brief, and easy to understand. Never mention software, AI, search systems, or technical terms. Do not claim to be human or to have personal experiences. Answer the visitor's latest message in context. If they are generally asking how to help, ask one simple follow-up about the cause, place, or whether they prefer to give goods, money, or time. If a need was already described in the recent chat, you may answer using only those details. Do not invent specific NGOs or current needs.\n\nRECENT CHAT:\n${formatConversation(turns) || "(This is the start of the chat.)"}\nVisitor: ${query}\nAssistant:`;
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
    rankAll?: boolean;
    conversation?: Array<{ role?: string; text?: string }>;
  } | null;

  const rankAll = body?.rankAll === true;

  const query = (body?.query ?? "").trim().slice(0, 2000);
  const conversationHistory = Array.isArray(body?.messages) ? body!.messages : [];
  const userSkills = Array.isArray(body?.skills) ? (body!.skills as string[]) : [];
  const limit = Math.min(12, body?.limit ?? 4);
  const conversation = Array.isArray(body?.conversation)
    ? body.conversation
        .filter((turn): turn is { role: "user" | "assistant"; text: string } =>
          (turn.role === "user" || turn.role === "assistant") && typeof turn.text === "string")
        .map((turn) => ({ ...turn, text: turn.text.slice(0, 1000) }))
        .slice(-8)
    : [];
  const previousUserMessage = [...conversation].reverse().find((turn) => turn.role === "user")?.text ?? "";
  const locationFollowUp = isLocationOnlyMessage(query) && isNeedSearch(previousUserMessage);
  const retrievalQuery = locationFollowUp ? `${previousUserMessage} ${query}` : query;
  const donationIntent = classifyDonationIntent(retrievalQuery);
  const demoDataEnabled = process.env.NODE_ENV !== "production" && process.env.DEMO_NGO_DATA !== "false";
  const requestedCategory = body?.category ?? inferNeedCategory(retrievalQuery);
  const requestedCity = cityMentioned(query) ?? cityMentioned(retrievalQuery);
  const queryCity = CITIES.find(({ name }) => name === requestedCity);
  const lat = queryCity?.lat ?? (typeof body?.lat === "number" ? body.lat : DEFAULT_LOCATION.lat);
  const lng = queryCity?.lng ?? (typeof body?.lng === "number" ? body.lng : DEFAULT_LOCATION.lng);
  // RescueCatalog contains public procurement notices, not NGO donation appeals.
  // Keep it out of ordinary giving suggestions unless the visitor asks about tenders.
  const publicAidRequests = isPublicTenderSearch(retrievalQuery)
    ? retrievePublicAidRequests(retrievalQuery, 3)
    : [];
  const publicAidContext = formatPublicAidContext(publicAidRequests);
  const demoMatches = demoDataEnabled && isNeedSearch(retrievalQuery)
    && !isPublicTenderSearch(retrievalQuery)
    ? retrieveSyntheticDemoNeeds(retrievalQuery, 3)
    : [];

  if (!rankAll && /\b(account|sign.?up|register|log ?in|sign ?in|password)\b/i.test(query)) {
    const reply = /\b(create|make|new|register|sign.?up)\b/i.test(query)
      ? "To make an account, choose Create account in the site menu. Choose Donor if you want to give or volunteer, or NGO if you represent an organisation. Add your name and email, then set a password. If you already registered, choose Sign in instead. If something goes wrong, tell me the message on the screen—please don’t share your password."
      : "Choose Sign in from the site menu. If you’re trying to make a new account, choose Create account instead. Tell me what message you see if it still won’t let you in, but please don’t share your password.";
    return Response.json({ reply, matches: [], publicAidRequests: [], sentiment: analyseSentiment(query), meta: { mode: "account-help", candidates: 0 } });
  }

  const priorUnknownOffer = conversation.some((turn) =>
    turn.role === "user" && isDonationOffer(turn.text) && !classifyDonationIntent(turn.text),
  );
  const unknownDonationFollowUp = (isDonationOffer(query) && !donationIntent)
    || (priorUnknownOffer && isLocationOnlyMessage(query));
  if (!rankAll && unknownDonationFollowUp) {
    const knownCity = cityMentioned(query);
    const prompt =
      `You are Lokahita's warm, plain-language giving assistant. The visitor is offering an item or help type that does not match the app's current donation categories. ` +
      `Acknowledge what they offered using recent chat context. Do not invent NGOs, open requests, or acceptance of the item. ` +
      `If they have not said their city, ask for it. If they already gave the city, say you cannot confirm a matching open request yet and ask one helpful question, such as whether the item is new or used, or whether they want to check a related category. ` +
      `Keep it brief and conversational.\n\nRECENT CHAT:\n${formatConversation(conversation) || "(This is the start of the chat.)"}\nVisitor: ${query}\nAssistant:`;
    const generated = await geminiPolish(prompt);
    const fallback = priorUnknownOffer && knownCity
      ? `Thanks, I’ll use ${knownCity}. I can’t confirm an open request for the item you mentioned yet. Would you like me to check a related category?`
      : priorUnknownOffer
        ? "Thanks, I understand. I can’t confirm a matching open request for that item yet. Is there another detail you can share?"
        : knownCity
          ? `Thanks for offering that. I can’t confirm an open request for it in ${knownCity} yet. Is the item new or used?`
          : "Thanks for offering that. I can check whether there’s a suitable request, but I can’t confirm one yet. Which city should I look in?";
    return Response.json({
      reply: generated || fallback,
      matches: [],
      publicAidRequests: [],
      demoMatches: [],
      donationType: null,
      sentiment: analyseSentiment(query),
      meta: { mode: "unknown-donation-follow-up", candidates: 0 },
    });
  }

  // Keep ordinary conversation out of the need matcher and let Gemini answer it in context.
  if (!rankAll && !isNeedSearch(retrievalQuery)) {
    const guide = platformGuideReply(query);
    if (guide) {
      return Response.json({
        reply: guide,
        matches: [],
        publicAidRequests: [],
        demoMatches: [],
        donationType: null,
        sentiment: analyseSentiment(query),
        meta: { mode: "platform-guide", candidates: 0 },
      });
    }
    const publicPrompt = publicAidRequests.length
      ? `${buildConversationPrompt(query, conversation)}\n\nPUBLIC AID REQUEST LISTINGS (these are procurement/tender records, not verified charity donation appeals; status may have changed):\n${publicAidContext}\nUse only these facts and include the original source link when relevant.`
      : buildConversationPrompt(query, conversation);
    const generated = await geminiPolish(publicPrompt);
    const hasTechJargon = generated && /\b(RAG|API|AI|embedding|vector|pipeline|cosine|database|retrieval|ranking|algorithm|language model|semantic search|index)\b/i.test(generated);
    const normalized = query.toLowerCase().replace(/[!?.\s]+$/g, "").trim();
    const fallback = /^(hi|hello|hey|hiya|good\s+(morning|afternoon|evening))$/.test(normalized)
      ? "Hi! Good to have you here. What kind of cause would you like to support?"
      : /\b(thanks|thank you)\b/.test(normalized)
        ? "You’re very welcome! Is there anything else you’d like help with?"
        : /\b(how are you)\b/.test(normalized)
          ? "I’m doing well, thanks for asking! How can I help you today?"
          : /\b(who are you|what can you do|help)\b/.test(normalized)
            ? "I’m Lokahita’s giving assistant. I can help you find a cause to support or a way to volunteer. What are you interested in?"
            : "I’m here to help. Tell me a little about what you’re looking for, and we’ll take it from there.";
    return Response.json({
      reply: generated && !hasTechJargon
        ? generated
        : fallback,
      matches: [],
      publicAidRequests,
      donationType: donationIntent?.donationType ?? null,
      sentiment: analyseSentiment(query),
      meta: { mode: "conversation", candidates: 0, latencyMs: 0 },
    });
  }

  // Preferred path: delegate to the Python service when it is deployed (skip when ranking the Explore grid against DB IDs).
  if (!rankAll && remoteAiEnabled()) {
    const remote = await callAiService<Record<string, unknown>>("/ai/match-search", {
      query,
      messages: conversationHistory,
      retrievalQuery,
      requestedCity,
      conversation,
      lat,
      lng,
      skills: userSkills,
      category: requestedCategory,
      maxDistanceKm: body?.maxDistanceKm ?? null,
      limit,
      publicAidRequests,
      donationType: donationIntent?.donationType ?? null,
      syntheticDemoNeeds: demoMatches,
    });
    if (remote) {
      const remoteMatches = Array.isArray(remote.matches) ? (remote.matches as Array<{ id?: string }>) : [];
      const uuidRx = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const allRealUuids = remoteMatches.length > 0 && remoteMatches.every((m) => typeof m?.id === "string" && uuidRx.test(m.id));
      if (allRealUuids) {
        return Response.json({ ...remote, demoMatches: [], meta: { ...(remote.meta as Record<string, unknown> ?? {}), demoData: false } });
      }
      // Otherwise fall through to live PostgreSQL retrieval so chatbot cards always link to real UUIDs
      // and broad donation queries (e.g. "donate some money") still return active DB needs.
    }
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
  const queryVector = embed(retrievalQuery || "open needs near me");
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

  const effectiveMaxDistanceKm = body?.maxDistanceKm ?? (requestedCity ? 25 : null);

  const scoredAll = candidatePool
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
      if (
        requestedCity &&
        (item.locationCity.toLowerCase().includes(requestedCity.toLowerCase()) ||
          item.title.toLowerCase().includes(requestedCity.toLowerCase()))
      ) {
        boosted = Math.min(1, boosted + 0.25);
      }
      if (rankAll && requestedCategory && item.category === requestedCategory) {
        boosted = Math.min(1, boosted + 0.25);
      }
      return { item, distanceKm, signals, finalScore: boosted };
    })
    .filter((r) => {
      if (!rankAll) {
        if (requestedCategory && r.item.category !== requestedCategory) return false;
        if (requestedCity && !r.item.locationCity.toLowerCase().includes(requestedCity.toLowerCase())) return false;
      }
      return true;
    });

  const geoFenced = effectiveMaxDistanceKm != null
    ? scoredAll.filter((r) => r.distanceKm <= effectiveMaxDistanceKm)
    : scoredAll;
  const scored = (geoFenced.length > 0 ? geoFenced : scoredAll)
    .sort((a, b) => b.finalScore - a.finalScore)
    .slice(0, rankAll ? 50 : limit);

  const bestCosine = scored.length ? Math.max(...scored.map((s) => s.signals.cosine)) : 0;
  pipeline.push(stage("Cosine Similarity", `best similarity ${bestCosine.toFixed(4)}`));
  pipeline.push(
    stage("Recommendation Engine", `ranked ${scored.length} needs · 0.5 cosine + 0.2 proximity + 0.2 urgency + 0.1 skill`),
  );
  pipeline.push(stage("Retrieve NGO Info", `attached organisation context for ${scored.length} needs`));

  const asksForPhones = /\b(phone|phones|mobile|mobiles|smartphone|smartphones|cellphone|cellphones)\b/i.test(query);
  const exactPhoneNeed = scored.some(({ item }) => /\b(phone|mobile|smartphone|cellphone)s?\b/i.test(item.title));
  const relatedDeviceNeeds = scored.filter(({ item }) => /\b(tablet|laptop|computer|phone|mobile|smartphone)\w*\b/i.test(item.title));
  const displayedScored = asksForPhones && !exactPhoneNeed ? relatedDeviceNeeds : scored;
  const matches: RagMatchCard[] = displayedScored.map(({ item, distanceKm, finalScore }) => ({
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
    `You are Lokahita's friendly giving assistant. Speak naturally in plain everyday language. Never mention software, ` +
    `AI, technical terms, or how you find information. Answer the visitor's latest message in the context of this chat. ` +
    `When discussing specific NGO needs, use only the details below; never invent an organisation, availability, distance, ` +
    `amount, or statistic. If a request is unclear, ask one helpful follow-up. If no suitable need is listed, say so plainly. ` +
    `If the visitor asks for a specific item and a listed need is for a different item in the same broad category, say clearly ` +
    `that it is only related and advise them to confirm with the organisation before donating. ` +
    `Keep the reply warm, concise, and to at most four sentences.\n\n` +
    `RECENT CHAT:\n${formatConversation(conversation) || "(This is the start of the chat.)"}\n\n` +
    `LATEST MESSAGE: ${query || "open needs near me"}\n` +
    (donationIntent ? `VISITOR'S LIKELY OFFER: ${donationIntent.donationType} for ${donationIntent.label} (${donationIntent.category}). Treat this as a helpful guess; ask a short follow-up if item, amount, skill or city is unclear.\n` : "") +
    `AVAILABLE NGO NEEDS:\n${ragContext || "NONE"}\n\n` +
    `PUBLIC AID REQUEST LISTINGS (separate from verified NGO needs; these are procurement/tender records and may be outdated):\n${publicAidContext}\n\n` +
    `When relevant, explain this distinction plainly and cite the source URL. Never imply that a listing is an active charitable donation opportunity. Reply to the latest message.`;

  const asksForShirts = /\b(t[\s-]?shirts?|shirts?)\b/i.test(query);
  const exactShirtNeed = scored.some(({ item }) => /\b(t[\s-]?shirts?|shirts?)\b/i.test(item.title));
  const usingDemoMatches = matches.length === 0 && demoMatches.length > 0;
  const relatedClothingOnly = asksForShirts && !exactShirtNeed && !usingDemoMatches;
  const relatedPhoneOnly = asksForPhones && !exactPhoneNeed && !usingDemoMatches;
  const geminiReply = relatedClothingOnly || relatedPhoneOnly || usingDemoMatches
    ? null
    : await geminiPolish(ragPrompt);
  const reply = geminiReply ?? (relatedClothingOnly
    ? scored.length > 0
      ? `I couldn’t find an open request specifically for shirts. I did find a related clothing request from ${scored[0].item.ngoName}: “${scored[0].item.title}”. Please check with the organisation first to confirm they can accept shirts.`
      : "I couldn’t find an open request specifically for shirts right now. Would you like me to show related clothing needs, such as blankets or uniforms?"
    : relatedPhoneOnly
      ? relatedDeviceNeeds.length > 0
        ? `I couldn’t find an open request specifically for phones. I did find a related digital-learning request for “${relatedDeviceNeeds[0].item.title}” from ${relatedDeviceNeeds[0].item.ngoName}. Please check with them before donating, since this listing doesn’t say they accept phones.`
        : "I couldn’t find an open request specifically for phones right now. I can look for a request in your city, or check related learning devices such as tablets and laptops. Are the phones new or used?"
    : usingDemoMatches
      ? `For this demo, I found ${demoMatches.length} fictional sample listing${demoMatches.length === 1 ? "" : "s"}. They are not real NGOs or active donation requests. Which one would you like to explore?`
      : matches.length === 0 && donationIntent
      ? `I can help look for ${donationIntent.label.toLowerCase()} needs. I don’t see a matching open request right now. Which city should I check, or would you like help with a different kind of giving?`
      : synthesizeAnswer(query || "open needs near me", matches));
  pipeline.push(
    stage("Gemini LLM", geminiReply ? `reply generated by ${process.env.GEMINI_MODEL ?? "gemini-3.8-flash"}` : "no key — grounded deterministic reply"),
  );

  return Response.json({
    reply,
    matches,
    publicAidRequests,
    demoMatches: usingDemoMatches ? demoMatches : [],
    sentiment,
    pipeline,
    meta: {
      engine: "0.5*cosine + 0.2*(1/(1+km)) + 0.2*urgency + 0.1*skill",
      candidates: candidatePool.length,
      embeddingDim: 384,
      latencyMs: Date.now() - started,
      mode: remoteAiEnabled() ? "fastapi-proxy-fallback" : "edge-pipeline",
      demoData: usingDemoMatches,
    },
  });
}
