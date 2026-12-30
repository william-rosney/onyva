import type { Messages } from "next-intl";
import type { FormState } from "../../../use-kept-form";

export type ActivityField =
  | "title"
  | "description"
  | "date"
  | "time"
  | "endDate"
  | "endTime"
  | "place"
  | "link"
  | "cost"
  | "travel";

/** What the form shows, as typed. */
export type ActivityFormValues = Record<ActivityField | "illustration", string>;

export type ActivityFormErrors = Partial<
  Record<ActivityField, keyof Messages["ActivityForm"]["errors"]>
>;

export type ActivityFormState = FormState<ActivityFormValues, ActivityFormErrors, "closed">;
