import type { Metadata } from "next";
import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { getEnv } from "@/config/env";
import { redirect } from "@/i18n/navigation";
import { allowedMemberChanges, allowsTakeoverLink, readTakeoverLink } from "@/server/access";
import { getDb } from "@/server/db/client";
import { groupLinkHref } from "../../../../group-link";
import { BackLink } from "../../../../back-link";
import { LiveUpdates } from "../../live-updates";
import { getUserId, loadGroup, loadMembers, orNotFound, type Group } from "../../load";
import { ManageLink } from "../../manage-link";
import { MemberFace } from "../../member-face";
import { offerTakeoverLink, withdrawTakeoverLink } from "../actions";
import { ManageMember } from "./manage-member";

type Props = PageProps<"/[locale]/groups/[groupId]/members/[memberId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { groupId, memberId } = await params;
  const [members, t] = await Promise.all([loadMembers(groupId), getTranslations("Members")]);
  return { title: `${members.find(({ id }) => id === memberId)?.name ?? t("title")} · Onyva` };
}

/**
 * Where an Admin changes the role of a Member, removes them, or offers their place. It leads back
 * to the Members once the person is gone, or for someone who is not an Admin, or no longer one.
 */
export default async function MemberPage({ params }: Props) {
  const { groupId, memberId } = await params;
  const [group, members, t, locale] = await Promise.all([
    loadGroup(groupId),
    loadMembers(groupId),
    getTranslations("Members"),
    getLocale(),
  ]);
  const member = members.find(({ id }) => id === memberId);
  if (!member || group.me.role !== "admin") {
    return redirect({ href: `/groups/${groupId}/members`, locale });
  }
  const changes = allowedMemberChanges(group.me, member, members);

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <LiveUpdates groupId={groupId} />
      <BackLink href={`/groups/${groupId}/members`}>{t("backToMembers")}</BackLink>
      <div className="mt-6 flex items-center gap-4">
        <MemberFace memberId={member.id} className="size-16" />
        <h1 className="font-display min-w-0 text-2xl font-extrabold wrap-anywhere md:text-3xl">
          {member.name}
        </h1>
      </div>
      <p className="mt-4">
        {t(
          member.isRepresented ? "isRepresented" : member.role === "admin" ? "isAdmin" : "isMember",
        )}
      </p>
      {member.role === "admin" && !changes.includes("demote") && (
        <p className="mt-4">{t("lastAdmin")}</p>
      )}
      <ManageMember
        groupId={groupId}
        member={{ id: member.id, name: member.name, isMe: member.id === group.me.id }}
        changes={changes}
        removeEffect={[
          t(member.isRepresented ? "removeRepresentedEffect" : "removeEffect"),
          ...(member.isRepresented || group.expiresAt ? [] : [t("removeInvitationEffect")]),
          ...(member.role === "member" || group.expiresAt ? [] : [t("removeAdminEffect")]),
        ].join(" ")}
        stepDownEffect={[
          t("stepDownEffect"),
          ...(group.expiresAt ? [] : [t("stepDownLinksEffect")]),
        ].join(" ")}
        demotedEffect={group.expiresAt ? null : t("demotedEffect")}
      />
      {allowsTakeoverLink(group.me, group, member) && (
        <TakeoverLink group={group} memberId={member.id} name={member.name} />
      )}
    </main>
  );
}

/** The Takeover Link of a Represented Member. */
async function TakeoverLink({
  group,
  memberId,
  name,
}: {
  group: Group;
  memberId: string;
  name: string;
}) {
  const [link, t, format] = await Promise.all([
    getUserId().then((userId) => orNotFound(readTakeoverLink(getDb(), userId, group.id, memberId))),
    getTranslations("TakeoverLink"),
    getFormatter(),
  ]);
  return (
    <section aria-labelledby="takeover" className="border-ink mt-10 border-t-2 pt-6">
      <h2 id="takeover" className="font-display text-2xl font-extrabold text-balance wrap-anywhere">
        {t("title", { name })}
      </h2>
      <p className="mt-3 wrap-anywhere">{t("description", { name })}</p>
      <ManageLink
        texts="TakeoverLink"
        label={t("link", { name })}
        create={offerTakeoverLink.bind(null, group.id, memberId)}
        revoke={withdrawTakeoverLink.bind(null, group.id, memberId)}
        link={
          link &&
          new URL(groupLinkHref({ kind: "takeover", token: link.token }), getEnv().APP_URL).href
        }
        expiry={
          link &&
          format.dateTime(link.expiresAt, {
            timeZone: group.timezone,
            dateStyle: "long",
            timeStyle: "short",
          })
        }
      />
    </section>
  );
}
