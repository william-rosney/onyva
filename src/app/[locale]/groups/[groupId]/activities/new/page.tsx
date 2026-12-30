import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { dayOf } from "@/lib/calendar";
import { calendarHref, readPosition, readProposal } from "../../calendar-href";
import { loadGroup } from "../../load";
import { submitProposal } from "../actions";
import { ActivityForm } from "../activity-form";

type Props = PageProps<"/[locale]/groups/[groupId]/activities/new">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("ActivityForm");
  return { title: `${t("proposeTitle")} · Onyva` };
}

export default async function ProposePage({ params, searchParams }: Props) {
  const { groupId } = await params;
  const [group, locale, t] = await Promise.all([
    loadGroup(groupId),
    getLocale(),
    getTranslations("ActivityForm"),
  ]);
  const position = readPosition(await searchParams);
  const { day, time } = readProposal(await searchParams);
  const today = dayOf(new Date(), group.timezone);

  return (
    <main className="mx-auto max-w-2xl p-5 pb-12 lg:p-8">
      <h1 className="font-display text-2xl leading-tight font-extrabold text-balance lg:text-4xl">
        {t("proposeTitle")}
      </h1>
      <ActivityForm
        mode="propose"
        submit={submitProposal.bind(null, groupId, locale)}
        initialValues={{
          title: "",
          description: "",
          date: day && day > today ? day : today,
          // The time of a day gone by says nothing about today.
          time: (day && day >= today && time) || "",
          endDate: "",
          endTime: "",
          place: "",
          link: "",
          cost: "",
          travel: "",
          illustration: "generic",
        }}
        timezone={group.timezone}
        today={today}
        leaveHref={calendarHref(groupId, position)}
      />
    </main>
  );
}
