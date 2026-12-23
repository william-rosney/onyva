import { describe, expect, it } from "vitest";
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

function keys(value: unknown, path = ""): string[] {
  if (typeof value !== "object" || value === null) return [path];
  return Object.entries(value).flatMap(([key, child]) =>
    keys(child, path ? `${path}.${key}` : key),
  );
}

describe("messages", () => {
  it("has the same keys in French and in English", () => {
    expect(keys(en).sort()).toEqual(keys(fr).sort());
  });
});
