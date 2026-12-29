import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { Link, redirect } from "@/i18n/navigation";
import { listGroupsWithoutSuccessor } from "@/server/access";
import { getAccount } from "@/server/auth/session";
import { getDb } from "@/server/db/client";
import { BackLink } from "../groups/[groupId]/back-link";
import { textLinkClass } from "../text-link";
import { DeleteAccount } from "./delete-account";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("DeleteAccount");
  return { title: `${t("title")} · Onyva` };
}

/** Where someone deletes their account, once no Group is left without an Admin. */
export default async function DeleteAccountPage() {
  const [locale, t, account] = await Promise.all([
    getLocale(),
    getTranslations("DeleteAccount"),
    getAccount(),
  ]);
  if (!account) return redirect({ href: "/sign-in", locale });
  const groups = await listGroupsWithoutSuccessor(getDb(), account.id);

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <BackLink href="/">{t("home")}</BackLink>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4 wrap-anywhere">{t("description", { email: account.email })}</p>
      {groups.length > 0 && (
        <section aria-labelledby="blocked" className="mt-6">
          <h2 id="blocked" className="text-lg font-bold">
            {t("blockedTitle")}
          </h2>
          <p className="mt-1">{t("blocked")}</p>
          <ul className="mt-2">
            {groups.map(({ id, name }) => (
              <li key={id}>
                <Link href={`/groups/${id}/members`} className={`${textLinkClass} font-semibold`}>
                  <span className="min-w-0 wrap-anywhere">{name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DeleteAccount isAllowed={groups.length === 0} />
    </main>
  );
}
