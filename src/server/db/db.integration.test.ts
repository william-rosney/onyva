import { afterAll, describe, expect, inject, it, vi } from "vitest";
import { createDb } from "./client";
import { isDatabaseUp } from "./health";
import { runMigrations } from "./run-migrations";
import { groups } from "./schema";

const db = createDb(inject("databaseUrl"));
afterAll(() => db.$client.end());

describe("database", () => {
  it("stores a Group once the migrations are applied to an empty database", async () => {
    const [group] = await db
      .insert(groups)
      .values({ name: "Cousins", timezone: "Europe/Paris" })
      .returning();
    expect(group).toMatchObject({ name: "Cousins", timezone: "Europe/Paris" });
    expect(group?.createdAt).toBeInstanceOf(Date);
  });

  it("applies the migrations twice without error", async () => {
    await expect(runMigrations(inject("databaseUrl"))).resolves.toBeUndefined();
  });
});

describe("isDatabaseUp", () => {
  it("is true when the database answers", async () => {
    expect(await isDatabaseUp(db)).toBe(true);
  });

  it("is false when nothing listens", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const unreachable = createDb("postgres://onyva:onyva@localhost:1/onyva");
    expect(await isDatabaseUp(unreachable)).toBe(false);
    await unreachable.$client.end();
  });
});
