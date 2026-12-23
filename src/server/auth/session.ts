import { headers } from "next/headers";
import { getAuth } from "./auth";

/** The caller's session, read from the database, or null. */
export async function getSession() {
  return getAuth().api.getSession({ headers: await headers() });
}
