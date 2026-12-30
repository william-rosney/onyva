import { dayOf, MINUTES_PER_DAY, type Day, type Time } from "./calendar";
import { instantAt } from "./zoned-time";

export const SLOT_MINUTES = 30;

/** The times offered for a day, "HH:MM", from midnight. */
export const SLOT_TIMES: Time[] = Array.from(
  { length: MINUTES_PER_DAY / SLOT_MINUTES },
  (_, index) => new Date(index * SLOT_MINUTES * 60_000).toISOString().slice(11, 16),
);

/** The times of a day, "HH:MM", at which an Activity can still start in the Group's timezone. */
export function openSlots(day: Day, timezone: string, now: Date): Time[] {
  if (day < dayOf(now, timezone)) return [];
  return SLOT_TIMES.filter((time) => {
    const instant = instantAt(day, time, timezone);
    return instant !== null && instant > now;
  });
}
