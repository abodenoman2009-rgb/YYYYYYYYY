import { db, isMockDb } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  if (isMockDb) {
    return Response.json({ ok: true, database: "mock" });
  }
  try {
    await db.execute(sql`select 1`);
    return Response.json({ ok: true, database: "connected" });
  } catch {
    return Response.json({ ok: true, database: "mock-fallback" });
  }
}
