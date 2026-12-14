import { NextRequest } from "next/server";
import { DISTRICTS, LANDMARKS } from "@/lib/districts";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const q = (req.url ? new URL(req.url).searchParams.get("q") : null) || "";
  const query = q.trim();
  if (!query) return Response.json({ results: [] });

  const local = [...DISTRICTS, ...LANDMARKS]
    .filter((d) => d.nameAr.includes(query) || d.nameEn.toLowerCase().includes(query.toLowerCase()))
    .map((d) => ({ name: d.nameAr, nameEn: d.nameEn, lat: d.lat, lng: d.lng, zoom: d.zoom, type: d.type, source: "local-verified" as const }));

  // Nominatim search bounded to Ibb Governorate viewbox
  let nominatim: Array<{ name: string; nameEn: string; lat: number; lng: number; zoom: number; type: string; source: string }> = [];
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=12&accept-language=ar&viewbox=43.55,14.55,44.75,13.35&bounded=1&q=${encodeURIComponent(query + ", Ibb, Yemen")}`;
    const res = await fetch(url, { headers: { "User-Agent": "IBB-3D-EARTH/1.0" }, signal: AbortSignal.timeout(10000) });
    if (res.ok) {
      const data = await res.json();
      nominatim = (data as Array<{ display_name: string; lat: string; lon: string; type: string; class: string }>).map((r) => ({
        name: r.display_name.split(",")[0],
        nameEn: r.display_name.split(",")[0],
        lat: parseFloat(r.lat),
        lng: parseFloat(r.lon),
        zoom: 15,
        type: r.class || r.type || "place",
        source: "OpenStreetMap Nominatim",
      }));
    }
  } catch { /* offline fallback to local only */ }

  const seen = new Set<string>();
  const merged = [...local, ...nominatim].filter((r) => {
    const k = `${r.lat.toFixed(4)},${r.lng.toFixed(4)}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return Response.json({ results: merged.slice(0, 15) });
}
