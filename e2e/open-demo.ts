import { randomInt } from "node:crypto";
import { expect, type Page } from "@playwright/test";

/** Gives each visitor their own address, as the proxy would, so the rate limit does not mix them. */
async function arriveFromOwnAddress(page: Page) {
  const ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  await page.route("**/api/auth/**", (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }),
  );
}

/** Opens a new Demo Group in English and returns its address. */
export async function openDemo(page: Page) {
  await arriveFromOwnAddress(page);
  await page.goto("/en");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/en\/groups\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
  return page.url();
}

export const groupIdOf = (url: string) => /groups\/([0-9a-f-]{36})/.exec(url)![1]!;
