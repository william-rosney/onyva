import { loadEnvConfig } from "@next/env";
import { test as base } from "@playwright/test";
import postgres from "postgres";

/** Prepares situations the interface cannot create, each in the test's own Demo Group. */
export const test = base.extend<object, { sql: postgres.Sql }>({
  sql: [
    async ({}, use) => {
      loadEnvConfig(process.cwd());
      const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
      await use(sql);
      await sql.end();
    },
    { scope: "worker" },
  ],
});
