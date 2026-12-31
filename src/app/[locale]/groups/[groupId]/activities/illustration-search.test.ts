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
    ["plage", "beach"],
    ["beach", "beach"],
    ["balade à vélo", "bike"],
    ["bike", "bike"],
    ["football", "sport"],
    ["un café", "coffee"],
    ["coffee", "coffee"],
    ["anniversaire", "party"],
    ["birthday party", "party"],
    ["voyages", "travel"],
    ["trip", "travel"],
    ["swimming", "beach"],
    ["bicyclette", "bike"],
    ["soccer", "sport"],
    ["coffee shop", "coffee"],
    ["parties", "party"],
    ["road trip", "travel"],
  ])("finds %s", (query, illustration) => {
    expect(searchIllustrations(query)).toContain(illustration);
  });

  it("needs every word to match", () => {
    expect(searchIllustrations("jazz concert")).toEqual(["concert"]);
    expect(searchIllustrations("jazz museum")).toEqual([]);
  });

  it("gives everything for an empty search, and nothing for an unknown word", () => {
    expect(searchIllustrations("  ")).toHaveLength(15);
    expect(searchIllustrations("xylophone")).toEqual([]);
  });
});
