import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

// Elevation via Open-Meteo Elevation API (free, no key). Returns meters above sea level.
export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const lat = parseFloat(sp.get("lat") || "");
  const lng = parseFloat(sp.get("lng") || "");
  if (isNaN(lat) || isNaN(lng)) return Response.json({ error: "lat,lng required" }, { status: 400 });
  try {
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lng}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw new Error("elevation upstream");
    const data = await res.json();
    const elev = data?.elevation?.[0] ?? null;
    return Response.json({ lat, lng, elevation: elev, source: "Open-Meteo Elevation API (DEM-derived)", available: elev !== null });
  } catch {
    return Response.json({ lat, lng, elevation: null, source: "Open-Meteo Elevation API", available: false });
  }
}
