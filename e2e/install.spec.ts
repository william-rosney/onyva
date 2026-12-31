import { expect, type Locator, type Page } from "@playwright/test";
import { expectAccessible } from "./accessible";
import { arriveAsVisitor, openDemo } from "./open-demo";
import { createGroup } from "./people";
import { signIn, test } from "./sign-in";

test("a phone can install the application, with its own name and icon", async ({ page }) => {
  await page.goto("/en");
  const browser = await page.context().newCDPSession(page);

  // Chromium's own rules for offering the installation.
  const { installabilityErrors } = await browser.send("Page.getInstallabilityErrors");
  expect(installabilityErrors).toEqual([]);

  const { data, errors } = await browser.send("Page.getAppManifest");
  expect(errors).toEqual([]);
  expect(JSON.parse(data!)).toMatchObject({ name: "Onyva", display: "standalone" });

  // The iPhone takes its icon from the page.
  const icon = await page.locator("link[rel=apple-touch-icon]").getAttribute("href");
  const response = await page.request.get(icon!);
  expect(response.headers()["content-type"]).toBe("image/png");
});

test("the content stays clear of the notch and the home indicator", async ({ page, isMobile }) => {
  test.skip(!isMobile, "A computer has neither.");
  await openDemo(page);
  const browser = await page.context().newCDPSession(page);
  const insets = { top: 50, bottom: 34, left: 40, right: 40 };
  await browser.send("Emulation.setSafeAreaInsetsOverride", { insets });
  const { width, height } = page.viewportSize()!;
  const boxOf = async (locator: Locator) => (await locator.boundingBox())!;

  const title = await boxOf(page.getByRole("heading", { level: 1 }));
  expect(title.y).toBeGreaterThanOrEqual(insets.top);
  expect(title.x).toBeGreaterThanOrEqual(insets.left);
  await expectAccessible(page);

  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const last = await boxOf(page.getByText("Times are shown in the group's timezone"));
  expect(last.y + last.height).toBeLessThanOrEqual(height - insets.bottom);
  expect(last.x + last.width).toBeLessThanOrEqual(width - insets.right);

  // The week strip stays on screen: its days must not slip under the notch.
  const days = page.getByRole("navigation", { name: "Days of the week" });
  expect((await boxOf(days.getByRole("listitem").first())).y).toBeGreaterThanOrEqual(insets.top);

  // A page made to fill the screen does not go past it, and its colour fills the edges.
  const tall = 2000;
  await page.setViewportSize({ width, height: tall });
  await page.goto("/en");
  await browser.send("Emulation.setSafeAreaInsetsOverride", { insets });
  const footer = await boxOf(page.getByRole("link", { name: "Privacy" }));
  expect(footer.y + footer.height).toBeLessThanOrEqual(tall - insets.bottom);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBe(tall);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 201, 51)");
});

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";

const helpIn = (page: Page) => page.getByRole("region", { name: "Install Onyva" });

test.describe("on an iPhone", () => {
  test.use({ userAgent: IPHONE });

  test("the steps to install appear in a Group only, until dismissed", async ({ page }) => {
    await page.goto("/en");
    await expect(page.getByRole("button", { name: "Try the demo" })).toBeVisible();
    await expect(helpIn(page)).toBeHidden();

    await openDemo(page);
    await expect(helpIn(page).getByRole("listitem")).toHaveCount(3);
    await expect(helpIn(page)).toContainText("Add to Home Screen");
    await expect(helpIn(page)).toContainText("this demo stays in the browser");
    await expectAccessible(page);

    const saved = page.waitForResponse((response) => response.request().method() === "POST");
    await helpIn(page).getByRole("button", { name: "Hide" }).click();
    await expect(helpIn(page)).toBeHidden();
    await saved;
    // Safari does the same after seven days without a visit.
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
    await expect(helpIn(page)).toBeHidden();
  });

  test("a Member is told to sign in again in the application", async ({ page, email }) => {
    await signIn(page, email);
    await createGroup(page, "Climbers");
    await expect(helpIn(page)).toContainText("sign in once more");
  });

  test("the installed application does not offer to install it", async ({ page }) => {
    // What Safari says in an application opened from the home screen.
    await page.addInitScript(() => Object.assign(navigator, { standalone: true }));
    await openDemo(page);
    await expect(page.getByText("This is your private demo.")).toBeVisible();
    await expect(helpIn(page)).toBeHidden();
  });
});

test.describe("on Android", () => {
  /** Stands in for Chrome, which decides by itself when the installation can be offered. */
  const offerInstallation = (page: Page) =>
    page.evaluate(() => {
      const prompt = () => {
        document.documentElement.dataset.prompted = "true";
        return Promise.resolve({ outcome: "accepted" });
      };
      const event = new Event("beforeinstallprompt", { cancelable: true });
      dispatchEvent(Object.assign(event, { prompt }));
    });

  test("a button installs the application", async ({ page, isMobile }) => {
    test.skip(!isMobile, "The computer of the other project is not an Android phone.");
    await arriveAsVisitor(page);
    await page.goto("/en");
    // Chrome makes its offer once per load, often before the person reaches their Group.
    await page.waitForLoadState("networkidle");
    await offerInstallation(page);
    await expect(helpIn(page)).toBeHidden();
    await page.getByRole("button", { name: "Try the demo" }).click();

    await expect(helpIn(page).getByRole("listitem")).toHaveCount(0);
    await helpIn(page).getByRole("button", { name: "Install", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-prompted", "true");
    await expect(helpIn(page)).toBeHidden();
  });

  test("nothing is offered when the browser cannot install", async ({ page }) => {
    await openDemo(page);
    await expect(page.getByText("This is your private demo.")).toBeVisible();
    await expect(helpIn(page)).toBeHidden();
  });
});
