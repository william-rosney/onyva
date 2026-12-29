"use server";

import { redirect } from "@/i18n/navigation";
import { toLocale } from "@/i18n/routing";
import { InvitationClosed, joinGroup } from "@/server/access";
import { getDb } from "@/server/db/client";
import { getUserId, orNotFound } from "../../groups/[groupId]/load";
import { readMemberName, type MemberNameState } from "../../member-name-form-data";

/** Joins the Group, then opens its Calendar. */
export async function submitJoin(
  token: string,
  locale: string,
  _state: MemberNameState,
  formData: FormData,
): Promise<MemberNameState> {
  const { values, errors } = readMemberName(formData);
  if (errors) return { values, errors };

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
      locale: toLocale(locale),
    },
    "replace",
  );
}
