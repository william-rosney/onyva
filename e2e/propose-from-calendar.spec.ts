import { expect, type Page } from "@playwright/test";
import { addDays, addMonths, dayOf, monthOf, weekOf } from "../src/lib/calendar";
import { expectAccessible } from "./accessible";
import { groupIdOf, openDemo } from "./open-demo";
import { test } from "./test";

const TIMEZONE = "Europe/Paris";
const today = dayOf(new Date(), TIMEZONE);
const nextWeek = weekOf(addDays(today, 7));
const lastWeek = weekOf(addDays(today, -7));
test.use({ timezoneId: TIMEZONE });
test.beforeEach(({ isMobile }) => test.skip(isMobile, "A phone shows a list, without free slots."));

const HOUR = 48;
const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const slotLink = (page: Page, day: string) => page.locator(`#slot-${day}`);
const date = (page: Page) => page.getByLabel("Date", { exact: true });
const time = (page: Page) => page.getByLabel("Time", { exact: true });
/** A slot that is shown, and that React listens to: before that, it ignores pointer and keys. */
async function readySlot(page: Page, day: string) {
  const slot = slotLink(page, day);
  await expect(slot).toBeVisible();
  await expect
    .poll(() =>
      slot.evaluate((link) => Object.keys(link).some((key) => key.startsWith("__reactProps"))),
    )
    .toBe(true);
  return slot;
}
/** A point of a day's column. An empty week starts at 8 AM. */
const at = (hour: number) => ({ x: 20, y: (hour - 8) * HOUR });

async function openEmptyWeek(page: Page, sql: import("postgres").Sql, day: string) {
  const url = await openDemo(page);
  await sql`delete from activities where group_id = ${groupIdOf(url)}`;
  await page.goto(`${url}?date=${day}`);
  return url;
}

test("a free slot of the week opens the form with its day and time", async ({ page, sql }) => {
  const url = await openEmptyWeek(page, sql, nextWeek[0]!);
  const slot = await readySlot(page, nextWeek[3]!);

  // 14:40 belongs to the half hour that starts at 14:30.
  await slot.hover({ position: at(14 + 40 / 60) });
  await expect(slot).toHaveAccessibleName(/^Propose on Thursday, .+ 2:30 PM$/);
  await expect(slot.getByText("2:30 PM")).toHaveCSS("opacity", "1");
  await expect(slotLink(page, nextWeek[4]!).getByText("2:30 PM")).toHaveCSS("opacity", "0");
  await expectAccessible(page);

  await slot.click({ position: at(19.75) });
  await expect(heading(page)).toHaveText("Propose an activity");
  await expect(date(page)).toHaveValue(nextWeek[3]!);
  await expect(time(page)).toHaveValue("19:30");

  await page.getByRole("link", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL(`${url}?date=${nextWeek[0]}`);
});

test("a free part of the month opens the form with its day only", async ({ page }) => {
  const url = await openDemo(page);
  const month = addMonths(today, 1);
  // The last day shown often belongs to the month after.
  const day = monthOf(month).at(-1)!.at(-1)!;
  await page.goto(`${url}?view=month&date=${month}`);
  await (await readySlot(page, day)).hover();
  await expect(slotLink(page, day).getByText("+")).toHaveCSS("opacity", "1");
  await expectAccessible(page);
  await (await readySlot(page, day)).click();
  await expect(date(page)).toHaveValue(day);
  await expect(time(page)).toHaveValue("");

  await page.getByRole("link", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL(`${url}?view=month&date=${month}`);
  await expect(page.getByRole("table")).toBeVisible();
});

test("an Activity still opens over the free slots", async ({ page }) => {
  const url = await openDemo(page);
  for (const view of ["week", "month"]) {
    await page.goto(`${url}?view=${view}&date=${addDays(today, 1)}`);
    await page.getByRole("link", { name: "Indoor climbing" }).click();
    await expect(heading(page)).toHaveText("Indoor climbing");
  }
});

test("past days and slots cannot be chosen", async ({ page, sql }) => {
  const url = await openEmptyWeek(page, sql, lastWeek[0]!);
  await expect(page.getByRole("link", { name: /^Propose on/ })).toHaveCount(0);

  await page.goto(`${url}?view=month&date=${today}`);
  await expect(slotLink(page, today)).toHaveCount(1);
  await expect(slotLink(page, addDays(today, -1))).toHaveCount(0);

  // Somewhere, it is a time of the day that leaves half of the slots.
  const hourUtc = new Date().getUTCHours();
  const offset = 12 - hourUtc;
  const timezone = offset === 0 ? "UTC" : `Etc/GMT${offset > 0 ? "-" : "+"}${Math.abs(offset)}`;
  await sql`update groups set timezone = ${timezone} where id = ${groupIdOf(url)}`;
  await page.goto(url);
  const slot = await readySlot(page, dayOf(new Date(), timezone));
  await slot.click({ position: { x: 20, y: 1 } });
  await expect(time(page)).toHaveValue(/^1[23]:[03]0$/);
});

test("the time is the Group's, whatever the viewer's timezone", async ({ page, browser, sql }) => {
  const url = await openEmptyWeek(page, sql, nextWeek[0]!);
  const context = await browser.newContext({
    timezoneId: "Asia/Tokyo",
    storageState: await page.context().storageState(),
  });
  const abroad = await context.newPage();
  await abroad.goto(`${url}?date=${nextWeek[0]}`);
  await (await readySlot(abroad, nextWeek[2]!)).click({ position: at(18.6) });
  await expect(date(abroad)).toHaveValue(nextWeek[2]!);
  await expect(time(abroad)).toHaveValue("18:30");
  await abroad.getByLabel("Title").fill("Sushi night");
  await abroad.getByRole("button", { name: "Propose" }).click();
  await expect(heading(abroad)).toHaveText("Sushi night");
  await expect(abroad.getByRole("article")).toContainText("6:30 PM");
  const [saved] = await sql`select starts_at at time zone ${TIMEZONE} as local from activities
    where group_id = ${groupIdOf(url)}`;
  expect(String((saved!.local as Date).toISOString())).toContain(`${nextWeek[2]}T18:30`);
  await context.close();
});

test("an invalid time in the address is ignored", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}/activities/new?date=${nextWeek[0]}&time=25:99`);
  await expect(date(page)).toHaveValue(nextWeek[0]!);
  await expect(time(page)).toHaveValue("");
});

test("the time of a day gone by is not kept for today", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}/activities/new?date=${lastWeek[0]}&time=19:30`);
  await expect(date(page)).toHaveValue(today);
  await expect(time(page)).toHaveValue("");
});

