import { memberName } from "@/server/access";
import type { FormState } from "./use-kept-form";

type Values = { name: string };
type Errors = { name?: "nameRequired" | "nameTooLong" };
export type MemberNameState = FormState<Values, Errors, "closed">;

export function readMemberName(formData: FormData): { values: Values; errors?: Errors } {
  const typed = formData.get("name");
  const values = { name: typeof typed === "string" ? typed.trim() : "" };
  const { error } = memberName.safeParse(values.name);
  if (!error) return { values };
  const isTooLong = error.issues[0]?.code === "too_big";
  return { values, errors: { name: isTooLong ? "nameTooLong" : "nameRequired" } };
}
