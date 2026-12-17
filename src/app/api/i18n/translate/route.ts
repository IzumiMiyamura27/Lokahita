export const dynamic = "force-dynamic";

const CACHE = new Map<string, string>();
const MAX_CACHE_ENTRIES = 10_000;

async function translateSingle(text: string, target: string): Promise<string> {
  const key = `${target}::${text}`;
  const hit = CACHE.get(key);
  if (hit) return hit;

  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${encodeURIComponent(target)}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return text;
    const data = (await res.json()) as Array<Array<[string]>>;
    const translated = (data?.[0] ?? []).map((seg) => seg?.[0] ?? "").join("").trim();
    if (!translated || translated === text) return text;
    if (CACHE.size > MAX_CACHE_ENTRIES) CACHE.clear();
    CACHE.set(key, translated);
    return translated;
  } catch {
    return text;
  }
}

async function translateBatch(texts: string[], target: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  const missing: string[] = [];

  for (const t of texts) {
    const hit = CACHE.get(`${target}::${t}`);
    if (hit) {
      out[t] = hit;
    } else {
      missing.push(t);
    }
  }

  if (missing.length === 0) return out;

  // Send chunks of up to 30 strings via multi-q POST (exact 1-to-1 array, no delimiter mangling)
  const chunks: string[][] = [];
  for (let i = 0; i < missing.length; i += 30) {
    chunks.push(missing.slice(i, i + 30));
  }

  for (const chunk of chunks) {
    try {
      const form = new URLSearchParams();
      for (const item of chunk) {
        form.append("q", item);
      }
      const url = `https://translate.googleapis.com/translate_a/t?client=gtx&sl=en&tl=${encodeURIComponent(target)}`;
      const res = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          "User-Agent": "Mozilla/5.0",
        },
        body: form.toString(),
        signal: AbortSignal.timeout(7000),
      });

      if (res.ok) {
        const data = (await res.json()) as unknown;
        const arr = Array.isArray(data)
          ? data.map((v) => (typeof v === "string" ? v : Array.isArray(v) ? String(v[0] ?? "") : ""))
          : [];
        if (arr.length === chunk.length) {
          for (let i = 0; i < chunk.length; i++) {
            const val = arr[i]?.trim() || chunk[i];
            if (val !== chunk[i]) {
              if (CACHE.size > MAX_CACHE_ENTRIES) CACHE.clear();
              CACHE.set(`${target}::${chunk[i]}`, val);
              out[chunk[i]] = val;
            }
          }
          continue;
        }
      }
    } catch {
      // Fall back to individual single calls for this chunk
    }

    for (const item of chunk) {
      const val = await translateSingle(item, target);
      if (val !== item) {
        out[item] = val;
      }
    }
  }

  return out;
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as {
    target?: string;
    texts?: string[];
  } | null;

  const target = (body?.target ?? "").trim();
  if (!target || !/^[a-zA-Z]{2,3}(-[a-zA-Z]{2,4})?$/.test(target)) {
    return Response.json({ error: "Invalid target language code" }, { status: 422 });
  }

  if (target.toLowerCase() === "en") {
    return Response.json({ target: "en", translations: {} });
  }

  const rawTexts = Array.isArray(body?.texts) ? body.texts : [];
  const unique = [
    ...new Set(
      rawTexts
        .map((t) => (typeof t === "string" ? t.trim() : ""))
        .filter((t) => t.length >= 2 && t.length <= 1000),
    ),
  ].slice(0, 120);

  if (unique.length === 0) {
    return Response.json({ target, translations: {} });
  }

  const translations = await translateBatch(unique, target);
  return Response.json({ target, translations });
}
