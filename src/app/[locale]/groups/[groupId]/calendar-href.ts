import { parseDay, parseTime, type Day, type Time } from "@/lib/calendar";

export type CalendarView = "week" | "month";
export type CalendarPosition = { view: CalendarView; date: Day | null };

type SearchParams = Record<string, string | string[] | undefined>;

/** Where the Calendar is open, kept in the address so that reload, back and sharing work. */
export function readPosition({ view, date }: SearchParams): CalendarPosition {
  return { view: view === "month" ? "month" : "week", date: parseDay(date) };
}

function withPosition(
  path: string,
  { view, date }: CalendarPosition,
  others: Record<string, string> = {},
) {
  const query = new URLSearchParams(others);
  if (view === "month") query.set("view", view);
  if (date) query.set("date", date);
  return query.size ? `${path}?${query}` : path;
}

export const calendarHref = (groupId: string, position: CalendarPosition) =>
  withPosition(`/groups/${groupId}`, position);

export const activityHref = (groupId: string, activityId: string, position: CalendarPosition) =>
  withPosition(`/groups/${groupId}/activities/${activityId}`, position);

/**
 * The form to propose an Activity, prefilled with a day and maybe a time. Leaving it returns to
 * `from`, which can be another day: a month also shows the ends of its neighbours.
 */
export function proposeHref(
  groupId: string,
  day: Day,
  { from = { view: "week", date: day }, time }: { from?: CalendarPosition; time?: Time } = {},
) {
  return withPosition(`/groups/${groupId}/activities/new`, from, {
    ...(day !== from.date && { day }),
    ...(time && { time }),
  });
}

/** What `proposeHref` prefills. Whatever is not a real day or time is ignored. */
export const readProposal = ({ day, date, time }: SearchParams) => ({
  day: parseDay(day) ?? parseDay(date),
  time: parseTime(time),
});

export const editHref = (groupId: string, activityId: string) =>
  `/groups/${groupId}/activities/${activityId}/edit`;
