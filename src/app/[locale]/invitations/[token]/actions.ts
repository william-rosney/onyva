"use server";

import { hasLocale } from "next-intl";
import { redirect } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import { InvitationClosed, joinGroup, memberName } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../../groups/[groupId]/load";
import type { JoinFormState } from "./join-form";

/** Joins the Group, then opens its Calendar. */
export async function submitJoin(
  token: string,
  locale: string,
  _state: JoinFormState,
  formData: FormData,
): Promise<JoinFormState> {
  const typed = formData.get("name");
  const values = { name: typeof typed === "string" ? typed.trim() : "" };
  const { error } = memberName.safeParse(values.name);
  if (error) {
    const isTooLong = error.issues[0]?.code === "too_big";
    return { values, errors: { name: isTooLong ? "nameTooLong" : "nameRequired" } };
  }

  let groupId: string;
  try {
    ({ groupId } = await orNotFound(joinGroup(getDb(), await getUserId(), token, values.name)));
  } catch (cause) {
    if (cause instanceof InvitationClosed) return { values, failure: "closed" };
    throw cause;
  }
  return redirect(
    {
      href: `/groups/${groupId}`,
      locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
    },
    "replace",
  );
}
