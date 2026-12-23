"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Link } from "@/i18n/navigation";
import type { ActivityChange } from "@/server/access";
import { editHref } from "../../calendar-href";
import { setCancelled } from "../actions";

const button =
  "border-ink inline-flex min-h-11 items-center justify-center rounded-full border-2 px-5 font-semibold disabled:opacity-70";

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
  const [isConfirming, setIsConfirming] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const [isPending, startTransition] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  function change(isCancelled: boolean) {
    setOutcome(undefined);
    startTransition(async () => {
      let next: Outcome;
      try {
        const result = await setCancelled(groupId, activityId, isCancelled);
        next = result === "closed" ? "changeClosed" : isCancelled ? "nowCancelled" : "nowRestored";
      } catch (error) {
        unstable_rethrow(error);
        console.error(error);
        next = "changeFailed";
      }
      startTransition(() => {
        setOutcome(next);
        setIsConfirming(false);
      });
      // The button that was pressed goes away, so the keyboard continues from the outcome.
      status.current?.focus();
    });
  }

  if (changes.length === 0 && !outcome) return null;
  return (
    <div className="mt-4">
      <p
        ref={status}
        role="status"
        tabIndex={-1}
        className={outcome ? "mb-3 font-semibold" : "sr-only"}
      >
        {outcome && t(outcome)}
      </p>
      {isConfirming && changes.includes("cancel") ? (
        <section aria-labelledby="confirm-cancel" className="border-ink rounded-2xl border-2 p-5">
          <h2 id="confirm-cancel" className="text-lg font-bold">
            {t("confirmCancel")}
          </h2>
          <p className="mt-1">{t("cancelEffect")}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              // Focus follows the question that replaces the button pressed.
              autoFocus
              disabled={isPending}
              onClick={() => {
                setIsConfirming(false);
                requestAnimationFrame(() => cancelButton.current?.focus());
              }}
              className={button}
            >
              {t("keep")}
            </button>
            <button
              type="button"
              disabled={isPending}
              onClick={() => change(true)}
              className={`${button} bg-ink text-white`}
            >
              {isPending ? t("saving") : t("confirm")}
            </button>
          </div>
        </section>
      ) : (
        <div className="flex flex-wrap gap-3">
          {changes.includes("edit") && (
            <Link href={editHref(groupId, activityId)} className={button}>
              {t("edit")}
            </Link>
          )}
          {changes.includes("cancel") && (
            <button
              ref={cancelButton}
              type="button"
              onClick={() => {
                setOutcome(undefined);
                setIsConfirming(true);
              }}
              className={button}
            >
              {t("cancel")}
            </button>
          )}
          {changes.includes("restore") && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => change(false)}
              className={button}
            >
              {isPending ? t("saving") : t("restore")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
