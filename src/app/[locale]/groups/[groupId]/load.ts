import { notFound } from "next/navigation";
import { cache } from "react";
import {
  AccessDenied,
  listActivities,
  listMembers,
  readActivity,
  readGroup,
  type Illustration,
} from "@/server/access";
import { getSession } from "@/server/auth/session";
import { getDb } from "@/server/db/client";

export const getUserId = cache(async () => (await getSession())?.user.id ?? notFound());

/** Whatever the caller may not see looks like it does not exist. */
export async function orNotFound<T>(reading: Promise<T>): Promise<T> {
  try {
    return await reading;
  } catch (error) {
    if (error instanceof AccessDenied) notFound();
    throw error;
  }
}

// Each is read once per request, however many layouts and pages ask for it.
export const loadGroup = cache(async (groupId: string) =>
  orNotFound(readGroup(getDb(), await getUserId(), groupId)),
);
export const loadMembers = cache(async (groupId: string) =>
  orNotFound(listMembers(getDb(), await getUserId(), groupId)),
);
export const loadActivities = cache(async (groupId: string) =>
  orNotFound(listActivities(getDb(), await getUserId(), groupId)),
);
export const loadActivity = cache(async (groupId: string, activityId: string) =>
  orNotFound(readActivity(getDb(), await getUserId(), groupId, activityId)),
);

export type Group = Awaited<ReturnType<typeof loadGroup>>;
export type Activity = Awaited<ReturnType<typeof loadActivity>>;
export type { Illustration };
