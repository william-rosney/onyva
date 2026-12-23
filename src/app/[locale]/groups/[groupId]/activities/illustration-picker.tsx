"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { activityColors, ActivityIllustration, illustrations } from "../activity-look";
import type { Illustration } from "../load";
import { inputClass } from "../../../field";
import { searchIllustrations } from "./illustration-search";

/**
 * Chooses the drawing of an Activity, with a search by keyword. The current choice always stays in
 * view, and so does the general drawing when nothing matches.
 */
export function IllustrationPicker({ defaultValue }: { defaultValue: string }) {
  const t = useTranslations("Illustration");
  const [query, setQuery] = useState("");
  const found = searchIllustrations(query);
  const shown: Illustration[] = found.length > 0 ? found : ["generic"];

  return (
    <fieldset>
      <legend className="font-bold">{t("legend")}</legend>
      <label htmlFor="illustration-search" className="mt-2 block">
        {t("search")}
      </label>
      <input
        id="illustration-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        // Enter would send the whole form.
        onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
        aria-describedby="illustration-hint"
        autoComplete="off"
        className={inputClass}
      />
      <p id="illustration-hint" className="mt-1 text-sm">
        {t("searchHint")}
      </p>
      <p role="status" className="mt-2 text-sm font-semibold empty:hidden">
        {query.trim() && t("results", { count: found.length })}
      </p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {illustrations.map((illustration) => {
          const pictured = { illustration, cancelledAt: null };
          return (
            <label
              key={illustration}
              className={`has-checked:outline-ink has-focus-visible:ring-cobalt cursor-pointer overflow-hidden rounded-xl text-center text-sm font-semibold has-checked:outline-4 has-checked:outline-offset-2 has-focus-visible:ring-4 has-focus-visible:ring-offset-8 ${activityColors(pictured)} ${shown.includes(illustration) ? "" : "not-has-checked:hidden"}`}
            >
              <input
                type="radio"
                name="illustration"
                value={illustration}
                defaultChecked={illustration === defaultValue}
                className="sr-only"
              />
              <ActivityIllustration activity={pictured} />
              <span className="block px-1 py-2 wrap-anywhere">{t(`names.${illustration}`)}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
