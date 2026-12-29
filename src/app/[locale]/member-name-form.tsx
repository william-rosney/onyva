"use client";

import { useTranslations } from "next-intl";
import { primaryButtonClass } from "./button";
import { Field } from "./field";
import type { MemberNameState } from "./member-name-form-data";
import { useKeptForm } from "./use-kept-form";

/** Asks for the name a Member will have in the Group. */
export function MemberNameForm({
  texts,
  submit,
  closed,
  initialName = "",
  autoComplete,
}: {
  /** The messages that speak to the person, or of someone else. */
  texts: "Join" | "NewMember";
  submit: (state: MemberNameState, formData: FormData) => Promise<MemberNameState>;
  /** What to say when the way in has closed in the meantime. */
  closed?: string;
  initialName?: string;
  /** "name" when people give their own. */
  autoComplete: "name" | "off";
}) {
  const t = useTranslations(texts);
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
        {(props) => (
          <input {...props} defaultValue={values.name} required autoComplete={autoComplete} />
        )}
      </Field>
      <div>
        <p role="alert" className="text-crimson mb-3 font-semibold empty:hidden">
          {failure === "closed" ? closed : failure && t(failure)}
        </p>
        <button type="submit" disabled={isPending} className={primaryButtonClass}>
          {t(isPending ? "submitting" : "submit")}
        </button>
      </div>
    </form>
  );
}
