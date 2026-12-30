import { describe, expect, it } from "vitest";
import type { Activity } from "../load";
import { placeOnDays } from "./calendar-activity";

const PARIS = "Europe/Paris";
const week = ["2027-03-26", "2027-03-27", "2027-03-28", "2027-03-29"];

function place(...times: [startsAt: string, endsAt?: string][]) {
  const activities = times.map(([startsAt, endsAt], index) => ({
    id: String(index),
    startsAt: new Date(startsAt),
    endsAt: endsAt ? new Date(endsAt) : null,
  }));
  const byDay = placeOnDays(activities as Activity[], week, PARIS);
  return [...byDay].map(([day, placed]) => [
    day,
    ...placed.map(({ id, minute, endMinute }) => ({ id, minute, endMinute })),
  ]);
}

describe("placeOnDays", () => {
  it("leaves an Activity without an end on its first day", () => {
    expect(place(["2027-03-27T18:30:00Z"])).toEqual([
      ["2027-03-27", { id: "0", minute: 1170, endMinute: null }],
    ]);
  });

  it("puts one that passes midnight on both days", () => {
    expect(place(["2027-03-26T21:00:00Z", "2027-03-27T01:00:00Z"])).toEqual([
      ["2027-03-26", { id: "0", minute: 1320, endMinute: 1440 }],
      ["2027-03-27", { id: "0", minute: 0, endMinute: 120 }],
    ]);
  });

  it("does not reach the day after when it ends at midnight", () => {
    expect(place(["2027-03-26T21:00:00Z", "2027-03-26T23:00:00Z"])).toEqual([
      ["2027-03-26", { id: "0", minute: 1320, endMinute: 1440 }],
    ]);
  });

  it("covers every day of a weekend, across a clock change", () => {
    // From Friday 18:00 to Sunday 16:00 in Paris. Clocks go forward on Sunday.
    expect(place(["2027-03-26T17:00:00Z", "2027-03-28T14:00:00Z"])).toEqual([
      ["2027-03-26", { id: "0", minute: 1080, endMinute: 1440 }],
      ["2027-03-27", { id: "0", minute: 0, endMinute: 1440 }],
      ["2027-03-28", { id: "0", minute: 0, endMinute: 960 }],
    ]);
  });

  it("shows only the days asked for", () => {
    expect(place(["2027-03-01T17:00:00Z", "2027-03-26T09:00:00Z"])).toEqual([
      ["2027-03-26", { id: "0", minute: 0, endMinute: 600 }],
    ]);
  });

  it("lists what goes on from the day before first", () => {
    const [, saturday] = place(
      ["2027-03-26T21:00:00Z", "2027-03-27T01:00:00Z"],
      ["2027-03-27T08:00:00Z"],
    );
    expect(saturday).toMatchObject(["2027-03-27", { id: "0" }, { id: "1" }]);
  });
});
