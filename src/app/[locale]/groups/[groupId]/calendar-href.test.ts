import { describe, expect, it } from "vitest";
import { proposeHref, readPosition, readProposal } from "./calendar-href";

const paramsOf = (href: string) => Object.fromEntries(new URL(href, "https://x.test").searchParams);

describe("the address of the form to propose an Activity", () => {
  it("carries the day and time chosen, apart from where the Calendar was open", () => {
    const from = { view: "month", date: "2026-12-15" } as const;
    const params = paramsOf(proposeHref("g", "2027-01-02", { from, time: "19:30" }));
    expect(readProposal(params)).toEqual({ day: "2027-01-02", time: "19:30" });
    expect(readPosition(params)).toEqual(from);
  });

  it("returns to the week of the day when nothing else is said", () => {
    const params = paramsOf(proposeHref("g", "2027-01-02"));
    expect(readProposal(params)).toEqual({ day: "2027-01-02", time: null });
    expect(readPosition(params)).toEqual({ view: "week", date: "2027-01-02" });
  });

  it.each(["25:00", "19:60", "7:30", "19:30:00", "noon", "", ["19:30", "20:00"], undefined])(
    "ignores the time %j",
    (time) => {
      expect(readProposal({ date: "2027-01-02", time })).toEqual({ day: "2027-01-02", time: null });
    },
  );

  it("ignores a day that does not exist", () => {
    expect(readProposal({ date: "2027-01-02", day: "2027-02-30" }).day).toBe("2027-01-02");
  });
});
