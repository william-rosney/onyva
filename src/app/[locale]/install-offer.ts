"use client";

import { useSyncExternalStore } from "react";

/** Chrome's offer to install. TypeScript does not know it, as other browsers never make it. */
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

/** How this phone installs the application: with a button, or with steps to follow. */
type InstallMethod = "button" | "steps";

let offer: InstallPromptEvent | null = null;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

function keepPrompt(event: Event) {
  // A computer keeps its browser's own way to install.
  if (!/Android/.test(navigator.userAgent)) return;
  // Chrome would otherwise show its own banner, on any page.
  event.preventDefault();
  offer = event as InstallPromptEvent;
  changed();
}

function forgetPrompt() {
  offer = null;
  changed();
}

/**
 * Chrome makes its offer once per load, on any page and sometimes before React is ready. This is
 * why `installable.tsx` loads this module everywhere, and why it listens as soon as it is loaded.
 */
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", keepPrompt);
  window.addEventListener("appinstalled", forgetPrompt);
}

/** Opens Chrome's own question. An offer only works once, whatever the answer. */
export function install() {
  offer?.prompt().catch(console.error);
  forgetPrompt();
}

/** An iPad presents itself as a Mac, but no Mac has a touch screen. */
const isAppleTouch = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

function currentMethod(): InstallMethod | null {
  if (isInstalled()) return null;
  if (offer) return "button";
  return isAppleTouch() ? "steps" : null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Nothing when the application is installed, or cannot be. */
export const useInstallMethod = () => useSyncExternalStore(subscribe, currentMethod, () => null);
