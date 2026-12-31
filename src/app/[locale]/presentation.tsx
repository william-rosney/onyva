import { getFormatter, getLocale, getTranslations } from "next-intl/server";
import { demoContent } from "@/server/demo/content";
import { activityColors, ActivityIllustration } from "./groups/[groupId]/activity-look";
import { CLOCK } from "./groups/[groupId]/clock-format";
import { MemberFace } from "./groups/[groupId]/member-face";

/** Tonight's Activity in the Demo Group, so the visitor finds it again there. */
export async function ExampleActivity() {
  const t = await getTranslations("Home");
  const tCalendar = await getTranslations("Calendar");
  const format = await getFormatter();
  const { activities } = demoContent[await getLocale()];
  const { title, place, time, illustration, votes } = activities.find(({ day }) => day === 0)!;
  const look = { illustration, cancelledAt: null };
  const coming = Object.entries(votes).filter(([, answer]) => answer === "yes");

  return (
    <figure className="w-full max-w-md lg:justify-self-end">
      <div className={`overflow-hidden rounded-2xl ${activityColors(look)}`}>
        <ActivityIllustration activity={look} />
        <div className="p-5">
          <p className="font-bold">
            {tCalendar("today")} ·{" "}
            {format.dateTime(new Date(`2000-01-01T${time}Z`), { timeZone: "UTC", ...CLOCK })}
          </p>
          <p className="font-display mt-1 text-2xl leading-tight font-extrabold">{title}</p>
          <p className="mt-2">{place}</p>
          <div className="mt-4 flex items-center gap-4">
            <div className="flex -space-x-2">
              {coming.map(([key]) => (
                <MemberFace key={key} memberId={key} className="size-9 ring-2 ring-white" />
              ))}
            </div>
            <p className="font-semibold">{tCalendar("coming", { count: coming.length })}</p>
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-sm">{t("exampleCaption")}</figcaption>
    </figure>
  );
}

const points = ["propose", "vote", "include"] as const;

export async function HowItWorks() {
  const t = await getTranslations("Home");
  return (
    <section aria-labelledby="how-it-works">
      <h2 id="how-it-works" className="font-display text-2xl font-extrabold">
        {t("howItWorks")}
      </h2>
      <ul className="mt-4 grid gap-4 md:grid-cols-3">
        {points.map((point) => (
          <li key={point} className="border-ink rounded-2xl border-2 bg-white p-5">
            <h3 className="text-xl font-bold">{t(`points.${point}.title`)}</h3>
            <p className="mt-2">{t(`points.${point}.text`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
