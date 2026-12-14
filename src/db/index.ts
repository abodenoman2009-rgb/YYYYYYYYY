import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { bookmarks, preferences, geoCache } from "./schema";

type TableLike = unknown;

// In-memory fallback store when DATABASE_URL is not configured in AI Studio
const memStore = {
  bookmarks: [] as Array<Record<string, unknown>>,
  nextBookmarkId: 1,
  preferences: new Map<string, Record<string, unknown>>(),
  geoCache: new Map<string, Record<string, unknown>>(),
};

function getTableName(table: TableLike): "bookmarks" | "preferences" | "geoCache" | "unknown" {
  if (table === bookmarks) return "bookmarks";
  if (table === preferences) return "preferences";
  if (table === geoCache) return "geoCache";
  return "unknown";
}

function createMockDb(): NodePgDatabase {
  const mock = {
    select: () => ({
      from: (table: TableLike) => {
        const name = getTableName(table);
        const getRows = () => {
          if (name === "bookmarks") return [...memStore.bookmarks];
          if (name === "preferences") return Array.from(memStore.preferences.values());
          if (name === "geoCache") return Array.from(memStore.geoCache.values());
          return [];
        };

        const chain = {
          orderBy: async () => getRows().reverse(),
          where: () => ({
            limit: async () => (name === "geoCache" ? [] : getRows()),
            then: (resolve: (rows: Array<Record<string, unknown>>) => void) => resolve(getRows()),
          }),
          limit: async (n: number) => getRows().slice(0, n),
          then: (resolve: (rows: Array<Record<string, unknown>>) => void) => resolve(getRows()),
        };
        return chain;
      },
    }),
    insert: (table: TableLike) => ({
      values: (vals: Record<string, unknown>) => {
        const name = getTableName(table);
        const applyInsert = () => {
          if (name === "bookmarks") {
            const row = {
              id: memStore.nextBookmarkId++,
              name: vals.name,
              nameEn: vals.nameEn ?? null,
              lat: vals.lat,
              lng: vals.lng,
              zoom: vals.zoom ?? 14,
              pitch: vals.pitch ?? 0,
              bearing: vals.bearing ?? 0,
              category: vals.category ?? "custom",
              notes: vals.notes ?? null,
              createdAt: new Date().toISOString(),
            };
            memStore.bookmarks.push(row);
            return [row];
          }
          if (name === "preferences") {
            const row = {
              id: memStore.preferences.size + 1,
              key: String(vals.key),
              value: vals.value,
              updatedAt: new Date().toISOString(),
            };
            memStore.preferences.set(String(vals.key), row);
            return [row];
          }
          if (name === "geoCache") {
            const row = {
              id: memStore.geoCache.size + 1,
              cacheKey: String(vals.cacheKey),
              kind: String(vals.kind),
              data: vals.data,
              expiresAt: vals.expiresAt ?? null,
              createdAt: new Date().toISOString(),
            };
            memStore.geoCache.set(String(vals.cacheKey), row);
            return [row];
          }
          return [vals];
        };

        return {
          returning: async () => applyInsert(),
          onConflictDoUpdate: async () => applyInsert(),
          then: (resolve: (rows: Array<Record<string, unknown>>) => void) => resolve(applyInsert()),
        };
      },
    }),
    delete: (table: TableLike) => ({
      where: async () => {
        const name = getTableName(table);
        if (name === "bookmarks") {
          return { rowCount: 1 };
        }
        return { rowCount: 0 };
      },
    }),
    execute: async () => ({ rows: [{ "?column?": 1 }] }),
  };

  return mock as unknown as NodePgDatabase;
}

const databaseUrl = process.env.DATABASE_URL;

const globalForDb = globalThis as typeof globalThis & {
  __arenaNextJsPostgresqlPool?: Pool;
};

let pool: Pool | null = null;
let db: NodePgDatabase;
let isMockDb = false;

if (!databaseUrl) {
  console.warn("[AI Studio] DATABASE_URL not set — using in-memory database mock");
  db = createMockDb();
  isMockDb = true;
} else {
  try {
    pool =
      globalForDb.__arenaNextJsPostgresqlPool ??
      new Pool({
        connectionString: databaseUrl,
      });

    if (process.env.NODE_ENV !== "production") {
      globalForDb.__arenaNextJsPostgresqlPool = pool;
    }

    db = drizzle(pool);
  } catch {
    console.warn("[AI Studio] Database initialization failed — using in-memory database mock");
    db = createMockDb();
    isMockDb = true;
  }
}

export { pool, db, isMockDb, memStore };
