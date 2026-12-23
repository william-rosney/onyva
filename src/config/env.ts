import { z } from "zod";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];

const envSchema = z
  .object({
    DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
    APP_URL: z.url({ protocol: /^https?$/ }),
    /** Signs the session cookies. */
    AUTH_SECRET: z.string().min(32),
    TURNSTILE_SITE_KEY: z.string().min(1),
    TURNSTILE_SECRET_KEY: z.string().min(1),
    /** Header holding the visitor's address. The proxy must overwrite what the visitor sends. */
    CLIENT_IP_HEADER: z.string().min(1).default("x-forwarded-for"),
    /** Sends the sign-in codes, such as smtps://user:password@host. */
    SMTP_URL: z.url({ protocol: /^smtps?$/ }),
    EMAIL_FROM: z.string().min(1),
    /** Both or neither. Without them, signing in with Google is not offered. */
    GOOGLE_CLIENT_ID: z.string().min(1).optional(),
    GOOGLE_CLIENT_SECRET: z.string().min(1).optional(),
  })
  .superRefine((env, ctx) => {
    if (Boolean(env.GOOGLE_CLIENT_ID) !== Boolean(env.GOOGLE_CLIENT_SECRET)) {
      ctx.addIssue({
        code: "custom",
        path: [env.GOOGLE_CLIENT_ID ? "GOOGLE_CLIENT_SECRET" : "GOOGLE_CLIENT_ID"],
        message: "is missing, while the other Google variable is set",
      });
    }
    // Cloudflare's public test keys accept everyone, which would silently disable the captcha.
    const isTestKey = /^[123]x0{10}/.test(env.TURNSTILE_SECRET_KEY);
    if (isTestKey && !LOCAL_HOSTS.includes(new URL(env.APP_URL).hostname)) {
      ctx.addIssue({
        code: "custom",
        path: ["TURNSTILE_SECRET_KEY"],
        message: "a test key is only allowed on localhost",
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Name the variables without echoing their values, which can be secrets.
    const issues = result.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${issues.join("\n")}`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Read lazily so that `next build` needs no runtime configuration. */
export function getEnv(): Env {
  return (cached ??= parseEnv(process.env));
}
