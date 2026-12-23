import { describe, expect, it } from "vitest";
import { searchIllustrations } from "./illustration-search";

describe("searchIllustrations", () => {
  it.each([
    ["resto", "meal"],
    ["DINER", "meal"],
    ["food", "meal"],
    ["Musées", "museum"],
    ["jeux de société", "games"],
    ["l'escalade", "climbing"],
    ["mountain", "hike"],
  ])("finds %s", (query, illustration) => {
    expect(searchIllustrations(query)).toContain(illustration);
  });

  it("needs every word to match", () => {
    expect(searchIllustrations("jazz concert")).toEqual(["concert"]);
    expect(searchIllustrations("jazz museum")).toEqual([]);
  });

  it("gives everything for an empty search, and nothing for an unknown word", () => {
    expect(searchIllustrations("  ")).toHaveLength(9);
    expect(searchIllustrations("xylophone")).toEqual([]);
  });
});
