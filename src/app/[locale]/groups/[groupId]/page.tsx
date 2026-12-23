import { hasLocale } from "next-intl";
import { getFormatter, getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { AccessDenied, listActivities, readGroup } from "@/server/access";
import { getSession } from "@/server/auth/session";
import { getDb } from "@/server/db/client";

async function loadGroup(groupId: string) {
  const session = await getSession();
  if (!session) notFound();
  try {
    const [group, activities] = await Promise.all([
      readGroup(getDb(), session.user.id, groupId),
      listActivities(getDb(), session.user.id, groupId),
    ]);
    return { group, activities };
  } catch (error) {
    if (error instanceof AccessDenied) notFound();
    throw error;
  }
}

/** A plain list for now. The Calendar replaces it in its own ticket. */
export default async function GroupPage({ params }: PageProps<"/[locale]/groups/[groupId]">) {
  const { locale, groupId } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { group, activities } = await loadGroup(groupId);
  const t = await getTranslations("Group");
  const format = await getFormatter();

  return (
    <main className="mx-auto max-w-2xl p-6 md:p-12">
      <h1 className="font-display text-2xl font-extrabold text-balance md:text-4xl">
        {group.name}
      </h1>
      {group.expiresAt && <p className="bg-sun mt-4 rounded-lg p-3 text-sm">{t("demoNotice")}</p>}
      <h2 className="mt-8 text-xl font-bold">{t("activities")}</h2>
      <ul className="divide-ink/15 divide-y">
        {activities.map((activity) => {
          const count = (answer: string) =>
            activity.votes.filter((vote) => vote.answer === answer).length;
          return (
            <li key={activity.id} className="py-5">
              <p className="text-sm">
                <time dateTime={activity.startsAt.toISOString()}>
                  {format.dateTime(activity.startsAt, {
                    timeZone: group.timezone,
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              </p>
              <h3 className="mt-1 text-lg font-bold wrap-anywhere">
                {activity.cancelledAt ? (
                  <>
                    <s>{activity.title}</s>{" "}
                    <span className="bg-tomato rounded px-2 py-0.5 text-sm">{t("cancelled")}</span>
                  </>
                ) : (
                  activity.title
                )}
              </h3>
              <p className="mt-1 text-sm wrap-anywhere">
                {activity.place && `${activity.place} · `}
                {t("proposedBy", { name: activity.proposedBy.name })}
              </p>
              <p className="mt-2 text-sm">
                {t("votes", { yes: count("yes"), maybe: count("maybe"), no: count("no") })}
              </p>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
