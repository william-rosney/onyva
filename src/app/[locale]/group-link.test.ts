import { describe, expect, it } from "vitest";
import { afterSignIn, readGroupLink, signInHref } from "./group-link";

describe("readGroupLink", () => {
  it.each(["invitation", "takeover"] as const)("reads the token of %s", (kind) => {
    expect(readGroupLink({ [kind]: "aB3_-x" })).toEqual({ kind, token: "aB3_-x" });
  });

  it.each([undefined, "", ["a", "b"], "//evil.test", "../groups", "a?b", "a%2Fb", "a".repeat(65)])(
    "ignores %j, which could lead somewhere else",
    (value) => expect(readGroupLink({ invitation: value, takeover: value })).toBeNull(),
  );
});

describe("signing in", () => {
  it.each([
    ["invitation", "/sign-in?invitation=abc", "/invitations/abc"],
    ["takeover", "/sign-in?takeover=abc", "/takeovers/abc"],
  ] as const)("goes back to the link the person came with (%s)", (kind, there, back) => {
    expect(signInHref({ kind, token: "abc" })).toBe(there);
    expect(afterSignIn({ kind, token: "abc" })).toBe(back);
  });

  it("goes home without a link", () => {
    expect(signInHref(null)).toBe("/sign-in");
    expect(afterSignIn(null)).toBe("");
  });
});
