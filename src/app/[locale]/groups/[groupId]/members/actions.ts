"use server";

import { refresh } from "next/cache";
import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import {
  AccessDenied,
  addRepresentedMember,
  createTakeoverLink,
  deleteGroup,
  LastAdmin,
  leaveGroup,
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
 * How a change ended. "outdated" means that nothing was done, because the Member or the caller's
 * role had changed first.
 */
async function resultOf(change: Promise<unknown>): Promise<"done" | "lastAdmin" | "outdated"> {
  try {
    await change;
    return "done";
  } catch (error) {
    if (error instanceof LastAdmin) return "lastAdmin";
    if (error instanceof AccessDenied || error instanceof MemberGone) return "outdated";
    throw error;
  }
}

/** Applies a change, then shows the page again, with what is left, or which leads away. */
async function apply(change: Promise<unknown>) {
  const result = await resultOf(change);
  refresh();
  return result;
}

/** Applies what puts the Group out of the caller's reach, then leads home. */
async function applyThenGoHome(change: Promise<unknown>, locale: string) {
  const result = await resultOf(change);
  if (result === "done") redirect({ href: "/", locale: toLocale(locale) }, "replace");
  refresh();
  return result;
}

export async function submitLeave(groupId: string, locale: string) {
  return applyThenGoHome(leaveGroup(getDb(), await getUserId(), groupId), locale);
}

export async function submitGroupDeletion(groupId: string, locale: string) {
  return applyThenGoHome(deleteGroup(getDb(), await getUserId(), groupId), locale);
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
