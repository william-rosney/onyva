import { describe, expect, it } from "vitest";
import {
  addDays,
  addMonths,
  assignLanes,
  dayOf,
  minuteOfDay,
  monthOf,
  parseDay,
  shiftMonths,
  weekOf,
} from "./calendar";

const PARIS = "Europe/Paris";
const HALF_PAST_SEVEN_PM = 19 * 60 + 30;

describe("placing an instant in the Group's timezone", () => {
  it.each([
    ["the day before clocks go forward", "2026-03-28T18:30:00Z", "2026-03-28"],
    ["the day clocks go forward", "2026-03-29T17:30:00Z", "2026-03-29"],
    ["the day before clocks go back", "2026-10-24T17:30:00Z", "2026-10-24"],
    ["the day clocks go back", "2026-10-25T18:30:00Z", "2026-10-25"],
  ])("keeps 19:30 at 19:30 on %s", (_name, instant, day) => {
    expect(dayOf(new Date(instant), PARIS)).toBe(day);
    expect(minuteOfDay(new Date(instant), PARIS)).toBe(HALF_PAST_SEVEN_PM);
  });

  it("chooses the right day close to midnight on both sides of the change", () => {
    // 00:30 in Paris is 23:30 UTC the day before in winter, and 22:30 UTC in summer.
    expect(dayOf(new Date("2026-03-28T23:30:00Z"), PARIS)).toBe("2026-03-29");
    expect(dayOf(new Date("2026-03-29T22:30:00Z"), PARIS)).toBe("2026-03-30");
    expect(dayOf(new Date("2026-03-29T21:30:00Z"), PARIS)).toBe("2026-03-29");
    expect(minuteOfDay(new Date("2026-03-29T22:30:00Z"), PARIS)).toBe(30);
  });

  it("gives one instant a different day in another Group's timezone", () => {
    const instant = new Date("2026-06-10T23:00:00Z");
    expect(dayOf(instant, "Asia/Tokyo")).toBe("2026-06-11");
    expect(dayOf(instant, "America/New_York")).toBe("2026-06-10");
  });
});

describe("moving through the Calendar", () => {
  it("starts weeks on Monday, across a year and a clock change", () => {
    expect(weekOf("2027-01-03")).toEqual([
      "2026-12-28",
      "2026-12-29",
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(weekOf("2026-03-23")[6]).toBe("2026-03-29");
    expect(addDays("2026-03-29", 1)).toBe("2026-03-30");
  });

  it("never skips a short month", () => {
    expect(addMonths("2027-01-31", 1)).toBe("2027-02-01");
    expect(addMonths("2027-01-31", -1)).toBe("2026-12-01");
  });

  it("covers a month with whole weeks", () => {
    expect(monthOf("2027-02-15")).toHaveLength(4); // Exactly Monday 1st to Sunday 28th.
    const august = monthOf("2026-08-31");
    expect(august).toHaveLength(6);
    expect([august[0]![0], august[5]![6]]).toEqual(["2026-07-27", "2026-09-06"]);
  });

  it("accepts only real dates from the address", () => {
    expect(parseDay("2028-02-29")).toBe("2028-02-29");
    for (const value of ["2027-02-29", "2027-13-01", "27-01-01", "0000-01-01", "", undefined, []]) {
      expect(parseDay(value)).toBeNull();
    }
  });
});

describe("assignLanes", () => {
  it("shares the width only between Activities that overlap", () => {
    expect(
      assignLanes([
        { start: 600, end: 700 },
        { start: 100, end: 200 },
        { start: 150, end: 300 },
        { start: 200, end: 250 },
      ]),
    ).toEqual([
      { lane: 0, lanes: 1 },
      { lane: 0, lanes: 2 },
      { lane: 1, lanes: 2 },
      { lane: 0, lanes: 2 },
    ]);
  });
});

describe("shiftMonths", () => {
  it.each([
    ["2027-03-15", 1, "2027-04-15"],
    ["2027-01-31", 1, "2027-02-28"],
    ["2027-01-15", -1, "2026-12-15"],
    ["2027-03-31", -1, "2027-02-28"],
  ])("moves %s by %i month to %s", (day, count, expected) => {
    expect(shiftMonths(day, count)).toBe(expected);
  });
});
