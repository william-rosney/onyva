import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { activities, members, votes, type voteAnswer } from "@/server/db/schema";
import { activityInGroup } from "./activities";
import { announceChange } from "./live";
import {
  AccessDenied,
  isCurrentMember,
  isId,
  lockMembers,
  requireMembership,
  type Membership,
} from "./membership";

export type VoteAnswer = (typeof voteAnswer.enumValues)[number];

/** The Activity has started or is Cancelled, so its Votes no longer change. */
export class VotingClosed extends Error {
  override name = "VotingClosed";
}

/** The Members someone may vote for now, among those of the Group. `castVote` has the last word. */
export function allowedVoters<Voter extends { id: string; isRepresented: boolean }>(
  member: Membership["member"],
  activity: { startsAt: Date; cancelledAt: Date | null },
  groupMembers: Voter[],
): Voter[] {
  if (activity.cancelledAt || activity.startsAt.getTime() <= Date.now()) return [];
  return groupMembers.filter(
    ({ id, isRepresented }) => id === member.id || (member.role === "admin" && isRepresented),
  );
}

/** Members vote for themselves. An Admin also votes for Represented Members, and nobody else. */
export async function castVote(
  db: Database,
  userId: string,
  groupId: string,
  vote: { activityId: string; memberId: string; answer: VoteAnswer },
): Promise<void> {
  await db.transaction(async (tx) => {
    // Nobody is removed, loses their role or takes over a place between these checks and the Vote.
    await lockMembers(tx, groupId, "share");
    const { group, member } = await requireMembership(tx, userId, groupId);
    if (!isId(vote.activityId) || !isId(vote.memberId)) throw new AccessDenied();

    if (vote.memberId !== member.id) {
      if (member.role !== "admin") throw new AccessDenied();
      const [represented] = await tx
        .select({ id: members.id })
        .from(members)
        .where(
          and(
            eq(members.id, vote.memberId),
            eq(members.groupId, group.id),
            eq(members.isRepresented, true),
            isCurrentMember,
          ),
        );
      if (!represented) throw new AccessDenied();
    }

    // The lock keeps the Activity from being Cancelled between this check and the Vote.
    const [activity] = await tx
      .select({
        isOpen: sql<boolean>`${activities.startsAt} > now() and ${activities.cancelledAt} is null`,
      })
      .from(activities)
      .where(activityInGroup(group.id, vote.activityId))
      .for("share");
    if (!activity) throw new AccessDenied();
    if (!activity.isOpen) throw new VotingClosed();

    await tx
      .insert(votes)
      .values({
        groupId: group.id,
        activityId: vote.activityId,
        memberId: vote.memberId,
        answer: vote.answer,
      })
      .onConflictDoUpdate({
        target: [votes.activityId, votes.memberId],
        set: { answer: vote.answer, updatedAt: sql`now()` },
      });
    await announceChange(tx, group.id);
  });
}
