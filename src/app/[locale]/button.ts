/** The main action of a screen. On a link, add `inline-flex items-center` to centre its label. */
export const primaryButtonClass =
  "bg-ink min-h-12 rounded-full px-6 py-3 text-lg font-semibold text-white disabled:opacity-70";

/** The other actions of a screen, and the choices it offers. */
export const outlineButtonClass =
  "border-ink inline-flex min-h-12 items-center justify-center rounded-full border-2 px-5 font-semibold disabled:opacity-70";

/** The one to prefer among several outlined actions. */
export const filledButtonClass = `${outlineButtonClass} bg-ink text-white`;
