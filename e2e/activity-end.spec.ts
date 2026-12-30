import { expect, type Page } from "@playwright/test";
import { addDays, dayOf, weekOf } from "../src/lib/calendar";
import { showDay } from "../src/lib/typed-date";
import { expectAccessible } from "./accessible";
import { groupIdOf, openDemo } from "./open-demo";
import { test } from "./test";

const TIMEZONE = "Europe/Paris";
test.use({ timezoneId: TIMEZONE });

const nextWeek = weekOf(addDays(dayOf(new Date(), TIMEZONE), 7));
const [monday, tuesday, wednesday, thursday] = nextWeek as [string, string, string, string];
const isMobile = () => test.info().project.name === "mobile";
const field = (page: Page, name: string) => page.locator(`#${name}`);
const links = (page: Page, name: string) => page.getByRole("link", { name });

/** Fills the form of a new Activity that starts on Monday at 7:30 PM. */
async function fillStart(page: Page, language: "en" | "fr" = "en") {
  const url = (await openDemo(page)).replace("/en/", `/${language}/`);
  await page.goto(`${url}/activities/new?date=${monday}`);
  await field(page, "title").fill("Sushi night");
  await field(page, "time").fill("19:30");
  return url;
}

test("an end is proposed, shown, changed and removed", async ({ page }) => {
  const url = await fillStart(page);
  await field(page, "endDate").fill(showDay(monday, "en"));
  await field(page, "endTime").fill("10 PM");
  await expectAccessible(page);
  await page.getByRole("button", { name: "Propose" }).click();

  const details = page.getByRole("article");
  await expect(details).toContainText("End10:00 PM");
  await expect(details).toContainText("Duration2 hr 30 min");
  await expectAccessible(page);

  await page.goto(`${url}?date=${monday}`);
  if (isMobile()) {
    await expect(page.locator(`#day-${monday}`)).toContainText("7:30 PM – 10:00 PM");
  }
  await links(page, "Sushi night").click();
  await page.getByRole("link", { name: "Edit" }).click();
  await expect(field(page, "endDate")).toHaveValue(showDay(monday, "en"));
  await expect(field(page, "endTime")).toHaveValue("10:00 PM");
  await field(page, "endDate").fill("");
  await field(page, "endTime").fill("");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(details).toContainText("Sushi night");
  await expect(details).not.toContainText("Duration");
});

for (const [language, submit, missing, tooEarly] of [
  ["en", "Propose", "Enter a time, such as 7:30 PM.", "Choose an end that is after the start."],
  [
    "fr",
    "Proposer",
    "Saisissez une heure, comme 19:30.",
    "Choisissez une fin qui vient après le début.",
  ],
] as const) {
  test(`an end that is incomplete or too early is explained (${language})`, async ({ page }) => {
    await fillStart(page, language);
    const send = page.getByRole("button", { name: submit, exact: true });
    await field(page, "endDate").fill(showDay(monday, language));
    await send.click();
    await expect(field(page, "endTime")).toHaveAccessibleDescription(missing);
    await field(page, "endTime").fill("19:30");
    await send.click();
    await expect(field(page, "endTime")).toHaveAccessibleDescription(tooEarly);
    await expect(field(page, "endTime")).toBeFocused();
    await expect(field(page, "endDate")).toHaveValue(showDay(monday, language));
    await expectAccessible(page);
  });
}

test("the end cannot be picked before the start", async ({ page }) => {
  await fillStart(page);
  await field(page, "date").fill(showDay(wednesday, "en"));
  await page.getByRole("button", { name: "Pick an end date" }).click();
  const chosen = page.locator("dialog[open] td [tabindex='0']");
  await expect(chosen).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("Enter");
  await expect(field(page, "endDate")).toHaveValue(showDay(wednesday, "en"));
});

test("several days show on each of them, in every view", async ({ page, sql }) => {
  const url = await openDemo(page);
  const group = groupIdOf(url);
  await sql`update activities set
    starts_at = (${`${monday} 18:00`})::timestamp at time zone ${TIMEZONE},
    ends_at = (${`${wednesday} 10:00`})::timestamp at time zone ${TIMEZONE}
    where group_id = ${group} and title = 'Forest hike'`;
  await page.goto(`${url}?date=${monday}`);
  await expect(links(page, "Forest hike")).toHaveCount(3);

  if (isMobile()) {
    const on = (day: string) => page.locator(`#day-${day}`);
    await expect(on(monday)).toContainText("6:00 PM – Wed");
    await expect(on(tuesday)).toContainText("until Wed");
    await expect(on(wednesday)).toContainText("until 10:00 AM");
    await expect(on(thursday)).not.toContainText("Forest hike");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
    await page.goto(`${url.replace("/en/", "/fr/")}?date=${monday}`);
    await expect(on(tuesday)).toContainText("jusqu'au mer.");
    await expect(on(wednesday)).toContainText("jusqu'à 10:00");
    await page.goto(`${url}?date=${monday}`);
  } else {
    await page.goto(`${url}?view=month&date=${monday}`);
    await expect(page.getByRole("table")).toBeVisible();
    await expect(links(page, "Forest hike")).toHaveCount(3);
  }
  await expectAccessible(page);
  await links(page, "Forest hike").nth(1).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Forest hike");
  await expect(page.getByRole("article")).toContainText("Duration1 day 16 hr");
});

test("a block is as high as the Activity is long", async ({ page, sql }) => {
  test.skip(isMobile(), "The week view of a desktop");
  const url = await openDemo(page);
  const group = groupIdOf(url);
  const plan = (title: string, day: string, minutes: number | null) => sql`update activities set
    starts_at = (${`${day} 10:00`})::timestamp at time zone ${TIMEZONE},
    ends_at = (${`${day} 10:00`})::timestamp at time zone ${TIMEZONE}
      + ${minutes}::int * interval '1 minute',
    travel_minutes = null
    where group_id = ${group} and title = ${title}`;
  await plan("Forest hike", monday, 240);
  await plan("Museum visit", tuesday, 60);
  await plan("Jazz concert", wednesday, 10);
  await plan("Lebanese dinner", thursday, null);
  await page.goto(`${url}?date=${monday}`);
  for (const [title, height] of [
    ["Forest hike", 192],
    ["Museum visit", 48],
    ["Jazz concert", 24],
    ["Lebanese dinner", 84],
  ] as const) {
    const box = (await links(page, title).boundingBox())!;
    expect(box.height, title).toBeCloseTo(height, 0);
  }
  await expectAccessible(page);
  await links(page, "Jazz concert").click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jazz concert");
});
