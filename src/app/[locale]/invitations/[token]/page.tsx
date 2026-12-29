import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { InvitationClosed, openInvitation } from "@/server/access";
import { getAccount } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { primaryButtonClass } from "../../button";
import { signInHref } from "../../group-link";
import { MemberNameForm } from "../../member-name-form";
import { submitJoin } from "./actions";

type Props = PageProps<"/[locale]/invitations/[token]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Join");
  return { title: `${t("pageTitle")} · Onyva`, robots: { index: false } };
}

/** What an Invitation link opens. Nobody joins just by opening it. */
export default async function InvitationPage({ params }: Props) {
  const { token } = await params;
  const [locale, t, account] = await Promise.all([
    getLocale(),
    getTranslations("Join"),
    getAccount(),
  ]);
  const invitation = await openInvitation(getDb(), account?.id ?? null, token).catch(
    (error: unknown) => {
      if (error instanceof InvitationClosed) return null;
      throw error;
    },
  );
  if (invitation?.isMember) redirect({ href: `/groups/${invitation.groupId}`, locale });

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <p className="font-display text-xl font-extrabold">Onyva</p>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance wrap-anywhere">
        {invitation ? t("title", { group: invitation.groupName }) : t("closedTitle")}
      </h1>
      <p className="mt-4">{t(invitation ? "description" : "closed")}</p>
      {!invitation ? (
        <Link
          href="/"
          className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {t("home")}
        </Link>
      ) : account ? (
        <MemberNameForm
          texts="Join"
          submit={submitJoin.bind(null, token, locale)}
          closed={t("closed")}
          initialName={account.name}
          autoComplete="name"
        />
      ) : (
        <>
          <p className="mt-4">{t("signInFirst")}</p>
          <Link
            href={signInHref({ kind: "invitation", token })}
            className={`${primaryButtonClass} mt-6 inline-flex items-center`}
          >
            {t("signIn")}
          </Link>
        </>
      )}
    </main>
  );
}
