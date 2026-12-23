import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { dayOf } from "@/lib/calendar";
import { allowedChanges } from "@/server/access";
import { loadActivity, loadGroup } from "../../../load";
import { submitEdit } from "../../actions";
import { ActivityForm } from "../../activity-form";
import { toFormValues } from "../../activity-form-data";

type Props = PageProps<"/[locale]/groups/[groupId]/activities/[activityId]/edit">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ActivityForm");
  return { title: `${t("editTitle")} · Onyva` };
}

/** Whoever may not edit the Activity, or no longer can, is sent back to it. */
export default async function EditPage({ params }: Props) {
  const { groupId, activityId } = await params;
  const [group, activity, locale, t] = await Promise.all([
    loadGroup(groupId),
    loadActivity(groupId, activityId),
    getLocale(),
    getTranslations("ActivityForm"),
  ]);
  const activityHref = `/groups/${groupId}/activities/${activityId}`;
  if (!allowedChanges(group.me, activity).includes("edit")) {
    redirect({ href: activityHref, locale });
  }

  return (
    <main className="mx-auto max-w-2xl p-5 pb-12 lg:p-8">
      <h1 className="font-display text-2xl leading-tight font-extrabold text-balance lg:text-4xl">
        {t("editTitle")}
      </h1>
      <ActivityForm
        mode="edit"
        submit={submitEdit.bind(null, groupId, activityId, locale)}
        initialValues={toFormValues(activity, group.timezone, locale)}
        timezone={group.timezone}
        today={dayOf(new Date(), group.timezone)}
        leaveHref={activityHref}
      />
    </main>
  );
}
