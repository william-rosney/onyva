import type { Messages } from "next-intl";

export type ActivityField =
  "title" | "description" | "date" | "time" | "place" | "link" | "cost" | "travel";

/** What the form shows, as typed. */
export type ActivityFormValues = Record<ActivityField | "illustration", string>;

export type ActivityFormErrors = Partial<
  Record<ActivityField, keyof Messages["ActivityForm"]["errors"]>
>;

export type ActivityFormState = {
  values: ActivityFormValues;
  errors?: ActivityFormErrors;
  /** Why nothing was saved, when no field is to blame. */
  failure?: "closed" | "failed";
};
