"use client";

import { useRouter } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Link } from "@/i18n/navigation";
import { addDays, type Day, type Time } from "@/lib/calendar";
import { SLOT_MINUTES } from "@/lib/open-slots";
import { proposeHref, type CalendarPosition } from "../calendar-href";
import { LinkPending } from "../../../link-pending";

/** Where the keyboard starts in the week: the middle of the day. */
const NOON: Time = "12:00";

const slotId = (day: Day) => `slot-${day}`;

type FreeSlotsValue = {
  /** What makes a link the one of that day. Only one day is in the tab order. */
  linkProps: (day: Day) => {
    id: string;
    tabIndex: number;
    "aria-describedby": string;
    prefetch: false;
    onFocus: () => void;
  };
  time: Time;
  setTime: (time: Time) => void;
  moveBy: (from: Day, count: number) => void;
};
const FreeSlotsContext = createContext<FreeSlotsValue | null>(null);

function useFreeSlots() {
  const value = useContext(FreeSlotsContext);
  if (!value) throw new Error("Outside FreeSlots");
  return value;
}

/** Remembers the slot in hand, so that the free slots of the Calendar are a single tab stop. */
export function FreeSlots({
  days,
  help,
  children,
}: {
  days: Day[];
  /** Tells screen readers about the arrow keys. */
  help: string;
  children: ReactNode;
}) {
  const helpId = useId();
  useRefreshWhenSlotsPass();
  const [day, setDay] = useState(days[0]);
  const [time, setTime] = useState(NOON);

  function moveBy(from: Day, count: number) {
    const target = addDays(from, count);
    if (!days.includes(target)) return;
    setDay(target);
    document.getElementById(slotId(target))?.focus();
  }
  const tabStop = day && days.includes(day) ? day : days[0];
  const linkProps = (day: Day) => ({
    id: slotId(day),
    tabIndex: day === tabStop ? 0 : -1,
    "aria-describedby": helpId,
    prefetch: false as const,
    onFocus: () => setDay(day),
  });
  return (
    <FreeSlotsContext value={{ linkProps, time, setTime, moveBy }}>
      {children}
      <p id={helpId} hidden>
        {help}
      </p>
    </FreeSlotsContext>
  );
}

/** A page left open must not keep offering times gone by. */
function useRefreshWhenSlotsPass() {
  const router = useRouter();
  useEffect(() => {
    const length = SLOT_MINUTES * 60_000;
    let timer: ReturnType<typeof setTimeout>;
    function wait() {
      timer = setTimeout(
        () => {
          router.refresh();
          wait();
        },
        length - (Date.now() % length) + 1000,
      );
    }
    wait();
    return () => clearTimeout(timer);
  }, [router]);
}

/** Runs what an arrow key does here. With Alt and others, it belongs to the browser. */
function onArrow(event: KeyboardEvent, actions: Partial<Record<string, () => void>>) {
  const action = actions[event.key];
  if (!action || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  action();
}

const linkClass = "group absolute inset-x-0 -outline-offset-3";
const shownWhenChosen =
  "pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100";

type SlotTime = { time: Time; label: string; top: number };

/** The free part of a day of the week view: one link, to the half hour under the pointer. */
export function FreeTimes({
  groupId,
  position,
  day,
  label,
  slots,
  slotHeight,
}: {
  groupId: string;
  position: CalendarPosition;
  day: Day;
  label: string;
  /** In order of time. `top` is the distance from the top of the column. */
  slots: SlotTime[];
  slotHeight: number;
}) {
  const { linkProps, time, setTime, moveBy } = useFreeSlots();
  const first = slots[0];
  if (!first) return null;
  // A day may lack the time in hand: today starts late, and clocks skip an hour in spring.
  const index = Math.max(
    0,
    slots.findLastIndex((slot) => slot.time <= time),
  );
  const chosen = slots[index]!;

  function follow({ currentTarget, clientY }: PointerEvent) {
    const y = clientY - currentTarget.getBoundingClientRect().top + first!.top;
    setTime((slots.findLast(({ top }) => top <= y) ?? first!).time);
  }
  return (
    <Link
      {...linkProps(day)}
      href={proposeHref(groupId, day, { from: position, time: chosen.time })}
      onPointerMove={follow}
      onPointerDown={follow}
      onKeyDown={(event) =>
        onArrow(event, {
          ArrowUp: () => setTime(slots[Math.max(0, index - 1)]!.time),
          ArrowDown: () => setTime(slots[Math.min(slots.length - 1, index + 1)]!.time),
          ArrowLeft: () => moveBy(day, -1),
          ArrowRight: () => moveBy(day, 1),
        })
      }
      className={linkClass}
      style={{ top: first.top, height: slots.at(-1)!.top + slotHeight - first.top }}
    >
      <span className="sr-only">{label}</span>{" "}
      {/* Above the Activities, or the keyboard would choose a time that nobody sees. */}
      <span
        className={`bg-sky absolute inset-x-0.5 z-10 flex items-center rounded px-2 text-sm font-semibold ${shownWhenChosen}`}
        style={{ top: chosen.top - first.top, height: slotHeight }}
      >
        {chosen.label}
      </span>
      <LinkPending />
    </Link>
  );
}

/** The free part of a day of the month view. */
export function FreeDay({ day, label, href }: { day: Day; label: string; href: string }) {
  const { linkProps, moveBy } = useFreeSlots();

  return (
    <Link
      {...linkProps(day)}
      href={href}
      onKeyDown={(event) =>
        onArrow(event, {
          ArrowUp: () => moveBy(day, -7),
          ArrowDown: () => moveBy(day, 7),
          ArrowLeft: () => moveBy(day, -1),
          ArrowRight: () => moveBy(day, 1),
        })
      }
      className={`${linkClass} hover:bg-sky/40 inset-y-0`}
    >
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className={`absolute top-1 right-2 font-bold ${shownWhenChosen}`}>
        +
      </span>
      <LinkPending />
    </Link>
  );
}
