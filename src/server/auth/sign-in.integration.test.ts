import { generateKeyPairSync, sign } from "node:crypto";
import { eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeEach, describe, expect, inject, it, vi } from "vitest";
import { createDb } from "@/server/db/client";
import { accounts, sessions, users, verifications } from "@/server/db/schema";
import { deleteAccount } from "@/server/access";
import { createAuth } from "./auth";
import type { CodeEmail } from "./code-email";

const APP_URL = "http://localhost:3000";
const CAPTCHA_URL = "http://captcha.test/verify";
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const db = createDb(inject("databaseUrl"));
const outbox: CodeEmail[] = [];
const sendCode = vi.fn(async (message: CodeEmail) => void outbox.push(message));
const auth = createAuth({
  db,
  sendCode,
  captchaVerifyUrl: CAPTCHA_URL,
  env: {
    APP_URL,
    AUTH_SECRET: "a-secret-of-at-least-32-characters",
    TURNSTILE_SECRET_KEY: "captcha-secret",
    CLIENT_IP_HEADER: "x-forwarded-for",
    GOOGLE_CLIENT_ID: "google-client",
    GOOGLE_CLIENT_SECRET: "google-secret",
  },
});

const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
let googleProfile: { sub: string; email: string; email_verified: boolean };

/** The token Google would answer for the current profile. */
function googleIdToken() {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: "https://accounts.google.com", aud: "google-client", iat: now };
  const content = [
    encode({ alg: "RS256", kid: "test" }),
    encode({ ...claims, exp: now + 3600, name: "Ada", ...googleProfile }),
  ].join(".");
  return `${content}.${sign("sha256", Buffer.from(content), google.privateKey).toString("base64url")}`;
}

beforeEach(() => {
  outbox.length = 0;
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  // Stands in for Cloudflare and Google. Anything else would be a mistake.
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === CAPTCHA_URL) return Response.json({ success: true });
    if (url === "https://oauth2.googleapis.com/token") {
      return Response.json({
        access_token: "access",
        token_type: "Bearer",
        expires_in: 3600,
        id_token: googleIdToken(),
      });
    }
    if (url === "https://www.googleapis.com/oauth2/v3/certs") {
      const key = google.publicKey.export({ format: "jwk" });
      return Response.json({ keys: [{ ...key, kid: "test", alg: "RS256" }] });
    }
    throw new Error(`Unexpected request to ${url}`);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
afterAll(() => db.$client.end());

let lastAddress = 0;
/** A new network address, so that only the tests about limits reach them. */
const newIp = () => `198.51.100.${++lastAddress}`;
const newEmail = () => `${crypto.randomUUID()}@example.com`;

type Options = { ip?: string; cookie?: string; captcha?: string; locale?: string };

function post(path: string, body: object, options: Options = {}) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Origin: APP_URL,
    "X-Forwarded-For": options.ip ?? newIp(),
  });
  if (options.cookie) headers.set("Cookie", options.cookie);
  if (options.captcha !== "") headers.set("X-Captcha-Response", options.captcha ?? "human");
  if (options.locale) headers.set("X-Locale", options.locale);
  return auth.handler(
    new Request(`${APP_URL}/api/auth${path}`, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

const requestCode = (email: string, options?: Options) =>
  post("/email-otp/send-verification-otp", { email, type: "sign-in" }, options);
const submitCode = (email: string, otp: string, options?: Options) =>
  post("/sign-in/email-otp", { email, otp }, options);

const cookieOf = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(";")[0])
    .join("; ");

async function receiveCode(email: string, options?: Options) {
  expect((await requestCode(email, options)).status).toBe(200);
  return outbox.at(-1)!.code;
}

async function signIn(email: string) {
  const response = await submitCode(email, await receiveCode(email));
  expect(response.status).toBe(200);
  return { cookie: cookieOf(response), userId: (await response.json()).user.id as string };
}

const readSession = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) });
const wrong = (code: string) => (code === "000000" ? "000001" : "000000");

async function signInWithGoogle(profile: typeof googleProfile) {
  googleProfile = profile;
  const start = await post("/sign-in/social", {
    provider: "google",
    callbackURL: "/fr",
    errorCallbackURL: "/fr/sign-in",
    disableRedirect: true,
  });
  expect(start.status).toBe(200);
  const state = new URL((await start.json()).url).searchParams.get("state");
  return auth.handler(
    new Request(`${APP_URL}/api/auth/callback/google?code=any&state=${state}`, {
      headers: { Cookie: cookieOf(start), "X-Forwarded-For": newIp() },
    }),
  );
}

