import { dayOf, minuteOfDay, type Day } from "@/lib/calendar";
import type { Activity } from "../load";

/** An Activity with its date and clock time in the Group's timezone. */
export type CalendarActivity = Activity & { day: Day; minute: number };

export function placeOnCalendar(activity: Activity, timezone: string): CalendarActivity {
  return {
    ...activity,
    day: dayOf(activity.startsAt, timezone),
    minute: minuteOfDay(activity.startsAt, timezone),
  };
}

export const comingCount = ({ votes }: Pick<Activity, "votes">) =>
  votes.filter(({ answer }) => answer === "yes").length;
