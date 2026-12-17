import { db } from "@/db";
import { needs, ngos } from "@/db/schema";
import { DEFAULT_LOCATION } from "@/lib/constants";
import { pct } from "@/lib/format";
import { haversineKm } from "@/lib/matching";
import { and, eq, inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Compass bearing from the viewer to a target, in degrees clockwise from north. */
function bearingDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

function compassLabel(bearing: number): string {
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  return points[Math.round(bearing / 45) % 8];
}

/**
 * GET /api/radar?lat=&lng=&radiusKm=
 * Organisations within the donor's radius, with live open-need context.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lat = Number(url.searchParams.get("lat"));
  const lng = Number(url.searchParams.get("lng"));
  const originLat = Number.isFinite(lat) ? lat : DEFAULT_LOCATION.lat;
  const originLng = Number.isFinite(lng) ? lng : DEFAULT_LOCATION.lng;
  const radiusKm = Math.min(200, Math.max(1, Number(url.searchParams.get("radiusKm")) || 20));

  const rows = await db
    .select({ ngo: ngos, need: needs })
    .from(ngos)
    .leftJoin(
      needs,
      and(eq(needs.ngoId, ngos.id), inArray(needs.status, ["OPEN", "PARTIALLY_FULFILLED"])),
    );

  interface Agg {
    id: string;
    name: string;
    city: string;
    isVerified: boolean;
    mission: string | null;
    lat: number;
    lng: number;
    openNeeds: number;
    urgentNeeds: number;
    categories: Set<string>;
    topNeed: { id: string; title: string; fulfillmentPct: number; urgency: string } | null;
  }

  const byNgo = new Map<string, Agg>();
  for (const { ngo, need } of rows) {
    let entry = byNgo.get(ngo.id);
    if (!entry) {
      entry = {
        id: ngo.id,
        name: ngo.name,
        city: ngo.city,
        isVerified: ngo.isVerified,
        mission: ngo.mission,
        lat: ngo.lat,
        lng: ngo.lng,
        openNeeds: 0,
        urgentNeeds: 0,
        categories: new Set<string>(),
        topNeed: null,
      };
      byNgo.set(ngo.id, entry);
    }
    if (need) {
      entry.openNeeds += 1;
      if (need.urgency === "HIGH") entry.urgentNeeds += 1;
      entry.categories.add(need.category);
      const candidate = {
        id: need.id,
        title: need.title,
        fulfillmentPct: pct(need.quantityFulfilled, need.quantityRequired),
        urgency: need.urgency,
      };
      // Prefer the most urgent, then the least funded
      if (
        !entry.topNeed ||
        (need.urgency === "HIGH" && entry.topNeed.urgency !== "HIGH") ||
        (need.urgency === entry.topNeed.urgency && candidate.fulfillmentPct < entry.topNeed.fulfillmentPct)
      ) {
        entry.topNeed = candidate;
      }
    }
  }

  const organisations = Array.from(byNgo.values())
    .map((entry) => {
      const distanceKm = haversineKm(originLat, originLng, entry.lat, entry.lng);
      const bearing = bearingDegrees(originLat, originLng, entry.lat, entry.lng);
      return {
        id: entry.id,
        name: entry.name,
        city: entry.city,
        lat: entry.lat,
        lng: entry.lng,
        isVerified: entry.isVerified,
        mission: entry.mission,
        distanceKm: Math.round(distanceKm * 100) / 100,
        bearing: Math.round(bearing * 10) / 10,
        compass: compassLabel(bearing),
        openNeeds: entry.openNeeds,
        urgentNeeds: entry.urgentNeeds,
        categories: Array.from(entry.categories),
        topNeed: entry.topNeed,
      };
    })
    .filter((o) => o.distanceKm <= radiusKm)
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return Response.json({
    origin: { lat: originLat, lng: originLng, radiusKm },
    counts: {
      organisations: organisations.length,
      openNeeds: organisations.reduce((sum, o) => sum + o.openNeeds, 0),
      urgentNeeds: organisations.reduce((sum, o) => sum + o.urgentNeeds, 0),
      nearestKm: organisations[0]?.distanceKm ?? null,
    },
    organisations,
  });
}
