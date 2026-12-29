"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { ActivityChange } from "@/server/access";
import { outlineButtonClass } from "../../../../button";
import { editHref } from "../../calendar-href";
import { ChangeOutcome, Confirmation } from "../../../../confirmation";
import { useChange } from "../../../../use-change";
import { setCancelled } from "../actions";

type Outcome = "nowCancelled" | "nowRestored" | "changeClosed" | "changeFailed";

/** Edits, cancels or restores an Activity, for those who may. Cancelling asks to confirm. */
export function ManageActivity({
  groupId,
  activityId,
  changes,
}: {
  groupId: string;
  activityId: string;
  changes: ActivityChange[];
}) {
  const t = useTranslations("Activity");
  const { outcome, question, isPending, status, run, decline, asks } = useChange<Outcome, "cancel">(
    "changeFailed",
  );

  const change = (isCancelled: boolean) =>
    run(async () => {
      const result = await setCancelled(groupId, activityId, isCancelled);
      if (result === "closed") return "changeClosed";
      return isCancelled ? "nowCancelled" : "nowRestored";
    });

  if (changes.length === 0 && !outcome) return null;
  return (
    <div className="mt-4">
      <ChangeOutcome status={status}>{outcome && t(outcome)}</ChangeOutcome>
      {question && changes.includes(question) ? (
        <Confirmation
          question={t("confirmCancel")}
          effect={t("cancelEffect")}
          decline={t("keep")}
          accept={t(isPending ? "saving" : "confirm")}
          isPending={isPending}
          onDecline={decline}
          onAccept={() => change(true)}
        />
      ) : (
        <div className="flex flex-wrap gap-3">
          {changes.includes("edit") && (
            <Link href={editHref(groupId, activityId)} className={outlineButtonClass}>
              {t("edit")}
            </Link>
          )}
          {changes.includes("cancel") && (
            <button type="button" {...asks("cancel")} className={outlineButtonClass}>
              {t("cancel")}
            </button>
          )}
          {changes.includes("restore") && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => change(false)}
              className={outlineButtonClass}
            >
              {t(isPending ? "saving" : "restore")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
