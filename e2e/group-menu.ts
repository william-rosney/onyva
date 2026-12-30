import { expect, test, type Page } from "@playwright/test";

/** On a phone, the links to the Group's pages are in a menu under its name. */
export async function openGroupMenu(page: Page) {
  if (test.info().project.name !== "mobile") return;
  const button = page.getByRole("heading", { level: 1 }).getByRole("button");
  // The first tap may come before the page is interactive.
  await expect(async () => {
    if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
    await expect(button).toHaveAttribute("aria-expanded", "true", { timeout: 500 });
  }).toPass();
}

export async function followGroupLink(page: Page, name: string) {
  await openGroupMenu(page);
  await page.getByRole("link", { name, exact: true }).click();
}
