import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

const valid = {
  DATABASE_URL: "postgres://user:secret@localhost:5432/onyva",
  APP_URL: "http://localhost:3000",
  AUTH_SECRET: "a-secret-of-at-least-32-characters",
  TURNSTILE_SITE_KEY: "1x00000000000000000000BB",
  TURNSTILE_SECRET_KEY: "1x0000000000000000000000000000000AA",
  SMTP_URL: "smtp://localhost:1026",
  EMAIL_FROM: "Onyva <hello@onyva.example>",
};

describe("parseEnv", () => {
  it("accepts a complete configuration", () => {
    expect(parseEnv(valid)).toEqual({ ...valid, CLIENT_IP_HEADER: "x-forwarded-for" });
  });

  it("names every invalid variable", () => {
    expect(() => parseEnv({ APP_URL: "nope" })).toThrow(/DATABASE_URL[\s\S]*APP_URL/);
  });

  it("does not leak the rejected value", () => {
    const parse = () => parseEnv({ ...valid, DATABASE_URL: "mysql://user:secret@localhost/onyva" });
    expect(parse).toThrow(/DATABASE_URL/);
    expect(parse).not.toThrow(/secret/);
  });

  it("refuses the captcha's test key on a public address", () => {
    const parse = () => parseEnv({ ...valid, APP_URL: "https://onyva.example" });
    expect(parse).toThrow(/TURNSTILE_SECRET_KEY/);
  });

  it("refuses half of the Google credentials", () => {
    const google = { GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "secret" };
    expect(parseEnv({ ...valid, ...google })).toMatchObject(google);
    expect(() => parseEnv({ ...valid, GOOGLE_CLIENT_ID: "id" })).toThrow(/GOOGLE_CLIENT_SECRET/);
    expect(() => parseEnv({ ...valid, GOOGLE_CLIENT_SECRET: "secret" })).toThrow(
      /GOOGLE_CLIENT_ID/,
    );
  });
});
