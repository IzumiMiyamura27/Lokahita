export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ z: string; x: string; y: string }> },
) {
  const { z, x, y } = await ctx.params;
  if (!/^\d+$/.test(z) || !/^\d+$/.test(x) || !/^\d+$/.test(y)) {
    return new Response("Invalid tile coordinates", { status: 400 });
  }

  const url = new URL(req.url);
  const theme = url.searchParams.get("theme") === "dark" ? "dark" : "light";
  const geoapifyKey = process.env.GEOAPIFY_API_KEY?.trim();

  const style = theme === "dark" ? "dark-matter" : "osm-bright";
  const tileUrl = geoapifyKey
    ? `https://maps.geoapify.com/v1/tile/${style}/${z}/${x}/${y}.png?apiKey=${encodeURIComponent(geoapifyKey)}`
    : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

  try {
    const upstream = await fetch(tileUrl, {
      headers: { "User-Agent": "Lokahita/1.0 (https://lokahita.in)" },
      signal: AbortSignal.timeout(6000),
    });
    if (upstream.ok) {
      const buf = await upstream.arrayBuffer();
      return new Response(buf, {
        status: 200,
        headers: {
          "Content-Type": upstream.headers.get("Content-Type") || "image/png",
          "Cache-Control": "public, max-age=86400",
        },
      });
    }
  } catch {
    // Fall through to OpenStreetMap fallback if Geoapify fails
  }

  if (geoapifyKey) {
    try {
      const osm = await fetch(`https://tile.openstreetmap.org/${z}/${x}/${y}.png`, {
        headers: { "User-Agent": "Lokahita/1.0 (https://lokahita.in)" },
        signal: AbortSignal.timeout(6000),
      });
      if (osm.ok) {
        const buf = await osm.arrayBuffer();
        return new Response(buf, {
          status: 200,
          headers: {
            "Content-Type": osm.headers.get("Content-Type") || "image/png",
            "Cache-Control": "public, max-age=86400",
          },
        });
      }
    } catch {
      // Ignore
    }
  }

  return new Response("Tile unavailable", { status: 502 });
}
