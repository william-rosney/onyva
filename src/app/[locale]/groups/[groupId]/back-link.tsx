import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "./link-pending";

/** Leads to the page above, at the top of the one it is on. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="relative inline-flex min-h-11 items-center gap-2 pr-8 font-semibold underline underline-offset-4"
    >
      <span aria-hidden="true">←</span> {children}
      <LinkPending />
    </Link>
  );
}
