import { hasLocale, type Locale } from "next-intl";
import { defineRouting } from "next-intl/routing";

/** Remembers the language of someone whose browser asks for another one. */
export const LOCALE_COOKIE = "NEXT_LOCALE";

export const routing = defineRouting({
  locales: ["fr", "en"],
  defaultLocale: "fr",
  // Kept for a year: the installed application starts at "/", and must open in the language last used.
  localeCookie: { name: LOCALE_COOKIE, maxAge: 365 * 24 * 60 * 60 },
});

/** The locale a browser sent, or the default one when it is not a language of the site. */
export function toLocale(value: unknown): Locale {
  return hasLocale(routing.locales, value) ? value : routing.defaultLocale;
}
