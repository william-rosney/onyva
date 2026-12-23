import AxeBuilder from "@axe-core/playwright";
import { loadEnvConfig } from "@next/env";
import { expect, test as base, type Page, type Request } from "@playwright/test";
import postgres from "postgres";
import { addDays, addMonths, dayOf } from "../src/lib/calendar";
import { groupIdOf, openDemo } from "./open-demo";

const TIMEZONE = "Europe/Paris";
const inDays = (count: number) => addDays(dayOf(new Date(), TIMEZONE), count);

/** Prepares situations the interface cannot create yet, each in the test's own Demo Group. */
const test = base.extend<object, { sql: postgres.Sql }>({
  sql: [
    async ({}, use) => {
      loadEnvConfig(process.cwd());
      const sql = postgres(process.env.DATABASE_URL!, { max: 1 });
      await use(sql);
      await sql.end();
    },
    { scope: "worker" },
  ],
});
test.use({ timezoneId: TIMEZONE });

const isMobile = () => test.info().project.name === "mobile";
const activityLink = (page: Page, name: string) => page.getByRole("link", { name });

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}

test("a phone lists the week by day under a week strip", async ({ page }) => {
  test.skip(!isMobile());
  const url = await openDemo(page);
  const strip = page.getByRole("navigation", { name: "Days of the week" });
  await expect(strip.getByRole("link")).toHaveCount(7);
  await expect(strip.locator("[aria-current=date]")).toHaveCount(1);
  await expect(page.getByRole("navigation", { name: "Calendar view" })).toBeHidden();
  await expectAccessible(page);

  await page.goto(`${url}?date=${inDays(1)}`);
  const day = page.locator(`#day-${inDays(1)}`);
  await expect(day.getByRole("link", { name: "Indoor climbing" })).toBeVisible();
  await expect(day.getByText("6:30 PM")).toBeVisible();
  await strip.locator(`[href="#day-${inDays(1)}"]`).click();
  await expect(day).toBeInViewport();

  await page.getByRole("link", { name: "Next week" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${inDays(8)}`));
  await page.goBack();
  await expect(activityLink(page, "Indoor climbing")).toBeVisible();
});

test("a desktop offers the week and the month", async ({ page }) => {
  test.skip(isMobile());
  const url = await openDemo(page);
  await expect(page.getByText("Travel time before the activity")).toBeVisible();
  await expectAccessible(page);

  await page.goto(`${url}?date=${inDays(1)}`);
  const views = page.getByRole("navigation", { name: "Calendar view" });
  await expect(views.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
  await expect(activityLink(page, "Indoor climbing")).toContainText("6:30 PM");

  await views.getByRole("link", { name: "Month" }).click();
  await expect(page.getByRole("table").getByRole("columnheader")).toHaveCount(7);
  await expect(activityLink(page, "Indoor climbing")).toBeVisible();
  await expectAccessible(page);

  await activityLink(page, "Indoor climbing").click();
  await page.getByRole("link", { name: "Back to the calendar" }).click();
  await expect(page.getByRole("table")).toBeVisible();
  await page.getByRole("link", { name: "Next month" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${addMonths(inDays(1), 1)}`));
});

test("opening an Activity shows all its details and who is coming", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${inDays(5)}`);
  await activityLink(page, "Museum visit").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Museum visit");
  await expect(page).toHaveTitle("Museum visit · Onyva");

  const details = page.getByRole("article");
  for (const text of [
    "2:00 PM",
    "The new photo exhibition, then a coffee.",
    "Museum of Fine Arts",
    "35 min, leave at 1:25 PM",
    "€12.00 per person",
    "You",
    TIMEZONE,
  ]) {
    await expect(details).toContainText(text);
  }
  await expect(details.getByRole("link", { name: "example.com" })).toHaveAttribute(
    "href",
    "https://example.com/",
  );

  const answered = (title: string) =>
    page.locator("section section", { has: page.getByRole("heading", { name: title }) });
  await expect(answered("Coming (3)").getByRole("listitem")).toHaveText([
    "Grandma Rose",
    "Inès",
    "You",
  ]);
  await expect(answered("Maybe (0)").getByRole("listitem")).toHaveCount(0);
  await expect(answered("Not coming (1)").getByRole("listitem")).toHaveText(["Tom"]);
  await expect(answered("No answer yet (2)").getByRole("listitem")).toHaveText(["Karim", "Léa"]);
  await expectAccessible(page);
});

test("an unknown Activity is a 404", async ({ page }) => {
  const url = await openDemo(page);
  const response = await page.goto(`${url}/activities/${crypto.randomUUID()}`);
  expect(response?.status()).toBe(404);
});

test("a Cancelled Activity is clearly marked everywhere", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${inDays(3)}`);
  const title = page.getByText("Open-air cinema", { exact: true }).filter({ visible: true });
  const tag = page.getByText("Cancelled", { exact: true }).filter({ visible: true });
  await expect(title).toHaveCSS("text-decoration-line", "line-through");
  await expect(tag).toBeVisible();
  await expectAccessible(page);
  if (!isMobile()) {
    await page.goto(`${url}?view=month&date=${inDays(3)}`);
    await expect(title).toHaveCSS("text-decoration-line", "line-through");
    await expect(tag).toBeVisible();
  }

  await activityLink(page, "Open-air cinema").click();
  await expect(page.getByText("This activity will not take place.")).toBeVisible();
  await expect(tag).toBeVisible();
  await expectAccessible(page);
});

