import { inArray } from "drizzle-orm";
import { afterAll, expect, inject, it } from "vitest";
import { createDb } from "@/server/db/client";
import { rateLimits, sessions, users, verifications } from "@/server/db/schema";
import { deleteExpiredSignIns } from "./expired-sign-ins";

const HOUR = 3_600_000;
const db = createDb(inject("databaseUrl"));
afterAll(() => db.$client.end());

const inHours = (hours: number) => new Date(Date.now() + hours * HOUR);

it("deletes what has expired and keeps the rest", async () => {
  const id = crypto.randomUUID();
  const [old, current] = [`old-${id}`, `current-${id}`];
  const both = [old, current];
  const [user] = await db
    .insert(users)
    .values({ name: "Ada", email: `${id}@example.com` })
    .returning({ id: users.id });
  await db.insert(sessions).values([
    { userId: user!.id, token: old, expiresAt: inHours(-0.1) },
    { userId: user!.id, token: current, expiresAt: inHours(1) },
  ]);
  await db.insert(verifications).values([
    { identifier: old, value: "hash", expiresAt: inHours(-25) },
    { identifier: current, value: "hash", expiresAt: inHours(-23) },
  ]);
  await db.insert(rateLimits).values([
    { key: old, count: 1, lastRequest: inHours(-25).getTime() },
    { key: current, count: 1, lastRequest: inHours(-23).getTime() },
  ]);

  await deleteExpiredSignIns(db);

  expect(
    await db.select({ kept: sessions.token }).from(sessions).where(inArray(sessions.token, both)),
  ).toEqual([{ kept: current }]);
  expect(
    await db
      .select({ kept: verifications.identifier })
      .from(verifications)
      .where(inArray(verifications.identifier, both)),
  ).toEqual([{ kept: current }]);
  expect(
    await db.select({ kept: rateLimits.key }).from(rateLimits).where(inArray(rateLimits.key, both)),
  ).toEqual([{ kept: current }]);
});
