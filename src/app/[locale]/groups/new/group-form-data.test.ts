import { describe, expect, it } from "vitest";
import { readGroupForm } from "./group-form-data";

const complete = { name: "Cousins", memberName: "Ada", timezone: "Europe/Paris" };

function read(fields: Partial<typeof complete>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries({ ...complete, ...fields })) formData.set(name, value);
  return readGroupForm(formData);
}

describe("readGroupForm", () => {
  it("reads every field, without the spaces around", () => {
    expect(read({ name: "  Cousins " })).toEqual({ values: complete, input: complete });
  });

  it.each([
    [{ name: " " }, { name: "nameRequired" }],
    [{ name: "a".repeat(81) }, { name: "nameTooLong" }],
    [{ memberName: "" }, { memberName: "memberNameRequired" }],
    [{ memberName: "a".repeat(61) }, { memberName: "memberNameTooLong" }],
    [{ timezone: "" }, { timezone: "timezoneInvalid" }],
    [{ timezone: "Europe/Atlantis" }, { timezone: "timezoneInvalid" }],
  ])("says what is wrong in %j", (fields, errors) => {
    expect(read(fields).errors).toEqual(errors);
  });
});
