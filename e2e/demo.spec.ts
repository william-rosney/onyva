import { expect, test } from "@playwright/test";
import { openDemo } from "./open-demo";

test("a visitor opens a prefilled demo and finds it again", async ({ page }) => {
  const url = await openDemo(page);
  const dinner = page.getByRole("link", { name: "Lebanese dinner" });
  await expect(dinner).toBeVisible();

  await page.reload();
  await expect(dinner).toBeVisible();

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
  // The only test that loads the real Turnstile script. The others use `stubTurnstile`.
  await page.route("**/api/auth/sign-in/anonymous", (route) => route.fulfill({ status: 429 }));
  await page.goto("/fr");
  await page.getByRole("button", { name: "Essayer la démo" }).click();
  await expect(page.getByText("Trop de démos ont été ouvertes")).toBeVisible({ timeout: 20_000 });
});
