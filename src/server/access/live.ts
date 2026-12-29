import { sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { AccessDenied, requireMembership } from "./membership";

const CHANNEL = "group_changed";

/** Tells everyone who follows the Group, once the transaction is committed. */
export async function announceChange(db: Pick<Database, "execute">, groupId: string) {
  await db.execute(sql`select pg_notify(${CHANNEL}, ${groupId})`);
}

/**
 * Calls `onChange` once at the start, then each time the Votes or the Members of the Group may have
 * changed. It carries no data: the caller reads the Group again, under the usual rules. Membership
 * is checked each time. `onRefused` ends it for someone who is no longer a Member, and `onFailed`
 * when the check itself failed. Returns how to stop.
 */
export async function followGroup(
  db: Database,
  userId: string,
  groupId: string,
  {
    onChange,
    onRefused,
    onFailed,
  }: { onChange: () => void; onRefused: () => void; onFailed: () => void },
): Promise<() => void> {
  const { group } = await requireMembership(db, userId, groupId);
  let isFollowing = true;

  async function signal() {
    try {
      await requireMembership(db, userId, group.id);
      if (isFollowing) onChange();
    } catch (error) {
      const isRefused = error instanceof AccessDenied;
      if (!isRefused) console.error("Checking a follower failed", error);
      if (!isFollowing) return;
      // Without an answer from the database, stopping is the safe choice. The caller can come back.
      (isRefused ? onRefused : onFailed)();
    }
  }

  // All followers share one connection. After losing it, the driver listens again and calls
  // `onlisten`, which makes up for the changes missed in between.
  const { unlisten } = await db.$client.listen(
    CHANNEL,
    (changedId) => {
      if (changedId === group.id) void signal();
    },
    () => void signal(),
  );
  return () => {
    isFollowing = false;
    void unlisten();
  };
}
