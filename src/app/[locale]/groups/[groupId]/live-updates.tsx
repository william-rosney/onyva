"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** More than two of the server's pings. A connection silent for longer is lost. */
const SILENCE = 45_000;
const FIRST_RETRY = 1_000;
const LAST_RETRY = 30_000;

/**
 * Shows the page again each time the Group's Votes or Members change. Every connection starts with a
 * "change", so whatever happened while the browser was offline is caught up on.
 *
 * It belongs on the pages that show Votes or Members, not in the layout, so forms are never refreshed.
 */
export function LiveUpdates({ groupId }: { groupId: string }) {
  const router = useRouter();

  useEffect(() => {
    let source: EventSource | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let retry = FIRST_RETRY;

    function close() {
      clearTimeout(timer);
      source?.close();
    }
    function openIn(delay: number) {
      clearTimeout(timer);
      timer = setTimeout(open, delay);
    }
    function open() {
      close();
      source = new EventSource(`/api/groups/${groupId}/live`);
      openIn(SILENCE);
      source.addEventListener("ping", () => openIn(SILENCE));
      source.addEventListener("change", () => {
        retry = FIRST_RETRY;
        openIn(SILENCE);
        router.refresh();
      });
      // The browser only retries some failures by itself, and gives up on an error status.
      source.addEventListener("error", () => {
        close();
        openIn(retry);
        retry = Math.min(retry * 2, LAST_RETRY);
      });
    }
    // A phone may drop the connection of a page in the background without telling it.
    function onVisibilityChange() {
      if (document.visibilityState === "visible") open();
    }

    open();
    window.addEventListener("offline", close);
    window.addEventListener("online", open);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      close();
      window.removeEventListener("offline", close);
      window.removeEventListener("online", open);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [groupId, router]);

  return null;
}
