import type { ReactNode } from "react";
import type { Group } from "./load";
import { ViewAs } from "./view-as";

/** Reminds the visitor of a Demo Group where they are, and offers the other point of view. */
export function DemoBanner({ group, children }: { group: Group; children?: ReactNode }) {
  if (!group.expiresAt) return null;
  return (
    <div className="bg-sun mt-2 grid gap-3 rounded-lg p-3 text-sm">
      {children}
      <ViewAs groupId={group.id} role={group.me.role} />
    </div>
  );
}
