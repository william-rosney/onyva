/** True for a name the runtime can display times in, such as "Europe/Paris". */
export function isTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** Kept because making one takes far longer than using it. */
const clocks = new Map<string, Intl.DateTimeFormat>();

function clockOf(timezone: string): Intl.DateTimeFormat {
  let clock = clocks.get(timezone);
  if (!clock) {
    clock = new Intl.DateTimeFormat("en", {
      timeZone: timezone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    clocks.set(timezone, clock);
  }
  return clock;
}

/** The wall-clock time of an instant in a timezone, encoded as if it were UTC. */
export function wallClock(instant: number, timezone: string): number {
  const parts = clockOf(timezone).formatToParts(instant);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour"),
    get("minute"),
    get("second"),
  );
}

/** The instant at which clocks in `timezone` show `time` ("HH:MM"), `days` days after `from`. */
export function localTimeOnDay(from: Date, days: number, time: string, timezone: string): Date {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const wanted = new Date(wallClock(from.getTime(), timezone));
  wanted.setUTCDate(wanted.getUTCDate() + days);
  wanted.setUTCHours(hours, minutes, 0, 0);

  return new Date(instantShowing(wanted.getTime(), timezone));
}

/**
 * The instant at which clocks in `timezone` show this date ("YYYY-MM-DD") and time ("HH:MM"), or
 * null when they skip it, as they do for an hour in spring.
 */
export function instantAt(day: string, time: string, timezone: string): Date | null {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  const instant = instantShowing(wanted, timezone);
  return wallClock(instant, timezone) === wanted ? new Date(instant) : null;
}

/** The instant of a wall-clock time encoded as if it were UTC. */
function instantShowing(wanted: number, timezone: string): number {
  // The offset depends on the instant we look for, so correct a first guess twice.
  let instant = wanted;
  for (let i = 0; i < 2; i++) instant += wanted - wallClock(instant, timezone);
  return instant;
}
