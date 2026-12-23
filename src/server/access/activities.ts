import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { activities, members, votes, type activityIllustration } from "@/server/db/schema";
import { AccessDenied, isId, requireMembership } from "./membership";

export type Illustration = (typeof activityIllustration.enumValues)[number];

const activityColumns = {
  id: activities.id,
  title: activities.title,
  description: activities.description,
  startsAt: activities.startsAt,
  place: activities.place,
  link: activities.link,
  costCents: activities.costCents,
  travelMinutes: activities.travelMinutes,
  illustration: activities.illustration,
  cancelledAt: activities.cancelledAt,
  proposedBy: { id: members.id, name: members.name },
};

/** All of a Group's Activities in order of date, each with its Votes. */
export async function listActivities(db: Database, userId: string, groupId: string) {
  const { group } = await requireMembership(db, userId, groupId);
  const [activityRows, voteRows] = await Promise.all([
    db
      .select(activityColumns)
      .from(activities)
      .innerJoin(members, eq(members.id, activities.proposedBy))
      .where(eq(activities.groupId, group.id))
      .orderBy(asc(activities.startsAt), asc(activities.id)),
    db
      .select({ activityId: votes.activityId, memberId: votes.memberId, answer: votes.answer })
      .from(votes)
      .where(eq(votes.groupId, group.id)),
  ]);

  const votesByActivity = Map.groupBy(voteRows, (vote) => vote.activityId);
  return activityRows.map((activity) => ({
    ...activity,
    votes: (votesByActivity.get(activity.id) ?? []).map(({ memberId, answer }) => ({
      memberId,
      answer,
    })),
  }));
}

/** One Activity with its Votes. One that is not in the Group is refused like an unknown one. */
export async function readActivity(
  db: Database,
  userId: string,
  groupId: string,
  activityId: string,
) {
  const { group } = await requireMembership(db, userId, groupId);
  if (!isId(activityId)) throw new AccessDenied();
  const [[activity], voteRows] = await Promise.all([
    db
      .select(activityColumns)
      .from(activities)
      .innerJoin(members, eq(members.id, activities.proposedBy))
      .where(activityInGroup(group.id, activityId)),
    db
      .select({ memberId: votes.memberId, answer: votes.answer })
      .from(votes)
      .where(and(eq(votes.groupId, group.id), eq(votes.activityId, activityId))),
  ]);
  if (!activity) throw new AccessDenied();
  return { ...activity, votes: voteRows };
}

const MAX_INTEGER = 2_147_483_647;

export const activityInput = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  startsAt: z.date(),
  place: z.string().trim().max(200).optional(),
  // Shown as a link to the other Members, so never "javascript:" or the like.
  link: z
    .url({ protocol: /^https?$/ })
    .max(2000)
    .optional(),
  costCents: z.int().min(0).max(MAX_INTEGER).optional(),
  travelMinutes: z.int().min(0).max(MAX_INTEGER).optional(),
});

export type ActivityInput = z.input<typeof activityInput>;

/** Any Member can propose an Activity, always in their own name. */
export async function proposeActivity(
  db: Database,
  userId: string,
  groupId: string,
  input: ActivityInput,
): Promise<{ id: string }> {
  const { group, member } = await requireMembership(db, userId, groupId);
  const [activity] = await db
    .insert(activities)
    .values({ ...activityInput.parse(input), groupId: group.id, proposedBy: member.id })
    .returning({ id: activities.id });
  return activity!;
}

/** Finds an Activity only if it belongs to the Group. */
export function activityInGroup(groupId: string, activityId: string) {
  return and(eq(activities.groupId, groupId), eq(activities.id, activityId));
}
