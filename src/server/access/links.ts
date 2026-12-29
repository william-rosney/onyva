import { randomBytes } from "node:crypto";
import { sql } from "drizzle-orm";

const LINK_DAYS = 7;

/** The columns of a new link: a secret nobody can guess, valid for a while from now on. */
export const newLink = () => ({
  token: randomBytes(24).toString("base64url"),
  expiresAt: sql`now() + make_interval(days => ${LINK_DAYS})`,
  createdAt: sql`now()`,
});
