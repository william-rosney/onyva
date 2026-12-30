import { useFormatter } from "next-intl";
import { dayToUtc, type Day } from "@/lib/calendar";

/** Names a day in full, such as "Thursday, December 31". */
export function useDayName() {
  const format = useFormatter();
  return (day: Day) =>
    format.dateTime(dayToUtc(day), {
      timeZone: "UTC",
      weekday: "long",
      day: "numeric",
      month: "long",
    });
}

/** Names the month around a day, such as "December 2026". */
export function useMonthName() {
  const format = useFormatter();
  return (day: Day) =>
    format.dateTime(dayToUtc(day), { timeZone: "UTC", month: "long", year: "numeric" });
}
