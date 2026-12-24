"use client";

import { useTranslations, type Messages } from "next-intl";
import { Field } from "../../field";
import { useKeptForm, type FormState } from "../../use-kept-form";

export type JoinFormState = FormState<
  { name: string },
  { name?: keyof Messages["Join"]["errors"] },
  "closed"
>;

/** Asks for the name the person will have in the Group. */
export function JoinForm({
  submit,
  initialName,
}: {
  submit: (state: JoinFormState, formData: FormData) => Promise<JoinFormState>;
  initialName: string;
}) {
  const t = useTranslations("Join");
  const { state, isPending, formProps } = useKeptForm(submit, { name: initialName });
  const { values, errors, failure } = state;

  return (
    <form {...formProps} className="mt-6 grid gap-6">
      <Field
        name="name"
        label={t("name")}
        hint={t("nameHint")}
        error={errors?.name && t(`errors.${errors.name}`)}
      >
        {(props) => <input {...props} defaultValue={values.name} required autoComplete="name" />}
      </Field>
      <div>
        <p role="alert" className="text-crimson mb-3 font-semibold empty:hidden">
          {failure && t(failure)}
        </p>
        <button
          type="submit"
          disabled={isPending}
          className="bg-ink min-h-12 rounded-full px-6 py-3 text-lg font-semibold text-white disabled:opacity-70"
        >
          {t(isPending ? "joining" : "join")}
        </button>
      </div>
    </form>
  );
}
