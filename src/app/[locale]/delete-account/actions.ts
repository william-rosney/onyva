"use server";

import { refresh } from "next/cache";
import { deleteAccount, LastAdmin } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../groups/[groupId]/load";

/** Deletes the caller's account. For the last Admin of a Group, the page then says which one. */
export async function submitAccountDeletion(): Promise<"done" | "lastAdmin"> {
  try {
    await orNotFound(deleteAccount(getDb(), await getUserId()));
    return "done";
  } catch (error) {
    if (!(error instanceof LastAdmin)) throw error;
    refresh();
    return "lastAdmin";
  }
}
