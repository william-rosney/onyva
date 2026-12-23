import { parseDay, type Day } from "@/lib/calendar";

export type CalendarView = "week" | "month";
export type CalendarPosition = { view: CalendarView; date: Day | null };

type SearchParams = Record<string, string | string[] | undefined>;

/** Where the Calendar is open, kept in the address so that reload, back and sharing work. */
export function readPosition({ view, date }: SearchParams): CalendarPosition {
  return { view: view === "month" ? "month" : "week", date: parseDay(date) };
}

function withPosition(path: string, { view, date }: CalendarPosition) {
  const query = new URLSearchParams();
  if (view === "month") query.set("view", view);
  if (date) query.set("date", date);
  return query.size ? `${path}?${query}` : path;
}

export const calendarHref = (groupId: string, position: CalendarPosition) =>
  withPosition(`/groups/${groupId}`, position);

export const activityHref = (groupId: string, activityId: string, position: CalendarPosition) =>
  withPosition(`/groups/${groupId}/activities/${activityId}`, position);

/** The form to propose an Activity, prefilled with a date. */
export const proposeHref = (groupId: string, date: Day) =>
  withPosition(`/groups/${groupId}/activities/new`, { view: "week", date });

export const editHref = (groupId: string, activityId: string) =>
  `/groups/${groupId}/activities/${activityId}/edit`;
