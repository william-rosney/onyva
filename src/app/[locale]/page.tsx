import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { getEnv } from "@/config/env";
import { Link } from "@/i18n/navigation";
import { getAccount } from "@/server/auth/session";
import { SignOutButton } from "./sign-out-button";
import { TryDemoButton } from "./try-demo-button";

export default async function HomePage() {
  const locale = await getLocale();
  const t = await getTranslations("Home");
  await connection(); // The captcha key is read when the server runs, not when it is built.
  const account = await getAccount();
  const otherLocale = locale === "fr" ? "en" : "fr";

  return (
    <main className="bg-sun flex min-h-dvh flex-col justify-between gap-10 p-6 md:p-12">
      <p className="font-display text-xl font-extrabold">Onyva</p>
      <div className="max-w-3xl">
        <h1 className="font-display text-4xl leading-tight font-extrabold text-balance md:text-6xl">
          {t("title")}
        </h1>
        <p className="mt-6 max-w-prose text-lg">{t("description")}</p>
        {account ? (
          <div className="mt-8">
            <p className="break-words">{t("signedInAs", { email: account.email })}</p>
            <SignOutButton />
          </div>
        ) : (
          <>
            <TryDemoButton siteKey={getEnv().TURNSTILE_SITE_KEY} />
            <Link
              href="/sign-in"
              className="mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4"
            >
              {t("signIn")}
            </Link>
          </>
        )}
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
