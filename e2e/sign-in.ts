import { expect, type Page } from "@playwright/test";
import { arriveFromOwnAddress } from "./open-demo";
import { test as base } from "./test";

const MAILPIT = "http://localhost:8026/api/v1";

/** A new email, whose account is deleted after the test, with the Groups it belongs to. */
export const test = base.extend<{ email: string }>({
  email: async ({ sql }, provide) => {
    const email = `${crypto.randomUUID()}@example.com`;
    await provide(email);
    await sql`delete from groups where id in (
      select group_id from members join users on users.id = user_id where email = ${email})`;
    await sql`delete from users where email = ${email}`;
  },
});

/** The subjects of the emails received, the latest first. */
export async function subjectsTo(email: string): Promise<string[]> {
  const response = await fetch(`${MAILPIT}/search?query=${encodeURIComponent(`to:"${email}"`)}`);
  const { messages } = (await response.json()) as { messages: { Subject: string }[] };
  return messages.map(({ Subject }) => Subject);
}

export async function readCode(email: string, count = 1): Promise<string> {
  await expect.poll(async () => (await subjectsTo(email)).length).toBe(count);
  return /^\d{6}/.exec((await subjectsTo(email))[0]!)![0];
}

export async function askForCode(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Get a code" }).click();
  await expect(page.getByLabel("Six-digit code")).toBeFocused({ timeout: 20_000 });
}

export async function signIn(page: Page, email: string) {
  await arriveFromOwnAddress(page);
  await page.goto("/en/sign-in");
  await askForCode(page, email);
  await page.getByLabel("Six-digit code").fill(await readCode(email));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText(`You are signed in as ${email}.`)).toBeVisible();
}
