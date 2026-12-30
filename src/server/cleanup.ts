import { deleteExpiredDemos } from "@/server/access";
import { deleteExpiredSignIns } from "@/server/auth/expired-sign-ins";
import { getDb } from "@/server/db/client";

const EVERY_15_MINUTES = 15 * 60 * 1000;

async function cleanUp() {
  // One at a time, so that a failure does not keep the other from running. The next run tries again.
  // Meanwhile nobody can use what has expired.
  try {
    await deleteExpiredDemos(getDb());
  } catch (error) {
    console.error("Deleting expired Demo Groups failed", error);
  }
  try {
    await deleteExpiredSignIns(getDb());
  } catch (error) {
    console.error("Deleting expired sign-ins failed", error);
  }
}

/** Runs inside the server, which is enough with a single app container (ADR 0001). */
export function scheduleCleanup(): void {
  void cleanUp();
  setInterval(cleanUp, EVERY_15_MINUTES).unref();
}
