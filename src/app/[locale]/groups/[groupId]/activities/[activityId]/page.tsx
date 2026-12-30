import type { Metadata } from "next";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { dayOf } from "@/lib/calendar";
import { allowedChanges, allowedVoters } from "@/server/access";
import { activityColors, ActivityIllustration } from "../../activity-look";
import { BackLink } from "../../../../back-link";
import { calendarHref, readPosition } from "../../calendar-href";
import { CLOCK } from "../../clock-format";
import { CancelledTag } from "../../cancelled-tag";
import { DemoBanner } from "../../demo-banner";
import { LiveUpdates } from "../../live-updates";
import { loadActivity, loadGroup, loadMembers, type Activity, type Group } from "../../load";
import { MemberFace } from "../../member-face";
import { useDuration } from "../../use-duration";
import { ManageActivity } from "./manage-activity";
import { VoteForm } from "./vote-form";

type Props = PageProps<"/[locale]/groups/[groupId]/activities/[activityId]">;
type Member = Awaited<ReturnType<typeof loadMembers>>[number];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { groupId, activityId } = await params;
  const activity = await loadActivity(groupId, activityId);
  return { title: `${activity.title} · Onyva` };
}

export default async function ActivityPage({ params, searchParams }: Props) {
  const { groupId, activityId } = await params;
  const [group, activity, members] = await Promise.all([
    loadGroup(groupId),
    loadActivity(groupId, activityId),
    loadMembers(groupId),
  ]);
  const { view, date } = readPosition(await searchParams);
  const backHref = calendarHref(groupId, {
    view,
    date: date ?? dayOf(activity.startsAt, group.timezone),
  });
  return <ActivityDetails {...{ group, activity, members, backHref }} />;
}

