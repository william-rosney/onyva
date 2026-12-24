"use server";

import { refresh } from "next/cache";
import { createInvitation, revokeInvitation } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../load";

export async function createLink(groupId: string): Promise<void> {
  await orNotFound(createInvitation(getDb(), await getUserId(), groupId));
  refresh();
}

export async function revokeLink(groupId: string): Promise<void> {
  await orNotFound(revokeInvitation(getDb(), await getUserId(), groupId));
  refresh();
}
