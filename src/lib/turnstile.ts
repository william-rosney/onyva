/** Cloudflare Turnstile in the browser: https://developers.cloudflare.com/turnstile/ */
type Turnstile = {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "error-callback": (code: string) => boolean;
      "timeout-callback": () => void;
    },
  ): string | undefined;
  remove(widgetId: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
const TIMEOUT_MS = 20_000;

let loading: Promise<Turnstile> | undefined;

/** Loaded on demand, so reading the home page never contacts Cloudflare. */
function loadTurnstile(): Promise<Turnstile> {
  loading ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_URL;
    script.onload = () =>
      window.turnstile ? resolve(window.turnstile) : reject(new Error("Turnstile is missing"));
    script.onerror = () => {
      script.remove();
      reject(new Error("Turnstile did not load"));
    };
    document.head.append(script);
  }).catch((error) => {
    loading = undefined; // Let the next attempt load it again.
    throw error;
  });
  return loading;
}

/** Runs the invisible captcha and returns a token the server can verify once. */
export async function getCaptchaToken(siteKey: string, container: HTMLElement): Promise<string> {
  const turnstile = await loadTurnstile();
  let widgetId: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      timer = setTimeout(() => reject(new Error("Turnstile timed out")), TIMEOUT_MS);
      widgetId = turnstile.render(container, {
        sitekey: siteKey,
        callback: resolve,
        "error-callback": (code) => {
          reject(new Error(`Turnstile failed: ${code}`));
          return true;
        },
        "timeout-callback": () => reject(new Error("Turnstile timed out")),
      });
    });
  } finally {
    clearTimeout(timer);
    if (widgetId) turnstile.remove(widgetId);
  }
}
