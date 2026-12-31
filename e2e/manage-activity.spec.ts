import { expect, test, type Page } from "@playwright/test";
import { addDays, dayOf } from "../src/lib/calendar";
import { expectAccessible } from "./accessible";
import { openDemo, viewAs } from "./open-demo";

const TIMEZONE = "Europe/Paris";
const inDays = (count: number) => addDays(dayOf(new Date(), TIMEZONE), count);
test.use({ timezoneId: TIMEZONE });

const heading = (page: Page) => page.getByRole("heading", { level: 1 });
const visible = (page: Page, text: string) =>
  page.getByText(text, { exact: true }).filter({ visible: true });

async function openActivity(page: Page, url: string, day: number, title: string) {
  await page.goto(`${url}?date=${inDays(day)}`);
  await page.getByRole("link", { name: title }).click();
  await expect(heading(page)).toHaveText(title);
}

test("a Member proposes an Activity, then edits it", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}?date=${inDays(8)}`);
  // On a phone, the button proposes on the day on screen.
  if (test.info().project.name === "mobile") {
    await page.locator(`[href="#day-${inDays(8)}"]`).click();
    await expect(page).toHaveURL(new RegExp(`#day-${inDays(8)}$`));
  }
  await page.getByRole("link", { name: "Propose an activity" }).click();
  await expect(heading(page)).toHaveText("Propose an activity");
  await expect(page.locator("[name=date]")).toHaveValue(inDays(8));
  await expectAccessible(page);

  await page.getByLabel("Title").fill("Sushi night");
  await page.getByLabel("Time", { exact: true }).fill("19:45");
  await page.getByLabel("Description").fill("All you can eat");
  await page.getByLabel("Place").fill("Sakura");
  await page.getByLabel("Link").fill("example.com/sushi");
  await page.getByLabel("Cost per person").fill("22.50");
  await page.getByLabel("Travel time").fill("45");
  const search = page.getByLabel("Search for an illustration");
  await search.fill("resto");
  await expect(page.getByRole("status")).toHaveText("1 illustration found");
  await search.press("Enter");
  await expect(heading(page)).toHaveText("Propose an activity");
  await page.getByText("Meal", { exact: true }).click();
  await search.fill("xylophone");
  await expect(page.getByRole("status")).toContainText("No illustration matches");
  await expect(page.getByRole("radio", { name: "Meal" })).toBeChecked();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Propose" }).click();

  await expect(heading(page)).toHaveText("Sushi night");
  const details = page.getByRole("article");
  for (const text of [
    "7:45 PM",
    "All you can eat",
    "Sakura",
    "45 min, leave at 7:00 PM",
    "€22.50 per person",
    "example.com",
    "You",
  ]) {
    await expect(details).toContainText(text);
  }
  await expect(details).toHaveClass(/bg-tomato/);

  await page.getByRole("link", { name: "Edit" }).click();
  await expect(heading(page)).toHaveText("Edit the activity");
  await expect(page.getByLabel("Time", { exact: true })).toHaveValue("7:45 PM");
  await expect(page.getByLabel("Cost per person")).toHaveValue("22.50");
  await expect(page.getByRole("radio", { name: "Meal" })).toBeChecked();
  await page.getByLabel("Title").fill("Ramen night");
  await page.getByLabel("Place").fill("");
  await page.getByLabel("Search for an illustration").fill("vélo");
  await page.getByText("Bike ride", { exact: true }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(heading(page)).toHaveText("Ramen night");
  await expect(details).toHaveClass(/bg-mint/);
  await expect(details).not.toContainText("Sakura");

  await page.getByRole("link", { name: "Back to the calendar" }).click();
  await expect(page.getByRole("link", { name: "Ramen night" })).toBeVisible();
});

