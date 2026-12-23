"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, type SubmitEvent } from "react";

/** What a form shows, and what to correct when it could not be saved. */
export type FormState<Values, Errors, Failure extends string = never> = {
  values: Values;
  errors?: Errors;
  /** Why nothing was saved, when no field is to blame. */
  failure?: Failure | "failed";
};

/** A form that keeps what was typed until it is saved, and focuses the first field to correct. */
export function useKeptForm<Values, Errors, Failure extends string = never>(
  submit: (
    state: FormState<Values, Errors, Failure>,
    formData: FormData,
  ) => Promise<FormState<Values, Errors, Failure>>,
  initialValues: Values,
) {
  type State = FormState<Values, Errors, Failure>;
  const ref = useRef<HTMLFormElement>(null);
  const [state, action, isPending] = useActionState<State, FormData>(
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

  useEffect(() => {
    if (state.errors) ref.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state.errors]);

  return {
    state,
    isPending,
    formProps: {
      ref,
      action,
      // React empties a form after its action. Sending it from here keeps what was typed.
      onSubmit: (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => action(formData));
      },
      // The browser's own messages follow its language, not the page's.
      noValidate: true,
    },
  };
}
