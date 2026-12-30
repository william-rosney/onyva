import { lte, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { rateLimits, sessions, verifications } from "@/server/db/schema";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Deletes what signing in leaves behind, as the privacy page says. Better Auth only deletes an
 * expired session when its browser comes back with it, and the rest when someone else signs in.
 */
export async function deleteExpiredSignIns(db: Database): Promise<void> {
  // They hold a network address and a browser.
  await db.delete(sessions).where(lte(sessions.expiresAt, sql`now()`));
  // Unused codes hold an email. They stay for a day, as a late one is told apart from a wrong one.
  await db.delete(verifications).where(lte(verifications.expiresAt, sql`now() - interval '1 day'`));
  // Far longer than any limit lasts.
  await db.delete(rateLimits).where(lte(rateLimits.lastRequest, Date.now() - DAY_MS));
}
