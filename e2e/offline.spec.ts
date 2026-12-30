import { expect, type Page } from "@playwright/test";
import { expectAccessible } from "./accessible";
import { followGroupLink } from "./group-menu";
import { openDemo } from "./open-demo";
import { signIn, test } from "./sign-in";

/** From the first visit on, the service worker answers when the network does not. */
const waitUntilReady = (page: Page) =>
  page.waitForFunction(() => navigator.serviceWorker.controller !== null);

test("a person without a network is told so, then finds their page again", async ({
  page,
  context,
}) => {
  const url = await openDemo(page);
  await waitUntilReady(page);

  await context.setOffline(true);
  await page.goto(url);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expectAccessible(page);

  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
  expect(page.url()).toBe(url);
});

test("a link followed without a network opens its page when the network returns", async ({
  page,
  context,
}) => {
  await openDemo(page);
  await waitUntilReady(page);

  await context.setOffline(true);
  await followGroupLink(page, "Members");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("You are offline");

  await context.setOffline(false);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Members");
});

for (const { title, locale, chosen, heading } of [
  { title: "the phone's language", locale: "fr-FR", heading: "Vous êtes hors ligne" },
  { title: "the language chosen", locale: "fr-FR", chosen: "/en", heading: "You are offline" },
]) {
  test(`the application opened without a network speaks ${title}`, async ({ browser, baseURL }) => {
    const context = await browser.newContext({ baseURL, locale });
    const page = await context.newPage();
    await page.goto(chosen ?? "/");
    await waitUntilReady(page);

    await context.setOffline(true);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await context.close();
  });
}

test("nothing about a Group is kept on the device for offline use", async ({ page }) => {
  await openDemo(page);
  await waitUntilReady(page);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
  expect(await page.evaluate(() => caches.keys())).toEqual([]);
});

test("the sign-in works with the service worker in place", async ({ page, email }) => {
  await page.goto("/en");
  await waitUntilReady(page);
  await signIn(page, email);
});
