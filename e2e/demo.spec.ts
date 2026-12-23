import { randomInt } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

/** Gives each visitor their own address, as the proxy would, so the rate limit does not mix them. */
async function arriveFromOwnAddress(page: Page) {
  const ip = `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
  await page.route("**/api/auth/**", (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }),
  );
}

async function openDemo(page: Page) {
  await arriveFromOwnAddress(page);
  await page.goto("/en");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(/\/en\/groups\/[0-9a-f-]{36}$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
  return page.url();
}

test("a visitor opens a prefilled demo and finds it again", async ({ page }) => {
  const url = await openDemo(page);
  await expect(page.getByRole("listitem")).toHaveCount(8);
  await expect(page.getByText("Cancelled")).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  await page.reload();
  await expect(page.getByRole("listitem")).toHaveCount(8);

  await page.goto("/en");
  await page.getByRole("button", { name: "Try the demo" }).click();
  await expect(page).toHaveURL(url);
});

test("two visitors cannot see each other's demo", async ({ browser, page }) => {
  const url = await openDemo(page);
  const context = await browser.newContext();
  const otherPage = await context.newPage();
  expect(await openDemo(otherPage)).not.toBe(url);

  const response = await otherPage.goto(url);
  expect(response?.status()).toBe(404);
  await expect(otherPage.getByRole("heading", { level: 1 })).toHaveText(
    "This page cannot be found",
  );
  await context.close();
});

test("a visitor is told when too many demos were opened", async ({ page }) => {
  await page.route("**/api/auth/sign-in/anonymous", (route) => route.fulfill({ status: 429 }));
  await page.goto("/fr");
  await page.getByRole("button", { name: "Essayer la démo" }).click();
  await expect(page.getByText("Trop de démos ont été ouvertes")).toBeVisible({ timeout: 20_000 });
});
