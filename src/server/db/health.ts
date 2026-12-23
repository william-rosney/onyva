import { sql } from "drizzle-orm";
import type { Database } from "./client";

export async function isDatabaseUp(db: Database): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch (error) {
    console.error("Database health check failed", error);
    return false;
  }
}
