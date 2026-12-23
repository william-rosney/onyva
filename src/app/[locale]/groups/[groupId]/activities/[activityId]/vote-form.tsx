"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useOptimistic, useRef, useState } from "react";
import type { VoteAnswer } from "@/server/access";
import { submitVote } from "../actions";

type Voter = { id: string; name: string; isMe: boolean; answer?: VoteAnswer };

const choices: VoteAnswer[] = ["yes", "maybe", "no"];

/** One question for each Member the visitor may vote for: themselves, then Represented Members. */
export function VoteForm({
  groupId,
  activityId,
  voters,
}: {
  groupId: string;
  activityId: string;
  voters: Voter[];
}) {
  const t = useTranslations("Activity");
  const [problem, setProblem] = useState<"voteClosed" | "voteFailed">();
  const alert = useRef<HTMLParagraphElement>(null);

  async function vote(memberId: string, answer: VoteAnswer) {
    setProblem(undefined);
    let next: typeof problem;
    try {
      const result = await submitVote(groupId, { activityId, memberId, answer });
      if (result === "closed") next = "voteClosed";
    } catch (error) {
      unstable_rethrow(error);
      console.error(error);
      next = "voteFailed";
    }
    if (!next) return;
    startTransition(() => setProblem(next));
    // The buttons go away once voting is closed, so the keyboard continues from the explanation.
    if (next === "voteClosed") alert.current?.focus();
  }

  if (voters.length === 0 && !problem) return null;
  return (
    <div className="mt-4 grid gap-4">
      <p
        ref={alert}
        role="alert"
        tabIndex={-1}
        className={problem ? "text-crimson font-semibold" : "sr-only"}
      >
        {problem && t(problem)}
      </p>
      {voters.map((voter) => (
        <Question key={voter.id} voter={voter} onVote={(answer) => vote(voter.id, answer)} />
      ))}
    </div>
  );
}

function Question({
  voter,
  onVote,
}: {
  voter: Voter;
  onVote: (answer: VoteAnswer) => Promise<void>;
}) {
  const t = useTranslations("Activity");
  const [answer, setAnswer] = useOptimistic(voter.answer);
  return (
    <fieldset className="min-w-0">
      <legend className="font-bold wrap-anywhere">
        {voter.isMe ? t("voteForMe") : t("voteFor", { name: voter.name })}
      </legend>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {choices.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={answer === choice}
            onClick={() =>
              startTransition(async () => {
                setAnswer(choice);
                await onVote(choice);
              })
            }
            className="border-ink aria-pressed:bg-ink min-h-12 rounded-full border-2 px-2 font-semibold aria-pressed:text-white"
          >
            {t(`vote.${choice}`)}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
