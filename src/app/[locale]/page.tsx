import { hasLocale, useTranslations } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import { use } from "react";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export default function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = use(params);
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = useTranslations("Home");
  const otherLocale = locale === "fr" ? "en" : "fr";

  return (
    <main className="bg-sun flex min-h-dvh flex-col justify-between gap-10 p-6 md:p-12">
      <p className="font-display text-xl font-extrabold">Onyva</p>
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl leading-tight font-extrabold text-balance md:text-6xl">
          {t("title")}
        </h1>
        <p className="mt-6 max-w-prose text-lg">{t("description")}</p>
      </div>
      <Link
        href="/"
        locale={otherLocale}
        hrefLang={otherLocale}
        lang={otherLocale}
        className="inline-flex min-h-11 items-center self-start underline underline-offset-4"
      >
        {t("otherLocale")}
      </Link>
    </main>
  );
}
