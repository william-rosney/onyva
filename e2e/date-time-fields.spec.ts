import { expect, test, type Page } from "@playwright/test";
import { addDays, addMonths, dayOf, dayToUtc, isSameMonth, shiftMonths } from "../src/lib/calendar";
import { showDay } from "../src/lib/typed-date";
import { expectAccessible } from "./accessible";
import { openDemo } from "./open-demo";

const TIMEZONE = "Europe/Paris";
const today = dayOf(new Date(), TIMEZONE);
test.use({ timezoneId: TIMEZONE });

const copy = {
  en: {
    date: "Date",
    time: "Time",
    title: "Title",
    pickDate: "Pick a date",
    pickTime: "Pick a time",
    nextMonth: "Next month",
    submit: "Propose",
    halfPastSeven: "7:30 PM",
  },
  fr: {
    date: "Date",
    time: "Heure",
    title: "Titre",
    pickDate: "Choisir une date",
    pickTime: "Choisir une heure",
    nextMonth: "Mois suivant",
    submit: "Proposer",
    halfPastSeven: "19:30",
  },
} as const;
type Language = keyof typeof copy;

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const inFull = (day: string, language: Language) =>
  new Intl.DateTimeFormat(language, {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(dayToUtc(day));

async function openForm(page: Page, language: Language, day = today) {
  const url = await openDemo(page);
  await page.goto(`${url.replace("/en/", `/${language}/`)}/activities/new?date=${day}`);
  await expect(field(page, copy[language].title)).toBeVisible();
}

/** Opens the month, once the page answers. */
async function openMonth(page: Page, language: Language) {
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    if (!(await dialog.isVisible())) await button(page, copy[language].pickDate).click();
    await expect(dialog).toBeVisible({ timeout: 500 });
  }).toPass();
  return dialog;
}

for (const [language, browserLanguage] of [
  ["fr", "en-US"],
  ["en", "fr-FR"],
] as const) {
  const words = copy[language];

  test.describe(`a page in ${language}, in a browser in ${browserLanguage}`, () => {
    test.use({ locale: browserLanguage });

    test("the fields are written in the page's language", async ({ page }) => {
      const day = addDays(today, 40);
      await openForm(page, language, day);
      const [year, month, date] = day.split("-");
      await expect(field(page, words.date)).toHaveValue(
        language === "fr" ? `${date}/${month}/${year}` : `${month}/${date}/${year}`,
      );
      await field(page, words.time).fill("19:30");
      await field(page, words.time).blur();
      await expect(field(page, words.time)).toHaveValue(words.halfPastSeven);

      const dialog = await openMonth(page, language);
      await expect(dialog.getByRole("columnheader").first()).toHaveText(
        language === "fr" ? "lun." : "Mon",
      );
      await expect(dialog.getByRole("heading")).toHaveText(
        new Intl.DateTimeFormat(language, {
          timeZone: "UTC",
          month: "long",
          year: "numeric",
        }).format(dayToUtc(day)),
      );
      await expectAccessible(page);
    });

    test("a date and a time are picked", async ({ page }) => {
      await openForm(page, language);
      const day = addDays(addMonths(today, 1), 14);
      const dialog = await openMonth(page, language);
      await button(page, words.nextMonth).click();
      await button(page, inFull(day, language)).click();
      await expect(dialog).toBeHidden();
      await expect(button(page, words.pickDate)).toBeFocused();
      await expect(field(page, words.date)).toHaveValue(showDay(day, language));

      await field(page, words.pickTime).selectOption({ label: words.halfPastSeven });
      await expect(field(page, words.time)).toHaveValue(words.halfPastSeven);
      await field(page, words.title).fill("Sushi");
      await button(page, words.submit).click();
      await expect(page.getByRole("article")).toContainText(words.halfPastSeven);
      await expect(page.getByRole("article")).toContainText(
        new Intl.DateTimeFormat(language, {
          timeZone: "UTC",
          day: "numeric",
          month: "long",
        }).format(dayToUtc(day)),
      );
    });
  });
}

test("the keyboard picks a day, and never one that is past", async ({ page }) => {
  await openForm(page, "en", addDays(today, 1));
  const dialog = await openMonth(page, "en");
  const day = (date: string) => button(page, inFull(date, "en"));
  await expect(day(addDays(today, 1))).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(day(addDays(today, 8))).toBeFocused();
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowUp");
  await expect(day(today)).toBeFocused();
  await page.keyboard.press("PageDown");
  await expect(day(shiftMonths(today, 1))).toBeFocused();
  await button(page, "Previous month").focus();
  await page.keyboard.press("Enter");
  await expect(button(page, "Previous month")).toBeDisabled();
  await expect(button(page, "Previous month")).toBeFocused();
  if (isSameMonth(addDays(today, -1), today)) {
    await expect(day(addDays(today, -1))).toBeDisabled();
  }

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.locator("[name=date]")).toHaveValue(addDays(today, 1));

  await page.keyboard.press("Enter");
  await expect(day(addDays(today, 1))).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await expect(dialog).toBeHidden();
  await expect(page.locator("[name=date]")).toHaveValue(addDays(today, 2));
});

test("what was typed survives a refused form", async ({ page }) => {
  await openForm(page, "fr");
  await field(page, "Titre").fill("Sushi");
  await field(page, "Date").fill("31/02/2099");
  await field(page, "Heure").fill("tard");
  await button(page, "Proposer").click();
  await expect(field(page, "Date")).toBeFocused();
  await expect(field(page, "Date")).toHaveAccessibleDescription(
    "Saisissez une date, comme 31/12/2030. Jour/mois/année",
  );
  await expect(field(page, "Date")).toHaveValue("31/02/2099");
  await expect(field(page, "Heure")).toHaveValue("tard");

  // The server still refuses a past date that was typed.
  await field(page, "Date").fill("1/2/2020");
  await field(page, "Heure").fill("19h30");
  await button(page, "Proposer").click();
  await expect(field(page, "Date")).toHaveAccessibleDescription(
    "Choisissez une date qui n'est pas passée. Jour/mois/année",
  );
  await expect(field(page, "Date")).toHaveValue("01/02/2020");
  await expect(field(page, "Heure")).toHaveValue("19:30");
});

for (const language of ["en", "fr"] as const) {
  test(`the fields fit a phone (${language})`, async ({ page }) => {
    test.skip(test.info().project.name !== "mobile", "A phone's width");
    await openForm(page, language);
    const dialog = await openMonth(page, language);
    const box = (await dialog.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(375);
    const day = (await button(page, inFull(today, language)).boundingBox())!;
    expect(Math.min(day.width, day.height)).toBeGreaterThanOrEqual(40);
    await page.keyboard.press("Escape");
    const list = (await field(page, copy[language].pickTime).boundingBox())!;
    expect(list).toMatchObject({ width: 48, height: 48 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  });
}

test("editing keeps the date and time of the Activity", async ({ page }) => {
  await openForm(page, "fr", addDays(today, 40));
  await field(page, "Titre").fill("Sushi");
  await field(page, "Heure").fill("1945");
  await button(page, "Proposer").click();
  await page.getByRole("link", { name: "Modifier" }).click();
  await expect(field(page, "Date")).toHaveValue(showDay(addDays(today, 40), "fr"));
  await expect(field(page, "Heure")).toHaveValue("19:45");
  await field(page, "Date").fill(showDay(addDays(today, 41), "fr"));
  await button(page, "Enregistrer").click();
  await expect(page.getByRole("article")).toContainText("19:45");
  await expect(page.getByRole("article")).toContainText(inFull(addDays(today, 41), "fr"));
});
