import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { addDays, addMonths, dayToUtc, weekOf, type Day } from "@/lib/calendar";
import { useMonthName } from "../use-day-name";
import { calendarHref, type CalendarView } from "../calendar-href";
import { LinkPending } from "../../../link-pending";

const buttonBase =
  "border-ink relative inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border-2 font-semibold";

/** Names the week or month on screen and moves to another one. */
export function PeriodNav({
  groupId,
  view,
  day,
  today,
  hasViews = false,
  isCompact = false,
}: {
  groupId: string;
  view: CalendarView;
  day: Day;
  today: Day;
  hasViews?: boolean;
  /** Fits a week on one line of a phone. The year is left to the days under it, and read aloud. */
  isCompact?: boolean;
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const monthName = useMonthName();
  const week = weekOf(day);
  const step = (count: number) =>
    view === "week" ? addDays(day, 7 * count) : addMonths(day, count);
  const [monday, sunday] = [dayToUtc(week[0]!), dayToUtc(week[6]!)];
  const formatShortWeek = () => {
    const options = { timeZone: "UTC", day: "numeric", month: "short" } as const;
    // A range over two years always names them, which takes too much room.
    return monday.getUTCFullYear() === sunday.getUTCFullYear()
      ? format.dateTimeRange(monday, sunday, options)
      : `${format.dateTime(monday, options)} – ${format.dateTime(sunday, options)}`;
  };
  const title =
    view === "week"
      ? format.dateTimeRange(monday, sunday, {
          timeZone: "UTC",
          day: "numeric",
          month: "long",
          year: "numeric",
        })
      : monthName(day);
  const button = `${buttonBase} ${isCompact ? "px-2 text-sm" : "px-4"}`;
  const go = (label: string, date: Day, children: ReactNode) => (
    <Link href={calendarHref(groupId, { view, date })} className={button} aria-label={label}>
      {children}
      <LinkPending />
    </Link>
  );

  return (
    <div className={`flex flex-wrap items-center gap-2 pb-4 ${isCompact ? "px-5" : ""}`}>
      <h2 className={`mr-auto font-bold ${isCompact ? "whitespace-nowrap" : "text-xl"}`}>
        {isCompact ? (
          <>
            <span aria-hidden="true">{formatShortWeek()}</span>
            <span className="sr-only">{title}</span>
          </>
        ) : (
          title
        )}
      </h2>
      {hasViews && (
        <nav aria-label={t("views")} className="bg-ink/10 mr-4 flex rounded-full p-1">
          {(["week", "month"] as const).map((option) => (
            <Link
              key={option}
              href={calendarHref(groupId, { view: option, date: day })}
              aria-current={option === view ? "page" : undefined}
              className="aria-[current=page]:bg-ink relative inline-flex min-h-11 items-center rounded-full px-5 font-semibold aria-[current=page]:text-white"
            >
              {t(option)}
              <LinkPending />
            </Link>
          ))}
        </nav>
      )}
      <nav aria-label={t("period")} className={`flex shrink-0 ${isCompact ? "gap-1" : "gap-2"}`}>
        {go(
          t(view === "week" ? "previousWeek" : "previousMonth"),
          step(-1),
          <span aria-hidden="true">←</span>,
        )}
        <Link href={calendarHref(groupId, { view, date: today })} className={button}>
          {t("today")}
          <LinkPending />
        </Link>
        {go(
          t(view === "week" ? "nextWeek" : "nextMonth"),
          step(1),
          <span aria-hidden="true">→</span>,
        )}
      </nav>
    </div>
  );
}
