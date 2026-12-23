import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { getEnv } from "@/config/env";
import { Link } from "@/i18n/navigation";
import { readInvitation } from "@/server/access";
import { getDb } from "@/server/db/client";
import { invitationHref } from "../../../invitations/invitation-href";
import { LinkPending } from "../link-pending";
import { getUserId, loadGroup, orNotFound } from "../load";
import { ManageInvitation } from "./manage-invitation";

type Props = PageProps<"/[locale]/groups/[groupId]/invitation">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Invitation");
  return { title: `${t("title")} · Onyva` };
}

/** Where an Admin manages the Invitation. It does not exist for anyone else. */
export default async function ManageInvitationPage({ params }: Props) {
  const { groupId } = await params;
  const [group, invitation, t, format] = await Promise.all([
    loadGroup(groupId),
    getUserId().then((userId) => orNotFound(readInvitation(getDb(), userId, groupId))),
    getTranslations("Invitation"),
    getFormatter(),
  ]);

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <Link
        href={`/groups/${groupId}`}
        className="relative inline-flex min-h-11 items-center gap-2 pr-8 font-semibold underline underline-offset-4"
      >
        <span aria-hidden="true">←</span> {t("back")}
        <LinkPending />
      </Link>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4 wrap-anywhere">{t("description", { group: group.name })}</p>
      <ManageInvitation
        groupId={groupId}
        link={invitation && new URL(invitationHref(invitation.token), getEnv().APP_URL).href}
        expiry={
          invitation &&
          format.dateTime(invitation.expiresAt, {
            timeZone: group.timezone,
            dateStyle: "long",
            timeStyle: "short",
          })
        }
      />
    </main>
  );
}
