import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";

/**
 * Counts one more code sent to this email and tells whether it is allowed. Better Auth only limits
 * by network address, which does not protect a mailbox from someone who has many of them.
 */
export async function allowCodeTo(
  db: Database,
  email: string,
  { max, windowMs }: { max: number; windowMs: number },
): Promise<boolean> {
  // Hashed, so that this table is not a readable list of emails.
  const key = `code-to:${createHash("sha256").update(email.toLowerCase()).digest("hex")}`;
  const now = Date.now();
  const isOver = sql`${rateLimits.lastRequest} <= ${now - windowMs}`;
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${isOver} then 1 else ${rateLimits.count} + 1 end`,
        // Holds the start of the window, so refused attempts do not extend it.
        lastRequest: sql`case when ${isOver} then ${now} else ${rateLimits.lastRequest} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return row!.count <= max;
}
