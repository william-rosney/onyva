import type { ReactNode } from "react";

export const inputClass =
  "border-ink aria-invalid:border-crimson mt-1 block min-h-12 w-full min-w-0 rounded-xl border-2 bg-white px-3 py-2 text-base";

/** What an input needs to be tied to its hint and its error. */
export type InputProps = {
  id: string;
  name: string;
  className: string;
  "aria-invalid": boolean;
  "aria-describedby": string | undefined;
};

/** A labelled input, with its hint and what is wrong with it underneath. */
export function Field({
  name,
  label,
  optional,
  hint,
  error,
  children,
}: {
  name: string;
  label: string;
  /** The word for "optional", on an input that may stay empty. */
  optional?: string;
  hint?: string;
  error?: string;
  children: (props: InputProps) => ReactNode;
}) {
  const hintId = hint && `${name}-hint`;
  const errorId = error && `${name}-error`;
  return (
    <div className="min-w-0">
      <label htmlFor={name} className="font-bold">
        {label}
        {optional && <span className="font-normal"> ({optional})</span>}
      </label>
      {children({
        id: name,
        name,
        className: inputClass,
        "aria-invalid": Boolean(error),
        "aria-describedby": [errorId, hintId].filter(Boolean).join(" ") || undefined,
      })}
      {error && (
        <p id={errorId} className="text-crimson mt-1 font-semibold">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="mt-1 text-sm">
          {hint}
        </p>
      )}
    </div>
  );
}
