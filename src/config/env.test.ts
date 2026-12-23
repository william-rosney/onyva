import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgres://user:secret@localhost:5432/onyva",
  APP_URL: "http://localhost:3000",
};

describe("parseEnv", () => {
  it("accepts a complete configuration", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it("names every invalid variable", () => {
    expect(() => parseEnv({ APP_URL: "nope" })).toThrow(/DATABASE_URL[\s\S]*APP_URL/);
  });

  it("does not leak the rejected value", () => {
    const parse = () => parseEnv({ ...valid, DATABASE_URL: "mysql://user:secret@localhost/onyva" });
    expect(parse).toThrow(/DATABASE_URL/);
    expect(parse).not.toThrow(/secret/);
  });
});
