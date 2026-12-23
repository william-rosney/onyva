"use client";

import { useTranslations } from "next-intl";
import { useEffect, useTransition } from "react";
import { Link } from "@/i18n/navigation";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("Error");
  const [isPending, startTransition] = useTransition();
  useEffect(() => console.error(error), [error]);

  return (
    <main className="bg-tomato flex min-h-dvh flex-col justify-center p-6 md:p-12">
      <div role="alert">
        <h1 className="font-display text-3xl font-extrabold text-balance md:text-5xl">
          {t("title")}
        </h1>
        <p className="mt-4 max-w-prose text-lg">{t("description")}</p>
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-6">
        <button
          type="button"
          onClick={() => startTransition(retry)}
          disabled={isPending}
          className="bg-ink min-h-12 rounded-full px-6 py-3 text-lg font-semibold text-white"
        >
          {isPending ? t("retrying") : t("retry")}
        </button>
        <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
          {t("home")}
        </Link>
      </div>
    </main>
  );
}
