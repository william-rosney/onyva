import type { Metadata, Viewport } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Figtree, Unbounded } from "next/font/google";
import { routing } from "@/i18n/routing";
import { Installable } from "./installable";
import "../globals.css";

const unbounded = Unbounded({ subsets: ["latin"], variable: "--font-unbounded" });
const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

/** Uses the whole screen, under the notch too. `globals.css` keeps the content clear of it. */
export const viewport: Viewport = { viewportFit: "cover" };

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Home");
  return {
    title: "Onyva",
    description: t("description"),
    // The name under the icon on an iPhone, whichever page it is installed from.
    appleWebApp: { title: "Onyva" },
  };
}

export default async function LocaleLayout({ children }: LayoutProps<"/[locale]">) {
  const locale = await getLocale();

  return (
    <html lang={locale} className={`${unbounded.variable} ${figtree.variable}`}>
      <body className="text-ink font-sans antialiased">
        <Installable />
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
