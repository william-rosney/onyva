"use client";

import { unstable_rethrow } from "next/navigation";
import { useRef, useState, useTransition } from "react";

/**
 * Runs the changes a screen offers, says how each one ended, and asks to confirm those that need
 * it. An `Outcome` or a `Question` is whatever the screen has words for.
 */
export function useChange<Outcome extends string, Question extends string>(failed: Outcome) {
  const [question, setQuestion] = useState<Question>();
  const [outcome, setOutcome] = useState<Outcome>();
  const [isPending, startTransition] = useTransition();
  const status = useRef<HTMLParagraphElement>(null);
  const declined = useRef<Question>(undefined);

  return {
    outcome,
    setOutcome,
    /** The question being asked, if any. */
    question,
    isPending,
    /** For the element that says the outcome. */
    status,

    /** Runs a change, which returns its outcome, or nothing when the page speaks for itself. */
    run(change: () => Promise<Outcome | undefined>) {
      setOutcome(undefined);
      startTransition(async () => {
        let next: Outcome | undefined = failed;
        try {
          next = await change();
        } catch (error) {
          unstable_rethrow(error);
          console.error(error);
        }
        startTransition(() => {
          setOutcome(next);
          setQuestion(undefined);
        });
        // The button that was pressed goes away, so the keyboard continues from the outcome.
        status.current?.focus();
      });
    },

    /** Goes back to the button that asked. */
    decline() {
      declined.current = question;
      setQuestion(undefined);
    },

    /** For the button that asks a question, which the question then replaces. */
    asks: (asked: Question) => ({
      ref: (button: HTMLButtonElement | null) => {
        if (!button || declined.current !== asked) return;
        declined.current = undefined;
        button.focus();
      },
      onClick: () => {
        setOutcome(undefined);
        setQuestion(asked);
      },
    }),
  };
}
