import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getEnv } from "@/config/env";
import { Link, redirect } from "@/i18n/navigation";
import { CODE_MINUTES } from "@/server/auth/code-email";
import { getAccount } from "@/server/auth/session";
import { afterSignIn, readGroupLink } from "../group-link";
import { SignInForm } from "./sign-in-form";
import { textLinkClass } from "../text-link";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("SignIn");
  return { title: `${t("title")} · Onyva` };
}

export default async function SignInPage({ searchParams }: PageProps<"/[locale]/sign-in">) {
  const locale = await getLocale();
  const query = await searchParams;
  const groupLink = readGroupLink(query);
  if (await getAccount()) redirect({ href: afterSignIn(groupLink) || "/", locale });
  const t = await getTranslations("SignIn");
  const env = getEnv();

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <Link href="/" className={textLinkClass}>
        {t("home")}
      </Link>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4">{t("description")}</p>
      <SignInForm
        siteKey={env.TURNSTILE_SITE_KEY}
        codeMinutes={CODE_MINUTES}
        hasGoogle={Boolean(env.GOOGLE_CLIENT_ID)}
        // Google, or Better Auth on its behalf, comes back here with an error in the address.
        googleFailed={query.error !== undefined}
        groupLink={groupLink}
      />
      <Link href="/privacy" className={`${textLinkClass} mt-8`}>
        {t("privacy")}
      </Link>
    </main>
  );
}
