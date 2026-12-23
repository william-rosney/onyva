import postgres from "postgres";
import type { TestProject } from "vitest/node";
import { runMigrations } from "../server/db/run-migrations";

const ADMIN_URL =
  process.env.TEST_ADMIN_DATABASE_URL ?? "postgres://onyva:onyva@localhost:5433/postgres";

/** Gives each run its own empty, migrated database, and drops it afterwards. */
export default async function setup(project: TestProject) {
  const name = `onyva_test_${process.pid}_${Date.now()}`;
  const url = new URL(ADMIN_URL);
  url.pathname = `/${name}`;

  const admin = postgres(ADMIN_URL, { max: 1, connect_timeout: 5 });
  await admin`create database ${admin(name)}`;
  await runMigrations(url.href);
  project.provide("databaseUrl", url.href);

  return async () => {
    await admin`drop database ${admin(name)} with (force)`;
    await admin.end();
  };
}

declare module "vitest" {
  export interface ProvidedContext {
    databaseUrl: string;
  }
}
