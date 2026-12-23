"use client";

import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { signOut } from "./sign-in/sign-in-request";

export function SignOutButton() {
  const t = useTranslations("Home");
  const [isPending, startTransition] = useTransition();
  const [hasFailed, setHasFailed] = useState(false);

  function leave() {
    setHasFailed(false);
    startTransition(async () => {
      try {
        await signOut();
        // A full load, so that nothing the browser kept from the session is shown again.
        window.location.reload();
      } catch (error) {
        console.error(error);
        setHasFailed(true);
      }
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={leave}
        disabled={isPending}
        className="mt-2 min-h-11 underline underline-offset-4 disabled:opacity-70"
      >
        {t(isPending ? "signingOut" : "signOut")}
      </button>
      <p role="alert" className="font-semibold empty:hidden">
        {hasFailed && t("signOutFailed")}
      </p>
    </>
  );
}
