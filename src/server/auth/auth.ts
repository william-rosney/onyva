import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { anonymous, captcha } from "better-auth/plugins";
import { getEnv, type Env } from "@/config/env";
import { getDb, type Database } from "@/server/db/client";
import { accounts, rateLimits, sessions, users, verifications } from "@/server/db/schema";

const HOUR = 60 * 60;

type AuthOptions = {
  db: Database;
  env: Pick<Env, "APP_URL" | "AUTH_SECRET" | "TURNSTILE_SECRET_KEY" | "CLIENT_IP_HEADER">;
  /** Replaces Cloudflare in the tests. */
  captchaVerifyUrl?: string;
};

export function createAuth({ db, env, captchaVerifyUrl }: AuthOptions) {
  return betterAuth({
    baseURL: env.APP_URL,
    secret: env.AUTH_SECRET,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: users,
        session: sessions,
        account: accounts,
        verification: verifications,
        rateLimit: rateLimits,
      },
    }),
    advanced: {
      database: { generateId: "uuid" },
      ipAddress: { ipAddressHeaders: [env.CLIENT_IP_HEADER] },
    },
    // Only demo visitors have a session for now, and theirs must end after 24 hours.
    session: { expiresIn: 24 * HOUR, disableSessionRefresh: true },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: { "/sign-in/anonymous": { window: HOUR, max: 5 } },
    },
    plugins: [
      // A visitor is deleted with their Demo Group, by `deleteExpiredDemos` only.
      anonymous({ disableDeleteAnonymousUser: true }),
      captcha({
        provider: "cloudflare-turnstile",
        secretKey: env.TURNSTILE_SECRET_KEY,
        endpoints: ["/sign-in/anonymous"],
        siteVerifyURLOverride: captchaVerifyUrl,
      }),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
let cached: Auth | undefined;

/** Created on first use so that `next build` needs no runtime configuration. */
export function getAuth(): Auth {
  return (cached ??= createAuth({ db: getDb(), env: getEnv() }));
}
