import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { groups, members, takeoverLinks } from "@/server/db/schema";
import { allowsInvitation } from "./invitations";
import { newLink } from "./links";
import { announceChange } from "./live";
import { asAdmin, requireCurrentMember } from "./members";
import {
  AccessDenied,
  isCurrentMember,
  isMemberOf,
  lockMembers,
  requireAccount,
  requireMembership,
  type Membership,
} from "./membership";

/**
 * The link was used, has expired, was revoked or replaced, or never existed. These are not told
 * apart, as nothing is kept of a link that no longer works.
 */
export class TakeoverClosed extends Error {
  override name = "TakeoverClosed";
}

/** The caller already has a place in this Group, and nobody has two. The link stays usable. */
export class AlreadyMember extends Error {
  override name = "AlreadyMember";
}

/** Like the Invitation, it brings someone into the Group, so the same people may offer it. */
export const allowsTakeoverLink = (
  member: Pick<Membership["member"], "role">,
  group: Pick<Membership["group"], "expiresAt">,
  target: { isRepresented: boolean },
) => allowsInvitation(member, group) && target.isRepresented;

async function requireOfferable(
  db: Pick<Database, "select">,
  { group, member }: Membership,
  memberId: string,
) {
  if (!allowsInvitation(member, group)) throw new AccessDenied();
  const target = await requireCurrentMember(db, group.id, memberId);
  if (!allowsTakeoverLink(member, group, target)) throw new AccessDenied();
  return target;
}

const isUsable = gt(takeoverLinks.expiresAt, sql`now()`);

/** The current link to the place of a Represented Member, or null when there is none. */
export async function readTakeoverLink(
  db: Database,
  userId: string,
  groupId: string,
  memberId: string,
) {
  const target = await requireOfferable(db, await requireMembership(db, userId, groupId), memberId);
  const [link] = await db
    .select({ token: takeoverLinks.token, expiresAt: takeoverLinks.expiresAt })
    .from(takeoverLinks)
    .where(and(eq(takeoverLinks.memberId, target.id), isUsable));
  return link ?? null;
}

/** Makes a new link, which replaces the previous one. The first person to use it gets the place. */
export const createTakeoverLink = (
  db: Database,
  userId: string,
  groupId: string,
  memberId: string,
): Promise<void> =>
  asAdmin(db, userId, groupId, async (tx, membership) => {
    const target = await requireOfferable(tx, membership, memberId);
    const link = newLink();
    await tx
      .insert(takeoverLinks)
      .values({ memberId: target.id, groupId: membership.group.id, ...link })
      .onConflictDoUpdate({ target: takeoverLinks.memberId, set: link });
  });

/** The link stops working at once. */
export const revokeTakeoverLink = (
  db: Database,
  userId: string,
  groupId: string,
  memberId: string,
): Promise<void> =>
  asAdmin(db, userId, groupId, async (tx, membership) => {
    const target = await requireOfferable(tx, membership, memberId);
    await tx.delete(takeoverLinks).where(eq(takeoverLinks.memberId, target.id));
  });

/** Finds the place a link leads to. One in a Demo Group is never found, whatever the table holds. */
async function findPlace(db: Pick<Database, "select">, token: string) {
  const [place] = await db
    .select({
      groupId: groups.id,
      groupName: groups.name,
      memberId: members.id,
      memberName: members.name,
    })
    .from(takeoverLinks)
    .innerJoin(members, eq(members.id, takeoverLinks.memberId))
    .innerJoin(groups, eq(groups.id, members.groupId))
    .where(
      and(
        eq(takeoverLinks.token, token),
        isUsable,
        eq(members.isRepresented, true),
        isCurrentMember,
        isNull(groups.expiresAt),
      ),
    );
  if (!place) throw new TakeoverClosed();
  return place;
}

/**
 * What someone who has the link sees before using it: whose place it is, and whether they are
 * already in the Group. Holding the link is the permission, so `userId` is null for a signed-out
 * person.
 */
export async function openTakeoverLink(
  db: Database,
  userId: string | null,
  token: string,
): Promise<{ groupId: string; groupName: string; memberName: string; isMember: boolean }> {
  const { groupId, groupName, memberName } = await findPlace(db, token);
  const isMember = userId !== null && (await isMemberOf(db, userId, groupId));
  return { groupId, groupName, memberName, isMember };
}

/**
 * Gives the caller the place of the Represented Member, with its name and its Votes. From then on
 * they vote for themselves, and no Admin can. The link is used up.
 */
export async function takeOver(
  db: Database,
  userId: string,
  token: string,
): Promise<{ groupId: string }> {
  await requireAccount(db, userId);
  return db.transaction(async (tx) => {
    await lockMembers(tx, (await findPlace(tx, token)).groupId);
    // Read again: someone else may have used the link, or an Admin revoked it, before the lock.
    const { groupId, memberId } = await findPlace(tx, token);
    if (await isMemberOf(tx, userId, groupId)) throw new AlreadyMember();
    await tx.update(members).set({ userId, isRepresented: false }).where(eq(members.id, memberId));
    await tx.delete(takeoverLinks).where(eq(takeoverLinks.memberId, memberId));
    await announceChange(tx, groupId);
    return { groupId };
  });
}
