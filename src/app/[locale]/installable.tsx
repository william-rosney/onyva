"use client";

import { useEffect } from "react";
import { listenForInstallPrompt } from "./install-offer";

/** What every page does so that Onyva can be installed, and opened without a network. */
export function Installable() {
  useEffect(() => {
    // Absent without HTTPS, and refused in some private windows. The site works without it.
    navigator.serviceWorker?.register("/sw.js").catch(console.error);
    return listenForInstallPrompt();
  }, []);
  return null;
}
