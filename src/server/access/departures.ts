import { and, asc, eq, inArray } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { groups, members, users, verifications } from "@/server/db/schema";
import { listGroups } from "./groups";
import { announceChange } from "./live";
import { asAdmin, asMember, endMembership, isLastAdmin, LastAdmin } from "./members";
import {
  currentMembers,
  lockMembers,
  requireAccount,
  requireMembership,
  type Membership,
} from "./membership";

/** Anyone can leave, except the last Admin. The server applies the same rule. */
export const allowsLeaving = (
  me: Membership["member"],
  groupMembers: Parameters<typeof isLastAdmin>[1],
) => !isLastAdmin(me, groupMembers);

/**
 * Makes the caller a Former Member. A Demo Group is deleted instead: its visitor is the only person
 * who can reach it, and can then open another.
 */
export const leaveGroup = (db: Database, userId: string, groupId: string): Promise<void> =>
  asMember(db, userId, groupId, async (tx, { group, member }) => {
    if (!allowsLeaving(member, await currentMembers(tx, group))) throw new LastAdmin();
    if (group.expiresAt) await tx.delete(groups).where(eq(groups.id, group.id));
    else await endMembership(tx, group.id, member);
  });

/** An Admin deletes the Group for everyone, with all it holds. Nothing brings it back. */
export const deleteGroup = (db: Database, userId: string, groupId: string): Promise<void> =>
  asAdmin(db, userId, groupId, async (tx, { group }) => {
    await tx.delete(groups).where(eq(groups.id, group.id));
  });

/** The Groups where the caller is the last Admin, which keep them from deleting their account. */
export async function listGroupsWithoutSuccessor(
  db: Pick<Database, "select">,
  userId: string,
): Promise<{ id: string; name: string }[]> {
  const found: { id: string; name: string }[] = [];
  for (const { id, name } of await listGroups(db, userId)) {
    const { group, member } = await requireMembership(db, userId, id);
    if (!allowsLeaving(member, await currentMembers(db, group))) found.push({ id, name });
  }
  return found;
}

/**
 * Deletes the caller's account and leaves all their Groups. Nothing keeps their name or their email:
 * their Activities and past Votes stay with a Former Member who has no name.
 */
export async function deleteAccount(db: Database, userId: string): Promise<void> {
  await requireAccount(db, userId);
  await db.transaction(async (tx) => {
    // Those they already left too, as their name is still there. Always in the same order, so that
    // two people who share several Groups do not block each other.
    const places = await tx
      .select({ groupId: members.groupId })
      .from(members)
      .where(eq(members.userId, userId))
      .orderBy(asc(members.groupId));
    const groupIds = places.map(({ groupId }) => groupId);
    for (const groupId of groupIds) await lockMembers(tx, groupId);

    // Only the Groups held here. If the person creates or joins another one meanwhile, their place in
    // it makes the database refuse to delete the account, and nothing is done.
    const current = (await listGroups(tx, userId)).filter(({ id }) => groupIds.includes(id));
    for (const { id } of current) {
      const { group, member } = await requireMembership(tx, userId, id);
      if (!allowsLeaving(member, await currentMembers(tx, group))) throw new LastAdmin();
      await endMembership(tx, group.id, member);
    }
    await tx
      .update(members)
      .set({ name: null, userId: null })
      .where(and(eq(members.userId, userId), inArray(members.groupId, groupIds)));

    // Their sessions go with the account.
    const [user] = await tx
      .delete(users)
      .where(eq(users.id, userId))
      .returning({ email: users.email });
    // A sign-in code not used yet holds the email.
    if (user) {
      await tx
        .delete(verifications)
        .where(eq(verifications.identifier, `sign-in-otp-${user.email}`));
    }
    for (const groupId of groupIds) await announceChange(tx, groupId);
  });
}
