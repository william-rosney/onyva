import { describe, expect, it } from "vitest";
import { openSlots } from "./open-slots";

const PARIS = "Europe/Paris";
const slots = (day: string, now: string, timezone = PARIS) =>
  openSlots(day, timezone, new Date(now));

describe("the half hours still open to a new Activity", () => {
  it("offers the whole of a day to come", () => {
    const open = slots("2026-06-11", "2026-06-10T10:00:00Z");
    expect(open).toHaveLength(48);
    expect(open.slice(0, 3)).toEqual(["00:00", "00:30", "01:00"]);
    expect(open.at(-1)).toBe("23:30");
  });

  it("offers nothing on a past day", () => {
    expect(slots("2026-06-09", "2026-06-10T10:00:00Z")).toEqual([]);
  });

  it("starts today after the current time in the Group's timezone", () => {
    // 14:30 in Paris: an Activity cannot start at this very moment.
    expect(slots("2026-06-10", "2026-06-10T12:30:00Z")[0]).toBe("15:00");
    expect(slots("2026-06-10", "2026-06-10T12:29:00Z")[0]).toBe("14:30");
    expect(slots("2026-06-10", "2026-06-10T12:30:00Z", "America/New_York")[0]).toBe("09:00");
    expect(slots("2026-06-10", "2026-06-10T21:45:00Z")).toEqual([]);
  });

  it("leaves out the hour the clocks skip", () => {
    const open = slots("2026-03-29", "2026-03-01T10:00:00Z");
    expect(open).toHaveLength(46);
    expect(open.slice(3, 5)).toEqual(["01:30", "03:00"]);
  });
});
