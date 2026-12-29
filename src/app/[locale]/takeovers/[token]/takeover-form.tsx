"use client";

import { useTranslations } from "next-intl";
import { primaryButtonClass } from "../../button";
import { useKeptForm, type FormState } from "../../use-kept-form";

export type TakeoverState = FormState<null, undefined, "closed" | "alreadyMember">;

/** Asks the person to say that the place is theirs. */
export function TakeoverForm({
  submit,
  name,
}: {
  submit: () => Promise<TakeoverState>;
  name: string;
}) {
  const t = useTranslations("Takeover");
  const {
    state: { failure },
    isPending,
    formProps,
  } = useKeptForm<null, undefined, "closed" | "alreadyMember">(submit, null);

  return (
    <form {...formProps} className="mt-6">
      <p role="alert" className="text-crimson mb-3 font-semibold empty:hidden">
        {failure && t(failure, { name })}
      </p>
      <button type="submit" disabled={isPending} className={`${primaryButtonClass} wrap-anywhere`}>
        {isPending ? t("joining") : t("join", { name })}
      </button>
    </form>
  );
}
