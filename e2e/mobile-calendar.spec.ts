import { expect, type Locator, type Page } from "@playwright/test";
import { addDays, dayOf, weekOf } from "../src/lib/calendar";
import { expectAccessible } from "./accessible";
import { openGroupMenu } from "./group-menu";
import { groupIdOf, openDemo } from "./open-demo";
import { createGroup } from "./people";
import { signIn, test } from "./sign-in";

const TIMEZONE = "Europe/Paris";
const today = dayOf(new Date(), TIMEZONE);
const nextWeek = weekOf(addDays(today, 7));
test.use({ timezoneId: TIMEZONE });
test.beforeEach(({ isMobile }) => test.skip(!isMobile, "A desktop has another header."));

const INK = "rgb(27, 16, 48)";
const menuButton = (page: Page) => page.getByRole("heading", { level: 1 }).getByRole("button");
const strip = (page: Page) => page.getByRole("navigation", { name: "Days of the week" });
const inStrip = (page: Page, day: string) => strip(page).locator(`[href="#day-${day}"]`);
const boxOf = async (locator: Locator) => (await locator.boundingBox())!;

async function expectHighlighted(page: Page, day: string) {
  await expect(inStrip(page, day)).toHaveCSS("background-color", INK);
  const colors = await strip(page)
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => getComputedStyle(link).backgroundColor));
  expect(colors.filter((color) => color === INK)).toHaveLength(1);
}

test("the Group's name opens a menu, with the keyboard too", async ({ page }) => {
  await openDemo(page);
  const members = page.getByRole("link", { name: "Members" });
  await expect(members).toBeHidden();

  await openGroupMenu(page);
  await expect(members).toBeVisible();
  // A Demo Group has no Invitation, and its visitor no other Group.
  await expect(page.getByRole("link", { name: "Invite people" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Change group" })).toBeHidden();
  await expectAccessible(page);

  await page.mouse.click(5, 5);
  await expect(members).toBeHidden();

  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(members).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(members).toBeHidden();
  await expect(menuButton(page)).toBeFocused();

  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(members).toBeHidden();
});

test("the menu of a real Group also invites and changes Group", async ({ page, email }) => {
  await signIn(page, email);
  await createGroup(page, "Climbers");
  await openGroupMenu(page);
  for (const name of ["Members", "Invite people", "Change group"]) {
    await expect(page.getByRole("link", { name })).toBeVisible();
  }
  await expectAccessible(page);
});

test("the strip follows the days on screen, up to the last ones", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${nextWeek[0]}`);
  await expectHighlighted(page, nextWeek[0]!);

  const seen: string[] = [];
  const readHighlighted = async () => {
    const day = await strip(page)
      .getByRole("link")
      .evaluateAll(
        (links, ink) =>
          links
            .find((link) => getComputedStyle(link).backgroundColor === ink)
            ?.getAttribute("href"),
        INK,
      );
    if (day && seen.at(-1) !== day) seen.push(day);
  };
  const end = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 20; y < end + 20; y += 20) {
    await page.evaluate(async (top) => {
      scrollTo(0, top);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, y);
    await readHighlighted();
  }
  expect(seen).toEqual(nextWeek.map((day) => `#day-${day}`));

  await page.evaluate(() => scrollTo(0, 0));
  await expectHighlighted(page, nextWeek[0]!);
});

test("tapping any day scrolls to it and highlights it", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${nextWeek[0]}`);
  for (const day of [...nextWeek, nextWeek[1]!, nextWeek[6]!, nextWeek[5]!]) {
    await inStrip(page, day).click();
    await expect(page).toHaveURL(new RegExp(`#day-${day}$`));
    await expect(page.locator(`#day-${day} h3`)).toBeInViewport();
    await expectHighlighted(page, day);
  }
});

