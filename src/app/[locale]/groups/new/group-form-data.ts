import type { Messages } from "next-intl";
import { groupInput, type GroupInput } from "@/server/access";
import type { FormState } from "../../use-kept-form";

export type GroupField = "name" | "memberName" | "timezone";
export type GroupFormValues = Record<GroupField, string>;
export type GroupFormErrors = Partial<Record<GroupField, keyof Messages["GroupForm"]["errors"]>>;
export type GroupFormState = FormState<GroupFormValues, GroupFormErrors>;

type Reading = { values: GroupFormValues } & (
  { input: GroupInput; errors?: undefined } | { input?: undefined; errors: GroupFormErrors }
);

export function readGroupForm(formData: FormData): Reading {
  const text = (name: GroupField) => {
    const value = formData.get(name);
    return typeof value === "string" ? value.trim() : "";
  };
  const values = {
    name: text("name"),
    memberName: text("memberName"),
    timezone: text("timezone"),
  };
  const parsed = groupInput.safeParse(values);
  if (parsed.success) return { values, input: parsed.data };

  const errors: GroupFormErrors = {};
  for (const { path, code } of parsed.error.issues) {
    const field = path[0] as GroupField;
    if (field === "timezone") errors.timezone = "timezoneInvalid";
    else errors[field] = code === "too_big" ? `${field}TooLong` : `${field}Required`;
  }
  return { values, errors };
}
