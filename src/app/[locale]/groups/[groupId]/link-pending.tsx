"use client";

import { useLinkStatus } from "next/link";

/** Inside a link, shows that the page it leads to is on its way. */
export function LinkPending() {
  const { pending } = useLinkStatus();
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-2 right-2 size-3 rounded-full bg-current ring-2 ring-white ${pending ? "motion-safe:animate-pulse" : "opacity-0"}`}
    />
  );
}
