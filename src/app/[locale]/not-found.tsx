import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("NotFound");
  return (
    <main className="mx-auto max-w-2xl p-6 md:p-12">
      <h1 className="font-display text-2xl font-extrabold">{t("title")}</h1>
      <p className="mt-4">{t("description")}</p>
      <Link
        href="/"
        className="mt-4 inline-flex min-h-11 items-center underline underline-offset-4"
      >
        {t("home")}
      </Link>
    </main>
  );
}
