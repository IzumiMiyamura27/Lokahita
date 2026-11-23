import { extractNeedFromText } from "@/lib/ai";
import { EMBEDDING_DIM, embed, needEmbeddingText } from "@/lib/embeddings";

export const dynamic = "force-dynamic";

/**
 * WORKFLOW STEP 2B — POST /ai/extract
 * Plain-text NGO post → structured JSON + dense embedding (upserted into the
 * `ngo_needs` vector collection on publish).
 */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { rawText?: string } | null;
  const rawText = body?.rawText?.trim() ?? "";
  if (rawText.length < 12) {
    return Response.json({ error: "rawText must be at least 12 characters" }, { status: 422 });
  }

  const extraction = extractNeedFromText(rawText);
  const vector = embed(
    needEmbeddingText({
      title: extraction.suggested_title,
      rawText,
      category: extraction.category,
      locationCity: extraction.location,
      unit: extraction.unit,
      requiredSkills: extraction.required_skills,
    }),
  );

  return Response.json({
    extraction: {
      category: extraction.category,
      urgency: extraction.urgency,
      quantity: extraction.quantity,
      location: extraction.location,
      deadline_days: extraction.deadline_days,
      required_skills: extraction.required_skills,
    },
    title: extraction.suggested_title,
    unit: extraction.unit,
    locality: extraction.locality,
    lat: extraction.lat,
    lng: extraction.lng,
    confidence: extraction.confidence,
    vector: {
      dim: EMBEDDING_DIM,
      collection: "ngo_needs",
      preview: vector.slice(0, 24),
    },
  });
}
