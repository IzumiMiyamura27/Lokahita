import { CITIES } from "@/lib/constants";

export const dynamic = "force-dynamic";

interface ReverseResult {
  label: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
}

const CACHE = new Map<string, { expires: number; data: ReverseResult }>();
const TTL_MS = 10 * 60 * 1000;

function nearestCityName(lat: number, lng: number): string {
  let best = CITIES[0].name;
  let bestDist = Infinity;
  for (const c of CITIES) {
    const d = (c.lat - lat) ** 2 + (c.lng - lng) ** 2;
    if (d < bestDist) {
      bestDist = d;
      best = c.name;
    }
  }
  return best;
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
    return Response.json({ error: "Valid lat and lng query parameters are required" }, { status: 422 });
  }

  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`;
  const cached = CACHE.get(key);
  if (cached && cached.expires > Date.now()) {
    return Response.json(cached.data);
  }

  const fallbackCity = nearestCityName(lat, lng);
  let result: ReverseResult = {
    label: fallbackCity,
    address: "",
    city: fallbackCity,
    lat: Number(lat.toFixed(5)),
    lng: Number(lng.toFixed(5)),
  };
  let resolved = false;
  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();

  if (geoapifyKey) {
    try {
      const geoUrl = `https://api.geoapify.com/v1/geocode/reverse?lat=${lat}&lon=${lng}&format=json&apiKey=${encodeURIComponent(geoapifyKey)}`;
      const res = await fetch(geoUrl, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const json = (await res.json()) as {
          results?: Array<{
            address_line1?: string;
            suburb?: string;
            district?: string;
            city?: string;
            county?: string;
            state?: string;
          }>;
        };
        const r = json.results?.[0];
        if (r) {
          const city = r.city || r.county || r.state || fallbackCity;
          const localityParts = [r.address_line1, r.suburb || r.district].filter(
            (v): v is string => Boolean(v && v.toLowerCase() !== city.toLowerCase()),
          );
          const address = [...new Set(localityParts)].slice(0, 2).join(", ");
          result = {
            label: address ? `${address}, ${city}` : city,
            address,
            city,
            lat: Number(lat.toFixed(5)),
            lng: Number(lng.toFixed(5)),
          };
          resolved = true;
        }
      }
    } catch {
      // Fall back to Nominatim below
    }
  }

  if (!resolved) {
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`;
    const res = await fetch(nomUrl, {
      headers: {
        "User-Agent": "Lokahita/1.0 (https://lokahita.in)",
        "Accept-Language": "en",
      },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const json = (await res.json()) as {
        address?: {
          road?: string;
          neighbourhood?: string;
          suburb?: string;
          city_district?: string;
          city?: string;
          town?: string;
          village?: string;
          state_district?: string;
          state?: string;
        };
      };
      const a = json.address;
      if (a) {
        const city = a.city || a.town || a.village || a.state_district || a.state || fallbackCity;
        const localityParts = [a.neighbourhood || a.road, a.suburb || a.city_district].filter(
          (v): v is string => Boolean(v && v.toLowerCase() !== city.toLowerCase()),
        );
        const address = [...new Set(localityParts)].slice(0, 2).join(", ");
        result = {
          label: address ? `${address}, ${city}` : city,
          address,
          city,
          lat: Number(lat.toFixed(5)),
          lng: Number(lng.toFixed(5)),
        };
      }
    }
  } catch {
    // Keep fallbackCity result
  }
  }

  CACHE.set(key, { expires: Date.now() + TTL_MS, data: result });
  return Response.json(result);
}
