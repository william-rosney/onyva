import { describe, expect, it } from "vitest";
import { instantAt, isTimezone, localTimeOnDay } from "./zoned-time";

describe("localTimeOnDay", () => {
  it("keeps the local time across a daylight saving change", () => {
    const from = new Date("2026-03-28T12:00:00Z"); // The clocks change on the 29th in Paris.
    expect(localTimeOnDay(from, 0, "19:30", "Europe/Paris").toISOString()).toBe(
      "2026-03-28T18:30:00.000Z",
    );
    expect(localTimeOnDay(from, 1, "19:30", "Europe/Paris").toISOString()).toBe(
      "2026-03-29T17:30:00.000Z",
    );
  });

  it("counts days from the date in the timezone, not in UTC", () => {
    const from = new Date("2026-06-10T23:00:00Z"); // Already the 11th in Tokyo.
    expect(localTimeOnDay(from, 0, "09:00", "Asia/Tokyo").toISOString()).toBe(
      "2026-06-11T00:00:00.000Z",
    );
  });
});

describe("instantAt", () => {
  it("reads a time on either side of a clock change", () => {
    expect(instantAt("2027-03-27", "19:30", "Europe/Paris")?.toISOString()).toBe(
      "2027-03-27T18:30:00.000Z",
    );
    expect(instantAt("2027-03-28", "19:30", "Europe/Paris")?.toISOString()).toBe(
      "2027-03-28T17:30:00.000Z",
    );
  });

  it("refuses a time the clocks skip, and accepts one they repeat", () => {
    expect(instantAt("2027-03-28", "02:30", "Europe/Paris")).toBeNull();
    expect(instantAt("2027-10-31", "02:30", "Europe/Paris")).not.toBeNull();
  });
});

describe("isTimezone", () => {
  it("tells a real timezone from anything else", () => {
    expect(isTimezone("America/Montreal")).toBe(true);
    expect(isTimezone("Etc/Unknown")).toBe(false);
    expect(isTimezone("")).toBe(false);
  });
});
