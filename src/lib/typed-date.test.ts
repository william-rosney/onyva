import { describe, expect, test } from "vitest";
import { readTypedDay, readTypedTime, showDay, showTime } from "./typed-date";

describe("a typed date", () => {
  test.each([
    ["fr", "31/12/2026", "2026-12-31"],
    ["fr", "1/2/2027", "2027-02-01"],
    ["en", "1/2/2027", "2027-01-02"],
    ["en", "12/31/2026", "2026-12-31"],
    ["fr", " 31.12.26 ", "2026-12-31"],
    ["fr", "31 12 2026", "2026-12-31"],
    ["fr", "31122026", "2026-12-31"],
    ["en", "123126", "2026-12-31"],
    ["fr", "2026-12-31", "2026-12-31"],
  ] as const)("in %s, %j is %s", (locale, text, day) => {
    expect(readTypedDay(text, locale)).toBe(day);
  });

  test.each([
    ["en", "31/12/2026"],
    ["fr", "12/31/2026"],
    ["fr", "29/02/2027"],
    ["fr", "demain"],
    ["fr", ""],
  ] as const)("in %s, %j is not a date", (locale, text) => {
    expect(readTypedDay(text, locale)).toBeNull();
  });

  test("is shown in the order of the language", () => {
    expect(showDay("2027-02-01", "fr")).toBe("01/02/2027");
    expect(showDay("2027-02-01", "en")).toBe("02/01/2027");
  });
});

describe("a typed time", () => {
  test.each([
    ["19:45", "19:45"],
    ["19h45", "19:45"],
    ["19 h 45", "19:45"],
    ["19h", "19:00"],
    ["1945", "19:45"],
    ["945", "09:45"],
    ["9", "09:00"],
    ["7:45 PM", "19:45"],
    ["7:45 p.m.", "19:45"],
    ["7pm", "19:00"],
    ["12 AM", "00:00"],
    ["12:30 pm", "12:30"],
  ])("%j is %s", (text, time) => {
    expect(readTypedTime(text)).toBe(time);
  });

  test.each(["", "24:00", "19:60", "13 PM", "0 am", "soon", "194"])("%j is not a time", (text) => {
    expect(readTypedTime(text)).toBeNull();
  });

  test("is shown on 24 hours in French and 12 in English", () => {
    expect(["00:05", "12:00", "19:45"].map((time) => showTime(time, "fr"))).toEqual([
      "00:05",
      "12:00",
      "19:45",
    ]);
    expect(["00:05", "12:00", "19:45"].map((time) => showTime(time, "en"))).toEqual([
      "12:05 AM",
      "12:00 PM",
      "7:45 PM",
    ]);
  });
});
