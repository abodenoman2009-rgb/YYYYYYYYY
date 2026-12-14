export function haversineMeters(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function pathLength(coords: [number, number][]): number {
  let total = 0;
  for (let i = 1; i < coords.length; i++) total += haversineMeters(coords[i - 1], coords[i]);
  return total;
}

export function polygonAreaSqMeters(coords: [number, number][]): number {
  if (coords.length < 3) return 0;
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  let area = 0;
  for (let i = 0; i < coords.length; i++) {
    const [lng1, lat1] = coords[i];
    const [lng2, lat2] = coords[(i + 1) % coords.length];
    area += toRad(lng2 - lng1) * (2 + Math.sin(toRad(lat1)) + Math.sin(toRad(lat2)));
  }
  return Math.abs((area * R * R) / 2);
}

export function formatDistance(m: number): string {
  if (m < 1000) return `${m.toFixed(0)} م`;
  return `${(m / 1000).toFixed(2)} كم`;
}

export function formatArea(sqm: number): string {
  if (sqm < 10000) return `${sqm.toFixed(0)} م²`;
  if (sqm < 1000000) return `${(sqm / 10000).toFixed(1)} هكتار`;
  return `${(sqm / 1000000).toFixed(2)} كم²`;
}

export function clampBbox(bbox: [number, number, number, number], maxSpan = 0.6): [number, number, number, number] {
  const [w, s, e, n] = bbox;
  const cx = (w + e) / 2;
  const cy = (s + n) / 2;
  let dw = e - w;
  let dh = n - s;
  if (dw > maxSpan) { dw = maxSpan; }
  if (dh > maxSpan) { dh = maxSpan; }
  return [cx - dw / 2, cy - dh / 2, cx + dw / 2, cy + dh / 2];
}

export function buildingHeight(tags: Record<string, string> | undefined): { height: number; verified: boolean } {
  if (!tags) return { height: 8, verified: false };
  const h = parseFloat(tags["height"] || "");
  if (!isNaN(h) && h > 0 && h < 300) return { height: h, verified: true };
  const levels = parseFloat(tags["building:levels"] || tags["levels"] || "");
  if (!isNaN(levels) && levels > 0 && levels < 100) return { height: levels * 3, verified: false };
  return { height: 8, verified: false };
}
