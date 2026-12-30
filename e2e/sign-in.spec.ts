import { chromium, expect } from "@playwright/test";
import { expectAccessible } from "./accessible";
import { stubTurnstile } from "./captcha";
import { arriveAsVisitor, openDemo } from "./open-demo";
import { askForCode, readCode, signIn, subjectsTo, test } from "./sign-in";

test("a new person signs up with a code, after two mistakes", async ({ page, email }) => {
  await arriveAsVisitor(page);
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
  await arriveAsVisitor(page);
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
  await arriveAsVisitor(page);
  await page.route("https://accounts.google.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<title>Google</title>" }),
  );
  await page.goto("/en/sign-in");
  // The way back from Google goes through the service worker, as in the installed application.
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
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
  await stubTurnstile(page);
  await page.route("**/api/auth/email-otp/**", (route) => route.fulfill({ status: 429 }));
  await page.goto("/en/sign-in");
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Get a code" }).click();
  await expect(page.getByText("Too many attempts. Try again in an hour.")).toBeVisible({
    timeout: 20_000,
  });
});
