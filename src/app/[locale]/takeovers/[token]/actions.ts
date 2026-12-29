"use server";

import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { AlreadyMember, TakeoverClosed, takeOver } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../../groups/[groupId]/load";
import type { TakeoverState } from "./takeover-form";

/** Takes the place, then opens the Calendar of the Group. */
export async function submitTakeover(token: string, locale: string): Promise<TakeoverState> {
  let groupId: string;
  try {
    ({ groupId } = await orNotFound(takeOver(getDb(), await getUserId(), token)));
  } catch (error) {
    if (error instanceof TakeoverClosed) return { values: null, failure: "closed" };
    if (error instanceof AlreadyMember) return { values: null, failure: "alreadyMember" };
    throw error;
  }
  return redirect({ href: `/groups/${groupId}`, locale: toLocale(locale) }, "replace");
}