function ActivityDetails({
  group,
  activity,
  members,
  backHref,
}: {
  group: Group;
  activity: Activity;
  members: Member[];
  backHref: string;
}) {
  const t = useTranslations("Activity");
  const format = useFormatter();
  const duration = useDuration();
  const { startsAt, endsAt, travelMinutes, costCents } = activity;
  const time = (instant: Date) => format.dateTime(instant, { timeZone: group.timezone, ...CLOCK });
  const dateAndTime = (instant: Date) =>
    format.dateTime(instant, {
      timeZone: group.timezone,
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
      ...CLOCK,
    });
  const endsSameDay = endsAt && dayOf(endsAt, group.timezone) === dayOf(startsAt, group.timezone);

  return (
    <main className="mx-auto max-w-6xl p-5 pb-12 lg:p-8">
      <LiveUpdates groupId={group.id} />
      <BackLink href={backHref}>{t("back")}</BackLink>
      <DemoBanner group={group} />
      <ManageActivity
        // A question or an outcome shown to one role must not come back after changing role.
        key={group.me.role}
        groupId={group.id}
        activityId={activity.id}
        changes={allowedChanges(group.me, activity)}
      />
      <div className="mt-4 grid items-start gap-6 lg:grid-cols-2">
        <article className={`overflow-hidden rounded-2xl ${activityColors(activity)}`}>
          <ActivityIllustration activity={activity} />
          <div className="p-5 lg:p-8">
            <p className="font-bold first-letter:uppercase">
              <time dateTime={startsAt.toISOString()}>{dateAndTime(startsAt)}</time>
            </p>
            <h1
              className={`font-display mt-2 text-3xl leading-tight font-extrabold wrap-anywhere lg:text-4xl ${activity.cancelledAt ? "line-through" : ""}`}
            >
              {activity.title}
            </h1>
            {activity.cancelledAt && (
              <p className="mt-3 flex flex-wrap items-center gap-2">
                <CancelledTag /> {t("cancelledNotice")}
              </p>
            )}
            {activity.description && (
              <p className="mt-4 text-lg wrap-anywhere whitespace-pre-line">
                {activity.description}
              </p>
            )}
            <dl className="mt-6 grid gap-3">
              {endsAt && (
                <>
                  <Fact label={t("end")}>
                    <time
                      dateTime={endsAt.toISOString()}
                      className="inline-block first-letter:uppercase"
                    >
                      {endsSameDay ? time(endsAt) : dateAndTime(endsAt)}
                    </time>
                  </Fact>
                  <Fact label={t("duration")}>
                    {duration((endsAt.getTime() - startsAt.getTime()) / 60_000)}
                  </Fact>
                </>
              )}
              {activity.place && <Fact label={t("place")}>{activity.place}</Fact>}
              {travelMinutes !== null && (
                <Fact label={t("travel")}>
                  {travelMinutes === 0
                    ? t("noTravel")
                    : t("leaveAt", {
                        duration: duration(travelMinutes),
                        time: time(new Date(startsAt.getTime() - travelMinutes * 60_000)),
                      })}
                </Fact>
              )}
              {costCents !== null && (
                <Fact label={t("cost")}>
                  {costCents === 0
                    ? t("free")
                    : t("perPerson", {
                        price: format.number(costCents / 100, {
                          style: "currency",
                          currency: "EUR",
                        }),
                      })}
                </Fact>
              )}
              {activity.link && (
                <Fact label={t("link")}>
                  <a
                    href={activity.link}
                    rel="noreferrer"
                    className="-my-1 inline-block py-1 underline underline-offset-4"
                  >
                    {new URL(activity.link).hostname}
                  </a>
                </Fact>
              )}
              <Fact label={t("proposedBy")}>{activity.proposedBy.name ?? t("formerMember")}</Fact>
              <Fact label={t("timezone")}>{group.timezone.replaceAll("_", " ")}</Fact>
            </dl>
          </div>
        </article>
        <Answers group={group} activity={activity} members={members} />
      </div>
    </main>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[7rem_1fr] gap-3">
      <dt>{label}</dt>
      <dd className="font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

const zones = [
  { answer: "yes", colors: "bg-rose" },
  { answer: "maybe", colors: "bg-sun" },
  { answer: "no", colors: "bg-stone" },
  { answer: "none", colors: "border-2 border-dashed border-ink/60" },
] as const;

/**
 * The faces of those who voted, grouped by answer, and of the Members who have not. On a past
 * Activity, those who voted may have left the Group since.
 */
function Answers({
  group: { id: groupId, me },
  activity,
  members,
}: {
  group: Group;
  activity: Activity;
  members: Member[];
}) {
  const t = useTranslations("Activity");
  const answers = new Map(activity.votes.map(({ memberId, answer }) => [memberId, answer]));
  const faces = [
    ...activity.votes.map(({ memberId, name, answer }) => ({ id: memberId, name, answer })),
    ...members
      .filter(({ id }) => !answers.has(id))
      .map((member) => ({ ...member, answer: "none" })),
  ];
  const byAnswer = Map.groupBy(faces, ({ answer }) => answer);
  const voters = allowedVoters(me, activity, members)
    .map(({ id, name }) => ({ id, name, isMe: id === me.id, answer: answers.get(id) }))
    .sort((a, b) => Number(b.isMe) - Number(a.isMe));

  return (
    <section>
      <h2 className="font-display text-2xl font-extrabold">{t("whoIsComing")}</h2>
      <VoteForm groupId={groupId} activityId={activity.id} voters={voters} />
      <div className="mt-4 grid gap-3">
        {zones.map(({ answer, colors }) => {
          const group = byAnswer.get(answer) ?? [];
          return (
            <section
              key={answer}
              aria-labelledby={`answer-${answer}`}
              className={`rounded-2xl p-4 ${colors}`}
            >
              <h3 id={`answer-${answer}`} className="font-bold">
                {t(`answers.${answer}`)} ({group.length})
              </h3>
              {group.length > 0 && (
                <ul className="mt-3 flex flex-wrap gap-3">
                  {group.map(({ id, name }) => (
                    <li key={id} className="w-18 text-center text-sm font-semibold wrap-anywhere">
                      <MemberFace memberId={id} className="mx-auto mb-1 size-14" />
                      {name ?? t("formerMember")}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </section>
  );
}
