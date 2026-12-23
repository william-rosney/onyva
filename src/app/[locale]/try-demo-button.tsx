"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { getCaptchaToken } from "@/lib/turnstile";
import { openDemo } from "./demo-actions";

class TooManyDemos extends Error {}

async function startAnonymousSession(captchaToken: string) {
  const response = await fetch("/api/auth/sign-in/anonymous", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-captcha-response": captchaToken },
    body: "{}",
  });
  if (response.status === 429) throw new TooManyDemos();
  if (!response.ok) throw new Error(`Anonymous sign-in failed: ${response.status}`);
}

export function TryDemoButton({ siteKey }: { siteKey: string }) {
  const t = useTranslations("Demo");
  const locale = useLocale();
  const router = useRouter();
  const captcha = useRef<HTMLDivElement>(null);
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<"failed" | "tooMany">();

  function tryDemo() {
    setError(undefined);
    startTransition(async () => {
      try {
        const options = {
          locale,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone ?? "",
        };
        let demo = await openDemo(options);
        if (!demo) {
          await startAnonymousSession(await getCaptchaToken(siteKey, captcha.current!));
          demo = await openDemo(options);
        }
        if (!demo) throw new Error("The anonymous session was not kept");
        router.push(`/groups/${demo.groupId}`);
      } catch (cause) {
        console.error(cause);
        setError(cause instanceof TooManyDemos ? "tooMany" : "failed");
      }
    });
  }

  return (
    <div className="mt-8">
      <button
        type="button"
        onClick={tryDemo}
        disabled={isPending}
        className="bg-ink focus-visible:outline-ink min-h-12 rounded-full px-6 py-3 text-lg font-semibold text-white focus-visible:outline-3 focus-visible:outline-offset-3 disabled:opacity-70"
      >
        {isPending ? t("opening") : t("try")}
      </button>
      <p className="mt-3 text-sm">{t("notice")}</p>
      <div ref={captcha} />
      <p role="alert" className="mt-3 max-w-prose font-semibold empty:hidden">
        {error && t(error)}
      </p>
    </div>
  );
}
