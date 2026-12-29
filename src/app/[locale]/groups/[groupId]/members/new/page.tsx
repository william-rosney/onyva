import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { MemberNameForm } from "../../../../member-name-form";
import { BackLink } from "../../../../back-link";
import { loadGroup } from "../../load";
import { submitRepresentedMember } from "../actions";

type Props = PageProps<"/[locale]/groups/[groupId]/members/new">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("NewMember");
  return { title: `${t("title")} · Onyva` };
}

/** Where an Admin adds a Represented Member. It does not exist for anyone else. */
export default async function NewMemberPage({ params }: Props) {
  const { groupId } = await params;
  const [group, locale, t] = await Promise.all([
    loadGroup(groupId),
    getLocale(),
    getTranslations("NewMember"),
  ]);
  if (group.me.role !== "admin") notFound();

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <BackLink href={`/groups/${groupId}/members`}>{t("back")}</BackLink>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4">{t("description")}</p>
      <MemberNameForm
        texts="NewMember"
        submit={submitRepresentedMember.bind(null, groupId, locale)}
        autoComplete="off"
      />
    </main>
  );
}
