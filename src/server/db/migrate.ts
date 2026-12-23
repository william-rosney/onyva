import { loadEnvConfig } from "@next/env";
import { getEnv } from "@/config/env";
import { runMigrations } from "./run-migrations";

async function main() {
  loadEnvConfig(process.cwd());
  await runMigrations(getEnv().DATABASE_URL);
  console.log("Migrations applied");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
