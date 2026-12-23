import { expect, type Browser, type Page } from "@playwright/test";
import { addDays, dayOf } from "../src/lib/calendar";
import { expectAccessible } from "./accessible";
import { groupIdOf, openDemo } from "./open-demo";
import { test } from "./test";

const TIMEZONE = "Europe/Paris";
const inDays = (count: number) => addDays(dayOf(new Date(), TIMEZONE), count);
test.use({ timezoneId: TIMEZONE });

const question = (page: Page, name: string) => page.getByRole("group", { name });
const answer = (page: Page, name: string, choice: string) =>
  question(page, name).getByRole("button", { name: choice, exact: true });
const count = (page: Page, title: string) => page.getByRole("heading", { name: title });

/** Karim's picnic, in nine days: Karim and Léa are coming, the others have not answered. */
async function openPicnic(page: Page, url: string) {
  await page.goto(`${url}?date=${inDays(9)}`);
  await page.getByRole("link", { name: "Picnic by the water" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Picnic by the water");
}

/** The same visitor in a second browser. */
async function openSecondBrowser(browser: Browser, page: Page) {
  const context = await browser.newContext({
    storageState: await page.context().storageState(),
    timezoneId: TIMEZONE,
  });
  return { context, second: await context.newPage() };
}

/** Waits for the live connection, and for the refresh that comes with it. */
const connected = (page: Page) =>
  page.waitForResponse((response) => response.url().endsWith("/live") && response.ok());

test("a Member votes, then changes their mind", async ({ page }) => {
  const url = await openDemo(page);
  await openPicnic(page, url);
  await answer(page, "Are you coming?", "Yes").click();
  await expect(answer(page, "Are you coming?", "Yes")).toHaveAttribute("aria-pressed", "true");
  await expect(count(page, "Coming (3)")).toBeVisible();
  await expectAccessible(page);

  await answer(page, "Are you coming?", "Maybe").click();
  await expect(count(page, "Maybe (1)")).toBeVisible();
  await expect(count(page, "Coming (2)")).toBeVisible();
  await expect(answer(page, "Are you coming?", "Yes")).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(answer(page, "Are you coming?", "Maybe")).toHaveAttribute("aria-pressed", "true");
});

test("only an Admin votes for a Represented Member", async ({ page, sql }) => {
  const url = await openDemo(page);
  await openPicnic(page, url);
  await expect(page.getByRole("group")).toHaveCount(2); // Not one for each Member.
  await answer(page, "Is Grandma Rose coming?", "No").click();
  await expect(count(page, "Not coming (1)")).toBeVisible();

  await sql`update members set role = 'member'
    where group_id = ${groupIdOf(url)} and user_id is not null`;
  await page.reload();
  await expect(question(page, "Are you coming?")).toBeVisible();
  await expect(question(page, "Is Grandma Rose coming?")).toBeHidden();
});

test("voting is closed once the Activity has started", async ({ page, sql }) => {
  const url = await openDemo(page);
  // A page left open without updates still offers to vote.
  await page.route("**/live", (route) => route.abort());
  await openPicnic(page, url);
  await expect(question(page, "Are you coming?")).toBeVisible();
  await sql`update activities set starts_at = now() - interval '1 minute'
    where group_id = ${groupIdOf(url)} and title = 'Picnic by the water'`;
  await answer(page, "Are you coming?", "Yes").click();

  const explanation = page.getByText("This vote was not saved");
  await expect(explanation).toBeVisible();
  await expect(explanation).toBeFocused();
  await expect(page.getByRole("group")).toHaveCount(0);
  await expect(count(page, "Coming (2)")).toBeVisible();
  await expectAccessible(page);
});

test("a Vote that could not be sent is explained and undone", async ({ page }) => {
  const url = await openDemo(page);
  await openPicnic(page, url);
  await page.route(/\/activities\//, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await answer(page, "Are you coming?", "Yes").click();
  await expect(page.getByText("The vote could not be saved.")).toBeVisible();
  await expect(answer(page, "Are you coming?", "Yes")).toHaveAttribute("aria-pressed", "false");
});

test("a Vote appears in a second browser without a reload", async ({ page, browser }) => {
  const url = await openDemo(page);
  await openPicnic(page, url);
  const { context, second } = await openSecondBrowser(browser, page);
  const live = connected(second);
  await second.goto(page.url());
  await live;
  await second.evaluate(() => Object.assign(window, { isSamePage: true }));

  await answer(page, "Are you coming?", "Yes").click();
  await expect(count(second, "Coming (3)")).toBeVisible();
  await expect(answer(second, "Are you coming?", "Yes")).toHaveAttribute("aria-pressed", "true");

  // The Calendar is live too.
  await second.getByRole("link", { name: "Back to the calendar" }).click();
  const picnic = second
    .getByRole("listitem")
    .filter({ has: second.getByRole("link", { name: "Picnic by the water" }) });
  await expect(picnic).toContainText("3 coming");
  await answer(page, "Are you coming?", "No").click();
  await expect(picnic).toContainText("2 coming");
  expect(await second.evaluate(() => "isSamePage" in window)).toBe(true);
  await context.close();
});

test("the live connection recovers after a network loss", async ({ page, browser }) => {
  const url = await openDemo(page);
  await openPicnic(page, url);
  const { context, second } = await openSecondBrowser(browser, page);
  const live = connected(second);
  await second.goto(page.url());
  await live;

  await context.setOffline(true);
  await answer(page, "Are you coming?", "Yes").click();
  await expect(count(page, "Coming (3)")).toBeVisible();
  await expect(count(second, "Coming (2)")).toBeVisible();

  // It catches up on what it missed, then is live again.
  await context.setOffline(false);
  await expect(count(second, "Coming (3)")).toBeVisible();
  await answer(page, "Are you coming?", "No").click();
  await expect(count(second, "Coming (2)")).toBeVisible();
  await context.close();
});

test("the live connection is refused to a stranger", async ({ page, browser }) => {
  const url = await openDemo(page);
  const address = `/api/groups/${groupIdOf(url)}/live`;
  const context = await browser.newContext();
  const stranger = await context.newPage();
  expect((await stranger.request.get(address)).status()).toBe(404);
  await openDemo(stranger);
  expect((await stranger.request.get(address)).status()).toBe(404);
  await context.close();
});
