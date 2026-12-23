import { deleteExpiredDemos } from "@/server/access";
import { getDb } from "@/server/db/client";

const EVERY_15_MINUTES = 15 * 60 * 1000;

async function cleanUp() {
  try {
    await deleteExpiredDemos(getDb());
  } catch (error) {
    // The next run tries again. Meanwhile an expired Demo Group is already unreachable.
    console.error("Deleting expired Demo Groups failed", error);
  }
}

/** Runs inside the server, which is enough with a single app container (ADR 0001). */
export function scheduleDemoCleanup(): void {
  void cleanUp();
  setInterval(cleanUp, EVERY_15_MINUTES).unref();
}
