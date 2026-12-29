import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { allowsLeaving } from "@/server/access";
import { primaryButtonClass } from "../../../button";
import { BackLink } from "../../../back-link";
import { DemoBanner } from "../demo-banner";
import { LinkPending } from "../../../link-pending";
import { LiveUpdates } from "../live-updates";
import { loadGroup, loadMembers, type Group } from "../load";
import { MemberFace } from "../member-face";
import { Departure } from "./departure";

type Props = PageProps<"/[locale]/groups/[groupId]/members">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Members");
  return { title: `${t("title")} · Onyva` };
}

/** Who is in the Group. For an Admin, each Member opens what can be changed about them. */
export default async function MembersPage({ params }: Props) {
  const { groupId } = await params;
  const [group, members, t] = await Promise.all([
    loadGroup(groupId),
    loadMembers(groupId),
    getTranslations("Members"),
  ]);
  const isAdmin = group.me.role === "admin";
  const row = "border-ink relative flex min-h-16 items-center gap-3 rounded-2xl border-2 px-4 py-2";

  return (
    <main className="mx-auto max-w-lg p-6 md:py-12">
      <LiveUpdates groupId={groupId} />
      <BackLink href={`/groups/${groupId}`}>{t("back")}</BackLink>
      <DemoBanner group={group} />
      <h1 className="font-display mt-6 text-3xl font-extrabold">{t("title")}</h1>
      <p className="mt-2 wrap-anywhere">{group.name}</p>
      <ul aria-label={t("title")} className="mt-6 grid gap-3">
        {members.map(({ id, name, role, isRepresented }) => {
          const content = (
            <>
              <MemberFace memberId={id} className="size-11" />
              <span className="min-w-0 flex-1 wrap-anywhere">
                <span className="font-bold">{name}</span>
                {/* In a demo, the visitor is already called "You". */}
                {id === group.me.id && !group.expiresAt && ` (${t("you")})`}
                {(role === "admin" || isRepresented) && (
                  <span className="block text-sm">{t(isRepresented ? "noAccount" : "admin")}</span>
                )}
              </span>
            </>
          );
          return (
            <li key={id}>
              {isAdmin ? (
                <Link href={`/groups/${groupId}/members/${id}`} className={`${row} bg-white`}>
                  {content}
                  <span aria-hidden="true">→</span>
                  <LinkPending />
                </Link>
              ) : (
                <div className={row}>{content}</div>
              )}
            </li>
          );
        })}
      </ul>
      {isAdmin && (
        <Link
          href={`/groups/${groupId}/members/new`}
          className={`${primaryButtonClass} relative mt-6 inline-flex items-center text-center`}
        >
          {t("add")}
          <LinkPending />
        </Link>
      )}
      <DepartureSection group={group} canLeave={allowsLeaving(group.me, members)} />
    </main>
  );
}

/** How to leave the Group and, for an Admin, delete it. */
async function DepartureSection({ group, canLeave }: { group: Group; canLeave: boolean }) {
  const t = await getTranslations("Departure");
  const isAdmin = group.me.role === "admin";
  const isDemo = group.expiresAt !== null;
  return (
    <section aria-labelledby="departure" className="border-ink mt-10 border-t-2 pt-6">
      <h2 id="departure" className="font-display text-2xl font-extrabold text-balance">
        {t("title")}
      </h2>
      {!canLeave && <p className="mt-3">{t("lastAdmin")}</p>}
      <Departure
        // A question asked to one role must not come back after changing role.
        key={group.me.role}
        groupId={group.id}
        groupName={group.name}
        offers={[...(canLeave ? ["leave" as const] : []), ...(isAdmin ? ["delete" as const] : [])]}
        effects={{
          leave: isDemo
            ? t("demoEffect")
            : [t("leaveEffect"), ...(isAdmin ? [t("leaveAdminEffect")] : [])].join(" "),
          delete: isDemo ? t("demoEffect") : t("deleteEffect"),
        }}
      />
    </section>
  );
}
