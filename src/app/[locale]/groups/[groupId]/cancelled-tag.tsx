import { useTranslations } from "next-intl";

export function CancelledTag({ className = "text-sm" }: { className?: string }) {
  const t = useTranslations("Calendar");
  return (
    <span className={`bg-ink rounded px-2 py-0.5 font-bold text-white ${className}`}>
      {t("cancelled")}
    </span>
  );
}
