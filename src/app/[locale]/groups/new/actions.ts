"use server";

import { hasLocale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { createGroup } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../[groupId]/load";
import { readGroupForm, type GroupFormState } from "./group-form-data";

/** Creates the Group, then opens its Calendar. */
export async function submitGroup(
  locale: string,
  _state: GroupFormState,
  formData: FormData,
): Promise<GroupFormState> {
  const { values, input, errors } = readGroupForm(formData);
  if (!input) return { values, errors };
  const { id } = await orNotFound(createGroup(getDb(), await getUserId(), input));
  return redirect(
    {
      href: `/groups/${id}`,
      locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    },
    // Going back must not reopen a form that is already saved.
    "replace",
  );
}
