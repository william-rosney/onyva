import { chromium, expect, type Page } from "@playwright/test";
import { expectAccessible } from "./accessible";
import { arriveFromOwnAddress, openDemo } from "./open-demo";
import { test as base } from "./test";

const MAILPIT = "http://localhost:8026/api/v1";

/** A new email, whose account is deleted after the test. */
const test = base.extend<{ email: string }>({
  email: async ({ sql }, provide) => {
    const email = `${crypto.randomUUID()}@example.com`;
    await provide(email);
    await sql`delete from users where email = ${email}`;
  },
});

/** The subjects of the emails received, the latest first. */
async function subjectsTo(email: string): Promise<string[]> {
  const response = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}"`)}`);
  const { messages } = (await response.json()) as { messages: { Subject: string }[] };
  return messages.map(({ Subject }) => Subject);
}

async function readCode(email: string, count = 1): Promise<string> {
  await expect.poll(async () => (await subjectsTo(email)).length).toBe(count);
  return /^\d{6}/.exec((await subjectsTo(email))[0]!)![0];
}

async function askForCode(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Get a code" }).click();
  await expect(page.getByLabel("Six-digit code")).toBeFocused({ timeout: 20_000 });
}

async function signIn(page: Page, email: string) {
  await arriveFromOwnAddress(page);
  await page.goto("/en/sign-in");
  await askForCode(page, email);
  await page.getByLabel("Six-digit code").fill(await readCode(email));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();
}

test("a new person signs up with a code, after two mistakes", async ({ page, email }) => {
  await arriveFromOwnAddress(page);
  await page.goto("/en");
  await page.getByRole("link", { name: "Sign in" }).click();
  await expect(page).toHaveTitle("Sign in · Onyva");
  await expectAccessible(page);

  await page.getByLabel("Email address").fill("nobody");
  await page.getByRole("button", { name: "Get a code" }).click();
  await expect(page.getByLabel("Email address")).toHaveAccessibleDescription(
    "Enter an email address, such as name@example.com.",
  );
  await expectAccessible(page);

  await askForCode(page, email);
  await expect(page.getByRole("status")).toContainText(email);
  const code = await readCode(email);
  await page.getByLabel("Six-digit code").fill(code === "000000" ? "000001" : "000000");
  await page.keyboard.press("Enter");
  await expect(page.getByText("This code is wrong or no longer valid.")).toBeVisible();
  await expect(page.getByLabel("Six-digit code")).toBeFocused();
  await expectAccessible(page);

  await page.getByLabel("Six-digit code").fill(`${code.slice(0, 3)} ${code.slice(3)}`);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();
  // The server refuses a Demo Group to an account.
  await expect(page.getByRole("button", { name: "Try the demo" })).toBeHidden();
  await expectAccessible(page);

  await page.goto("/en/sign-in");
  await expect(page).toHaveURL(/\/en$/);
});

test("a person asks for another code, in French", async ({ page, email }) => {
  await arriveFromOwnAddress(page);
  await page.goto("/fr/sign-in");
  await page.getByLabel("Adresse email").fill(email);
  await page.getByRole("button", { name: "Recevoir un code" }).click();
  await expect(page.getByRole("status")).toContainText(email, { timeout: 20_000 });
  await readCode(email);
  await page.getByRole("button", { name: "Envoyer un nouveau code" }).click();
  await page.getByLabel("Code à six chiffres").fill(await readCode(email, 2));
  expect((await subjectsTo(email))[0]).toContain("est votre code Onyva");
  await page.getByRole("button", { name: "Se connecter" }).click();
  await expect(page.getByText(`Vous êtes connecté avec ${email}.`)).toBeVisible();
});

test("the session survives closing the browser, and signing out ends it on the server", async ({
  baseURL,
  viewport,
  email,
}, testInfo) => {
  test.slow(); // It starts two browsers of its own.
  const profile = testInfo.outputPath("profile");
  const open = () => chromium.launchPersistentContext(profile, { baseURL, viewport });

  const before = await open();
  await signIn(await before.newPage(), email);
  await before.close();

  const after = await open();
  const page = await after.newPage();
  await page.goto("/en");
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();

  const stolen = await after.cookies();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();

  // The same cookies, put back, no longer open anything.
  await after.addCookies(stolen);
  await page.reload();
  await expect(page.getByRole("link", { name: "Sign in" })).toBeVisible();
  await after.close();
});

test("a demo visitor signs in and leaves the demo", async ({ page, email }) => {
  const demo = await openDemo(page);
  await signIn(page, email);
  expect((await page.goto(demo))?.status()).toBe(404);
});

test("a person leaves for Google, and is told when it did not work", async ({ page }) => {
  await arriveFromOwnAddress(page);
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Google</title>" }),
  );
  await page.goto("/en/sign-in");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page).toHaveURL(/^https:\/\/accounts\.google\.com\//);
  const address = new URL(page.url()).searchParams;
  expect(address.get("redirect_uri")).toMatch(/\/api\/auth\/callback\/google$/);

  // The person refuses, and Google sends them back.
  await page.goto(`/api/auth/callback/google?error=access_denied&state=${address.get("state")}`);
  await expect(page).toHaveURL(/\/en\/sign-in\?error=/);
  await expect(page.getByText("Signing in with Google did not work.")).toBeVisible();
  await expectAccessible(page);
});

test("a person is told when too many codes were asked", async ({ page, email }) => {
  await page.route("**/api/auth/email-otp/**", (route) => route.fulfill({ status: 429 }));
  await page.goto("/en/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Get a code" }).click();
  await expect(page.getByText("Too many attempts. Try again in an hour.")).toBeVisible({
    timeout: 20_000,
  });
});
