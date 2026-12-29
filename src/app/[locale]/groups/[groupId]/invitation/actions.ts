"use server";

import { refresh } from "next/cache";
import { createInvitation, revokeInvitation } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../load";

export async function createLink(groupId: string): Promise<"done"> {
  await orNotFound(createInvitation(getDb(), await getUserId(), groupId));
  refresh();
  return "done";
}

export async function revokeLink(groupId: string): Promise<"done"> {
  await orNotFound(revokeInvitation(getDb(), await getUserId(), groupId));
  refresh();
  return "done";
}