test("times stay in the Group's timezone across a clock change", async ({ page, browser, sql }) => {
  const url = await openDemo(page);
  const groupId = groupIdOf(url);
  // Both are 19:30 in Paris, on either side of the change of 28 March 2027.
  await sql`update activities set starts_at = '2027-03-27T18:30:00Z'
    where group_id = ${groupId} and title = 'Jazz concert'`;
  await sql`update activities set starts_at = '2027-03-28T17:30:00Z'
    where group_id = ${groupId} and title = 'Lebanese dinner'`;

  const context = await browser.newContext({
    timezoneId: "Asia/Tokyo",
    storageState: await page.context().storageState(),
  });
  const abroad = await context.newPage();
  await abroad.goto(`${url}?date=2027-03-28`);
  for (const [title, date] of [
    ["Jazz concert", "Saturday, March 27"],
    ["Lebanese dinner", "Sunday, March 28"],
  ] as const) {
    const shown = isMobile()
      ? abroad.getByRole("article").filter({ hasText: title })
      : activityLink(abroad, title);
    await expect(shown).toContainText("7:30 PM");
    await activityLink(abroad, title).click();
    await expect(abroad.getByRole("heading", { level: 1 })).toHaveText(title);
    await expect(abroad.getByRole("article")).toContainText(date);
    await expect(abroad.getByRole("article")).toContainText("7:30 PM");
    await abroad.getByRole("link", { name: "Back to the calendar" }).click();
  }
  await context.close();
});

test("an empty week leads to the closest Activity", async ({ page, sql }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${inDays(-60)}`);
  const visible = (text: string) => page.getByText(text).filter({ visible: true });
  await expect(visible("Nothing planned this week")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("link", { name: /See the next activity/ }).click();
  await expect(activityLink(page, "Forest hike")).toBeVisible();

  await sql`delete from activities where group_id = ${groupIdOf(url)}`;
  await page.reload();
  await expect(visible("No activities yet")).toBeVisible();
});

test("the outline of the Calendar shows while it loads", async ({ page, sql }) => {
  const url = await openDemo(page);
  const [activity] =
    await sql`select id from activities where group_id = ${groupIdOf(url)} limit 1`;
  const isPrefetch = (request: Request) => "next-router-prefetch" in request.headers();
  const isCalendar = /\/groups\/[0-9a-f-]{36}\?/;

  // The outline is fetched ahead, in several requests. Then only the Calendar itself is slow.
  await page.goto(`${url}/activities/${activity!.id}`, { waitUntil: "networkidle" });
  await page.route(isCalendar, async (route) => {
    if (!isPrefetch(route.request())) await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.getByRole("link", { name: "Back to the calendar" }).click();
  await expect(page.getByRole("status")).toHaveText("Opening the calendar…");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
});

test("an error is explained, and trying again recovers", async ({ page, sql }) => {
  const url = await openDemo(page);
  const groupId = groupIdOf(url);
  await sql`update groups set timezone = 'Not/AZone' where id = ${groupId}`;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
  await expectAccessible(page);

  await sql`update groups set timezone = ${TIMEZONE} where id = ${groupId}`;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Sunday friends");
});

test("the keyboard alone reaches an Activity and comes back", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${inDays(1)}`);
  const climbing = activityLink(page, "Indoor climbing");
  for (let presses = 0; presses < 40; presses++) {
    await page.keyboard.press("Tab");
    if (await climbing.evaluate((link) => link === document.activeElement)) break;
  }
  await expect(climbing).toBeFocused();
  const focusRing = isMobile() ? page.getByRole("article").filter({ has: climbing }) : climbing;
  await expect(focusRing).toHaveCSS("outline-style", "solid");
  await expect(focusRing).toHaveCSS("outline-width", "3px");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Indoor climbing");

  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Back to the calendar" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(climbing).toBeVisible();
});
