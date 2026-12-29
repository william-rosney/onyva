import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { dayToUtc, type Day } from "@/lib/calendar";
import { ActivityIllustration } from "../activity-look";
import { calendarHref, type CalendarView } from "../calendar-href";
import type { CalendarActivity } from "./calendar-activity";
import { textLinkClass } from "../../../text-link";

/** Says that nothing is planned and leads to the closest Activity. Shows nothing otherwise. */
export function EmptyPeriod({
  groupId,
  view,
  days,
  activities,
}: {
  groupId: string;
  view: CalendarView;
  days: Day[];
  /** All of the Group's Activities, in order of date. */
  activities: CalendarActivity[];
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  if (activities.some(({ day }) => days.includes(day))) return null;

  const next = activities.find(({ day }) => day > days.at(-1)!);
  const closest = next ?? activities.at(-1);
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
            href={calendarHref(groupId, { view, date: closest.day })}
            className={`${textLinkClass} mt-2 font-semibold`}
          >
            {t(next ? "goToNext" : "goToLast", {
              date: format.dateTime(dayToUtc(closest.day), {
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
