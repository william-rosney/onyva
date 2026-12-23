import { and, eq, inArray, lte, sql } from "drizzle-orm";
import type { Locale } from "next-intl";
import type { Database } from "@/server/db/client";
import { activities, groups, members, users, votes } from "@/server/db/schema";
import { demoContent } from "@/server/demo/content";
import { localTimeOnDay } from "@/lib/zoned-time";
import { AccessDenied } from "./membership";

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
