import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { dayOf, dayToUtc, type Day } from "@/lib/calendar";
import { ActivityIllustration } from "../activity-look";
import { calendarHref, type CalendarView } from "../calendar-href";
import type { Activity, Group } from "../load";
import type { CalendarActivity } from "./calendar-activity";
import { textLinkClass } from "../../../text-link";

/** Says that nothing is planned and leads to the closest Activity. Shows nothing otherwise. */
export function EmptyPeriod({
  group,
  view,
  days,
  byDay,
  activities,
}: {
  group: Group;
  view: CalendarView;
  days: Day[];
  byDay: Map<Day, CalendarActivity[]>;
  /** All of the Group's Activities, in order of date. */
  activities: Activity[];
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  if (days.some((day) => byDay.has(day))) return null;

  const starts = activities.map(({ startsAt }) => dayOf(startsAt, group.timezone));
  const next = starts.find((day) => day > days.at(-1)!);
  const closest = next ?? starts.at(-1);
  return (
    <section className="bg-sky mx-5 mb-4 overflow-hidden rounded-2xl lg:mx-0 lg:flex lg:items-center">
      <ActivityIllustration
        activity={{ illustration: "generic", cancelledAt: null }}
        className="bg-rose lg:w-60"
      />
      <div className="p-5">
        <p className="font-display text-xl font-extrabold text-balance">
          {t(!closest ? "emptyGroup" : view === "week" ? "emptyWeek" : "emptyMonth")}
        </p>
        {closest && (
          <Link
            href={calendarHref(group.id, { view, date: closest })}
            className={`${textLinkClass} mt-2 font-semibold`}
          >
            {t(next ? "goToNext" : "goToLast", {
              date: format.dateTime(dayToUtc(closest), {
                timeZone: "UTC",
                day: "numeric",
                month: "long",
              }),
            })}
          </Link>
        )}
      </div>
    </section>
  );
}
