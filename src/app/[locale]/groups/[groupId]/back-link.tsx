import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import { LinkPending } from "./link-pending";
import { textLinkClass } from "../../text-link";

/** Leads to the page above, at the top of the one it is on. */
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={`${textLinkClass} relative gap-2 pr-8 font-semibold`}>
      <span aria-hidden="true">←</span> {children}
      <LinkPending />
    </Link>
  );
}
