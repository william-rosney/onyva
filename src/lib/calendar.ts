import { wallClock } from "./zoned-time";

/** A date on the Calendar, "YYYY-MM-DD", with no time and no timezone. */
export type Day = string;

/** A time on the clock, "HH:MM", with no date and no timezone. */
export type Time = string;

const MINUTE = 60_000;
export const MINUTES_PER_DAY = 24 * 60;
const toDay = (utc: Date): Day => utc.toISOString().slice(0, 10);

/** Midnight UTC on that date. Format it with `timeZone: "UTC"` to display the date unchanged. */
export const dayToUtc = (day: Day) => new Date(`${day}T00:00:00Z`);

/** Reads a date from the address, or returns null when it is not a real one. */
export function parseDay(value: unknown): Day | null {
  if (typeof value !== "string" || !/^(19|20|21)\d\d-\d\d-\d\d$/.test(value)) return null;
  const date = dayToUtc(value);
  return !Number.isNaN(date.getTime()) && toDay(date) === value ? value : null;
}

/** Reads a time, "HH:MM", or returns null when it is not a real one. */
export const parseTime = (value: unknown): Time | null =>
  typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;

/** The date an instant falls on in a timezone. */
export function dayOf(instant: Date, timezone: string): Day {
  return toDay(new Date(wallClock(instant.getTime(), timezone)));
}

/** Minutes shown on the clock since midnight, whatever hour the clocks skipped or repeated. */
export function minuteOfDay(instant: Date, timezone: string): number {
  return (wallClock(instant.getTime(), timezone) / MINUTE) % MINUTES_PER_DAY;
}

/** The time an instant falls on in a timezone, "HH:MM". */
export function timeOf(instant: Date, timezone: string): Time {
  return new Date(wallClock(instant.getTime(), timezone)).toISOString().slice(11, 16);
}

export function addDays(day: Day, count: number): Day {
  const date = dayToUtc(day);
  date.setUTCDate(date.getUTCDate() + count);
  return toDay(date);
}

/** The first day of the month `count` months away. */
export function addMonths(day: Day, count: number): Day {
  const date = dayToUtc(day);
  date.setUTCMonth(date.getUTCMonth() + count, 1);
  return toDay(date);
}

/** The same date `count` months away, or the last day of a month that is too short. */
export function shiftMonths(day: Day, count: number): Day {
  const lastDay = addDays(addMonths(day, count + 1), -1);
  const sameDate = `${lastDay.slice(0, 7)}${day.slice(7)}`;
  return sameDate < lastDay ? sameDate : lastDay;
}

/** The seven days of the week around `day`, from Monday. */
export function weekOf(day: Day): Day[] {
  const monday = addDays(day, -((dayToUtc(day).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

export const isSameMonth = (a: Day, b: Day) => a.slice(0, 7) === b.slice(0, 7);

/** The whole weeks that cover the month around `day`. */
export function monthOf(day: Day): Day[][] {
  const weeks: Day[][] = [];
  let week = weekOf(addMonths(day, 0));
  do {
    weeks.push(week);
    week = weekOf(addDays(week[0]!, 7));
  } while (isSameMonth(week[0]!, day));
  return weeks;
}

/** Places overlapping spans side by side: each gets a lane, out of the lanes its cluster needs. */
export function assignLanes(
  spans: { start: number; end: number }[],
): { lane: number; lanes: number }[] {
  const placed = spans.map(() => ({ lane: 0, lanes: 1 }));
  const order = spans.map((_, index) => index).sort((a, b) => spans[a]!.start - spans[b]!.start);

  let cluster: number[] = [];
  let laneEnds: number[] = [];
  const closeCluster = () => {
    for (const index of cluster) placed[index]!.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const index of order) {
    const { start, end } = spans[index]!;
    if (laneEnds.every((laneEnd) => laneEnd <= start)) closeCluster();
    const free = laneEnds.findIndex((laneEnd) => laneEnd <= start);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = end;
    placed[index]!.lane = lane;
    cluster.push(index);
  }
  closeCluster();
  return placed;
}