test("changing week highlights the same day of that week while it is in view", async ({
  page,
  sql,
}) => {
  const url = await openDemo(page);
  const { width, height } = page.viewportSize()!;
  await page.setViewportSize({ width, height: 3 * height });
  await page.goto(`${url}?date=${nextWeek[3]}`);
  await page.evaluate(() => scrollTo(0, 60));
  await page.getByRole("link", { name: "Previous week" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${addDays(nextWeek[3]!, -7)}`));
  await expectHighlighted(page, addDays(nextWeek[3]!, -7));

  await page.setViewportSize({ width, height });
  // Two tall posters on Monday push Sunday off the screen.
  const groupId = groupIdOf(url);
  await sql`update activities set starts_at = ${`${nextWeek[0]}T18:00:00Z`}
    where group_id = ${groupId} and title in ('Lebanese dinner', 'Museum visit')`;
  await page.goto(`${url}?date=${addDays(nextWeek[6]!, -7)}`);
  await page.getByRole("link", { name: "Next week" }).click();
  await expect(page).toHaveURL(new RegExp(`date=${nextWeek[6]}`));
  await expectHighlighted(page, nextWeek[0]!);
  await page.getByRole("link", { name: "Propose an activity" }).click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(nextWeek[0]!);
});

test("the highlighted day is in view after a reload", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${nextWeek[0]}`);
  await inStrip(page, nextWeek[5]!).click();
  await expectHighlighted(page, nextWeek[5]!);
  // The browser puts the page back where it was, or at its top when it is not yet long enough.
  await page.reload();
  await expect(async () => {
    const hrefs = await strip(page)
      .getByRole("link")
      .evaluateAll(
        (links, ink) =>
          links
            .filter((link) => getComputedStyle(link).backgroundColor === ink)
            .map((link) => link.getAttribute("href")!),
        INK,
      );
    expect(hrefs).toHaveLength(1);
    await expect(page.locator(`${hrefs[0]} h3`)).toBeInViewport({ timeout: 100 });
  }).toPass({ timeout: 5000 });
});

test("a week of another year says which", async ({ page }) => {
  const url = await openDemo(page);
  const year = Number(today.slice(0, 4)) + 2;
  await page.goto(`${url}?date=${year}-06-15`);
  await expect(page.getByText("Nothing planned this week").first()).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: String(year) })).toBeVisible();
});

test("today stays marked when another day is highlighted", async ({ page }) => {
  await openDemo(page);
  const other = weekOf(today).find((day) => day !== today)!;
  await inStrip(page, other).click();
  await expectHighlighted(page, other);
  const marked = strip(page).locator("[aria-current=date]");
  await expect(marked).toHaveAttribute("href", `#day-${today}`);
  await expect(marked).toHaveCSS("border-top-color", INK);
  await expect(marked.locator("strong")).toHaveCSS("text-decoration-line", "underline");
  await expectAccessible(page);
});

test("the + button proposes on the day on screen and hides nothing", async ({ page, sql }) => {
  const url = await openDemo(page);
  const browser = await page.context().newCDPSession(page);
  const insets = { top: 50, bottom: 34, left: 0, right: 0 };
  await browser.send("Emulation.setSafeAreaInsetsOverride", { insets });
  await page.goto(`${url}?date=${nextWeek[0]}`);
  const propose = page.getByRole("link", { name: "Propose an activity" });
  await expect(propose).toHaveCount(1);

  const button = await boxOf(propose);
  expect(button.y + button.height).toBeLessThanOrEqual(page.viewportSize()!.height - insets.bottom);
  expect(Math.min(button.width, button.height)).toBeGreaterThanOrEqual(44);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const last = await boxOf(page.getByText("Times are shown in the group's timezone"));
  expect(last.y + last.height).toBeLessThanOrEqual((await boxOf(propose)).y);

  await inStrip(page, nextWeek[4]!).click();
  await expectHighlighted(page, nextWeek[4]!);
  await propose.click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(nextWeek[4]!);

  // A week without Activities has no days to scroll: the button keeps the date of the address.
  await sql`delete from activities where group_id = ${groupIdOf(url)}`;
  await page.goto(`${url}?date=${nextWeek[2]}`);
  await propose.click();
  await expect(page.getByLabel("Date", { exact: true })).toHaveValue(nextWeek[2]!);
});

for (const locale of ["en", "fr"]) {
  test(`the week and its controls fit on one line (${locale})`, async ({ page }) => {
    const url = (await openDemo(page)).replace("/en/", `/${locale}/`);
    // Weeks over two months, with the longest short names in French and in English.
    for (const date of ["2029-01-29", "2027-09-28", "2027-03-01", "2026-12-30", "2028-09-27"]) {
      await page.goto(`${url}?date=${date}`);
      const controls = page
        .getByRole("navigation", { name: locale === "en" ? "Change dates" : "Changer de dates" })
        .filter({ visible: true });
      const week = page.getByRole("heading", { level: 2 }).filter({ visible: true }).first();
      const [weekBox, controlsBox] = [await boxOf(week), await boxOf(controls)];
      expect(weekBox.height).toBeLessThan(30);
      expect(controlsBox.height).toBeLessThan(50);
      expect(weekBox.x + weekBox.width).toBeLessThanOrEqual(controlsBox.x);
      const middle = (box: typeof weekBox) => box.y + box.height / 2;
      expect(Math.abs(middle(weekBox) - middle(controlsBox))).toBeLessThan(4);
      expect(await week.evaluate((heading) => heading.scrollWidth - heading.clientWidth)).toBe(0);
      await expectAccessible(page);
    }
  });
}
