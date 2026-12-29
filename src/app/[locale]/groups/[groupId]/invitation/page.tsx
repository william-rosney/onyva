import type { Metadata } from "next";
import { getFormatter, getTranslations } from "next-intl/server";
import { getEnv } from "@/config/env";
import { readInvitation } from "@/server/access";
import { getDb } from "@/server/db/client";
import { groupLinkHref } from "../../../group-link";
import { BackLink } from "../../../back-link";
import { getUserId, loadGroup, orNotFound } from "../load";
import { ManageLink } from "../manage-link";
import { createLink, revokeLink } from "./actions";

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
      <BackLink href={`/groups/${groupId}`}>{t("back")}</BackLink>
      <h1 className="font-display mt-6 text-3xl font-extrabold text-balance">{t("title")}</h1>
      <p className="mt-4 wrap-anywhere">{t("description", { group: group.name })}</p>
      <ManageLink
        texts="Invitation"
        label={t("link")}
        create={createLink.bind(null, groupId)}
        revoke={revokeLink.bind(null, groupId)}
        link={
          invitation &&
          new URL(groupLinkHref({ kind: "invitation", token: invitation.token }), getEnv().APP_URL)
            .href
        }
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
