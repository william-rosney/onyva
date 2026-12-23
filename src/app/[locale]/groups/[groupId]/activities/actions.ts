"use server";

import { hasLocale } from "next-intl";
import { refresh } from "next/cache";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import {
  cancelActivity,
  castVote,
  ChangeClosed,
  editActivity,
  proposeActivity,
  restoreActivity,
  StartsInPast,
  VotingClosed,
  type ActivityInput,
  type VoteAnswer,
} from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, loadGroup, orNotFound } from "../load";
import { readActivityForm } from "./activity-form-data";
import type { ActivityFormState } from "./activity-form-state";

/** Saves the form, then opens the Activity. Returns what to correct when it cannot be saved. */
async function submit(
  groupId: string,
  locale: string,
  formData: FormData,
  save: (input: ActivityInput) => Promise<string>,
): Promise<ActivityFormState> {
  const group = await loadGroup(groupId);
  const { values, input, errors } = readActivityForm(formData, group.timezone);
  if (!input) return { values, errors };

  let activityId: string;
  try {
    activityId = await orNotFound(save(input));
  } catch (error) {
    if (error instanceof StartsInPast) return { values, errors: { time: "timePast" } };
    if (error instanceof ChangeClosed) return { values, failure: "closed" };
    throw error;
  }
  return redirect(
    {
      href: `/groups/${groupId}/activities/${activityId}`,
      locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    },
    // Going back must not reopen a form that is already saved.
    "replace",
  );
}

export async function submitProposal(
  groupId: string,
  locale: string,
  _state: ActivityFormState,
  formData: FormData,
): Promise<ActivityFormState> {
  const userId = await getUserId();
  return submit(
    groupId,
    locale,
    formData,
    async (input) => (await proposeActivity(getDb(), userId, groupId, input)).id,
  );
}

export async function submitEdit(
  groupId: string,
  activityId: string,
  locale: string,
  _state: ActivityFormState,
  formData: FormData,
): Promise<ActivityFormState> {
  const userId = await getUserId();
  return submit(groupId, locale, formData, async (input) => {
    await editActivity(getDb(), userId, groupId, activityId, input);
    return activityId;
  });
}

/** Cancels or restores an Activity, then shows its current state, even when it was too late. */
export async function setCancelled(
  groupId: string,
  activityId: string,
  isCancelled: boolean,
): Promise<"done" | "closed"> {
  const change = isCancelled ? cancelActivity : restoreActivity;
  let result: "done" | "closed" = "done";
  try {
    await orNotFound(change(getDb(), await getUserId(), groupId, activityId));
  } catch (error) {
    if (!(error instanceof ChangeClosed)) throw error;
    result = "closed";
  }
  refresh();
  return result;
}

/** Saves a Vote, then shows the current state of the Activity, even when it was too late. */
export async function submitVote(
  groupId: string,
  vote: { activityId: string; memberId: string; answer: VoteAnswer },
): Promise<"done" | "closed"> {
  let result: "done" | "closed" = "done";
  try {
    await orNotFound(castVote(getDb(), await getUserId(), groupId, vote));
  } catch (error) {
    if (!(error instanceof VotingClosed)) throw error;
    result = "closed";
  }
  refresh();
  return result;
}
