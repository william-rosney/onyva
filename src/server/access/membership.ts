import { and, asc, eq, gt, isNull, or, sql } from "drizzle-orm";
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

/** Leaves out Former Members, whose rows stay for their Activities. */
export const isCurrentMember = isNull(members.leftAt);

/** The name of someone still in the Group. The database only lets a Former Member have none. */
export const currentName = sql<string>`${members.name}`;

export const isMemberOf = async (
  db: Pick<Database, "$count">,
  userId: string,
  groupId: string,
): Promise<boolean> =>
  (await db.$count(
    members,
    and(eq(members.groupId, groupId), eq(members.userId, userId), isCurrentMember),
  )) > 0;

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
        isCurrentMember,
        or(isNull(groups.expiresAt), gt(groups.expiresAt, sql`now()`)),
      ),
    );
  if (!membership) throw new AccessDenied();
  return membership;
}

/**
 * Makes changes to who is in a Group, and in which role, wait for each other until the end of the
 * transaction. "share" only keeps them out, for what relies on the Members staying as they are.
 * Take it before reading any Member, or what was read may already be out of date.
 */
export async function lockMembers(
  tx: Pick<Database, "select">,
  groupId: string,
  strength: "no key update" | "share" = "no key update",
): Promise<void> {
  if (!isId(groupId)) throw new AccessDenied();
  await tx.select({ id: groups.id }).from(groups).where(eq(groups.id, groupId)).for(strength);
}

/** Who is in the Group now, for a caller already known to belong to it. */
export async function currentMembers(
  db: Pick<Database, "select">,
  group: Pick<Membership["group"], "id" | "expiresAt">,
) {
  const rows = await db
    .select({
      id: members.id,
      userId: members.userId,
      name: currentName,
      role: members.role,
      isRepresented: members.isRepresented,
    })
    .from(members)
    .where(and(eq(members.groupId, group.id), isCurrentMember))
    .orderBy(asc(members.name), asc(members.id));
  return rows.map(({ userId, ...member }) => ({
    ...member,
    /** It takes an account, which the fictional Members of a Demo Group are taken to have. */
    canBeAdmin: !member.isRepresented && (userId !== null || group.expiresAt !== null),
  }));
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
