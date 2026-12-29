import { and, eq, gt, inArray, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { activities, members, takeoverLinks, votes } from "@/server/db/schema";
import { memberName } from "./groups";
import { announceChange } from "./live";
import {
  AccessDenied,
  currentMembers,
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

export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

/** Runs what someone does to the Members, one change at a time in a Group, then announces it. */
export async function asMember<Result>(
  db: Database,
  userId: string,
  groupId: string,
  change: (tx: Transaction, membership: Membership) => Promise<Result>,
): Promise<Result> {
  return db.transaction(async (tx) => {
    await lockMembers(tx, groupId);
    const membership = await requireMembership(tx, userId, groupId);
    const result = await change(tx, membership);
    await announceChange(tx, membership.group.id);
    return result;
  });
}

/** The same, for what only an Admin does. */
export const asAdmin = <Result>(
  db: Database,
  userId: string,
  groupId: string,
  change: (tx: Transaction, membership: Membership) => Promise<Result>,
): Promise<Result> =>
  asMember(db, userId, groupId, async (tx, membership) => {
    if (membership.member.role !== "admin") throw new AccessDenied();
    return change(tx, membership);
  });

/** Finds someone among the Members of the Group, where those of another Group are not. */
export function requireAmong<Member extends { id: string }>(
  groupMembers: Member[],
  memberId: string,
): Member {
  const member = groupMembers.find(({ id }) => id === memberId);
  if (!member) throw new MemberGone();
  return member;
}

export type MemberChange = "promote" | "demote" | "remove";

type ListedMember = Membership["member"] & { canBeAdmin: boolean };

export const isLastAdmin = (target: Membership["member"], groupMembers: ListedMember[]) =>
  target.role === "admin" &&
  !groupMembers.some(
    ({ id, role, canBeAdmin }) => id !== target.id && role === "admin" && canBeAdmin,
  );

/** What someone may do to a Member of their Group now. The server applies the same rule. */
export function allowedMemberChanges(
  me: Membership["member"],
  target: ListedMember,
  groupMembers: ListedMember[],
): MemberChange[] {
  if (me.role !== "admin") return [];
  const changes: MemberChange[] = [];
  if (target.role === "member" && target.canBeAdmin) changes.push("promote");
  if (target.role === "admin" && !isLastAdmin(target, groupMembers)) changes.push("demote");
  // Leaving is another operation, `leaveGroup`, which the person asks for themselves.
  if (target.id !== me.id) changes.push("remove");
  return changes;
}

function requireAllowed(
  change: MemberChange,
  me: Membership["member"],
  target: ListedMember,
  groupMembers: ListedMember[],
): void {
  if (allowedMemberChanges(me, target, groupMembers).includes(change)) return;
  throw isLastAdmin(target, groupMembers) ? new LastAdmin() : new AccessDenied();
}

/** An Admin may have copied any of these links, and could still use or share it without the role. */
const closeTakeoverLinks = (tx: Transaction, groupId: string) =>
  tx.delete(takeoverLinks).where(eq(takeoverLinks.groupId, groupId));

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
 * Makes someone a Former Member. Their upcoming Votes go. Their Activities and their past Votes
 * stay, with their name.
 */
export async function endMembership(
  tx: Transaction,
  groupId: string,
  target: Membership["member"],
): Promise<void> {
  await tx
    .update(members)
    .set({ leftAt: sql`now()`, role: "member" })
    .where(eq(members.id, target.id));
  if (target.role === "admin") await closeTakeoverLinks(tx, groupId);
  else await tx.delete(takeoverLinks).where(eq(takeoverLinks.memberId, target.id));
  const upcoming = tx
    .select({ id: activities.id })
    .from(activities)
    .where(and(eq(activities.groupId, groupId), gt(activities.startsAt, sql`now()`)));
  await tx
    .delete(votes)
    .where(and(eq(votes.memberId, target.id), inArray(votes.activityId, upcoming)));
}

/** An Admin takes someone else out of the Group. */
export const removeMember = (db: Database, userId: string, groupId: string, memberId: string) =>
  asAdmin(db, userId, groupId, async (tx, { group, member }) => {
    const everyone = await currentMembers(tx, group);
    const target = requireAmong(everyone, memberId);
    requireAllowed("remove", member, target, everyone);
    await endMembership(tx, group.id, target);
  });

/** Makes a Member an Admin, or the reverse. An Admin may also give up their own role. */
export const setRole = (
  db: Database,
  userId: string,
  groupId: string,
  memberId: string,
  role: Membership["member"]["role"],
) =>
  asAdmin(db, userId, groupId, async (tx, { group, member }) => {
    const everyone = await currentMembers(tx, group);
    const target = requireAmong(everyone, memberId);
    if (target.role === role) return;
    requireAllowed(role === "admin" ? "promote" : "demote", member, target, everyone);
    await tx.update(members).set({ role }).where(eq(members.id, target.id));
    if (role === "member") await closeTakeoverLinks(tx, group.id);
  });