test("the keyboard chooses a slot from a single tab stop", async ({ page, sql }) => {
  const url = await openEmptyWeek(page, sql, nextWeek[0]!);
  await expect(page.locator('[id^="slot-"][tabindex="0"]')).toHaveCount(1);
  await (await readySlot(page, nextWeek[0]!)).focus();
  await expect(slotLink(page, nextWeek[0]!)).toHaveAccessibleName(/12:00 PM$/);
  for (const key of ["ArrowRight", "ArrowRight", "ArrowDown", "ArrowDown", "ArrowUp"]) {
    await page.keyboard.press(key);
  }
  await expect(slotLink(page, nextWeek[2]!)).toBeFocused();
  await expect(slotLink(page, nextWeek[2]!).getByText("12:30 PM")).toHaveCSS("opacity", "1");
  await expect(page.locator('[id^="slot-"][tabindex="0"]')).toHaveCount(1);
  await expectAccessible(page);
  await page.keyboard.press("Enter");
  await expect(date(page)).toHaveValue(nextWeek[2]!);
  await expect(time(page)).toHaveValue("12:30");

  const month = addMonths(today, 1);
  await page.goto(`${url}?view=month&date=${month}`);
  await expect(page.locator('[id^="slot-"][tabindex="0"]')).toHaveCount(1);
  const [first] = monthOf(month)
    .flat()
    .filter((day) => day >= today);
  await (await readySlot(page, first!)).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowRight");
  await expect(slotLink(page, addDays(first!, 8))).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(date(page)).toHaveValue(addDays(first!, 8));
});

test("the keyboard sees the time it chooses, even over an Activity", async ({ page, sql }) => {
  const url = await openDemo(page);
  await sql`update activities set starts_at = ${`${nextWeek[2]}T12:00:00`}::timestamp at time zone ${TIMEZONE}
    where group_id = ${groupIdOf(url)} and title = 'Museum visit'`;
  await page.goto(`${url}?date=${nextWeek[2]}`);
  const slot = await readySlot(page, nextWeek[2]!);
  await slot.focus();
  await expect(slot).toHaveAccessibleDescription(
    "Use the arrow keys to change the day and the time.",
  );
  // With Alt, the arrows belong to the browser.
  await page.keyboard.press("Alt+ArrowDown");
  const chip = slot.getByText("12:00 PM");
  await expect(chip).toHaveCSS("opacity", "1");
  const isOnTop = await chip.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    (element as HTMLElement).style.pointerEvents = "auto";
    return document.elementFromPoint(x + width / 2, y + height / 2) === element;
  });
  expect(isOnTop).toBe(true);
});

test("the header button returns to the month it was opened from", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?view=month&date=${today}`);
  await page.getByRole("link", { name: "Propose an activity" }).click();
  await expect(date(page)).toHaveValue(today);
  await page.getByRole("link", { name: "Leave without saving" }).click();
  await expect(page).toHaveURL(`${url}?view=month&date=${today}`);
});

test("a page left open catches up when a half hour passes", async ({ page }) => {
  await page.clock.install();
  await openDemo(page);
  await page.waitForLoadState("load");
  const refreshed = page.waitForRequest(
    (request) => request.headers()["rsc"] === "1" && !("next-router-prefetch" in request.headers()),
  );
  await page.clock.fastForward("31:00");
  await refreshed;
});
