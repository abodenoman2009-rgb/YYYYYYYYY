import { NextRequest } from "next/server";
import { db, isMockDb, memStore } from "@/db";
import { preferences } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  if (isMockDb) {
    const map: Record<string, unknown> = {};
    for (const [k, v] of memStore.preferences.entries()) map[k] = v.value;
    return Response.json({ preferences: map });
  }
  try {
    const rows = await db.select().from(preferences);
    const map: Record<string, unknown> = {};
    for (const r of rows) map[r.key] = r.value;
    return Response.json({ preferences: map });
  } catch {
    const map: Record<string, unknown> = {};
    for (const [k, v] of memStore.preferences.entries()) map[k] = v.value;
    return Response.json({ preferences: map });
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const entries = Object.entries(body || {});
  if (isMockDb) {
    for (const [key, value] of entries) {
      memStore.preferences.set(key, { key, value, updatedAt: new Date().toISOString() });
    }
    return Response.json({ ok: true });
  }
  try {
    for (const [key, value] of entries) {
      await db.insert(preferences).values({ key, value })
        .onConflictDoUpdate({ target: preferences.key, set: { value, updatedAt: new Date() } });
    }
  } catch {
    for (const [key, value] of entries) {
      memStore.preferences.set(key, { key, value, updatedAt: new Date().toISOString() });
    }
  }
  return Response.json({ ok: true });
}
