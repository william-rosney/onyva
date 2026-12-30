"use client";

import NextLink from "next/link";
import { useSearchParams } from "next/navigation";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Link } from "@/i18n/navigation";
import type { Day } from "@/lib/calendar";
import { proposeHref } from "../calendar-href";
import { LinkPending } from "../../../link-pending";

const daySectionId = (day: Day) => `day-${day}`;

const DayOnScreen = createContext<{ day: Day; jumpTo: (day: Day) => void } | null>(null);

function useDayOnScreen() {
  const value = useContext(DayOnScreen);
  if (!value) throw new Error("Outside DayOnScreenProvider");
  return value;
}

/**
 * Knows which day of the week list is on screen, for the strip and the + button. Until the person
 * scrolls, it is the day the address asks for, as long as it is in view.
 */
export function DayOnScreenProvider({
  week,
  day,
  children,
}: {
  week: Day[];
  /** The day the address asks for. */
  day: Day;
  children: ReactNode;
}) {
  const address = useSearchParams().toString();
  const [onScreen, setOnScreen] = useState<{ address: string; day: Day } | null>(null);
  /** The address at which the person scrolled. */
  const scrolledAt = useRef<string | null>(null);
  const jump = useRef<{ address: string; day: Day; hasArrived: boolean } | null>(null);

  // Runs again when the page is refreshed: `week` is then another array.
  useEffect(() => {
    function read() {
      if (jump.current) {
        if (isAtJumpTarget(jump.current.day)) jump.current.hasArrived = true;
        // Before it arrives, the page may still be moving from an earlier scroll.
        else if (jump.current.hasArrived || jump.current.address !== address) jump.current = null;
        if (jump.current) return;
      }
      const isAtRest = scrolledAt.current !== address;
      const next = isAtRest && isInView(day) ? day : readDayOnScreen(week);
      if (!next) return;
      setOnScreen((last) =>
        last?.address === address && last.day === next ? last : { address, day: next },
      );
    }
    function onScroll() {
      // Opening another week may bring the page back to its top. Nobody scrolled.
      if (window.scrollY > 0) scrolledAt.current = address;
      read();
    }
    // The browser may have restored the position of the page before this listens.
    const frame = requestAnimationFrame(read);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [address, day, week]);

  function jumpTo(target: Day) {
    jump.current = { address, day: target, hasArrived: isAtJumpTarget(target) };
    setOnScreen({ address, day: target });
  }

  return (
    <DayOnScreen value={{ day: onScreen?.address === address ? onScreen.day : day, jumpTo }}>
      {children}
    </DayOnScreen>
  );
}

const remainingScroll = () =>
  document.documentElement.scrollHeight - window.innerHeight - window.scrollY;

/** The top of the days, under the strip. `globals.css` leaves this space above a day jumped to. */
const topOfDays = () => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);

/** The last days cannot reach the top of the screen: a jump to them ends at the bottom of the page. */
function isAtJumpTarget(day: Day) {
  const section = document.getElementById(daySectionId(day));
  if (!section) return false;
  const distance = section.getBoundingClientRect().top - topOfDays();
  return Math.abs(distance) <= 2 || (distance > 0 && remainingScroll() <= 2);
}

/** Whether the name of the day is on screen, when the list is shown. */
function isInView(day: Day) {
  const section = document.getElementById(daySectionId(day));
  if (!section?.checkVisibility()) return false;
  const { top } = section.getBoundingClientRect();
  return top >= topOfDays() - 2 && top < window.innerHeight - 40;
}

/**
 * The last day to start above a line. The line is under the strip, then goes down to the bottom of
 * the screen with the end of the page, so that every day has its turn.
 */
function readDayOnScreen(week: Day[]): Day | undefined {
  const sections = week.flatMap((day) => {
    const section = document.getElementById(daySectionId(day));
    // Hidden on a desktop.
    return section?.checkVisibility() ? { day, top: section.getBoundingClientRect().top } : [];
  });
  const top = topOfDays() + 2;
  const height = window.innerHeight - top;
  const length = Math.min(height, remainingScroll() + window.scrollY);
  const progress = length > 0 ? Math.max(0, 1 - remainingScroll() / length) : 0;
  const line = top + height * progress;
  return (sections.findLast((section) => section.top <= line) ?? sections[0])?.day;
}

/**
 * A day of the strip, filled while it is on screen. Without `isLink`, when the week has no days to
 * jump to, it is only a label.
 */
export function StripDay({
  day,
  isLink,
  isToday,
  children,
}: {
  day: Day;
  isLink: boolean;
  isToday: boolean;
  children: ReactNode;
}) {
  const onScreen = useDayOnScreen();
  const props = {
    "aria-current": isToday ? ("date" as const) : undefined,
    className: `flex min-h-16 flex-col items-center justify-center rounded-xl border-2 text-sm leading-tight ${isToday ? "border-ink [&_strong]:underline" : "border-transparent"} ${day === onScreen.day ? "bg-ink text-white" : ""}`,
    children,
  };
  // Not a plain anchor: Next.js ignores Back after an address it did not set.
  return isLink ? (
    <NextLink href={`#${daySectionId(day)}`} onNavigate={() => onScreen.jumpTo(day)} {...props} />
  ) : (
    <span {...props} />
  );
}

/** The part of the list that the strip jumps to. */
export const DaySection = ({ day, ...props }: ComponentProps<"section"> & { day: Day }) => (
  <section id={daySectionId(day)} {...props} />
);

/** Proposes an Activity on the day on screen. The page leaves room for it under the list. */
export function ProposeButton({ groupId, label }: { groupId: string; label: string }) {
  const { day } = useDayOnScreen();
  return (
    <Link
      href={proposeHref(groupId, day)}
      aria-label={label}
      className="bg-ink fixed right-[calc(1.25rem+env(safe-area-inset-right))] bottom-[calc(1.25rem+env(safe-area-inset-bottom))] z-10 flex size-14 items-center justify-center rounded-full text-white shadow-lg ring-2 ring-white"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 stroke-current stroke-3">
        <path strokeLinecap="round" d="M12 5v14M5 12h14" />
      </svg>
      <LinkPending />
    </Link>
  );
}