describe("sign-in with a code", () => {
  it("creates an account the first time and finds it the next, whatever the case", async () => {
    const email = newEmail();
    const first = await signIn(email);
    expect(outbox.at(-1)!.code).toMatch(/^\d{6}$/);
    const second = await signIn(email.toUpperCase());
    expect(second.userId).toBe(first.userId);
    const found = await db.select().from(users).where(eq(users.email, email));
    expect(found).toMatchObject([{ id: first.userId, emailVerified: true, isAnonymous: false }]);
  });

  it("writes in the language of the page, and in French when it is unknown", async () => {
    await requestCode(newEmail(), { locale: "en" });
    await requestCode(newEmail(), { locale: "xx" });
    expect(outbox.map(({ locale }) => locale)).toEqual(["en", "fr"]);
  });

  it("does not store the code in clear", async () => {
    const email = newEmail();
    const code = await receiveCode(email);
    const stored = await db
      .select()
      .from(verifications)
      .where(like(verifications.identifier, `%${email}`));
    expect(stored).toHaveLength(1);
    expect(stored[0]!.value).not.toContain(code);
  });

  it("accepts a code once", async () => {
    const email = newEmail();
    const code = await receiveCode(email);
    expect((await submitCode(email, code)).status).toBe(200);
    expect((await submitCode(email, code)).status).toBe(400);
  });

  it("keeps nothing of the email once the account is deleted, not even an unused code", async () => {
    const email = newEmail();
    const { cookie, userId } = await signIn(email);
    await receiveCode(email);
    await deleteAccount(db, userId);
    expect(await readSession(cookie)).toBeNull();
    expect(await db.$count(users, eq(users.email, email))).toBe(0);
    expect(await db.$count(verifications, like(verifications.identifier, `%${email}%`))).toBe(0);
  });

  it("refuses a code after five minutes", async () => {
    const email = newEmail();
    const code = await receiveCode(email);
    const ofEmail = like(verifications.identifier, `%${email}`);
    const [stored] = await db.select().from(verifications).where(ofEmail);
    const minutes = (stored!.expiresAt.getTime() - Date.now()) / MINUTE;
    expect(minutes).toBeGreaterThan(4.9);
    expect(minutes).toBeLessThanOrEqual(5);

    await db
      .update(verifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(ofEmail);
    const response = await submitCode(email, code);
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "OTP_EXPIRED" });
  });

  it("refuses the earlier code once a new one is sent", async () => {
    const email = newEmail();
    const earlier = await receiveCode(email);
    const latest = await receiveCode(email);
    if (earlier !== latest) expect((await submitCode(email, earlier)).status).toBe(400);
    expect((await submitCode(email, latest)).status).toBe(200);
  });

  it("locks a code after three wrong attempts, from any address", async () => {
    const email = newEmail();
    const code = await receiveCode(email);
    for (let i = 0; i < 3; i++) expect((await submitCode(email, wrong(code))).status).toBe(400);
    expect((await submitCode(email, code)).status).toBe(403);
    expect((await submitCode(email, code)).status).toBe(400);
  });

  it("limits the attempts from one address", async () => {
    const ip = newIp();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++)
      statuses.push((await submitCode(newEmail(), "123456", { ip })).status);
    expect(statuses).toEqual([...Array(20).fill(400), 429]);
  });

  it("sends at most five codes an hour to one email, from any address", async () => {
    const email = newEmail();
    for (let i = 0; i < 5; i++) await receiveCode(email);
    expect((await requestCode(email)).status).toBe(429);
    expect((await requestCode(email.toUpperCase())).status).toBe(429);
    expect(outbox).toHaveLength(5);
    expect((await requestCode(newEmail())).status).toBe(200);
  });

  it("allows codes again when the hour is over", async () => {
    const email = newEmail();
    for (let i = 0; i < 5; i++) await receiveCode(email);
    expect((await requestCode(email)).status).toBe(429);
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 61 * MINUTE);
    expect((await requestCode(email)).status).toBe(200);
  });

  it("limits the codes asked from one address", async () => {
    const ip = newIp();
    const statuses: number[] = [];
    for (let i = 0; i < 21; i++) statuses.push((await requestCode(newEmail(), { ip })).status);
    expect(statuses).toEqual([...Array(20).fill(200), 429]);
  });

  it("sends nothing without a captcha", async () => {
    expect((await requestCode(newEmail(), { captcha: "" })).status).toBe(400);
    expect(outbox).toHaveLength(0);
  });

  it("says so when the email could not be sent", async () => {
    sendCode.mockRejectedValueOnce(new Error("The mail server is down"));
    expect((await requestCode(newEmail())).status).toBe(502);
  });
});

