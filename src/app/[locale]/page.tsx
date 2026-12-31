import { getLocale, getTranslations } from "next-intl/server";
import { connection } from "next/server";
import { getEnv } from "@/config/env";
import { Link } from "@/i18n/navigation";
import { listGroups } from "@/server/access";
import { getAccount } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { Brand } from "./brand";
import { primaryButtonClass } from "./button";
import { ExampleActivity, HowItWorks } from "./presentation";
import { SignOutButton } from "./sign-out-button";
import { TryDemoButton } from "./try-demo-button";
import { textLinkClass } from "./text-link";

const SOURCE_CODE = "https://github.com/william-rosney/onyva";

export default async function HomePage() {
  const locale = await getLocale();
  const t = await getTranslations("Home");
  await connection(); // The captcha key is read when the server runs, not when it is built.
  const account = await getAccount();
  const otherLocale = locale === "fr" ? "en" : "fr";

  return (
    <main className="bg-sun min-h-safe-dvh flex flex-col justify-between gap-10 p-6 md:p-12">
      <Brand />
      {account ? (
        <div className="max-w-3xl">
          <Introduction />
          <div className="mt-8">
            <MyGroups userId={account.id} />
            <p className="mt-10 break-words">{t("signedInAs", { email: account.email })}</p>
            <SignOutButton />
            <div className="mt-2">
              <Link href="/delete-account" className={textLinkClass}>
                {t("deleteAccount")}
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="grid items-center gap-12 lg:grid-cols-[3fr_2fr]">
            <div className="max-w-3xl">
              <Introduction />
              <TryDemoButton siteKey={getEnv().TURNSTILE_SITE_KEY} />
              <Link href="/sign-in" className={`${textLinkClass} mt-4 font-semibold`}>
                {t("signIn")}
              </Link>
            </div>
            <ExampleActivity />
          </div>
          <HowItWorks />
        </>
      )}
      <div className="flex flex-wrap gap-x-6">
        <Link
          href="/"
          locale={otherLocale}
          hrefLang={otherLocale}
          lang={otherLocale}
          className={textLinkClass}
        >
          {t("otherLocale")}
        </Link>
        <Link href="/privacy" className={textLinkClass}>
          {t("privacy")}
        </Link>
        <a href={SOURCE_CODE} className={textLinkClass}>
          {t("sourceCode")}
        </a>
      </div>
    </main>
  );
}

async function Introduction() {
  const t = await getTranslations("Home");
  return (
    <>
      <h1 className="font-display text-4xl leading-tight font-extrabold text-balance md:text-6xl">
        {t("title")}
      </h1>
      <p className="mt-6 max-w-prose text-lg">{t("description")}</p>
    </>
  );
}

async function MyGroups({ userId }: { userId: string }) {
  const t = await getTranslations("Home");
  const groups = await listGroups(getDb(), userId);
  return (
    <section aria-labelledby="my-groups">
      <h2 id="my-groups" className="font-display text-2xl font-extrabold">
        {t("myGroups")}
      </h2>
      {groups.length === 0 ? (
        <p className="mt-3 max-w-prose">{t("noGroup")}</p>
      ) : (
        <ul className="mt-3 grid gap-3">
          {groups.map(({ id, name, role }) => (
            <li key={id}>
              <Link
                href={`/groups/${id}`}
                className="border-ink flex min-h-14 items-center justify-between gap-4 rounded-2xl border-2 bg-white px-5 py-3 text-lg font-bold"
              >
                <span className="min-w-0 wrap-anywhere">{name}</span>
                {role === "admin" && <span className="text-sm font-semibold">{t("admin")}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/groups/new" className={`${primaryButtonClass} mt-6 inline-flex items-center`}>
        {t("createGroup")}
      </Link>
    </section>
  );
}
