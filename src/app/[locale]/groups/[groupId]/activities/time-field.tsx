"use client";

import { useLocale, useTranslations } from "next-intl";
import { SLOT_TIMES } from "@/lib/open-slots";
import { readTypedTime, showTime } from "@/lib/typed-date";
import { PickerIcon, pickerClass, TypedInput, type TypedFieldProps } from "./typed-input";

/** A time, typed or picked from a list. */
export function TimeField(props: TypedFieldProps) {
  const t = useTranslations("ActivityForm");
  const locale = useLocale();

  return (
    <TypedInput
      {...props}
      read={readTypedTime}
      show={showTime}
      // The number pad has no letters for "PM".
      inputMode={locale === "fr" ? "numeric" : "text"}
      picker={(value, pick) => (
        <span
          className={`${pickerClass} has-focus-visible:outline-ink has-focus-visible:outline-3 has-focus-visible:-outline-offset-4`}
        >
          <PickerIcon path="M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0" />
          {/* Invisible above the icon: a phone opens its own list, with these words in it. */}
          <select
            aria-label={t("pickTime")}
            value={value ?? ""}
            onChange={(event) => pick(event.target.value)}
            className="absolute inset-0 size-full cursor-pointer text-base opacity-0"
          >
            {!value && <option value="" disabled hidden />}
            {timesWith(value).map((time) => (
              <option key={time} value={time}>
                {showTime(time, locale)}
              </option>
            ))}
          </select>
        </span>
      )}
    />
  );
}

/** The times offered, and the current one among them so that the list opens there. */
const timesWith = (value: string | null) =>
  value && !SLOT_TIMES.includes(value) ? [...SLOT_TIMES, value].sort() : SLOT_TIMES;
