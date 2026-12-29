"use client";

import { useTranslations } from "next-intl";
import type { MemberChange } from "@/server/access";
import { outlineButtonClass } from "../../../../button";
import { ChangeOutcome, Confirmation } from "../../../../confirmation";
import { useChange } from "../../../../use-change";
import { changeMember } from "../actions";

type Outcome = "nowAdmin" | "nowMember" | "nowRemoved" | "lastAdmin" | "changeFailed";

const outcomes = {
  promote: "nowAdmin",
  demote: "nowMember",
  remove: "nowRemoved",
} satisfies Record<MemberChange, Outcome>;

/** The words of each question. An Admin is only asked about demoting themselves. */
const questions = {
  demote: { title: "confirmStepDown", decline: "stay", accept: "confirmStop" },
  remove: { title: "confirmRemove", decline: "keep", accept: "confirm" },
} as const;

/**
 * Changes the role of a Member or removes them. What the Admin could not undo alone asks to
 * confirm: removing someone, and giving up their own role.
 */
export function ManageMember({
  groupId,
  member: { id, name, isMe },
  changes,
  removeEffect,
  stepDownEffect,
  demotedEffect,
}: {
  groupId: string;
  member: { id: string; name: string; isMe: boolean };
  changes: MemberChange[];
  removeEffect: string;
  stepDownEffect: string;
  /** What else to say once someone is no longer an Admin. */
  demotedEffect: string | null;
}) {
  const t = useTranslations("Members");
  const { outcome, question, isPending, status, run, decline, asks } = useChange<
    Outcome,
    keyof typeof questions
  >("changeFailed");

  const change = (wanted: MemberChange) =>
    run(async () => {
      const result = await changeMember(groupId, id, wanted);
      if (result === "outdated") return undefined;
      return result === "lastAdmin" ? result : outcomes[wanted];
    });

  if (changes.length === 0 && !outcome) return null;
  return (
    <div className="mt-6">
      <ChangeOutcome status={status}>
        {outcome && t(outcome, { name })}
        {outcome === "nowMember" && demotedEffect && ` ${demotedEffect}`}
      </ChangeOutcome>
      {question && changes.includes(question) ? (
        <Confirmation
          question={t(questions[question].title, { name })}
          effect={question === "remove" ? removeEffect : stepDownEffect}
          decline={t(questions[question].decline)}
          accept={t(isPending ? "saving" : questions[question].accept)}
          isPending={isPending}
          onDecline={decline}
          onAccept={() => change(question)}
        />
      ) : (
        <div className="flex flex-wrap gap-3">
          {changes.includes("promote") && (
            <button
              type="button"
              disabled={isPending}
              onClick={() => change("promote")}
              className={outlineButtonClass}
            >
              {t(isPending ? "saving" : "promote")}
            </button>
          )}
          {changes.includes("demote") && (
            <button
              type="button"
              disabled={isPending}
              {...(isMe ? asks("demote") : { onClick: () => change("demote") })}
              className={outlineButtonClass}
            >
              {t(isPending ? "saving" : isMe ? "stepDown" : "demote")}
            </button>
          )}
          {changes.includes("remove") && (
            <button
              type="button"
              disabled={isPending}
              {...asks("remove")}
              className={outlineButtonClass}
            >
              {t("remove")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
