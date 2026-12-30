import { getEnv } from "@/config/env";
import { scheduleCleanup } from "@/server/cleanup";

// Next.js would keep a misconfigured server alive and answer every request with a 500.
// Stop the process instead, so that the deployment fails visibly.
try {
  getEnv();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

scheduleCleanup();
