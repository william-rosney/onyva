import { and, eq, gt, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { groups, members, users } from "@/server/db/schema";

/**
 * The caller may not do this. A Group that does not exist, one that has expired and one the
 * caller does not belong to are refused alike, so a refusal never reveals that a Group exists.
 */
export class AccessDenied extends Error {
  override name = "AccessDenied";
}

export type Membership = {
  group: { id: string; name: string; timezone: string; expiresAt: Date | null };
  member: { id: string; role: "admin" | "member" };
};

/** Every read and write of a Group starts here. */
export async function requireMembership(
  db: Pick<Database, "select">,
  userId: string,
  groupId: string,
): Promise<Membership> {
  if (!isId(groupId)) throw new AccessDenied();
  const [membership] = await db
    .select({
      group: {
        id: groups.id,
        name: groups.name,
        timezone: groups.timezone,
        expiresAt: groups.expiresAt,
      },
      member: { id: members.id, role: members.role },
    })
    .from(members)
    .innerJoin(groups, eq(groups.id, members.groupId))
    .where(
      and(
        eq(members.userId, userId),
        eq(members.groupId, groupId),
        or(isNull(groups.expiresAt), gt(groups.expiresAt, sql`now()`)),
      ),
    );
  if (!membership) throw new AccessDenied();
  return membership;
}

/** What belongs to no Group yet needs an account, which a demo visitor does not have. */
export async function requireAccount(db: Pick<Database, "select">, userId: string): Promise<void> {
  const [user] = await db
    .select({ isAnonymous: users.isAnonymous })
    .from(users)
    .where(eq(users.id, userId));
  if (!user || user.isAnonymous) throw new AccessDenied();
}

/** Postgres raises an error on a malformed id, where the caller should get a refusal. */
export function isId(value: string): boolean {
  return z.guid().safeParse(value).success;
}
