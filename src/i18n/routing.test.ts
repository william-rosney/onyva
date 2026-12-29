import { expect, test } from "vitest";
import { toLocale } from "./routing";

test("keeps a language of the site", () => {
  expect(toLocale("en")).toBe("en");
});

test.each(["de", "", null, undefined])("falls back to French for %j", (value) => {
  expect(toLocale(value)).toBe("fr");
});
