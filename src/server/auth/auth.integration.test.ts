import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, inject, it, vi } from "vitest";
import { createDb } from "@/server/db/client";
import { sessions, users } from "@/server/db/schema";
import { createAuth } from "./auth";

const APP_URL = "http://localhost:3000";
const db = createDb(inject("databaseUrl"));

/** Stands in for Cloudflare: only the token "human" is accepted. */
let cloudflare: Server;
let auth: ReturnType<typeof createAuth>;

beforeAll(async () => {
  cloudflare = createServer(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    const { secret, response: token } = JSON.parse(body);
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify({ success: secret === "captcha-secret" && token === "human" }));
  });
  await new Promise<void>((resolve) => cloudflare.listen(0, "127.0.0.1", resolve));
  const { port } = cloudflare.address() as AddressInfo;
  auth = createAuth({
    sendCode: async () => {},
    db,
    env: {
      APP_URL,
      AUTH_SECRET: "a-secret-of-at-least-32-characters",
      TURNSTILE_SECRET_KEY: "captcha-secret",
      CLIENT_IP_HEADER: "x-forwarded-for",
    },
    captchaVerifyUrl: `http://127.0.0.1:${port}`,
  });
});

afterAll(async () => {
  cloudflare.close();
  await db.$client.end();
});

function signIn(ip: string, captchaToken?: string) {
  const headers = new Headers({
    "Content-Type": "application/json",
    Origin: APP_URL,
    "X-Forwarded-For": ip,
  });
  if (captchaToken) headers.set("x-captcha-response", captchaToken);
  const url = `${APP_URL}/api/auth/sign-in/anonymous`;
  return auth.handler(new Request(url, { method: "POST", headers, body: "{}" }));
}

/** Counts only the visitors made by Better Auth, as other test files share this database. */
const countVisitors = () => db.$count(users, like(users.email, "%@anonymous.placeholder.invalid"));

describe("anonymous sign-in", () => {
  it("opens a session that ends after 24 hours and is not extended by use", async () => {
    const response = await signIn("192.0.2.1", "human");
    expect(response.status).toBe(200);
    const { user } = await response.json();

    const cookie = response.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; ");
    const current = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(current?.user).toMatchObject({ id: user.id, isAnonymous: true });

    const [session] = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    const hours = (session!.expiresAt.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(23.9);
    expect(hours).toBeLessThanOrEqual(24);

    // Close to its end, a session that could be extended would be.
    const soon = new Date(Date.now() + 60_000);
    await db.update(sessions).set({ expiresAt: soon }).where(eq(sessions.userId, user.id));
    await auth.api.getSession({ headers: new Headers({ cookie }) });
    const [used] = await db.select().from(sessions).where(eq(sessions.userId, user.id));
    expect(used!.expiresAt).toEqual(soon);
  });

  it("refuses a missing or rejected captcha, and creates nobody", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const before = await countVisitors();
    expect(before).toBeGreaterThan(0); // The previous test made one, so the count does see them.
    expect((await signIn("192.0.2.2")).status).toBe(400);
    expect((await signIn("192.0.2.2", "robot")).status).toBe(403);
    expect(await countVisitors()).toBe(before);
  });

  it("allows five attempts an hour from one address, without affecting another", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) statuses.push((await signIn("192.0.2.3", "human")).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect((await signIn("192.0.2.4", "human")).status).toBe(200);
  });
});
