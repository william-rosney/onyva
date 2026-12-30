import { describe, expect, it } from "vitest";
import { readActivityForm } from "./activity-form-data";

const now = new Date("2027-03-20T12:00:00Z"); // 13:00 in Paris.
const complete = { title: "Dinner", date: "2027-03-28", time: "19:30" };

function read(fields: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries({ ...complete, ...fields })) {
    formData.set(name, value);
  }
  return readActivityForm(formData, "Europe/Paris", now);
}

describe("readActivityForm", () => {
  it("reads every field, in the Group's timezone", () => {
    const { input, errors } = read({
      description: "Mezze",
      place: "The Cedar",
      link: "example.com/menu",
      cost: "12,5",
      travel: "40",
      illustration: "meal",
    });
    expect(errors).toBeUndefined();
    expect(input).toEqual({
      title: "Dinner",
      description: "Mezze",
      startsAt: new Date("2027-03-28T17:30:00Z"), // Summer time began that morning.
      place: "The Cedar",
      link: "https://example.com/menu",
      costCents: 1250,
      travelMinutes: 40,
      illustration: "meal",
    });
  });

  it("needs only a title, a date and a time, and tells free from unknown", () => {
    expect(read({}).input).toMatchObject({ illustration: "generic", costCents: undefined });
    expect(read({ cost: "0" }).input).toMatchObject({ costCents: 0 });
  });

  it("reads an end, with the clock change between it and the start", () => {
    expect(
      read({ date: "2027-03-27", time: "18:00", endDate: "2027-03-28", endTime: "18:00" }).input,
    ).toMatchObject({
      startsAt: new Date("2027-03-27T17:00:00Z"),
      endsAt: new Date("2027-03-28T16:00:00Z"),
    });
    expect(read({ endDate: "", endTime: "" }).input?.endsAt).toBeUndefined();
  });

  it.each([
    [{ title: "  " }, { title: "titleRequired" }],
    [{ title: "a".repeat(121) }, { title: "titleTooLong" }],
    [{ description: "a".repeat(2001) }, { description: "descriptionTooLong" }],
    [{ place: "a".repeat(201) }, { place: "placeTooLong" }],
    [{ date: "" }, { date: "dateInvalid" }],
    [{ date: "2027-02-30" }, { date: "dateInvalid" }],
    [{ date: "2027-03-19" }, { date: "datePast" }],
    [{ time: "" }, { time: "timeInvalid" }],
    [{ time: "25:00" }, { time: "timeInvalid" }],
    [{ date: "2027-03-20", time: "12:59" }, { time: "timePast" }],
    [{ time: "02:30" }, { time: "timeSkipped" }],
    [{ endDate: "2027-03-28" }, { endTime: "timeInvalid" }],
    [{ endTime: "21:00" }, { endDate: "dateInvalid" }],
    [
      { endDate: "soon", endTime: "late" },
      { endDate: "dateInvalid", endTime: "timeInvalid" },
    ],
    [{ endDate: "2027-03-27", endTime: "21:00" }, { endDate: "endNotAfterStart" }],
    [{ endDate: "2027-03-28", endTime: "19:30" }, { endTime: "endNotAfterStart" }],
    [{ endDate: "2027-03-28", endTime: "18:00" }, { endTime: "endNotAfterStart" }],
    [{ date: "2027-03-27", endDate: "2027-03-28", endTime: "02:30" }, { endTime: "timeSkipped" }],
    [{ link: "javascript:alert(1)" }, { link: "linkInvalid" }],
    [{ link: "not a link" }, { link: "linkInvalid" }],
    [{ cost: "-5" }, { cost: "costInvalid" }],
    [{ cost: "ten" }, { cost: "costInvalid" }],
    [{ travel: "1.5" }, { travel: "travelInvalid" }],
    [
      { title: "", cost: "x", travel: "y" },
      { title: "titleRequired", cost: "costInvalid", travel: "travelInvalid" },
    ],
  ])("explains what is wrong in %j", (fields, expected) => {
    const { input, errors, values } = read(fields);
    expect(input).toBeUndefined();
    expect(errors).toEqual(expected);
    expect(values.date).toBe({ ...complete, ...fields }.date);
  });
});
