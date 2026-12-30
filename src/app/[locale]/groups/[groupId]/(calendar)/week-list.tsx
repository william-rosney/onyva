import { useFormatter, useTranslations } from "next-intl";
import NextLink from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { dayToUtc, type Day } from "@/lib/calendar";
import { activityColors, ActivityIllustration } from "../activity-look";
import { activityHref } from "../calendar-href";
import { CancelledTag } from "../cancelled-tag";
import { LinkPending } from "../../../link-pending";
import type { Group } from "../load";
import { MemberFace } from "../member-face";
import { comingCount, type CalendarActivity } from "./calendar-activity";

type Props = {
  group: Group;
  week: Day[];
  today: Day;
  byDay: Map<Day, CalendarActivity[]>;
  /** Shown between the week strip and the days. */
  children: ReactNode;
};

/** The week on a phone: a strip of seven days, then one poster per Activity under its day. */
export function WeekList({ group, week, today, byDay, children }: Props) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const isEmpty = !week.some((day) => byDay.has(day));

  return (
    <>
      <nav
        aria-label={t("days")}
        className="sticky top-0 z-10 bg-white px-2 pt-[calc(0.5rem+env(safe-area-inset-top))] pb-2 shadow-sm"
      >
        <ol className="grid grid-cols-7 gap-1">
          {week.map((day) => {
            const activities = byDay.get(day) ?? [];
            return (
              <li key={day}>
                {/* Not a plain anchor: Next.js ignores Back after an address it did not set. */}
                <DayLink
                  href={isEmpty ? undefined : `#day-${day}`}
                  aria-current={day === today ? "date" : undefined}
                  className="aria-[current=date]:bg-ink flex min-h-16 flex-col items-center justify-center rounded-xl text-sm leading-tight aria-[current=date]:text-white"
                >
                  {format.dateTime(dayToUtc(day), { timeZone: "UTC", weekday: "short" })}{" "}
                  <strong className="font-display text-lg font-semibold">
                    {format.dateTime(dayToUtc(day), { timeZone: "UTC", day: "numeric" })}
                  </strong>
                  <span className="sr-only">
                    {t("activityCount", { count: activities.length })}
                  </span>
                  <span aria-hidden="true" className="mt-1 flex h-2 gap-0.5">
                    {activities.slice(0, 3).map((activity) => (
                      <span
                        key={activity.id}
                        className={`size-2 rounded-full ring-1 ring-current ${activityColors(activity)}`}
                      />
                    ))}
                  </span>
                </DayLink>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="pt-4">{children}</div>

      {!isEmpty &&
        week.map((day) => (
          <section key={day} id={`day-${day}`} className="px-5 pb-6">
            <h3 className="pb-2 text-lg font-bold first-letter:uppercase">
              {format.dateTime(dayToUtc(day), {
                timeZone: "UTC",
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              {day === today && ` · ${t("today")}`}
            </h3>
            {byDay.has(day) ? (
              <ul className="grid gap-4 sm:grid-cols-2">
                {byDay.get(day)!.map((activity) => (
                  <li key={activity.id}>
                    <Poster group={group} activity={activity} isPast={day < today} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink/75">{t("nothingPlanned")}</p>
            )}
          </section>
        ))}
    </>
  );
}

/** Without `href`, when the week has no days to jump to, it is only a label. */
function DayLink({
  href,
  ...props
}: Omit<ComponentProps<typeof NextLink>, "href"> & { href?: string }) {
  return href ? (
    <NextLink href={href} {...props} />
  ) : (
    <span className={props.className} aria-current={props["aria-current"]}>
      {props.children}
    </span>
  );
}

/** Past Activities go without their drawing, so today is never far down. */
function Poster({
  group,
  activity,
  isPast,
}: {
  group: Group;
  activity: CalendarActivity;
  isPast: boolean;
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const coming = activity.votes.filter(({ answer }) => answer === "yes");

  return (
    <article
      className={`has-focus-visible:outline-ink relative overflow-hidden rounded-2xl has-focus-visible:outline-3 has-focus-visible:outline-offset-2 ${activityColors(activity)}`}
    >
      {!isPast && <ActivityIllustration activity={activity} />}
      <div className="p-5">
        <p className="flex flex-wrap items-center gap-2 font-bold">
          <time dateTime={activity.startsAt.toISOString()}>
            {format.dateTime(activity.startsAt, {
              timeZone: group.timezone,
              hour: "numeric",
              minute: "2-digit",
            })}
          </time>
          {activity.cancelledAt && <CancelledTag />}
        </p>
        <h4 className="font-display mt-1 text-2xl leading-tight font-extrabold wrap-anywhere">
          <Link
            href={activityHref(group.id, activity.id, { view: "week", date: activity.day })}
            className={`outline-none after:absolute after:inset-0 ${activity.cancelledAt ? "line-through" : ""}`}
          >
            {activity.title}
            <LinkPending />
          </Link>
        </h4>
        {activity.place && <p className="mt-2 wrap-anywhere">{activity.place}</p>}
        {!activity.cancelledAt && (
          <div className="mt-4 flex items-center gap-4">
            {coming.length > 0 && (
              <div className="flex -space-x-2">
                {coming.slice(0, 5).map(({ memberId }) => (
                  <MemberFace
                    key={memberId}
                    memberId={memberId}
                    className="size-9 ring-2 ring-white"
                  />
                ))}
              </div>
            )}
            <p className="font-semibold">{t("coming", { count: comingCount(activity) })}</p>
          </div>
        )}
      </div>
    </article>
  );
}
