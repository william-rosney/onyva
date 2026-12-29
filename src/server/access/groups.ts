import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { isTimezone } from "@/lib/zoned-time";
import type { Database } from "@/server/db/client";
import { groups, members } from "@/server/db/schema";
import { isCurrentMember, requireAccount, requireMembership } from "./membership";

export const memberName = z.string().trim().min(1).max(60);

export const groupInput = z.object({
  name: z.string().trim().min(1).max(80),
  timezone: z.string().refine(isTimezone),
  /** How the person who creates the Group is called in it. */
  memberName,
});

export type GroupInput = z.input<typeof groupInput>;

/** Anyone with an account can create a Group, and becomes its Admin. */
export async function createGroup(
  db: Database,
  userId: string,
  input: GroupInput,
): Promise<{ id: string }> {
  await requireAccount(db, userId);
  const { name, timezone, memberName } = groupInput.parse(input);
  return db.transaction(async (tx) => {
    const [group] = await tx.insert(groups).values({ name, timezone }).returning({ id: groups.id });
    await tx
      .insert(members)
      .values({ groupId: group!.id, userId, name: memberName, role: "admin" });
    return group!;
  });
}

/** The Groups someone belongs to, by name. A Demo Group is never among them. */
export async function listGroups(db: Database, userId: string) {
  await requireAccount(db, userId);
  return db
    .select({ id: groups.id, name: groups.name, role: members.role })
    .from(members)
    .innerJoin(groups, eq(groups.id, members.groupId))
    .where(and(eq(members.userId, userId), isCurrentMember, isNull(groups.expiresAt)))
    .orderBy(asc(groups.name), asc(groups.id));
}

export async function readGroup(db: Database, userId: string, groupId: string) {
  const { group, member } = await requireMembership(db, userId, groupId);
  return { ...group, me: member };
}

/** The Members of the Group now, by name. Former Members are not among them. */
export async function listMembers(db: Database, userId: string, groupId: string) {
  const { group } = await requireMembership(db, userId, groupId);
  return db
    .select({
      id: members.id,
      name: members.name,
      role: members.role,
      isRepresented: members.isRepresented,
    })
    .from(members)
    .where(and(eq(members.groupId, group.id), isCurrentMember))
    .orderBy(asc(members.name), asc(members.id));
}
