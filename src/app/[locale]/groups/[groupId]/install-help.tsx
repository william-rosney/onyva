"use client";

import { useTranslations } from "next-intl";
import { startTransition, useState, type ReactNode } from "react";
import { filledButtonClass, outlineButtonClass } from "../../button";
import { install, useInstallMethod } from "../../install-offer";
import { hideInstallHelp } from "./install-help-actions";

/** Offers to put Onyva on the phone's home screen, until the person hides it. */
export function InstallHelp({ isDemo }: { isDemo: boolean }) {
  const t = useTranslations("Install");
  const method = useInstallMethod();
  const [isHidden, setIsHidden] = useState(false);
  if (!method || isHidden) return null;

  function hide() {
    setIsHidden(true);
    // If it cannot be saved, the help only comes back at the next visit.
    startTransition(() => hideInstallHelp().catch(console.error));
  }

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
          <button type="button" onClick={install} className={filledButtonClass}>
            {t("install")}
          </button>
        )}
        <button type="button" onClick={hide} className={outlineButtonClass}>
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
