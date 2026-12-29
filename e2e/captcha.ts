import type { Page } from "@playwright/test";

/**
 * Stands in for Cloudflare's Turnstile script, so that a test does not fail when it cannot be
 * downloaded. It gives the token of Cloudflare's test keys, which the server still verifies:
 * https://developers.cloudflare.com/turnstile/troubleshooting/testing/
 */
export async function stubTurnstile(page: Page) {
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.turnstile = {
        render(container, { callback }) {
          setTimeout(() => callback("XXXX.DUMMY.TOKEN.XXXX"));
          return "stub";
        },
        remove() {},
      };`,
    }),
  );
}
