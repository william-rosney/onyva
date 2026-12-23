import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getEnv } from "@/config/env";
import * as schema from "./schema";

export function createDb(url: string) {
  return drizzle(postgres(url, { connect_timeout: 5 }), { schema, casing: "snake_case" });
}

export type Database = ReturnType<typeof createDb>;

// Kept on globalThis so hot reloads in development reuse one connection pool.
const store = globalThis as typeof globalThis & { onyvaDb?: Database };

export function getDb(): Database {
  return (store.onyvaDb ??= createDb(getEnv().DATABASE_URL));
}
