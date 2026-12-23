import { asc, eq } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { members } from "@/server/db/schema";
import { requireMembership } from "./membership";

export async function readGroup(db: Database, userId: string, groupId: string) {
  const { group, member } = await requireMembership(db, userId, groupId);
  return { ...group, me: member };
}

export async function listMembers(db: Database, userId: string, groupId: string) {
  const { group } = await requireMembership(db, userId, groupId);
  return db
    .select({
      id: members.id,
      name: members.name,
      role: members.role,
      isRepresented: members.isRepresented,
    })
    .from(members)
    .where(eq(members.groupId, group.id))
    .orderBy(asc(members.name), asc(members.id));
}
