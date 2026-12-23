import { headers } from "next/headers";
import { getAuth } from "./auth";

/** The caller's session, read from the database, or null. */
export async function getSession() {
  return getAuth().api.getSession({ headers: await headers() });
}

/** The person signed in with an account, or null. A demo visitor has a session but no account. */
export async function getAccount() {
  const session = await getSession();
  return session && !session.user.isAnonymous ? session.user : null;
}
