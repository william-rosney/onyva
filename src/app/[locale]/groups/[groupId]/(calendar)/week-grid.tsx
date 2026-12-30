import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { assignLanes, dayToUtc, minuteOfDay, MINUTES_PER_DAY, type Day } from "@/lib/calendar";
import { openSlots, SLOT_MINUTES } from "@/lib/open-slots";
import { activityColors } from "../activity-look";
import { activityHref, type CalendarPosition } from "../calendar-href";
import { CLOCK } from "../clock-format";
import { CancelledTag } from "../cancelled-tag";
import { LinkPending } from "../../../link-pending";
import { useDayName } from "../use-day-name";
import type { Group } from "../load";
import { useDuration } from "../use-duration";
import { ActivityTime } from "./activity-time";
import { comingCount, type CalendarActivity } from "./calendar-activity";
import { FreeSlots, FreeTimes } from "./free-slots";

const HOUR_HEIGHT = 48;
/** The height of a block without an end: room for its text. */
const BLOCK_MINUTES = 105;
/** The lowest block that can still be read and clicked: one line. */
const MIN_BLOCK_MINUTES = 30;
/** Below this, the title and time run together, and who is coming is left out. */
const COMPACT_MINUTES = 75;
/** Of `text-sm leading-tight`. */
const LINE_HEIGHT = 17.5;
const FIRST_HOUR = 8;
const px = (minutes: number) => (minutes / 60) * HOUR_HEIGHT;

/** People travel on the first day only. */
const travelStart = ({ minute, travelMinutes, cancelledAt, day, firstDay }: CalendarActivity) =>
  Math.max(0, minute - (cancelledAt || day > firstDay ? 0 : (travelMinutes ?? 0)));

const blockMinutes = ({ minute, endMinute }: CalendarActivity) =>
  endMinute === null ? BLOCK_MINUTES : Math.max(MIN_BLOCK_MINUTES, endMinute - minute);

/** The week on a desktop: one column per day, with the travel time hatched before each Activity. */
export function WeekGrid({
  group,
  week,
  today,
  byDay,
  position,
}: {
  group: Group;
  week: Day[];
  today: Day;
  byDay: Map<Day, CalendarActivity[]>;
  /** Where the Calendar is open, to return there after proposing an Activity. */
  position: CalendarPosition;
}) {
  const t = useTranslations("Calendar");
  const format = useFormatter();
  const dayName = useDayName();
  const duration = useDuration();

  const shown = week.flatMap((day) => byDay.get(day) ?? []);
  const firstHour = Math.min(FIRST_HOUR, ...shown.map((a) => Math.floor(travelStart(a) / 60)));
  const firstMinute = firstHour * 60;
  // A block that starts late in the evening still fits below midnight.
  const lastMinute = Math.max(MINUTES_PER_DAY, ...shown.map((a) => a.minute + blockMinutes(a)));
  const hours = Array.from({ length: 24 - firstHour }, (_, index) => firstHour + index);

  const now = new Date();
  const slotsByDay = new Map(
    week.map((day) => [
      day,
      openSlots(day, group.timezone, now)
        .map((time) => {
          const clock = new Date(`${day}T${time}:00Z`);
          return {
            time,
            top: px(minuteOfDay(clock, "UTC") - firstMinute),
            label: format.dateTime(clock, { timeZone: "UTC", ...CLOCK }),
          };
        })
        .filter(({ top }) => top >= 0),
    ]),
  );

  return (
    <FreeSlots days={week.filter((day) => slotsByDay.get(day)!.length > 0)} help={t("chooseSlot")}>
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
              end: activity.minute + blockMinutes(activity),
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
              <div
                className="relative"
                style={{
                  height: px(lastMinute - firstMinute),
                  background: `repeating-linear-gradient(rgb(27 16 48 / 0.15) 0 1px, transparent 1px ${HOUR_HEIGHT}px)`,
                }}
              >
                <FreeTimes
                  groupId={group.id}
                  position={position}
                  day={day}
                  label={t("proposeOn", {
                    date: dayName(day),
                  })}
                  slots={slotsByDay.get(day)!}
                  slotHeight={px(SLOT_MINUTES)}
                />
                <ul>
                  {activities.map((activity, index) => {
                    const { lane, lanes: laneCount } = lanes[index]!;
                    const start = travelStart(activity);
                    const minutes = blockMinutes(activity);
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
                          className={`relative block overflow-hidden rounded-lg px-2 text-sm leading-tight hover:underline ${minutes < BLOCK_MINUTES ? "py-0.5" : "py-2"} ${activityColors(activity)}`}
                          style={{ height: px(minutes) }}
                        >
                          <BlockText
                            activity={activity}
                            timezone={group.timezone}
                            minutes={minutes}
                          />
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
              </div>
            </section>
          );
        })}
      </div>
      <p className="mt-4 flex items-center gap-2 text-sm">
        <span aria-hidden="true" className="travel-hatching h-4 w-8 rounded" />
        {t("travelKey")}
      </p>
    </FreeSlots>
  );
}

function BlockText({
  activity,
  timezone,
  minutes,
}: {
  activity: CalendarActivity;
  timezone: string;
  /** The height of the block. */
  minutes: number;
}) {
  const t = useTranslations("Calendar");
  const title = (
    <strong className={`wrap-anywhere ${activity.cancelledAt ? "line-through" : ""}`}>
      {activity.title}
    </strong>
  );
  const coming = t("coming", { count: comingCount(activity) });

  if (minutes < COMPACT_MINUTES) {
    const lines = Math.floor((px(minutes) - 4) / LINE_HEIGHT);
    return (
      <span className="line-clamp-1" style={{ WebkitLineClamp: lines }}>
        {title} <ActivityTime activity={activity} timezone={timezone} />
        <span className="sr-only"> {activity.cancelledAt ? t("cancelled") : coming}</span>
      </span>
    );
  }
  return (
    <span className="flex flex-col items-start">
      <ActivityTime activity={activity} timezone={timezone} />
      <span className={minutes < BLOCK_MINUTES ? "line-clamp-1" : "line-clamp-2"}>{title}</span>
      {activity.cancelledAt ? <CancelledTag className="text-xs" /> : <span>{coming}</span>}
    </span>
  );
}
