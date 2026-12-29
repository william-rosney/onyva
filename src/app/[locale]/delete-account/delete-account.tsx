"use client";

import { useLocale, useTranslations } from "next-intl";
import { outlineButtonClass } from "../button";
import { ChangeOutcome, Confirmation } from "../groups/[groupId]/confirmation";
import { useChange } from "../groups/[groupId]/use-change";
import { submitAccountDeletion } from "./actions";

/** Deletes the account after a confirmation, then leads home, signed out. */
export function DeleteAccount({ isAllowed }: { isAllowed: boolean }) {
  const t = useTranslations("DeleteAccount");
  const locale = useLocale();
  const { outcome, question, isPending, status, run, decline, asks } = useChange<
    "lastAdmin" | "failed",
    "delete"
  >("failed");

  const submit = () =>
    run(async () => {
      const result = await submitAccountDeletion();
      if (result === "lastAdmin") return result;
      // A full load, so that nothing the browser kept from the session is shown again.
      window.location.replace(`/${locale}`);
      return undefined;
    });

  return (
    <div className="mt-6">
      <ChangeOutcome status={status}>{outcome && t(outcome)}</ChangeOutcome>
      {isAllowed &&
        (question ? (
          <Confirmation
            question={t("confirmDelete")}
            effect={t("effect")}
            decline={t("keep")}
            accept={t(isPending ? "deleting" : "accept")}
            isPending={isPending}
            onDecline={decline}
            onAccept={submit}
          />
        ) : (
          <button type="button" {...asks("delete")} className={outlineButtonClass}>
            {t("delete")}
          </button>
        ))}
    </div>
  );
}
