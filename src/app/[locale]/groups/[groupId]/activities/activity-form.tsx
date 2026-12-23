"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { Link } from "@/i18n/navigation";
import type { ActivityField, ActivityFormState, ActivityFormValues } from "./activity-form-state";
import { Field } from "../../../field";
import { IllustrationPicker } from "./illustration-picker";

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
  const form = useRef<HTMLFormElement>(null);
  const [state, formAction, isPending] = useActionState<ActivityFormState, FormData>(
    async (previous, formData) => {
      try {
        return await submit(previous, formData);
      } catch (error) {
        unstable_rethrow(error);
        // Most often the connection. Stay here, so that nothing typed is lost.
        console.error(error);
        return { values: previous.values, failure: "failed" };
      }
    },
    { values: initialValues },
  );
  const { values, errors, failure } = state;

  useEffect(() => {
    if (errors) form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [errors]);

  const field = (name: ActivityField) => {
    const error = errors?.[name];
    return { name, label: t(name), error: error && t(`errors.${error}`) };
  };
  const optional = t("optional");

  return (
    <form
      ref={form}
      action={formAction}
      // React empties a form after its action. Sending it from here keeps what was typed.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => formAction(formData));
      }}
      // The browser's own messages follow its language, not the page's.
      noValidate
      className="mt-6 grid gap-6"
    >
      <Field {...field("title")}>
        {(props) => <input {...props} defaultValue={values.title} required autoComplete="off" />}
      </Field>
      <div className="grid gap-6 sm:grid-cols-2">
        <Field {...field("date")}>
          {(props) => (
            <input {...props} type="date" min={today} defaultValue={values.date} required />
          )}
        </Field>
        <Field {...field("time")} hint={t("timezone", { timezone: timezone.replaceAll("_", " ") })}>
          {(props) => <input {...props} type="time" defaultValue={values.time} required />}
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
          <button
            type="submit"
            disabled={isPending}
            className="bg-ink min-h-12 rounded-full px-6 py-3 text-lg font-semibold text-white disabled:opacity-70"
          >
            {isPending ? t("saving") : t(mode === "propose" ? "propose" : "save")}
          </button>
          <Link
            href={leaveHref}
            className="inline-flex min-h-11 items-center underline underline-offset-4"
          >
            {t("leave")}
          </Link>
        </div>
      </div>
    </form>
  );
}