for (const { locale, submit, title, messages } of [
  {
    locale: "en",
    submit: "Propose",
    title: "Title",
    messages: [
      "Give the activity a title.",
      "Enter a time, such as 7:30 PM.",
      "Enter a web address, such as https://example.com.",
      "Enter an amount, such as 12.50.",
      "Enter a whole number of minutes, such as 45.",
    ],
  },
  {
    locale: "fr",
    submit: "Proposer",
    title: "Titre",
    messages: [
      "Donnez un titre à l'activité.",
      "Saisissez une heure, comme 19:30.",
      "Saisissez une adresse web, comme https://example.com.",
      "Saisissez un montant, comme 12,50.",
      "Saisissez un nombre entier de minutes, comme 45.",
    ],
  },
]) {
  test(`invalid input is explained next to the field (${locale})`, async ({ page }) => {
    const url = await openDemo(page);
    await page.goto(`${url.replace("/en/", `/${locale}/`)}/activities/new`);
    const names = ["title", "time", "link", "cost", "travel"];
    await page.locator("[name=place]").fill("Kept");
    await page.locator("[name=link]").fill("javascript:alert(1)");
    await page.locator("[name=cost]").fill("a lot");
    await page.locator("[name=travel]").fill("far");
    await page.getByRole("button", { name: submit, exact: true }).click();

    for (const [index, name] of names.entries()) {
      const input = page.locator(`#${name}`);
      await expect(input).toHaveAttribute("aria-invalid", "true");
      await expect(input).toHaveAccessibleDescription(new RegExp(`^${escape(messages[index]!)}`));
      await expect(visible(page, messages[index]!)).toBeVisible();
    }
    await expect(page.getByLabel(title, { exact: true })).toBeFocused();
    await expect(page.locator("[name=place]")).toHaveValue("Kept");
    await expect(page.locator("[name=cost]")).toHaveValue("a lot");
    await expectAccessible(page);
  });
}

const escape = (text: string) => text.replace(/[.?]/g, "\\$&");

test("nothing typed is lost when the connection drops", async ({ page }) => {
  const url = await openDemo(page);
  await page.goto(`${url}/activities/new?date=${inDays(2)}`);
  await page.getByLabel("Title").fill("Sushi night");
  await page.getByLabel("Time", { exact: true }).fill("19:45");
  const isAction = (address: URL) => address.pathname.endsWith("/activities/new");
  await page.route(isAction, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByRole("button", { name: "Propose" }).click();
  await expect(
    visible(page, "The activity could not be saved. Try again in a moment."),
  ).toBeVisible();
  await page.unroute(isAction);
  await page.getByRole("button", { name: "Propose" }).click();
  await expect(heading(page)).toHaveText("Sushi night");
});

test("cancelling asks first, keeps the Activity visible, and can be undone", async ({ page }) => {
  const url = await openDemo(page);
  await openActivity(page, url, 5, "Museum visit");
  const cancel = page.getByRole("button", { name: "Cancel the activity" });

  await cancel.click();
  await expect(page.getByRole("button", { name: "No, keep it" })).toBeFocused();
  await expectAccessible(page);
  await page.keyboard.press("Enter");
  await expect(cancel).toBeFocused();
  await expect(page.getByText("This activity will not take place.")).toBeHidden();

  await cancel.click();
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByRole("status")).toHaveText("The activity is cancelled.");
  await expect(page.getByRole("status")).toBeFocused();
  await expect(page.getByText("This activity will not take place.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Edit" })).toBeHidden();
  await expect(page.getByRole("heading", { name: "Coming (3)" })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "Back to the calendar" }).click();
  await expect(page.getByRole("link", { name: "Museum visit" })).toBeVisible();
  await expect(visible(page, "Cancelled").first()).toBeVisible();

  await openActivity(page, url, 5, "Museum visit");
  await page.getByRole("button", { name: "Restore the activity" }).click();
  await expect(page.getByRole("status")).toHaveText("The activity is back on.");
  await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();
  await expect(page.getByText("This activity will not take place.")).toBeHidden();
});

test("a Member manages their own Activities only", async ({ page }) => {
  const url = await openDemo(page);
  await viewAs(page, "Member");

  await openActivity(page, url, 5, "Museum visit"); // The visitor's own.
  await expect(page.getByRole("link", { name: "Edit" })).toBeVisible();

  await openActivity(page, url, 1, "Indoor climbing"); // Tom's.
  await expect(page.getByRole("link", { name: "Edit" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Cancel the activity" })).toBeHidden();
  await page.goto(`${page.url().split("?")[0]}/edit`);
  await expect(heading(page)).toHaveText("Indoor climbing");
});

test("an Activity that has started can no longer be changed", async ({ page }) => {
  const url = await openDemo(page);
  await openActivity(page, url, -5, "Forest hike");
  await expect(page.getByRole("link", { name: "Edit" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Cancel the activity" })).toBeHidden();
});
