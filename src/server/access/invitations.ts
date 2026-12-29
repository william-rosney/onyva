import { and, eq, gt, isNull, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { groups, invitations, members } from "@/server/db/schema";
import { memberName } from "./groups";
import { newLink } from "./links";
import { announceChange } from "./live";
import {
  AccessDenied,
  isMemberOf,
  lockMembers,
  requireAccount,
  requireMembership,
  type Membership,
} from "./membership";

/**
 * The link has expired, was revoked or replaced, or never existed. These are not told apart, as
 * nothing is kept of a revoked link.
 */
export class InvitationClosed extends Error {
  override name = "InvitationClosed";
}

/** Admins manage the Invitation. Nobody is invited to a Demo Group, which is private. */
export const allowsInvitation = (
  member: Pick<Membership["member"], "role">,
  group: Pick<Membership["group"], "expiresAt">,
) => member.role === "admin" && group.expiresAt === null;

async function requireInviter(db: Database, userId: string, groupId: string) {
  const { group, member } = await requireMembership(db, userId, groupId);
  if (!allowsInvitation(member, group)) throw new AccessDenied();
  return group;
}

const isCurrent = gt(invitations.expiresAt, sql`now()`);

/** The current Invitation, or null when there is none or it has expired. */
export async function readInvitation(db: Database, userId: string, groupId: string) {
  const group = await requireInviter(db, userId, groupId);
  const [invitation] = await db
    .select({ token: invitations.token, expiresAt: invitations.expiresAt })
    .from(invitations)
    .where(and(eq(invitations.groupId, group.id), isCurrent));
  return invitation ?? null;
}

/** Makes a new link, which replaces the previous one. Anyone who has it can join until it ends. */
export async function createInvitation(
  db: Database,
  userId: string,
  groupId: string,
): Promise<void> {
  const group = await requireInviter(db, userId, groupId);
  const link = newLink();
  await db
    .insert(invitations)
    .values({ groupId: group.id, ...link })
    .onConflictDoUpdate({ target: invitations.groupId, set: link });
}

/** The link stops working at once. Those who already joined stay. */
export async function revokeInvitation(
  db: Database,
  userId: string,
  groupId: string,
): Promise<void> {
  const group = await requireInviter(db, userId, groupId);
  await db.delete(invitations).where(eq(invitations.groupId, group.id));
}

/** Finds the Group a link leads to. A Demo Group is never found, whatever the table holds. */
const behindLink = (token: string) =>
  and(eq(invitations.token, token), isCurrent, isNull(groups.expiresAt));

/**
 * What someone who has the link sees before joining: the name of the Group, and whether they are
 * already in it. Holding the link is the permission, so `userId` is null for a signed-out person.
 */
export async function openInvitation(
  db: Database,
  userId: string | null,
  token: string,
): Promise<{ groupId: string; groupName: string; isMember: boolean }> {
  const [group] = await db
    .select({ groupId: groups.id, groupName: groups.name })
    .from(invitations)
    .innerJoin(groups, eq(groups.id, invitations.groupId))
    .where(behindLink(token));
  if (!group) throw new InvitationClosed();
  const isMember = userId !== null && (await isMemberOf(db, userId, group.groupId));
  return { ...group, isMember };
}

/**
 * Makes the caller a Member of the Group. Someone who already is one stays as they are. A Former
 * Member finds their place and their Activities again, but not the role they had.
 */
export async function joinGroup(
  db: Database,
  userId: string,
  token: string,
  name: string,
): Promise<{ groupId: string }> {
  await requireAccount(db, userId);
  const parsedName = memberName.parse(name);
  return db.transaction(async (tx) => {
    const findGroup = () =>
      tx
        .select({ id: groups.id })
        .from(invitations)
        .innerJoin(groups, eq(groups.id, invitations.groupId))
        .where(behindLink(token));
    const [found] = await findGroup();
    if (!found) throw new InvitationClosed();
    // The Group first, like whoever deletes it, or each could wait for the other.
    await lockMembers(tx, found.id);
    // Read again, as it may have changed before the lock. This second lock makes a revocation and an
    // arrival at the same moment wait for each other.
    const [group] = await findGroup().for("share", { of: invitations });
    if (!group) throw new InvitationClosed();
    if (await isMemberOf(tx, userId, group.id)) return { groupId: group.id };

    const place = { name: parsedName, role: "member" as const, leftAt: null };
    await tx
      .insert(members)
      .values({ groupId: group.id, userId, ...place })
      // A Former Member still has theirs.
      .onConflictDoUpdate({ target: [members.groupId, members.userId], set: place });
    await announceChange(tx, group.id);
    return { groupId: group.id };
  });
}
