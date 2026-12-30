"use client";

import { useSyncExternalStore } from "react";

/** Chrome's offer to install. TypeScript does not know it, as other browsers never make it. */
type InstallPromptEvent = Event & { prompt: () => Promise<unknown> };

/** How this phone installs the application: with a button, or with steps to follow. */
type InstallMethod = "button" | "steps";

const DISMISSED = "install-help-dismissed";

let prompt: InstallPromptEvent | null = null;
/** Remembers the choice for this page when the browser refuses to store it. */
let isDismissed = false;
const listeners = new Set<() => void>();

function changed() {
  for (const listener of listeners) listener();
}

function keepPrompt(event: Event) {
  // A computer keeps its browser's own way to install.
  if (!/Android/.test(navigator.userAgent)) return;
  // Chrome would otherwise show its own banner, on any page.
  event.preventDefault();
  prompt = event as InstallPromptEvent;
  changed();
}

function forgetPrompt() {
  prompt = null;
  changed();
}

/**
 * Keeps Chrome's offer for later. It comes once per load, on any page, so this must be listening
 * everywhere and not only in a Group.
 */
export function listenForInstallPrompt() {
  window.addEventListener("beforeinstallprompt", keepPrompt);
  window.addEventListener("appinstalled", forgetPrompt);
  return () => {
    window.removeEventListener("beforeinstallprompt", keepPrompt);
    window.removeEventListener("appinstalled", forgetPrompt);
  };
}

/** Opens Chrome's own question. An offer only works once, whatever the answer. */
export function install() {
  prompt?.prompt().catch(console.error);
  forgetPrompt();
}

export function dismissInstallHelp() {
  isDismissed = true;
  try {
    localStorage.setItem(DISMISSED, "true");
  } catch (error) {
    console.error(error);
  }
  changed();
}

function wasDismissed() {
  try {
    return isDismissed || localStorage.getItem(DISMISSED) !== null;
  } catch {
    return isDismissed;
  }
}

/** An iPad presents itself as a Mac, but no Mac has a touch screen. */
const isAppleTouch = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  ("standalone" in navigator && navigator.standalone === true);

function currentMethod(): InstallMethod | null {
  if (isInstalled() || wasDismissed()) return null;
  if (prompt) return "button";
  return isAppleTouch() ? "steps" : null;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** Nothing when the application is installed, cannot be, or when the help was dismissed. */
export const useInstallMethod = () => useSyncExternalStore(subscribe, currentMethod, () => null);
