import { and, eq, gt, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { activities, members, takeoverLinks, votes } from "@/server/db/schema";
import { memberName } from "./groups";
import { announceChange } from "./live";
import {
  AccessDenied,
  isCurrentMember,
  isId,
  lockMembers,
  requireMembership,
  type Membership,
} from "./membership";

/** A Group always keeps at least one Admin, so this one stays until another is named. */
export class LastAdmin extends Error {
  override name = "LastAdmin";
}

/** Nobody in the Group has this id. Most often another Admin has just removed them. */
export class MemberGone extends Error {
  override name = "MemberGone";
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Runs what an Admin does to the Members, one change at a time in a Group, then announces it. */
export async function asAdmin<Result>(
  db: Database,
  userId: string,
  groupId: string,
  change: (tx: Transaction, membership: Membership) => Promise<Result>,
): Promise<Result> {
  return db.transaction(async (tx) => {
    await lockMembers(tx, groupId);
    const membership = await requireMembership(tx, userId, groupId);
    if (membership.member.role !== "admin") throw new AccessDenied();
    const result = await change(tx, membership);
    await announceChange(tx, membership.group.id);
    return result;
  });
}

/** Finds a Member of the Group. One of another Group is as gone as an unknown one. */
export async function requireCurrentMember(
  db: Pick<Database, "select">,
  groupId: string,
  memberId: string,
) {
  if (!isId(memberId)) throw new MemberGone();
  const [member] = await db
    .select({
      id: members.id,
      userId: members.userId,
      role: members.role,
      isRepresented: members.isRepresented,
    })
    .from(members)
    .where(and(eq(members.id, memberId), eq(members.groupId, groupId), isCurrentMember));
  if (!member) throw new MemberGone();
  return member;
}

/**
 * Whether a Member can act as an Admin, which takes an account. The fictional Members of a Demo
 * Group stand for people who have one.
 */
const canBeAdmin = (
  { expiresAt }: Membership["group"],
  member: { userId: string | null; isRepresented: boolean },
) => !member.isRepresented && (member.userId !== null || expiresAt !== null);

/** Refuses to go on when no Admin would be left without this Member. */
async function requireAnotherAdmin(
  tx: Transaction,
  { group }: Membership,
  memberId: string,
): Promise<void> {
  const others = await tx.$count(
    members,
    and(
      eq(members.groupId, group.id),
      ne(members.id, memberId),
      eq(members.role, "admin"),
      eq(members.isRepresented, false),
      group.expiresAt ? undefined : isNotNull(members.userId),
      isCurrentMember,
    ),
  );
  if (others === 0) throw new LastAdmin();
}

/** Adds someone who has no account. An Admin votes for them until they take over their place. */
export const addRepresentedMember = (db: Database, userId: string, groupId: string, name: string) =>
  asAdmin(db, userId, groupId, async (tx, { group }) => {
    const [added] = await tx
      .insert(members)
      .values({ groupId: group.id, name: memberName.parse(name), isRepresented: true })
      .returning({ id: members.id });
    return added!;
  });

/**
 * Makes someone a Former Member. Their upcoming Votes go. Their Activities stay, with their name,
 * and so do their past Votes, which are only shown again if they come back.
 */
export const removeMember = (db: Database, userId: string, groupId: string, memberId: string) =>
  asAdmin(db, userId, groupId, async (tx, membership) => {
    const { group, member } = membership;
    const target = await requireCurrentMember(tx, group.id, memberId);
    if (target.role === "admin") await requireAnotherAdmin(tx, membership, target.id);
    // Leaving is another operation, which the person asks for themselves.
    if (target.id === member.id) throw new AccessDenied();

    await tx
      .update(members)
      .set({ leftAt: sql`now()`, role: "member" })
      .where(eq(members.id, target.id));
    await tx.delete(takeoverLinks).where(eq(takeoverLinks.memberId, target.id));
    const upcoming = tx
      .select({ id: activities.id })
      .from(activities)
      .where(and(eq(activities.groupId, group.id), gt(activities.startsAt, sql`now()`)));
    await tx
      .delete(votes)
      .where(and(eq(votes.memberId, target.id), inArray(votes.activityId, upcoming)));
  });

/** Makes a Member an Admin, or the reverse. An Admin may also give up their own role. */
export const setRole = (
  db: Database,
  userId: string,
  groupId: string,
  memberId: string,
  role: Membership["member"]["role"],
) =>
  asAdmin(db, userId, groupId, async (tx, membership) => {
    const target = await requireCurrentMember(tx, membership.group.id, memberId);
    if (role === "admin" && !canBeAdmin(membership.group, target)) throw new AccessDenied();
    if (role === "member" && target.role === "admin") {
      await requireAnotherAdmin(tx, membership, target.id);
    }
    await tx.update(members).set({ role }).where(eq(members.id, target.id));
  });

export type MemberChange = "promote" | "demote" | "remove";

type ListedMember = Membership["member"] & { isRepresented: boolean };

/** What someone may do to a Member of their Group now. The server has the last word. */
export function allowedMemberChanges(
  me: Membership["member"],
  target: ListedMember,
  groupMembers: ListedMember[],
): MemberChange[] {
  if (me.role !== "admin") return [];
  const changes: MemberChange[] = [];
  if (target.role === "admin") {
    const hasOther = groupMembers.some(({ id, role }) => role === "admin" && id !== target.id);
    if (hasOther) changes.push("demote");
  } else if (!target.isRepresented) {
    changes.push("promote");
  }
  if (target.id !== me.id) changes.push("remove");
  return changes;
}
