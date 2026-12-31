import { expect, test } from "@playwright/test";
import { expectAccessible } from "./accessible";

test("a visitor reads the home page in French, then in English", async ({ page }) => {
  await page.goto("/fr");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("On y va ensemble ?");

  await page.getByRole("link", { name: "Read in English" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Shall we go together?");
});

test("the home page explains the product, beside the way into the demo", async ({ page }) => {
  for (const { path, points, example, demo } of [
    {
      path: "/fr",
      points: ["Proposez", "Votez", "N'oubliez personne"],
      example: "Dîner libanais",
      demo: "Essayer la démo",
    },
    {
      path: "/en",
      points: ["Propose", "Vote", "Leave nobody out"],
      example: "Lebanese dinner",
      demo: "Try the demo",
    },
  ]) {
    await page.goto(path);
    await expect(page.getByRole("button", { name: demo })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("figure")).toContainText(example);
    await expect(page.getByRole("heading", { level: 3 })).toHaveText(points);
    await expectAccessible(page);
  }
  await expect(page.getByRole("link", { name: "Source code" })).toHaveAttribute(
    "href",
    "https://github.com/william-rosney/onyva",
  );
});

test("the root address follows the browser's language", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ locale: "en-GB", baseURL });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);
  await context.close();
});

test("the health check reports the database", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ database: "up", version: null });
});
