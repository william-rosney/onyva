import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { LOCALE_COOKIE, routing } from "@/i18n/routing";
import { offlinePage } from "./offline-page";

/** Built once: a deployment that changes a word here gives installed applications a new version. */
export const dynamic = "force-static";

/**
 * The service worker. It only answers when a page cannot be reached, with a page it carries itself.
 * It has no cache, so nothing about a Group stays on the device, and pages are never outdated.
 */
export async function GET() {
  const pages = Object.fromEntries(
    await Promise.all(
      routing.locales.map(async (locale) => [locale, await translatedPage(locale)] as const),
    ),
  );
  return new Response(serviceWorker(pages), {
    headers: { "Content-Type": "text/javascript; charset=utf-8", "Cache-Control": "no-cache" },
  });
}

async function translatedPage(locale: Locale) {
  const t = await getTranslations({ locale, namespace: "Offline" });
  return offlinePage({
    locale,
    title: t("title"),
    description: t("description"),
    retry: t("retry"),
  });
}

const serviceWorker = (pages: Record<string, string>) => `
const pages = ${JSON.stringify(pages)};

// A new version replaces the previous one at once. They keep nothing they could disagree on.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate" || event.request.method !== "GET") return;
  event.respondWith(fetch(event.request).catch(() => offline(event.request.url)));
});

async function offline(url) {
  return new Response(pages[await localeOf(url)], {
    status: 503,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

// The same order as the server: the address, the language chosen, then those of the device.
async function localeOf(url) {
  const chosen = await self.cookieStore?.get("${LOCALE_COOKIE}").catch(() => null);
  const wanted = [new URL(url).pathname.split("/")[1], chosen?.value, ...navigator.languages];
  return (
    wanted.map((language) => language?.split("-")[0]).find((language) => Object.hasOwn(pages, language)) ??
    "${routing.defaultLocale}"
  );
}
`;
