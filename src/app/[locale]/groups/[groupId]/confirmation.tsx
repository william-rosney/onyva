import { useId, type ReactNode, type RefObject } from "react";
import { outlineButtonClass } from "../../button";

/** Says how a change ended. It takes the focus, as the button pressed is often gone. */
export function ChangeOutcome({
  status,
  children,
}: {
  status: RefObject<HTMLParagraphElement | null>;
  children?: ReactNode;
}) {
  return (
    <p
      ref={status}
      role="status"
      tabIndex={-1}
      className={children ? "mb-4 font-semibold" : "sr-only"}
    >
      {children}
    </p>
  );
}

/** Asks to confirm a change, in place of the button that asked for it. */
export function Confirmation({
  question,
  effect,
  decline,
  accept,
  isPending,
  onDecline,
  onAccept,
}: {
  question: string;
  /** What happens if they accept. */
  effect: string;
  decline: string;
  accept: string;
  isPending: boolean;
  onDecline: () => void;
  onAccept: () => void;
}) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="border-ink rounded-2xl border-2 p-5">
      <h2 id={id} className="text-lg font-bold wrap-anywhere">
        {question}
      </h2>
      <p className="mt-1">{effect}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <button
          type="button"
          // Focus follows the question that replaces the button pressed.
          autoFocus
          disabled={isPending}
          onClick={onDecline}
          className={outlineButtonClass}
        >
          {decline}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={onAccept}
          className={`${outlineButtonClass} bg-ink text-white`}
        >
          {accept}
        </button>
      </div>
    </section>
  );
}
