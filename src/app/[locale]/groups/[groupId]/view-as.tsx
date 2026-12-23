"use client";

import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useOptimistic, useState } from "react";
import type { Membership } from "@/server/access";
import { switchRole } from "./view-as-actions";

type Role = Membership["member"]["role"];

const roles: Role[] = ["admin", "member"];

/**
 * Lets the visitor of a Demo Group see it as an Admin or as a Member. Like the live updates, it
 * stays off the forms, where changing role could lose what was typed.
 */
export function ViewAs({ groupId, role }: { groupId: string; role: Role }) {
  const t = useTranslations("Demo");
  const [current, setCurrent] = useOptimistic(role);
  const [hasFailed, setHasFailed] = useState(false);

  function change(next: Role) {
    if (next === current) return;
    setHasFailed(false);
    startTransition(async () => {
      setCurrent(next);
      try {
        await switchRole(groupId, next);
      } catch (error) {
        unstable_rethrow(error);
        console.error(error);
        startTransition(() => setHasFailed(true));
      }
    });
  }

  return (
    <fieldset className="min-w-0">
      <legend className="font-bold">{t("viewAs")}</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {roles.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={current === choice}
            onClick={() => change(choice)}
            className="border-ink aria-pressed:bg-ink min-h-11 rounded-full border-2 px-5 font-semibold aria-pressed:text-white"
          >
            {t(`roles.${choice}`)}
          </button>
        ))}
      </div>
      <p className="mt-2">{t(`rights.${current}`)}</p>
      <p role="alert" className="mt-2 font-semibold empty:hidden">
        {hasFailed && t("viewAsFailed")}
      </p>
    </fieldset>
  );
}
