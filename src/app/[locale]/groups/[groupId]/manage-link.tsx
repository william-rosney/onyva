"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import { outlineButtonClass } from "../../button";
import { Field } from "../../field";
import { ChangeOutcome, Confirmation } from "../../confirmation";
import { useChange } from "../../use-change";

const primary = `${outlineButtonClass} bg-ink text-white`;

type Outcome = "nowCreated" | "nowRevoked" | "copied" | "copyFailed" | "failed";

/** Creates, copies or revokes a link that brings someone into the Group. Revoking asks to confirm. */
export function ManageLink({
  texts,
  label,
  link,
  expiry,
  create,
  revoke,
}: {
  /** The messages that speak of this kind of link. */
  texts: "Invitation" | "TakeoverLink";
  label: string;
  link: string | null;
  /** When the link ends, in the Group's timezone. */
  expiry: string | null;
  /** Both return "done" when the link was really changed. */
  create: () => Promise<string>;
  revoke: () => Promise<string>;
}) {
  const t = useTranslations(texts);
  const { outcome, setOutcome, question, isPending, status, run, decline, asks } = useChange<
    Outcome,
    "revoke"
  >("failed");
  const input = useRef<HTMLInputElement>(null);

  const change = (action: () => Promise<string>, done: Outcome) =>
    run(async () => ((await action()) === "done" ? done : undefined));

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
      <ChangeOutcome status={status}>{outcome && t(outcome)}</ChangeOutcome>
      {!link ? (
        <>
          <p>{t("none")}</p>
          <button
            type="button"
            disabled={isPending}
            onClick={() => change(create, "nowCreated")}
            className={`${primary} mt-4`}
          >
            {t(isPending ? "creating" : "create")}
          </button>
        </>
      ) : (
        <>
          <Field name="link" label={label} hint={t("expires", { date: expiry ?? "" })}>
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
          <div className="mt-6">
            {question ? (
              <Confirmation
                question={t("confirmRevoke")}
                effect={t("revokeEffect")}
                decline={t("keep")}
                accept={t(isPending ? "revoking" : "confirm")}
                isPending={isPending}
                onDecline={decline}
                onAccept={() => change(revoke, "nowRevoked")}
              />
            ) : (
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={() => copy(link)} className={primary}>
                  {t("copy")}
                </button>
                <button type="button" {...asks("revoke")} className={outlineButtonClass}>
                  {t("revoke")}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
