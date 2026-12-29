import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { openTakeoverLink, TakeoverClosed } from "@/server/access";
import { getAccount } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { primaryButtonClass } from "../../button";
import { signInHref } from "../../group-link";
import { submitTakeover } from "./actions";
import { TakeoverForm } from "./takeover-form";

type Props = PageProps<"/[locale]/takeovers/[token]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Takeover");
  return { title: `${t("pageTitle")} · Onyva`, robots: { index: false } };
}

const linkClass = "mt-4 inline-flex min-h-11 items-center underline underline-offset-4";

/** What a takeover link opens. Nobody takes a place just by opening it. */
export default async function TakeoverPage({ params }: Props) {
  const { token } = await params;
  const [locale, t, account] = await Promise.all([
    getLocale(),
    getTranslations("Takeover"),
    getAccount(),
  ]);
  const place = await openTakeoverLink(getDb(), account?.id ?? null, token).catch(
    (error: unknown) => {
      if (error instanceof TakeoverClosed) return null;
      throw error;
    },
  );
  if (!place) {
    return (
      <Screen title={t("closedTitle")}>
        <p>{t("closed")}</p>
        <Link href="/" className={linkClass}>
          {t("home")}
        </Link>
      </Screen>
    );
  }

  const { groupId, groupName: group, memberName: name, isMember } = place;
  if (isMember) {
    return (
      <Screen title={t("memberTitle", { group })}>
        <p className="wrap-anywhere">{t("alreadyMember", { name })}</p>
        <Link href={`/groups/${groupId}`} className={linkClass}>
          {t("openGroup")}
        </Link>
      </Screen>
    );
  }
  return (
    <Screen title={t("title", { group, name })}>
      <p className="wrap-anywhere">{t("description", { name })}</p>
      {account ? (
        <>
          {/* A shared device may be signed in as someone else, and the link works only once. */}
          <p className="mt-4 wrap-anywhere">{t("signedInAs", { email: account.email })}</p>
          <TakeoverForm submit={submitTakeover.bind(null, token, locale)} name={name} />
        </>
      ) : (
        <>
          <p className="mt-4">{t("signInFirst")}</p>
          <Link
            href={signInHref({ kind: "takeover", token })}
            className={`${primaryButtonClass} mt-6 inline-flex items-center`}
          >
            {t("signIn")}
          </Link>
        </>
      )}
    </Screen>
  );
}

const Screen = ({ title, children }: { title: string; children: ReactNode }) => (
  <main className="mx-auto max-w-lg p-6 md:py-12">
    <p className="font-display text-xl font-extrabold">Onyva</p>
    <h1 className="font-display mt-6 mb-4 text-3xl font-extrabold text-balance wrap-anywhere">
      {title}
    </h1>
    {children}
  </main>
);
