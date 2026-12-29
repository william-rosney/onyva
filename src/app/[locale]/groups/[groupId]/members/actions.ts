"use server";

import { refresh } from "next/cache";
import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import {
  AccessDenied,
  addRepresentedMember,
  createTakeoverLink,
  LastAdmin,
  MemberGone,
  removeMember,
  revokeTakeoverLink,
  setRole,
  type MemberChange,
} from "@/server/access";
import { getDb } from "@/server/db/client";
import { readMemberName, type MemberNameState } from "../../../member-name-form-data";
import { getUserId, orNotFound } from "../load";

/** Adds a Represented Member, then shows them among the others. */
export async function submitRepresentedMember(
  groupId: string,
  locale: string,
  _state: MemberNameState,
  formData: FormData,
): Promise<MemberNameState> {
  const { values, errors } = readMemberName(formData);
  if (errors) return { values, errors };
  await orNotFound(addRepresentedMember(getDb(), await getUserId(), groupId, values.name));
  return redirect({ href: `/groups/${groupId}/members`, locale: toLocale(locale) }, "replace");
}

/**
 * Applies a change to a Member, then shows the page again. "outdated" means that nothing was done,
 * because the Member or the caller's role had changed first: the page shows what is left, or leads
 * away.
 */
async function apply(change: Promise<unknown>): Promise<"done" | "lastAdmin" | "outdated"> {
  let result: Awaited<ReturnType<typeof apply>> = "done";
  try {
    await change;
  } catch (error) {
    if (error instanceof LastAdmin) result = "lastAdmin";
    else if (error instanceof AccessDenied || error instanceof MemberGone) result = "outdated";
    else throw error;
  }
  refresh();
  return result;
}

export async function changeMember(groupId: string, memberId: string, change: MemberChange) {
  const caller = [getDb(), await getUserId(), groupId] as const;
  if (change === "remove") return apply(removeMember(...caller, memberId));
  return apply(setRole(...caller, memberId, change === "promote" ? "admin" : "member"));
}

export async function offerTakeoverLink(groupId: string, memberId: string) {
  return apply(createTakeoverLink(getDb(), await getUserId(), groupId, memberId));
}

export async function withdrawTakeoverLink(groupId: string, memberId: string) {
  return apply(revokeTakeoverLink(getDb(), await getUserId(), groupId, memberId));
}
