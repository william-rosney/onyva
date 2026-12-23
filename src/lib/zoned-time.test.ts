import { describe, expect, it } from "vitest";
import { isTimezone, localTimeOnDay } from "./zoned-time";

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

describe("isTimezone", () => {
  it("tells a real timezone from anything else", () => {
    expect(isTimezone("America/Montreal")).toBe(true);
    expect(isTimezone("Etc/Unknown")).toBe(false);
    expect(isTimezone("")).toBe(false);
  });
});
