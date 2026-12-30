import type { Locale } from "next-intl";
import { parseDay, parseTime, type Day, type Time } from "./calendar";

/**
 * Reads a date typed in the order of the language: day first in French, month first in English.
 * Separators are optional, because the number pad of a phone may have none.
 */
export function readTypedDay(text: string, locale: Locale): Day | null {
  const typed = text.trim();
  const parts =
    /^(\d{1,2})[\s/.-]+(\d{1,2})[\s/.-]+(\d{4}|\d\d)$/.exec(typed) ??
    /^(\d\d)(\d\d)(\d{4}|\d\d)$/.exec(typed);
  if (!parts) return parseDay(typed);
  const [, first = "", second = "", year = ""] = parts;
  const [day, month] = locale === "fr" ? [first, second] : [second, first];
  return parseDay(`${year.padStart(4, "20")}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`);
}

/** Reads a time typed on 24 or 12 hours, such as "19:45", "19h45", "1945" or "7:45 PM". */
export function readTypedTime(text: string): Time | null {
  const typed = text.toLowerCase().replace(/[\s.]/g, "");
  const parts = /^(\d{1,2})[:h]?(\d\d)?(am|pm)?$/.exec(typed);
  if (!parts) return null;
  const [, hourText, minutes = "00", half] = parts;
  let hour = Number(hourText);
  if (half) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (half === "pm" ? 12 : 0);
  }
  return parseTime(`${String(hour).padStart(2, "0")}:${minutes}`);
}

/** A date as the language writes it in figures. */
export function showDay(value: Day, locale: Locale): string {
  const [year, month, day] = value.split("-");
  return locale === "fr" ? `${day}/${month}/${year}` : `${month}/${day}/${year}`;
}

/** A time as the language writes it: on 24 hours in French, on 12 in English. */
export function showTime(value: Time, locale: Locale): string {
  if (locale === "fr") return value;
  const [hours, minutes] = value.split(":");
  const hour = Number(hours);
  return `${hour % 12 || 12}:${minutes} ${hour < 12 ? "AM" : "PM"}`;
}
