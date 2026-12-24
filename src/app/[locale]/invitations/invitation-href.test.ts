import { describe, expect, it } from "vitest";
import { afterSignIn, readToken } from "./invitation-href";

describe("readToken", () => {
  it("accepts a token", () => {
    expect(readToken("aB3_-x")).toBe("aB3_-x");
  });

  it.each([undefined, "", ["a", "b"], "//evil.test", "../groups", "a?b", "a%2Fb", "a".repeat(65)])(
    "ignores %j, which could lead somewhere else",
    (value) => expect(readToken(value)).toBeNull(),
  );
});

describe("afterSignIn", () => {
  it("goes back to the Invitation, or home", () => {
    expect(afterSignIn("abc")).toBe("/invitations/abc");
    expect(afterSignIn(null)).toBe("");
  });
});
