import { describe, expect, it } from "vitest";
import { writeCodeEmail } from "./code-email";

describe("writeCodeEmail", () => {
  it.each([
    ["fr", "012345 est votre code Onyva", "5 minutes et ne sert qu'une fois"],
    ["en", "012345 is your Onyva code", "5 minutes and works only once"],
  ] as const)("writes in %s, and keeps a leading zero", (locale, subject, validity) => {
    const email = writeCodeEmail({ code: "012345", locale });
    expect(email.subject).toBe(subject);
    expect(email.text).toContain("012345");
    expect(email.text).toContain(validity);
  });
});
