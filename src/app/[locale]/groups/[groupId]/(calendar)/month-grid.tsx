import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { dayToUtc, isSameMonth, monthOf, type Day } from "@/lib/calendar";
import { activityColors } from "../activity-look";
import { activityHref, proposeHref, type CalendarPosition } from "../calendar-href";
import { CancelledTag } from "../cancelled-tag";
import { LinkPending } from "../../../link-pending";
import { useDayName } from "../use-day-name";
import type { Group } from "../load";
import type { CalendarActivity } from "./calendar-activity";
import { FreeDay, FreeSlots } from "./free-slots";

/** The month on a desktop, in whole weeks. */
export function MonthGrid({
  group,
  month,
  today,
  byDay,
  position,
}: {
  group: Group;
  month: Day;
  today: Day;
  byDay: Map<Day, CalendarActivity[]>;
  /** Where the Calendar is open, to return there after proposing an Activity. */
  position: CalendarPosition;
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const dayName = useDayName();
  const weeks = monthOf(month);

  return (
    <FreeSlots days={weeks.flat().filter((day) => day >= today)} help={t("chooseDay")}>
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">
          {format.dateTime(dayToUtc(month), { timeZone: "UTC", month: "long", year: "numeric" })}
        </caption>
        <thead>
          <tr>
            {weeks[0]!.map((day) => (
              <th key={day} scope="col" className="p-2 text-left text-sm">
                {format.dateTime(dayToUtc(day), { timeZone: "UTC", weekday: "long" })}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              {week.map((day) => (
                <td
                  key={day}
                  className={`border-ink/15 relative h-28 border p-1 align-top ${isSameMonth(day, month) ? "" : "bg-ink/5"}`}
                >
                  {day >= today && (
                    <FreeDay
                      day={day}
                      label={t("proposeOn", {
                        date: dayName(day),
                      })}
                      href={proposeHref(group.id, day, { from: position })}
                    />
                  )}
                  <time
                    dateTime={day}
                    aria-current={day === today ? "date" : undefined}
                    className="aria-[current=date]:bg-ink pointer-events-none relative inline-flex size-7 items-center justify-center rounded-full text-sm font-semibold aria-[current=date]:text-white"
                  >
                    {format.dateTime(dayToUtc(day), { timeZone: "UTC", day: "numeric" })}
                  </time>
                  <ul className="pointer-events-none relative mt-1 grid gap-1">
                    {byDay.get(day)?.map((activity) => (
                      <li key={activity.id} className="pointer-events-auto">
                        <Link
                          href={activityHref(group.id, activity.id, { view: "month", date: day })}
                          className={`relative block rounded-md px-2 py-1 text-sm leading-tight hover:underline ${activityColors(activity)}`}
                        >
                          <time dateTime={activity.startsAt.toISOString()}>
                            {format.dateTime(activity.startsAt, {
                              timeZone: group.timezone,
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>{" "}
                          <strong
                            className={`line-clamp-2 wrap-anywhere ${activity.cancelledAt ? "line-through" : ""}`}
                          >
                            {activity.title}
                          </strong>
                          {activity.cancelledAt && <CancelledTag className="text-xs" />}
                          <LinkPending />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </FreeSlots>
  );
}
