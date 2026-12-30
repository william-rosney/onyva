"use client";

import { useLocale, type Locale } from "next-intl";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import type { InputProps } from "../../../field";

export type TypedFieldProps = InputProps & {
  defaultValue: string;
  required?: boolean;
  /** Names the button that picks a value. */
  pickLabel: string;
};

type Writing = {
  read: (text: string, locale: Locale) => string | null;
  show: (value: string, locale: Locale) => string;
};

/**
 * A date or a time typed as the page's language writes it. The browser's own fields follow its
 * language instead. Sends the value, or what was typed when it cannot be read. `picker` is the button at the end of the field.
 */
export function TypedInput({
  name,
  defaultValue,
  className,
  read,
  show,
  onValue,
  picker,
  ...props
}: Omit<TypedFieldProps, "pickLabel"> &
  Writing & {
    onValue?: (value: string | null) => void;
    inputMode?: "numeric" | "text";
    picker: (value: string | null, pick: (value: string) => void) => ReactNode;
  }) {
  const locale = useLocale();
  const ref = useRef<HTMLInputElement>(null);
  const display = (typed: string) => {
    const value = read(typed, locale);
    return value ? show(value, locale) : typed;
  };
  const [text, setText] = useState(() => display(defaultValue));
  const value = read(text, locale);

  function change(typed: string) {
    setText(typed);
    onValue?.(read(typed, locale));
  }

  // Keeps what was typed before the page became interactive.
  const keepTyped = useEffectEvent(() => {
    if (ref.current && ref.current.value !== text) change(ref.current.value);
  });
  useEffect(() => keepTyped(), []);

  return (
    <span className="relative block">
      <input
        {...props}
        ref={ref}
        type="text"
        value={text}
        onChange={(event) => change(event.target.value)}
        onBlur={() => setText(display(text))}
        autoComplete="off"
        className={`${className} pr-14`}
      />
      <input type="hidden" name={name} value={value ?? text} />
      {picker(value, (picked) => change(show(picked, locale)))}
    </span>
  );
}

/** Where the button of a picker sits in the field, and how large it is to touch. */
export const pickerClass = "absolute right-0 bottom-0 grid size-12 place-items-center rounded-xl";

export function PickerIcon({ path }: { path: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-6 fill-none stroke-current stroke-2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}
