"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { outlineButtonClass } from "../../button";
import { dismissInstallHelp, install, useInstallMethod } from "../../install-offer";

/** Offers to put Onyva on the phone's home screen, until the person hides it. */
export function InstallHelp({ isDemo }: { isDemo: boolean }) {
  const t = useTranslations("Install");
  const method = useInstallMethod();
  if (!method) return null;

  return (
    <section
      aria-labelledby="install"
      className="border-ink mt-3 rounded-2xl border-2 p-4 text-sm lg:max-w-lg"
    >
      <h2 id="install" className="text-base font-bold">
        {t("title")}
      </h2>
      <p className="mt-1">{t("description")}</p>
      {method === "steps" && (
        <>
          <ol className="mt-3 grid list-decimal gap-1 pl-5">
            <li>{t.rich("share", { strong, icon: () => <ShareIcon /> })}</li>
            <li>{t.rich("addToHome", { strong })}</li>
            <li>{t.rich("add", { strong })}</li>
          </ol>
          {/* On an iPhone, the application does not share the browser's session. */}
          <p className="mt-3">{t(isDemo ? "demoStays" : "signInAgain")}</p>
        </>
      )}
      <div className="mt-4 flex flex-wrap gap-3">
        {method === "button" && (
          <button
            type="button"
            onClick={install}
            className={`${outlineButtonClass} bg-ink text-white`}
          >
            {t("install")}
          </button>
        )}
        <button type="button" onClick={dismissInstallHelp} className={outlineButtonClass}>
          {t("hide")}
        </button>
      </div>
    </section>
  );
}

const strong = (text: ReactNode) => <strong>{text}</strong>;

/** The drawing on Apple's Share button, which has no visible name. */
const ShareIcon = () => (
  <svg
    viewBox="0 0 24 24"
    aria-hidden="true"
    className="inline size-5 fill-none stroke-current stroke-2 align-text-bottom"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M12 15V3m-4 4 4-4 4 4M8 10H6v11h12V10h-2"
    />
  </svg>
);
