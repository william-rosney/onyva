import { useFormatter, useTranslations } from "next-intl";
import { CLOCK } from "../clock-format";
import type { CalendarActivity } from "./calendar-activity";

/**
 * When an Activity takes place, on one of its days: its start, then "until" its end on the days
 * after. Its end is always there for a screen reader, and shown beside the start on demand.
 */
export function ActivityTime({
  activity: { startsAt, endsAt, day, firstDay, lastDay },
  timezone,
  showsEnd = false,
}: {
  activity: CalendarActivity;
  timezone: string;
  showsEnd?: boolean;
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const clock = { timeZone: timezone, ...CLOCK };
  const start = <time dateTime={startsAt.toISOString()}>{format.dateTime(startsAt, clock)}</time>;
  if (!endsAt) return start;

  const endsThisDay = day === lastDay;
  const end = format.dateTime(
    endsAt,
    endsThisDay ? clock : { ...clock, weekday: "short", day: "numeric", month: "short" },
  );
  const until = t(endsThisDay ? "until" : "untilDate", { end });
  if (day > firstDay) {
    return (
      <time dateTime={endsAt.toISOString()} className="inline-block first-letter:uppercase">
        {until}
      </time>
    );
  }
  return (
    <span>
      {start}
      {showsEnd && <span aria-hidden="true"> – {end}</span>}
      <span className="sr-only"> {until}</span>
    </span>
  );
}
