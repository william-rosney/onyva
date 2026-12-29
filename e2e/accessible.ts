import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Checks WCAG AA, and that nothing overflows the width of the screen. */
export async function expectAccessible(page: Page) {
  // Next.js takes the title away for a moment while it changes or refreshes the page, which can
  // happen during the analysis. What is really wrong is still there at the next attempt.
  await expect(async () => {
    await expect(page).toHaveTitle(/./);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([]);
  }).toPass({ timeout: 10_000 });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);
}
