"use client";

import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { Link } from "@/i18n/navigation";
import { Field } from "../../field";
import { useKeptForm } from "../../use-kept-form";
import type {
  GroupField,
  GroupFormErrors,
  GroupFormState,
  GroupFormValues,
} from "./group-form-data";

const never = () => () => {};
const browserTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";

export function GroupForm({
  submit,
  initialMemberName,
  timezones,
}: {
  submit: (state: GroupFormState, formData: FormData) => Promise<GroupFormState>;
  initialMemberName: string;
  timezones: string[];
}) {
  const t = useTranslations("GroupForm");
  const { state, isPending, formProps } = useKeptForm<GroupFormValues, GroupFormErrors>(submit, {
    name: "",
    memberName: initialMemberName,
    timezone: "",
  });
  const { values, errors, failure } = state;
  // Only the browser knows it, so the page first arrives from the server without it.
  const detected = useSyncExternalStore(never, browserTimezone, () => "");
  const [chosen, setChosen] = useState<string>();
  // Browsers do not all use the same name for a timezone, so theirs may be missing from the list.
  const options = detected && !timezones.includes(detected) ? [detected, ...timezones] : timezones;

  const field = (name: GroupField) => {
    const error = errors?.[name];
    return { name, label: t(name), error: error && t(`errors.${error}`) };
  };

  return (
    <form {...formProps} className="mt-6 grid gap-6">
      <Field {...field("name")}>
        {(props) => <input {...props} defaultValue={values.name} required autoComplete="off" />}
      </Field>
      <Field {...field("memberName")} hint={t("memberNameHint")}>
        {(props) => (
          <input {...props} defaultValue={values.memberName} required autoComplete="name" />
        )}
      </Field>
      <Field {...field("timezone")} hint={t("timezoneHint")}>
        {(props) => (
          <select
            {...props}
            required
            value={chosen ?? detected}
            onChange={(event) => setChosen(event.target.value)}
          >
            <option value="">{t("chooseTimezone")}</option>
            {options.map((timezone) => (
              <option key={timezone} value={timezone}>
                {timezone.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        )}
      </Field>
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
            {t(isPending ? "saving" : "create")}
          </button>
          <Link href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {t("leave")}
          </Link>
        </div>
      </div>
    </form>
  );
}