describe("an email that has an account", () => {
  /** All that a caller can observe, except the date. */
  async function observe(response: Response) {
    const headers = [...response.headers].filter(([name]) => name !== "date");
    return { status: response.status, headers, body: await response.text() };
  }

  it("gets the same answers as one that does not", async () => {
    const known = newEmail();
    await signIn(known);
    const unknown = newEmail();
    outbox.length = 0;

    expect(await observe(await requestCode(known))).toEqual(
      await observe(await requestCode(unknown)),
    );
    expect(outbox.map(({ email }) => email)).toEqual([known, unknown]);
    const [knownCode, unknownCode] = outbox.map(({ code }) => code);
    // Wrong code, then locked, then no code at all.
    for (let i = 0; i < 5; i++) {
      expect(await observe(await submitCode(known, wrong(knownCode!)))).toEqual(
        await observe(await submitCode(unknown, wrong(unknownCode!))),
      );
    }
  });

  it("cannot be found through the other endpoints of Better Auth", async () => {
    const known = newEmail();
    await signIn(known);
    outbox.length = 0;
    for (const type of ["email-verification", "forget-password", "change-email"]) {
      const response = await post("/email-otp/send-verification-otp", { email: known, type });
      expect(response.status).toBe(400);
    }
    const closed = [
      "/email-otp/check-verification-otp",
      "/email-otp/verify-email",
      "/email-otp/request-password-reset",
      "/email-otp/reset-password",
      "/forget-password/email-otp",
      "/request-password-reset",
      "/sign-in/email",
      "/sign-up/email",
      "/send-verification-email",
    ];
    for (const path of closed) {
      const body = {
        email: known,
        type: "sign-in",
        otp: "123456",
        password: "a-password",
        name: "A",
      };
      expect([path, (await post(path, body)).status]).toEqual([path, 404]);
    }
    expect(outbox).toHaveLength(0);
  });
});

describe("sign-in with Google", () => {
  it("reaches the account made with a code, when Google verified the email", async () => {
    const email = newEmail();
    const { userId } = await signIn(email);
    const response = await signInWithGoogle({ sub: email, email, email_verified: true });
    expect(response.headers.get("location")).toBe("/fr");
    expect((await readSession(cookieOf(response)))?.user.id).toBe(userId);
    expect(await db.$count(users, eq(users.email, email))).toBe(1);
  });

  it("creates an account that a code then reaches", async () => {
    const email = newEmail();
    const response = await signInWithGoogle({ sub: email, email, email_verified: true });
    const session = await readSession(cookieOf(response));
    expect(session?.user).toMatchObject({ email, name: "Ada" });
    expect((await signIn(email)).userId).toBe(session!.user.id);
  });

  it("does not reach the account when Google has not verified the email", async () => {
    const email = newEmail();
    const { userId } = await signIn(email);
    const response = await signInWithGoogle({ sub: email, email, email_verified: false });
    expect(response.headers.get("location")).toMatch(/^\/fr\/sign-in\?error=/);
    expect(await readSession(cookieOf(response))).toBeNull();
    expect(await db.$count(accounts, eq(accounts.userId, userId))).toBe(0);
  });
});

describe("the session of an account", () => {
  it("lasts 30 days, in the database and in the browser", async () => {
    const email = newEmail();
    const response = await submitCode(email, await receiveCode(email));
    const cookie = response.headers.getSetCookie().find((value) => value.includes("session_token"));
    expect(cookie).toContain(`Max-Age=${(30 * DAY) / 1000}`);
    expect(cookie).toContain("HttpOnly");
    const { user } = await response.json();
    const [session] = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    const days = (session!.expiresAt.getTime() - Date.now()) / DAY;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);
  });

  it("ends on the server when signing out, and only that one", async () => {
    const email = newEmail();
    const phone = await signIn(email);
    const laptop = await signIn(email);
    expect((await post("/sign-out", {}, { cookie: phone.cookie })).status).toBe(200);
    expect(await readSession(phone.cookie)).toBeNull();
    expect((await readSession(laptop.cookie))?.user.id).toBe(laptop.userId);
    expect(await db.$count(sessions, eq(sessions.userId, phone.userId))).toBe(1);
  });

  it("replaces a demo visitor's, whose demo keeps its own end", async () => {
    const demo = await post("/sign-in/anonymous", {});
    const visitor = (await demo.json()).user.id;
    const email = newEmail();
    const code = await receiveCode(email);
    const response = await submitCode(email, code, { cookie: cookieOf(demo) });
    expect((await readSession(cookieOf(response)))?.user).toMatchObject({
      email,
      isAnonymous: false,
    });
    const [session] = await db.select().from(sessions).where(eq(sessions.userId, visitor));
    expect(session!.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + DAY);
  });
});
