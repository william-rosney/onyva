import { expect, test, type Page } from "@playwright/test";
import { addDays, dayOf } from "../src/lib/calendar";
import { expectAccessible } from "./accessible";
import { openDemo, viewAs } from "./open-demo";

const TIMEZONE = "Europe/Paris";
test.use({ timezoneId: TIMEZONE });

const role = (page: Page, name: string) =>
  page.getByRole("group", { name: "View as" }).getByRole("button", { name, exact: true });
const edit = (page: Page) => page.getByRole("link", { name: "Edit" });
const cancel = (page: Page) => page.getByRole("button", { name: "Cancel the activity" });

/** Tom's Activity, tomorrow. */
async function openClimbing(page: Page, url: string) {
  await page.goto(`${url}?date=${addDays(dayOf(new Date(), TIMEZONE), 1)}`);
  await page.getByRole("link", { name: "Indoor climbing" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Indoor climbing");
}

test("a visitor sees the demo as a Member, then as an Admin again", async ({ page }) => {
  const url = await openDemo(page);
  await expect(role(page, "Admin")).toHaveAttribute("aria-pressed", "true");
  await expectAccessible(page);

  await openClimbing(page, url);
  await expect(edit(page)).toBeVisible();
  await cancel(page).click();
  await viewAs(page, "Member");
  await expect(edit(page)).toBeHidden();
  await expect(page.getByText("A member manages only the activities they proposed")).toBeVisible();
  await expectAccessible(page);

  // The choice is kept from page to page.
  await page.getByRole("link", { name: "Back to the calendar" }).click();
  await expect(role(page, "Member")).toHaveAttribute("aria-pressed", "true");

  await openClimbing(page, url);
  await role(page, "Admin").focus();
  await page.keyboard.press("Enter");
  await expect(edit(page)).toBeVisible();
  await expect(cancel(page)).toBeVisible();
  await expect(role(page, "Admin")).toBeFocused();
});

test("the server refuses what the new role may not do, even from an old page", async ({
  page,
  context,
}) => {
  const url = await openDemo(page);
  // A page left open without updates still offers what an Admin may do.
  await page.route("**/live", (route) => route.abort());
  await openClimbing(page, url);
  await cancel(page).click();

  const second = await context.newPage();
  await second.goto(url);
  await viewAs(second, "Member");

  const refusal = page.waitForResponse((response) => response.request().method() === "POST");
  await page.getByRole("button", { name: "Yes, cancel it" }).click();
  expect((await refusal).status()).toBe(404);
  // The old page catches up with the new role.
  await expect(role(page, "Member")).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Yes, cancel it" })).toBeHidden();
  await openClimbing(second, url);
  await expect(second.getByText("This activity will not take place.")).toBeHidden();
});

test("a change of role that could not be sent is explained and undone", async ({ page }) => {
  await openDemo(page);
  await page.route(/\/groups\//, (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await role(page, "Member").click();
  await expect(page.getByText("The point of view could not be changed.")).toBeVisible();
  await expect(role(page, "Admin")).toHaveAttribute("aria-pressed", "true");
});
