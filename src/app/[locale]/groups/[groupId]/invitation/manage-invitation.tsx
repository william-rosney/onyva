"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { Field } from "../../../field";
import { createLink, revokeLink } from "./actions";

const button = "border-ink min-h-12 rounded-full border-2 px-5 font-semibold disabled:opacity-70";
const primary = `${button} bg-ink text-white`;

type Outcome = "nowCreated" | "nowRevoked" | "copied" | "copyFailed" | "failed";

/** Creates, copies or revokes the Invitation link. Revoking asks to confirm. */
export function ManageInvitation({
  groupId,
  link,
  expiry,
}: {
  groupId: string;
  link: string | null;
  /** When the link ends, in the Group's timezone. */
  expiry: string | null;
}) {
  const t = useTranslations("Invitation");
  const [isConfirming, setIsConfirming] = useState(false);
  const [outcome, setOutcome] = useState<Outcome>();
  const [isPending, startTransition] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const revokeButton = useRef<HTMLButtonElement>(null);

  function change(action: typeof createLink, done: Outcome) {
    setOutcome(undefined);
    startTransition(async () => {
      let next = done;
      try {
        await action(groupId);
      } catch (error) {
        unstable_rethrow(error);
        console.error(error);
        next = "failed";
      }
      startTransition(() => {
        setOutcome(next);
        setIsConfirming(false);
      });
      // The button that was pressed goes away, so the keyboard continues from the outcome.
      status.current?.focus();
    });
  }

  async function copy(text: string) {
    setOutcome(undefined);
    try {
      await navigator.clipboard.writeText(text);
      setOutcome("copied");
    } catch (error) {
      console.error(error);
      input.current?.select();
      setOutcome("copyFailed");
    }
  }

  return (
    <div className="mt-6">
      <p
        ref={status}
        role="status"
        tabIndex={-1}
        className={outcome ? "mb-4 font-semibold" : "sr-only"}
      >
        {outcome && t(outcome)}
      </p>
      {!link ? (
        <>
          <p>{t("none")}</p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => change(createLink, "nowCreated")}
            className={`${primary} mt-4`}
          >
            {t(isPending ? "creating" : "create")}
          </button>
        </>
      ) : (
        <>
          <Field name="link" label={t("link")} hint={t("expires", { date: expiry ?? "" })}>
            {(props) => (
              <input
                {...props}
                ref={input}
                readOnly
                value={link}
                onFocus={(event) => event.target.select()}
              />
            )}
          </Field>
          {isConfirming ? (
            <section
              aria-labelledby="confirm-revoke"
              className="border-ink mt-6 rounded-2xl border-2 p-5"
            >
              <h2 id="confirm-revoke" className="text-lg font-bold">
                {t("confirmRevoke")}
              </h2>
              <p className="mt-1">{t("revokeEffect")}</p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  // Focus follows the question that replaces the button pressed.
                  autoFocus
                  disabled={isPending}
                  onClick={() => {
                    setIsConfirming(false);
                    requestAnimationFrame(() => revokeButton.current?.focus());
                  }}
                  className={button}
                >
                  {t("keep")}
                </button>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => change(revokeLink, "nowRevoked")}
                  className={primary}
                >
                  {t(isPending ? "revoking" : "confirm")}
                </button>
              </div>
            </section>
          ) : (
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={() => copy(link)} className={primary}>
                {t("copy")}
              </button>
              <button
                ref={revokeButton}
                type="button"
                onClick={() => {
                  setOutcome(undefined);
                  setIsConfirming(true);
                }}
                className={button}
              >
                {t("revoke")}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
