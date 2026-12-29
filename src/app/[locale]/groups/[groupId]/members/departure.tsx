"use client";

import { useLocale, useTranslations } from "next-intl";
import { outlineButtonClass } from "../../../button";
import { ChangeOutcome, Confirmation } from "../../../confirmation";
import { useChange } from "../../../use-change";
import { submitGroupDeletion, submitLeave } from "./actions";

const submits = { leave: submitLeave, delete: submitGroupDeletion };

/** The words of each question. */
const questions = {
  leave: { title: "confirmLeave", decline: "stay", accept: "acceptLeave", pending: "leaving" },
  delete: { title: "confirmDelete", decline: "keep", accept: "acceptDelete", pending: "deleting" },
} as const;

type Question = keyof typeof questions;

/** Leaves the Group, or deletes it for everyone. Both ask to confirm, then lead home. */
export function Departure({
  groupId,
  groupName,
  offers,
  effects,
}: {
  groupId: string;
  groupName: string;
  /** What the person may do now. */
  offers: Question[];
  /** What happens if they accept. */
  effects: Record<Question, string>;
}) {
  const t = useTranslations("Departure");
  const locale = useLocale();
  const { outcome, question, isPending, status, run, decline, asks } = useChange<
    "lastAdmin" | "failed",
    Question
  >("failed");

  const submit = (asked: Question) =>
    run(async () => {
      const result = await submits[asked](groupId, locale);
      // Otherwise the page, read again, speaks for itself.
      return result === "lastAdmin" ? result : undefined;
    });

  return (
    <div className="mt-4">
      <ChangeOutcome status={status}>{outcome && t(outcome)}</ChangeOutcome>
      {question && offers.includes(question) ? (
        <Confirmation
          question={t(questions[question].title, { group: groupName })}
          effect={effects[question]}
          decline={t(questions[question].decline)}
          accept={t(questions[question][isPending ? "pending" : "accept"])}
          isPending={isPending}
          onDecline={decline}
          onAccept={() => submit(question)}
        />
      ) : (
        <div className="flex flex-wrap gap-3">
          {offers.map((offer) => (
            <button key={offer} type="button" {...asks(offer)} className={outlineButtonClass}>
              {t(offer)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
