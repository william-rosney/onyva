"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { parseDay } from "@/lib/calendar";
import { Link } from "@/i18n/navigation";
import type { ActivityField, ActivityFormState, ActivityFormValues } from "./activity-form-state";
import { primaryButtonClass } from "../../../button";
import { Field } from "../../../field";
import { useKeptForm } from "../../../use-kept-form";
import { DateField } from "./date-field";
import { IllustrationPicker } from "./illustration-picker";
import { TimeField } from "./time-field";
import { textLinkClass } from "../../../text-link";

type Submit = (state: ActivityFormState, formData: FormData) => Promise<ActivityFormState>;

/** Proposes or edits an Activity. */
export function ActivityForm({
  mode,
  submit,
  initialValues,
  timezone,
  today,
  leaveHref,
}: {
  mode: "propose" | "edit";
  submit: Submit;
  initialValues: ActivityFormValues;
  timezone: string;
  today: string;
  leaveHref: string;
}) {
  const t = useTranslations("ActivityForm");
  const { state, isPending, formProps } = useKeptForm(submit, initialValues);
  const { values, errors, failure } = state;
  const [startDay, setStartDay] = useState(() => parseDay(initialValues.date));

  const field = (name: ActivityField) => {
    const error = errors?.[name];
    return { name, label: t(name), error: error && t(`errors.${error}`) };
  };
  const optional = t("optional");

  return (
    <form {...formProps} className="mt-6 grid gap-6">
      <Field {...field("title")}>
        {(props) => <input {...props} defaultValue={values.title} required autoComplete="off" />}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field {...field("date")} hint={t("dateHint")}>
          {(props) => (
            <DateField
              {...props}
              defaultValue={values.date}
              today={today}
              onValue={setStartDay}
              pickLabel={t("pickDate")}
              required
            />
          )}
        </Field>
        <Field {...field("time")} hint={t("timezone", { timezone: timezone.replaceAll("_", " ") })}>
          {(props) => (
            <TimeField {...props} defaultValue={values.time} pickLabel={t("pickTime")} required />
          )}
        </Field>
        <Field {...field("endDate")} optional={optional} hint={t("dateHint")}>
          {(props) => (
            <DateField
              {...props}
              defaultValue={values.endDate}
              today={today}
              min={startDay && startDay > today ? startDay : today}
              pickLabel={t("pickEndDate")}
            />
          )}
        </Field>
        <Field {...field("endTime")} optional={optional}>
          {(props) => (
            <TimeField {...props} defaultValue={values.endTime} pickLabel={t("pickEndTime")} />
          )}
        </Field>
      </div>
      <Field {...field("description")} optional={optional}>
        {(props) => <textarea {...props} rows={4} defaultValue={values.description} />}
      </Field>
      <Field {...field("place")} optional={optional}>
        {(props) => <input {...props} defaultValue={values.place} autoComplete="off" />}
      </Field>
      <Field {...field("link")} optional={optional}>
        {(props) => <input {...props} type="url" defaultValue={values.link} autoComplete="off" />}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field {...field("cost")} optional={optional} hint={t("costHint")}>
          {(props) => (
            <input {...props} inputMode="decimal" defaultValue={values.cost} autoComplete="off" />
          )}
        </Field>
        <Field {...field("travel")} optional={optional}>
          {(props) => (
            <input {...props} inputMode="numeric" defaultValue={values.travel} autoComplete="off" />
          )}
        </Field>
      </div>
      <IllustrationPicker defaultValue={values.illustration} />
      <div>
        <p role="alert" className="text-crimson mb-3 font-semibold empty:hidden">
          {failure && t(failure)}
        </p>
        <div className="flex flex-wrap items-center gap-6">
          <button type="submit" disabled={isPending} className={primaryButtonClass}>
            {isPending ? t("saving") : t(mode === "propose" ? "propose" : "save")}
          </button>
          <Link href={leaveHref} className={textLinkClass}>
            {t("leave")}
          </Link>
        </div>
      </div>
    </form>
  );
}
