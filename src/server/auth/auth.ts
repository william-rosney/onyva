import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { anonymous, captcha, emailOTP } from "better-auth/plugins";
import { hasLocale } from "next-intl";
import { getEnv, type Env } from "@/config/env";
import { routing } from "@/i18n/routing";
import { getDb, type Database } from "@/server/db/client";
import { accounts, rateLimits, sessions, users, verifications } from "@/server/db/schema";
import { CODE_MINUTES, createCodeSender, type SendCode } from "./code-email";
import { allowCodeTo } from "./email-limit";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const SEND_CODE = "/email-otp/send-verification-otp";

/** Better Auth and its plugins bring many more endpoints. Whatever is not used here is closed. */
const OPEN_PATHS = [
  "/get-session",
  "/sign-in/anonymous",
  SEND_CODE,
  "/sign-in/email-otp",
  "/sign-in/social",
  "/callback/:id",
  "/sign-out",
];

type AuthOptions = {
  db: Database;
  env: Pick<
    Env,
    | "APP_URL"
    | "AUTH_SECRET"
    | "TURNSTILE_SECRET_KEY"
    | "CLIENT_IP_HEADER"
    | "GOOGLE_CLIENT_ID"
    | "GOOGLE_CLIENT_SECRET"
  >;
  sendCode: SendCode;
  /** Replaces Cloudflare in the tests. */
  captchaVerifyUrl?: string;
};

export function createAuth({ db, env, sendCode, captchaVerifyUrl }: AuthOptions) {
  /** Better Auth logs a failed email and answers that all went well. This remembers the failure. */
  const failedSends = new WeakSet<Request>();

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
    // A session ends at a fixed date. Extending it on use would also extend a demo visitor's.
    session: { expiresIn: 30 * DAY, disableSessionRefresh: true },
    databaseHooks: {
      session: {
        create: {
          before: async (session, ctx) => {
            if (ctx?.path !== "/sign-in/anonymous") return;
            // The Demo Group expires with it.
            return { data: { ...session, expiresAt: new Date(Date.now() + DAY * 1000) } };
          },
        },
      },
    },
    socialProviders:
      env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: env.GOOGLE_CLIENT_ID,
              clientSecret: env.GOOGLE_CLIENT_SECRET,
              prompt: "select_account",
            },
          }
        : {},
    // Where Google sends back someone whose attempt can no longer be recognised.
    onAPIError: { errorURL: `${env.APP_URL}/sign-in` },
    rateLimit: {
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/anonymous": { window: HOUR, max: 5 },
        // People at the same place share an address, so these are wider than the limit per email.
        [SEND_CODE]: { window: HOUR, max: 20 },
        "/sign-in/email-otp": { window: 10 * MINUTE, max: 20 },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!OPEN_PATHS.includes(ctx.path)) throw new APIError("NOT_FOUND");
        if (ctx.path !== SEND_CODE) return;
        // The other types only write to people who have an account, which would reveal it.
        if (ctx.body?.type !== "sign-in" || typeof ctx.body.email !== "string") {
          throw new APIError("BAD_REQUEST");
        }
        if (!(await allowCodeTo(db, ctx.body.email, { max: 5, windowMs: HOUR * 1000 }))) {
          throw new APIError("TOO_MANY_REQUESTS");
        }
      }),
      after: createAuthMiddleware(async (ctx) => {
        if (ctx.request && failedSends.has(ctx.request)) throw new APIError("BAD_GATEWAY");
      }),
    },
    plugins: [
      // A visitor is deleted with their Demo Group, by `deleteExpiredDemos` only.
      anonymous({ disableDeleteAnonymousUser: true }),
      emailOTP({
        otpLength: 6,
        expiresIn: CODE_MINUTES * MINUTE,
        allowedAttempts: 3,
        storeOTP: "hashed",
        // Awaited: a code is sent whether or not the email has an account, so the time it takes
        // reveals nothing.
        sendVerificationOTP: async ({ email, otp }, ctx) => {
          const locale = ctx?.request?.headers.get("x-locale");
          try {
            await sendCode({
              email,
              code: otp,
              locale: hasLocale(routing.locales, locale) ? locale : routing.defaultLocale,
            });
          } catch (error) {
            if (ctx?.request) failedSends.add(ctx.request);
            throw error;
          }
        },
      }),
      captcha({
        provider: "cloudflare-turnstile",
        secretKey: env.TURNSTILE_SECRET_KEY,
        endpoints: ["/sign-in/anonymous", SEND_CODE],
        siteVerifyURLOverride: captchaVerifyUrl,
      }),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
let cached: Auth | undefined;

/** Created on first use so that `next build` needs no runtime configuration. */
export function getAuth(): Auth {
  if (!cached) {
    const env = getEnv();
    cached = createAuth({ db: getDb(), env, sendCode: createCodeSender(env) });
  }
  return cached;
}
