import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { assignLanes, dayToUtc, type Day } from "@/lib/calendar";
import { activityColors } from "../activity-look";
import { activityHref } from "../calendar-href";
import { CancelledTag } from "../cancelled-tag";
import { LinkPending } from "../../../link-pending";
import type { Group } from "../load";
import { useDuration } from "../use-duration";
import { comingCount, type CalendarActivity } from "./calendar-activity";

const HOUR_HEIGHT = 48;
/** Activities have no end time, so every block has the same height: room for its text. */
const BLOCK_MINUTES = 105;
const FIRST_HOUR = 8;
const px = (minutes: number) => (minutes / 60) * HOUR_HEIGHT;

const travelStart = ({ minute, travelMinutes, cancelledAt }: CalendarActivity) =>
  Math.max(0, minute - (cancelledAt ? 0 : (travelMinutes ?? 0)));

/** The week on a desktop: one column per day, with the travel time hatched before each Activity. */
export function WeekGrid({
  group,
  week,
  today,
  byDay,
}: {
  group: Group;
  week: Day[];
  today: Day;
  byDay: Map<Day, CalendarActivity[]>;
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const duration = useDuration();

  const shown = week.flatMap((day) => byDay.get(day) ?? []);
  const firstHour = Math.min(FIRST_HOUR, ...shown.map((a) => Math.floor(travelStart(a) / 60)));
  const firstMinute = firstHour * 60;
  // A block that starts late in the evening still fits below midnight.
  const lastMinute = Math.max(24 * 60, ...shown.map(({ minute }) => minute + BLOCK_MINUTES));
  const hours = Array.from({ length: 24 - firstHour }, (_, index) => firstHour + index);

  return (
    <>
      <div className="grid grid-cols-[3.5rem_repeat(7,minmax(0,1fr))]">
        <div aria-hidden="true" className="relative mt-14 text-sm">
          {hours.map((hour) => (
            <span
              key={hour}
              className="absolute right-2 -translate-y-1/2 whitespace-nowrap"
              style={{ top: px(hour * 60 - firstMinute) }}
            >
              {format.dateTime(new Date(Date.UTC(2000, 0, 1, hour)), {
                timeZone: "UTC",
                hour: "numeric",
              })}
            </span>
          ))}
        </div>
        {week.map((day) => {
          const activities = byDay.get(day) ?? [];
          const lanes = assignLanes(
            activities.map((activity) => ({
              start: travelStart(activity),
              end: activity.minute + BLOCK_MINUTES,
            })),
          );
          return (
            <section key={day} className="border-ink/15 border-l">
              <h3 className="flex h-14 items-center px-1 text-sm font-bold">
                <span
                  className={day === today ? "bg-ink rounded-full px-3 py-1 text-white" : "px-2"}
                >
                  {format.dateTime(dayToUtc(day), {
                    timeZone: "UTC",
                    weekday: "short",
                    day: "numeric",
                  })}
                  {day === today && <span className="sr-only"> ({t("today")})</span>}
                </span>
              </h3>
              <ul
                className="relative"
                style={{
                  height: px(lastMinute - firstMinute),
                  background: `repeating-linear-gradient(rgb(27 16 48 / 0.15) 0 1px, transparent 1px ${HOUR_HEIGHT}px)`,
                }}
              >
                {activities.map((activity, index) => {
                  const { lane, lanes: laneCount } = lanes[index]!;
                  const start = travelStart(activity);
                  return (
                    <li
                      key={activity.id}
                      className="absolute px-0.5"
                      style={{
                        top: px(start - firstMinute),
                        left: `${(lane / laneCount) * 100}%`,
                        width: `${100 / laneCount}%`,
                      }}
                    >
                      {start < activity.minute && (
                        <div
                          aria-hidden="true"
                          className="travel-hatching rounded-t"
                          style={{ height: px(activity.minute - start) }}
                        />
                      )}
                      <Link
                        href={activityHref(group.id, activity.id, { view: "week", date: day })}
                        className={`relative flex flex-col items-start overflow-hidden rounded-lg p-2 text-sm leading-tight hover:underline ${activityColors(activity)}`}
                        style={{ height: px(BLOCK_MINUTES) }}
                      >
                        <time dateTime={activity.startsAt.toISOString()}>
                          {format.dateTime(activity.startsAt, {
                            timeZone: group.timezone,
                            hour: "numeric",
                            minute: "2-digit",
                          })}
                        </time>
                        <strong
                          className={`line-clamp-2 wrap-anywhere ${activity.cancelledAt ? "line-through" : ""}`}
                        >
                          {activity.title}
                        </strong>
                        {activity.cancelledAt ? (
                          <CancelledTag className="text-xs" />
                        ) : (
                          <span>{t("coming", { count: comingCount(activity) })}</span>
                        )}
                        {start < activity.minute && (
                          <span className="sr-only">
                            {t("travel", { duration: duration(activity.travelMinutes!) })}
                          </span>
                        )}
                        <LinkPending />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm">
        <span aria-hidden="true" className="travel-hatching h-4 w-8 rounded" />
        {t("travelKey")}
      </p>
    </>
  );
}
