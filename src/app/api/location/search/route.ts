import { CITIES } from "@/lib/constants";

export const dynamic = "force-dynamic";

export interface LocationSuggestion {
  label: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
}

const CACHE = new Map<string, { expires: number; data: LocationSuggestion[] }>();
const TTL_MS = 5 * 60 * 1000;

function fallbackCities(q: string): LocationSuggestion[] {
  const lower = q.toLowerCase();
  const hits: LocationSuggestion[] = [];
  for (const c of CITIES) {
    if (c.name.toLowerCase().includes(lower)) {
      hits.push({ label: c.name, address: "", city: c.name, lat: c.lat, lng: c.lng });
    }
    for (const loc of c.localities) {
      if (loc.toLowerCase().includes(lower) || c.name.toLowerCase().includes(lower)) {
        hits.push({ label: `${loc}, ${c.name}`, address: loc, city: c.name, lat: c.lat, lng: c.lng });
      }
    }
  }
  return hits.slice(0, 6);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (q.length < 2) {
    return Response.json({ results: [] });
  }

  const key = q.toLowerCase();
  const cached = CACHE.get(key);
  if (cached && cached.expires > Date.now()) {
    return Response.json({ results: cached.data });
  }

  const results: LocationSuggestion[] = [];
  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();

  if (geoapifyKey) {
    try {
      const geoUrl = `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(q)}&filter=countrycode:in&limit=6&format=json&apiKey=${encodeURIComponent(geoapifyKey)}`;
      const res = await fetch(geoUrl, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{
            formatted?: string;
            address_line1?: string;
            suburb?: string;
            district?: string;
            city?: string;
            county?: string;
            state?: string;
            lat?: number;
            lon?: number;
          }>;
        };
        const seen = new Set<string>();
        for (const r of json.results ?? []) {
          if (typeof r.lat !== "number" || typeof r.lon !== "number") continue;
          const city = r.city || r.county || r.state || "Mumbai";
          const addrParts = [r.address_line1, r.suburb || r.district].filter(
            (v): v is string => Boolean(v && v.toLowerCase() !== city.toLowerCase()),
          );
          const uniqueAddr = [...new Set(addrParts)].slice(0, 2).join(", ");
          const label = uniqueAddr ? `${uniqueAddr}, ${city}` : r.formatted || city;
          if (seen.has(label.toLowerCase())) continue;
          seen.add(label.toLowerCase());
          results.push({
            label,
            address: uniqueAddr,
            city,
            lat: Number(r.lat.toFixed(5)),
            lng: Number(r.lon.toFixed(5)),
          });
        }
      }
    } catch {
      // Fall back to Photon below
    }
  }

  if (results.length === 0) {
  try {
    // Fallback: Photon (OpenStreetMap-based fast autocomplete), biased to India center
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en&lat=20.5937&lon=78.9629`;
    const res = await fetch(photonUrl, {
      headers: { "User-Agent": "Lokahita/1.0 (https://lokahita.in)" },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        features?: Array<{
          geometry?: { coordinates?: [number, number] };
          properties?: {
            name?: string;
            street?: string;
            district?: string;
            locality?: string;
            suburb?: string;
            city?: string;
            county?: string;
            state?: string;
            countrycode?: string;
          };
        }>;
      };

      const seen = new Set<string>();
      for (const f of json.features ?? []) {
        const coords = f.geometry?.coordinates;
        const p = f.properties;
        if (!coords || !p) continue;
        if (p.countrycode && p.countrycode.toUpperCase() !== "IN") continue;

        const [lng, lat] = coords;
        const city = p.city || p.county || p.state || "Mumbai";
        const addrParts = [p.name, p.street, p.locality || p.suburb || p.district].filter(
          (v): v is string => Boolean(v && v.toLowerCase() !== city.toLowerCase()),
        );
        const uniqueAddr = [...new Set(addrParts)].slice(0, 2).join(", ");
        const label = uniqueAddr ? `${uniqueAddr}, ${city}` : city;
        if (seen.has(label.toLowerCase())) continue;
        seen.add(label.toLowerCase());

        results.push({
          label,
          address: uniqueAddr,
          city,
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
        });
        if (results.length >= 6) break;
      }
    }
  } catch {
    // Fall back to local city/locality catalog below
  }
  }

  const finalResults = results.length > 0 ? results : fallbackCities(q);
  CACHE.set(key, { expires: Date.now() + TTL_MS, data: finalResults });
  return Response.json({ results: finalResults });
}
