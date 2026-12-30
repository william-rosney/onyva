import { and, eq, inArray, lte, sql } from "drizzle-orm";
import type { Locale } from "next-intl";
import type { Database } from "@/server/db/client";
import { activities, groups, members, users, votes } from "@/server/db/schema";
import { demoContent } from "@/server/demo/content";
import { localTimeOnDay } from "@/lib/zoned-time";
import { asMember } from "./members";
import { AccessDenied, type Membership } from "./membership";

export type DemoVisitor = { userId: string; sessionExpiresAt: Date };

/**
 * Returns the visitor's Demo Group, creating it the first time. The visitor is its Admin, and it
 * expires with their session.
 */
export async function openDemoGroup(
  db: Database,
  visitor: DemoVisitor,
  options: { locale: Locale; timezone: string; now?: Date },
): Promise<{ groupId: string }> {
  const [user] = await db
    .select({ isAnonymous: users.isAnonymous })
    .from(users)
    .where(eq(users.id, visitor.userId));
  if (!user?.isAnonymous) throw new AccessDenied();

  return db.transaction(async (tx) => {
    const content = demoContent[options.locale];
    // The unique visitor makes a double click wait here, then find the first click's Group.
    const [created] = await tx
      .insert(groups)
      .values({
        name: content.groupName,
        timezone: options.timezone,
        demoVisitorId: visitor.userId,
        expiresAt: visitor.sessionExpiresAt,
      })
      .onConflictDoNothing({ target: groups.demoVisitorId })
      .returning({ id: groups.id });
    if (!created) {
      const [existing] = await tx
        .select({ id: groups.id })
        .from(groups)
        .where(eq(groups.demoVisitorId, visitor.userId));
      return { groupId: existing!.id };
    }

    const groupId = created.id;
    const memberIds = new Map(content.members.map(({ key }) => [key, crypto.randomUUID()]));
    await tx.insert(members).values(
      content.members.map(({ key, name, role, isRepresented }) => ({
        id: memberIds.get(key)!,
        groupId,
        userId: key === "visitor" ? visitor.userId : null,
        name,
        role,
        isRepresented,
      })),
    );

    const now = options.now ?? new Date();
    const planned = content.activities.map((activity) => ({
      ...activity,
      id: crypto.randomUUID(),
    }));
    await tx.insert(activities).values(
      planned.map((activity) => ({
        id: activity.id,
        groupId,
        proposedBy: memberIds.get(activity.proposedBy)!,
        title: activity.title,
        description: activity.description,
        startsAt: localTimeOnDay(now, activity.day, activity.time, options.timezone),
        endsAt: activity.endTime
          ? localTimeOnDay(
              now,
              activity.day + (activity.endTime < activity.time ? 1 : 0),
              activity.endTime,
              options.timezone,
            )
          : null,
        place: activity.place,
        link: activity.link,
        costCents: activity.costCents,
        travelMinutes: activity.travelMinutes,
        illustration: activity.illustration,
        cancelledAt: activity.isCancelled ? now : null,
      })),
    );
    await tx.insert(votes).values(
      planned.flatMap(({ id, votes: answers }) =>
        Object.entries(answers).map(([key, answer]) => ({
          groupId,
          activityId: id,
          memberId: memberIds.get(key as keyof typeof answers)!,
          answer,
        })),
      ),
    );
    return { groupId };
  });
}

/**
 * Gives the visitor of a Demo Group another role in it, so every rule applies as it would to that
 * Member. Refused in any other Group. The current role does not matter, or a visitor who became a
 * Member could not go back.
 */
export async function viewAs(
  db: Database,
  userId: string,
  groupId: string,
  role: Membership["member"]["role"],
): Promise<void> {
  await asMember(db, userId, groupId, async (tx, { group, member }) => {
    const [demo] = await tx
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.id, group.id), eq(groups.demoVisitorId, userId)));
    if (!demo) throw new AccessDenied();
    await tx.update(members).set({ role }).where(eq(members.id, member.id));
  });
}

/** Deletes Demo Groups after 24 hours, with everything in them, their visitor and the session. */
export async function deleteExpiredDemos(db: Database): Promise<number> {
  return db.transaction(async (tx) => {
    const expired = and(
      eq(users.isAnonymous, true),
      lte(users.createdAt, sql`now() - interval '24 hours'`),
    );
    const visitorIds = tx.select({ id: users.id }).from(users).where(expired);
    await tx.delete(groups).where(inArray(groups.demoVisitorId, visitorIds));
    const deleted = await tx.delete(users).where(expired).returning({ id: users.id });
    return deleted.length;
  });
}
