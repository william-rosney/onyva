import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getAccount } from "@/server/auth/session";
import { submitGroup } from "./actions";
import { GroupForm } from "./group-form";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("GroupForm");
  return { title: `${t("title")} · Onyva` };
}

/** Creating a Group takes an account, so anyone else is sent to sign in. */
export default async function NewGroupPage() {
  const [locale, t, account] = await Promise.all([
    getLocale(),
    getTranslations("GroupForm"),
    getAccount(),
  ]);
  if (!account) return redirect({ href: "/sign-in", locale });

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <h1 className="font-display text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4">{t("description")}</p>
      <GroupForm
        submit={submitGroup.bind(null, locale)}
        initialMemberName={account.name}
        timezones={Intl.supportedValuesOf("timeZone")}
      />
    </main>
  );
}
