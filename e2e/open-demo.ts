import { randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import { stubTurnstile } from "./captcha";

/**
 * Gives each visitor their own address, as the proxy would, so the rate limit does not mix them.
 * Their captcha does not need Cloudflare's script.
 */
export async function arriveAsVisitor(page: Page) {
  await stubTurnstile(page);
  const ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  await page.route("**/api/auth/**", (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }),
  );
}

/** Opens a new Demo Group in English and returns its address. */
export async function openDemo(page: Page) {
  await arriveAsVisitor(page);
  await page.goto("/en");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/en\/groups\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
  return page.url();
}

/** Changes the visitor's role with "View as", and waits until the server has saved it. */
export async function viewAs(page: Page, role: "Admin" | "Member") {
  const saved = page.waitForResponse(
    (response) => response.request().method() === "POST" && response.ok(),
  );
  const choice = page
    .getByRole("group", { name: "View as" })
    .getByRole("button", { name: role, exact: true });
  await choice.click();
  await saved;
  await expect(choice).toHaveAttribute("aria-pressed", "true");
}

export const groupIdOf = (url: string) => /groups\/([0-9a-f-]{36})/.exec(url)![1]!;
