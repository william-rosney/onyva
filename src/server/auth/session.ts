import { headers } from "next/headers";
import { getAuth } from "./auth";

/** The caller's session, read from the database, or null. */
export async function getSession() {
  // Read first: it keeps `next build` from going on to the configuration, which only exists at runtime.
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
}

/** The person signed in with an account, or null. A demo visitor has a session but no account. */
export async function getAccount() {
  const session = await getSession();
  return session && !session.user.isAnonymous ? session.user : null;
}
