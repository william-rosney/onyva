"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { flushSync } from "react-dom";
import {
  addDays,
  addMonths,
  dayToUtc,
  isSameMonth,
  monthOf,
  shiftMonths,
  weekOf,
  type Day,
} from "@/lib/calendar";
import { readTypedDay, showDay } from "@/lib/typed-date";
import { outlineButtonClass } from "../../../button";
import { useDayName, useMonthName } from "../use-day-name";
import { PickerIcon, pickerClass, TypedInput, type TypedFieldProps } from "./typed-input";

/** A date, typed or picked from a month. Days before `min` cannot be picked. */
export function DateField({
  today,
  min = today,
  pickLabel,
  ...props
}: TypedFieldProps & {
  today: Day;
  min?: Day;
  /** Hears the date each time it changes, or null when it cannot be read. */
  onValue?: (day: Day | null) => void;
}) {
  return (
    <TypedInput
      {...props}
      read={readTypedDay}
      show={showDay}
      inputMode="numeric"
      picker={(value, pick) => (
        <DayPicker label={pickLabel} value={value} today={today} min={min} onPick={pick} />
      )}
    />
  );
}

function DayPicker({
  label,
  value,
  today,
  min,
  onPick,
}: {
  label: string;
  value: Day | null;
  today: Day;
  min: Day;
  onPick: (day: Day) => void;
}) {
  const t = useTranslations("ActivityForm");
  const format = useFormatter();
  const dayName = useDayName();
  const monthName = useMonthName();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  /** The day the keyboard is on, while the month is open. */
  const [current, setCurrent] = useState<Day | null>(null);

  const allowed = (day: Day) => (day < min ? min : day);
  function moveTo(day: Day) {
    flushSync(() => setCurrent(allowed(day)));
    dialog.current?.querySelector<HTMLElement>("td [tabindex='0']")?.focus();
  }
  function open() {
    flushSync(() => setCurrent(allowed(value ?? min)));
    dialog.current?.showModal();
    moveTo(value ?? min);
  }
  function onKeyDown(event: KeyboardEvent) {
    if (!current || event.altKey || event.ctrlKey || event.metaKey) return;
    const week = weekOf(current);
    const target: Record<string, Day | undefined> = {
      ArrowLeft: addDays(current, -1),
      ArrowRight: addDays(current, 1),
      ArrowUp: addDays(current, -7),
      ArrowDown: addDays(current, 7),
      Home: week[0],
      End: week[6],
      PageUp: shiftMonths(current, -1),
      PageDown: shiftMonths(current, 1),
    };
    const day = target[event.key];
    if (!day) return;
    event.preventDefault();
    moveTo(day);
  }

  const weeks = current ? monthOf(current) : [];
  return (
    <>
      <button
        type="button"
        aria-label={label}
        aria-haspopup="dialog"
        onClick={open}
        className={`${pickerClass} -outline-offset-4`}
      >
        <PickerIcon path="M4 6h16v14H4zM4 10.5h16M8 3.5V6M16 3.5V6" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        // The event comes late: the month may already be open again.
        onClose={(event) => !event.currentTarget.open && setCurrent(null)}
        // The dialog itself is only touched outside its content.
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
        className="border-ink text-ink backdrop:bg-ink/50 m-auto w-[min(24rem,calc(100vw-2rem))] rounded-2xl border-2 bg-white"
      >
        {current && (
          <div className="p-3">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-label={t("previousMonth")}
                // Not `disabled`, which would drop the focus of the keyboard that got here.
                aria-disabled={isSameMonth(current, min)}
                onClick={() => setCurrent(allowed(addMonths(current, -1)))}
                className="grid size-12 place-items-center rounded-full aria-disabled:opacity-30"
              >
                <PickerIcon path="m15 5-7 7 7 7" />
              </button>
              <h2
                id={titleId}
                aria-live="polite"
                className="font-display font-semibold first-letter:uppercase"
              >
                {monthName(current)}
              </h2>
              <button
                type="button"
                aria-label={t("nextMonth")}
                onClick={() => setCurrent(addMonths(current, 1))}
                className="grid size-12 place-items-center rounded-full"
              >
                <PickerIcon path="m9 5 7 7-7 7" />
              </button>
            </div>
            <table
              role="grid"
              aria-labelledby={titleId}
              onKeyDown={onKeyDown}
              className="mt-2 w-full table-fixed"
            >
              <thead>
                <tr>
                  {weeks[0]?.map((day) => (
                    <th key={day} scope="col" className="pb-1 text-sm font-semibold">
                      {format.dateTime(dayToUtc(day), { timeZone: "UTC", weekday: "short" })}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week) => (
                  <tr key={week[0]}>
                    {week.map((day) =>
                      isSameMonth(day, current) ? (
                        <td key={day} aria-selected={day === value} className="p-0.5">
                          <button
                            type="button"
                            aria-label={dayName(day)}
                            aria-current={day === today ? "date" : undefined}
                            disabled={day < min}
                            tabIndex={day === current ? 0 : -1}
                            onClick={() => {
                              onPick(day);
                              dialog.current?.close();
                            }}
                            className={`min-h-11 w-full rounded-lg font-semibold disabled:font-normal disabled:opacity-40 ${
                              day === value ? "bg-ink text-white" : "enabled:hover:bg-sun"
                            } ${day === today ? "underline decoration-2 underline-offset-4" : ""}`}
                          >
                            {format.dateTime(dayToUtc(day), { timeZone: "UTC", day: "numeric" })}
                          </button>
                        </td>
                      ) : (
                        <td key={day} />
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
            <button
              type="button"
              onClick={() => dialog.current?.close()}
              className={`${outlineButtonClass} mt-3 w-full`}
            >
              {t("closePicker")}
            </button>
          </div>
        )}
      </dialog>
    </>
  );
}
