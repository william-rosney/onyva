import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { Link } from "@/i18n/navigation";
import { dayOf, monthOf, weekOf } from "@/lib/calendar";
import { allowsInvitation } from "@/server/access";
import { proposeHref, readPosition } from "../calendar-href";
import { DemoBanner } from "../demo-banner";
import { InstallHelp } from "../install-help";
import { INSTALL_HELP_COOKIE } from "../install-help-cookie";
import { LinkPending } from "../../../link-pending";
import { LiveUpdates } from "../live-updates";
import { loadActivities, loadGroup } from "../load";
import { placeOnCalendar } from "./calendar-activity";
import { EmptyPeriod } from "./empty-period";
import { MonthGrid } from "./month-grid";
import { PeriodNav } from "./period-nav";
import { WeekGrid } from "./week-grid";
import { WeekList } from "./week-list";
import { textLinkClass } from "../../../text-link";

const navLink = `${textLinkClass} relative pr-6 font-semibold`;

type Props = PageProps<"/[locale]/groups/[groupId]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const group = await loadGroup((await params).groupId);
  return { title: `${group.name} · Onyva` };
}

/** The Calendar. Phones always get the week as a list, whichever view the address asks for. */
export default async function CalendarPage({ params, searchParams }: Props) {
  const { groupId } = await params;
  const [group, activities, t] = await Promise.all([
    loadGroup(groupId),
    loadActivities(groupId),
    getTranslations("Calendar"),
  ]);
  const { view, date } = readPosition(await searchParams);
  const isHelpHidden = (await cookies()).has(INSTALL_HELP_COOKIE);
  const today = dayOf(new Date(), group.timezone);
  const day = date ?? today;
  const placed = activities.map((activity) => placeOnCalendar(activity, group.timezone));

  const week = weekOf(day);
  const byDay = Map.groupBy(placed, (activity) => activity.day);
  const shared = { group, today, byDay };
  const position = { view, date: day };

  return (
    <main className="mx-auto max-w-7xl pb-12">
      <LiveUpdates groupId={groupId} />
      <header className="p-5 lg:px-8 lg:pt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="font-display text-2xl leading-tight font-extrabold text-balance wrap-anywhere lg:text-4xl">
            {group.name}
          </h1>
          <Link
            href={proposeHref(groupId, day, { from: position })}
            className="bg-ink relative inline-flex min-h-12 items-center rounded-full px-6 font-semibold text-white"
          >
            {t("propose")}
            <LinkPending />
          </Link>
        </div>
        <nav aria-label={group.name} className="mt-2 flex flex-wrap gap-x-6">
          {!group.expiresAt && (
            <Link href="/" className={navLink}>
              {t("switchGroup")}
              <LinkPending />
            </Link>
          )}
          <Link href={`/groups/${groupId}/members`} className={navLink}>
            {t("members")}
            <LinkPending />
          </Link>
          {allowsInvitation(group.me, group) && (
            <Link href={`/groups/${groupId}/invitation`} className={navLink}>
              {t("invite")}
              <LinkPending />
            </Link>
          )}
        </nav>
        <DemoBanner group={group}>
          <p>{t("demoNotice")}</p>
        </DemoBanner>
        {!isHelpHidden && <InstallHelp isDemo={group.expiresAt !== null} />}
      </header>

      <div className="lg:hidden">
        <PeriodNav groupId={groupId} view="week" day={day} today={today} />
        <WeekList {...shared} week={week}>
          <EmptyPeriod groupId={groupId} view="week" days={week} activities={placed} />
        </WeekList>
      </div>

      <div className="hidden px-8 lg:block">
        <PeriodNav groupId={groupId} view={view} day={day} today={today} hasViews />
        <EmptyPeriod
          groupId={groupId}
          view={view}
          days={view === "week" ? week : monthOf(day).flat()}
          activities={placed}
        />
        {view === "week" ? (
          <WeekGrid {...shared} week={week} position={position} />
        ) : (
          <MonthGrid {...shared} month={day} position={position} />
        )}
      </div>

      <p className="mt-6 px-5 text-sm lg:px-8">
        {t("timezone", { timezone: group.timezone.replaceAll("_", " ") })}
      </p>
    </main>
  );
}
