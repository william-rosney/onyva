import { dayOf, minuteOfDay, MINUTES_PER_DAY, type Day } from "@/lib/calendar";
import type { Activity } from "../load";

/** An Activity on one of the days it covers, with clock times in the Group's timezone. */
export type CalendarActivity = Activity & {
  day: Day;
  firstDay: Day;
  lastDay: Day;
  /** When it starts on this day, in minutes since midnight: 0 when it began on an earlier one. */
  minute: number;
  /** When it ends on this day: 24 hours when it goes on after it. Null without an end. */
  endMinute: number | null;
};

/** The first and last day an Activity covers. One that ends at midnight does not reach the next. */
function daysOf({ startsAt, endsAt }: Activity, timezone: string) {
  const firstDay = dayOf(startsAt, timezone);
  return { firstDay, lastDay: endsAt ? dayOf(new Date(endsAt.getTime() - 1), timezone) : firstDay };
}

/** The Activities of each of these days, in order of time. Days without any are left out. */
export function placeOnDays(
  activities: Activity[],
  days: Day[],
  timezone: string,
): Map<Day, CalendarActivity[]> {
  const spans = activities.map((activity) => ({ activity, ...daysOf(activity, timezone) }));
  const placed = days.flatMap((day) =>
    spans
      .filter(({ firstDay, lastDay }) => firstDay <= day && day <= lastDay)
      .map(({ activity, firstDay, lastDay }): CalendarActivity => {
        const { startsAt, endsAt } = activity;
        const endsToday = endsAt && dayOf(endsAt, timezone) === day;
        return {
          ...activity,
          day,
          firstDay,
          lastDay,
          minute: day === firstDay ? minuteOfDay(startsAt, timezone) : 0,
          endMinute: endsAt && (endsToday ? minuteOfDay(endsAt, timezone) : MINUTES_PER_DAY),
        };
      })
      .sort((a, b) => a.minute - b.minute),
  );
  return Map.groupBy(placed, ({ day }) => day);
}

export const comingCount = ({ votes }: Pick<Activity, "votes">) =>
  votes.filter(({ answer }) => answer === "yes").length;
