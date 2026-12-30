import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@/server/db/client";
import { activities, activityIllustration, members, votes } from "@/server/db/schema";
import { AccessDenied, isId, lockMembers, requireMembership, type Membership } from "./membership";

export type Illustration = (typeof activityIllustration.enumValues)[number];

const activityColumns = {
  id: activities.id,
  title: activities.title,
  description: activities.description,
  startsAt: activities.startsAt,
  // A version of Onyva older than ends may have moved the start past one, which then means nothing.
  endsAt: sql<Date | null>`
    case when ${activities.endsAt} > ${activities.startsAt} then ${activities.endsAt} end
  `.mapWith(activities.endsAt),
  place: activities.place,
  link: activities.link,
  costCents: activities.costCents,
  travelMinutes: activities.travelMinutes,
  illustration: activities.illustration,
  cancelledAt: activities.cancelledAt,
  proposedBy: { id: members.id, name: members.name },
};

/**
 * Each Vote with the name of who cast it, who may be a Former Member: only their upcoming Votes go
 * when they leave. Theirs, like an author's, is null once they deleted their account.
 */
const voteColumns = { memberId: votes.memberId, name: members.name, answer: votes.answer };
const byVoter = [asc(members.name), asc(members.id)];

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
      .select({ activityId: votes.activityId, ...voteColumns })
      .from(votes)
      .innerJoin(members, eq(members.id, votes.memberId))
      .where(eq(votes.groupId, group.id))
      .orderBy(...byVoter),
  ]);

  const votesByActivity = Map.groupBy(voteRows, (vote) => vote.activityId);
  return activityRows.map((activity) => ({
    ...activity,
    votes: (votesByActivity.get(activity.id) ?? []).map(({ memberId, name, answer }) => ({
      memberId,
      name,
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
      .select(voteColumns)
      .from(votes)
      .innerJoin(members, eq(members.id, votes.memberId))
      .where(and(eq(votes.groupId, group.id), eq(votes.activityId, activityId)))
      .orderBy(...byVoter),
  ]);
  if (!activity) throw new AccessDenied();
  return { ...activity, votes: voteRows };
}

const MAX_INTEGER = 2_147_483_647;

export const activityInput = z
  .object({
    title: z.string().trim().min(1).max(120),
    description: z.string().trim().max(2000).optional(),
    startsAt: z.date(),
    endsAt: z.date().optional(),
    place: z.string().trim().max(200).optional(),
    // Shown as a link to the other Members, so never "javascript:" or the like.
    link: z
      .url({ protocol: /^https?$/ })
      .max(2000)
      .optional(),
    costCents: z.int().min(0).max(MAX_INTEGER).optional(),
    travelMinutes: z.int().min(0).max(MAX_INTEGER).optional(),
    illustration: z.enum(activityIllustration.enumValues).default("generic"),
  })
  .refine(({ startsAt, endsAt }) => !endsAt || endsAt > startsAt, { path: ["endsAt"] });

export type ActivityInput = z.input<typeof activityInput>;

/** An Activity cannot be proposed in the past, or moved there. */
export class StartsInPast extends Error {
  override name = "StartsInPast";
}

/** The Activity has started, or was just Cancelled or restored, so this change is too late. */
export class ChangeClosed extends Error {
  override name = "ChangeClosed";
}

/** The columns for an input. What was left empty is null, so that editing can clear it. */
function toColumns(input: ActivityInput) {
  const { endsAt, description, place, link, costCents, travelMinutes, ...rest } =
    activityInput.parse(input);
  if (rest.startsAt.getTime() <= Date.now()) throw new StartsInPast();
  return {
    ...rest,
    endsAt: endsAt ?? null,
    description: description || null,
    place: place || null,
    link: link ?? null,
    costCents: costCents ?? null,
    travelMinutes: travelMinutes ?? null,
  };
}

/** Any Member can propose an Activity, always in their own name. */
export async function proposeActivity(
  db: Database,
  userId: string,
  groupId: string,
  input: ActivityInput,
): Promise<{ id: string }> {
  return db.transaction(async (tx) => {
    // Nobody proposes from a place they are losing, by a removal or a takeover.
    await lockMembers(tx, groupId, "share");
    const { group, member } = await requireMembership(tx, userId, groupId);
    const [activity] = await tx
      .insert(activities)
      .values({ ...toColumns(input), groupId: group.id, proposedBy: member.id })
      .returning({ id: activities.id });
    return activity!;
  });
}

export type ActivityChange = "edit" | "cancel" | "restore";

type ChangeableActivity = { proposedBy: { id: string }; startsAt: Date; cancelledAt: Date | null };

const isManager = (member: Membership["member"], activity: ChangeableActivity) =>
  member.role === "admin" || member.id === activity.proposedBy.id;

/**
 * What a Member may do to an Activity now. Its author and the Admins manage it until it starts.
 * A Cancelled Activity can only be restored.
 */
export function allowedChanges(
  member: Membership["member"],
  activity: ChangeableActivity,
): ActivityChange[] {
  if (!isManager(member, activity) || activity.startsAt.getTime() <= Date.now()) return [];
  return activity.cancelledAt ? ["restore"] : ["edit", "cancel"];
}

async function changeActivity(
  db: Database,
  userId: string,
  groupId: string,
  activityId: string,
  change: ActivityChange,
  columns: () => Partial<typeof activities.$inferInsert>,
): Promise<void> {
  await db.transaction(async (tx) => {
    const { group, member } = await requireMembership(tx, userId, groupId);
    if (!isId(activityId)) throw new AccessDenied();
    // The lock makes simultaneous changes and Votes wait for each other.
    const [activity] = await tx
      .select({
        proposedBy: { id: activities.proposedBy },
        startsAt: activities.startsAt,
        cancelledAt: activities.cancelledAt,
      })
      .from(activities)
      .where(activityInGroup(group.id, activityId))
      .for("update");
    if (!activity || !isManager(member, activity)) throw new AccessDenied();
    if (!allowedChanges(member, activity).includes(change)) throw new ChangeClosed();
    await tx.update(activities).set(columns()).where(activityInGroup(group.id, activityId));
  });
}

/** Replaces all the details of an Activity. Its Votes are kept, even when the date changes. */
export const editActivity = (
  db: Database,
  userId: string,
  groupId: string,
  activityId: string,
  input: ActivityInput,
) => changeActivity(db, userId, groupId, activityId, "edit", () => toColumns(input));

/** The Activity stays on the Calendar with its Votes, which no longer change. */
export const cancelActivity = (db: Database, userId: string, groupId: string, activityId: string) =>
  changeActivity(db, userId, groupId, activityId, "cancel", () => ({ cancelledAt: new Date() }));

/** Undoes a cancellation. The Votes are open again. */
export const restoreActivity = (
  db: Database,
  userId: string,
  groupId: string,
  activityId: string,
) => changeActivity(db, userId, groupId, activityId, "restore", () => ({ cancelledAt: null }));

/** Finds an Activity only if it belongs to the Group. */
export function activityInGroup(groupId: string, activityId: string) {
  return and(eq(activities.groupId, groupId), eq(activities.id, activityId));
}
