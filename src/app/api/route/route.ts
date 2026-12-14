import { NextRequest } from "next/server";

export const dynamic = "force-dynamic";

// Driving route via OSRM public demo server (free). Returns GeoJSON LineString + summary.
export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const from = sp.get("from");
  const to = sp.get("to");
  if (!from || !to) return Response.json({ error: "from & to required as lng,lat" }, { status: 400 });
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from};${to}?overview=full&geometries=geojson&steps=false`;
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error("osrm");
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route) return Response.json({ error: "no route found", available: false });
    return Response.json({
      available: true,
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      geometry: route.geometry,
      source: "OSRM (OpenStreetMap routing data)",
    });
  } catch {
    return Response.json({ error: "routing unavailable", available: false }, { status: 502 });
  }
}
