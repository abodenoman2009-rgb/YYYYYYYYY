import { NextRequest } from "next/server";
import { db, isMockDb, memStore } from "@/db";
import { geoCache } from "@/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

// In-memory rate limiter (per server instance)
const hits: number[] = [];
function rateLimited(): boolean {
  const now = Date.now();
  while (hits.length && now - hits[0] > 60000) hits.shift();
  if (hits.length >= 30) return true;
  hits.push(now);
  return false;
}

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

function buildQuery(bbox: [number, number, number, number], kind: string): string {
  const [w, s, e, n] = bbox;
  const b = `${s},${w},${n},${e}`;
  if (kind === "buildings") return `[out:json][timeout:25];(way["building"](${b});relation["building"](${b}););out body geom 2000;`;
  if (kind === "roads") return `[out:json][timeout:25];(way["highway"](${b}););out body geom 2000;`;
  if (kind === "places") return `[out:json][timeout:25];(node["place"](${b});node["amenity"](${b});node["tourism"](${b});node["natural"](${b}););out body 2000;`;
  if (kind === "water") return `[out:json][timeout:25];(way["waterway"](${b});way["natural"="water"](${b}););out body geom 1000;`;
  if (kind === "boundary") return `[out:json][timeout:25];(relation["admin_level"="4"]["name"~"Ibb|إب"](${b});relation["boundary"="administrative"](${b}););out body geom 50;`;
  return `[out:json][timeout:25];(way["building"](${b}););out body geom 2000;`;
}

function osmToGeoJSON(osm: { elements?: unknown[] }): GeoJSON.FeatureCollection {
  const elements = (osm.elements || []) as Array<{
    type: string; id: number; lat?: number; lon?: number;
    geometry?: Array<{ lat: number; lon: number }>;
    tags?: Record<string, string>;
  }>;
  const features: GeoJSON.Feature[] = [];
  for (const el of elements) {
    const tags = el.tags || {};
    if (el.type === "node" && el.lat !== undefined && el.lon !== undefined) {
      features.push({ type: "Feature", geometry: { type: "Point", coordinates: [el.lon, el.lat] }, properties: { ...tags, _osmId: el.id, _osmType: "node", _source: "OpenStreetMap via Overpass API" } });
    } else if (el.geometry && el.geometry.length >= 2) {
      const coords = el.geometry.map((p) => [p.lon, p.lat] as [number, number]);
      const closed = coords[0][0] === coords[coords.length - 1][0] && coords[0][1] === coords[coords.length - 1][1];
      const geom: GeoJSON.Geometry = closed && coords.length >= 4
        ? { type: "Polygon", coordinates: [coords] }
        : { type: "LineString", coordinates: coords };
      features.push({ type: "Feature", geometry: geom, properties: { ...tags, _osmId: el.id, _osmType: el.type, _source: "OpenStreetMap via Overpass API" } });
    }
  }
  return { type: "FeatureCollection", features };
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const bboxParam = searchParams.get("bbox");
  const kind = searchParams.get("kind") || "buildings";
  if (!bboxParam) return Response.json({ error: "bbox required (west,south,east,north)" }, { status: 400 });
  const parts = bboxParam.split(",").map(Number);
  if (parts.length !== 4 || parts.some(isNaN)) return Response.json({ error: "invalid bbox" }, { status: 400 });
  const bbox = parts as [number, number, number, number];

  // Ibb governorate guard: reject requests far outside Ibb bounds
  const [w, s, e, n] = bbox;
  if (w < 43.0 || e > 45.3 || s < 12.8 || n > 15.1) {
    return Response.json({ error: "bbox outside Ibb Governorate region", featureCollection: { type: "FeatureCollection", features: [] } }, { status: 422 });
  }

  const cacheKey = `overpass:${kind}:${bbox.map((v) => v.toFixed(4)).join(",")}`;
  if (isMockDb) {
    const entry = memStore.geoCache.get(cacheKey);
    if (entry?.expiresAt && new Date(entry.expiresAt as string) > new Date()) {
      return Response.json({ cached: true, featureCollection: entry.data });
    }
  } else {
    try {
      const cached = await db.select().from(geoCache).where(eq(geoCache.cacheKey, cacheKey)).limit(1);
      if (cached[0]?.expiresAt && new Date(cached[0].expiresAt) > new Date()) {
        return Response.json({ cached: true, featureCollection: cached[0].data });
      }
    } catch { /* cache optional */ }
  }

  if (rateLimited()) return Response.json({ error: "rate limited, retry shortly" }, { status: 429 });

  const query = buildQuery(bbox, kind);
  let lastError: unknown = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "IBB-3D-EARTH/1.0" },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(30000),
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      const json = await res.json();
      const fc = osmToGeoJSON(json);
      const expires = new Date(Date.now() + 6 * 60 * 60 * 1000);
      if (isMockDb) {
        memStore.geoCache.set(cacheKey, { cacheKey, kind: `overpass_${kind}`, data: fc, expiresAt: expires.toISOString() });
      } else {
        try {
          await db.insert(geoCache).values({ cacheKey, kind: `overpass_${kind}`, data: fc, expiresAt: expires })
            .onConflictDoUpdate({ target: geoCache.cacheKey, set: { data: fc, expiresAt: expires } });
        } catch { /* ignore */ }
      }
      return Response.json({ cached: false, count: fc.features.length, featureCollection: fc });
    } catch (e) { lastError = e; }
  }
  return Response.json({ error: "Overpass unavailable", detail: String(lastError), featureCollection: { type: "FeatureCollection", features: [] } }, { status: 502 });
}
