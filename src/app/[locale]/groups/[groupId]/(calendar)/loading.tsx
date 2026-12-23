import { useTranslations } from "next-intl";

const bar = "bg-ink/10 rounded-2xl motion-safe:animate-pulse";

/** The outline of the Calendar: a strip and posters on a phone, seven columns on a desktop. */
export default function CalendarLoading() {
  const t = useTranslations("Calendar");
  return (
    <main className="mx-auto max-w-7xl p-5 lg:p-8">
      <p role="status" className="font-display text-xl font-extrabold">
        {t("loading")}
      </p>
      <div aria-hidden="true">
        <div className="mt-6 grid grid-cols-7 gap-1 lg:gap-3">
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className={`${bar} h-16 lg:h-[32rem]`} />
          ))}
        </div>
        <div className="mt-6 grid gap-4 lg:hidden">
          <div className={`${bar} h-80`} />
          <div className={`${bar} h-80`} />
        </div>
      </div>
    </main>
  );
}
