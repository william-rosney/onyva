import { expect, test } from "@playwright/test";
import { expectAccessible } from "./accessible";

for (const { locale, link, addendum } of [
  { locale: "fr", link: "Confidentialité", addendum: "avenant de confidentialité Turnstile" },
  { locale: "en", link: "Privacy", addendum: "Turnstile Privacy Addendum" },
]) {
  test(`a visitor reads the privacy page without signing in (${locale})`, async ({ page }) => {
    for (const start of [`/${locale}`, `/${locale}/sign-in`]) {
      await page.goto(start);
      await page.getByRole("link", { name: link, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${locale}/privacy$`));
    }
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(link);
    await expect(page).toHaveTitle(`${link} · Onyva`);
    await expect(page.getByText("William Rosney")).toBeVisible();
    await expect(page.getByRole("link", { name: "privacy@wrosney.com" }).first()).toHaveAttribute(
      "href",
      "mailto:privacy@wrosney.com",
    );
    await expect(page.getByRole("link", { name: addendum })).toHaveAttribute(
      "href",
      "https://www.cloudflare.com/turnstile-privacy-policy/",
    );
    await expectAccessible(page);
  });
}
