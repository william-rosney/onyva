type Content = { locale: string; title: string; description: string; retry: string };

/** How often to look for the network. The browser does not always say that it is back. */
const RETRY = 5_000;

/**
 * A page that needs nothing else from the network: neither the styles, the fonts nor the scripts of
 * the site. It takes the place of the page asked for, at the same address, and loads it again once
 * the site answers.
 */
export function offlinePage({ locale, title, description, retry }: Content) {
  return `<!doctype html>
<html lang="${locale}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(title)} · Onyva</title>
<style>
  * { box-sizing: border-box; margin: 0; }
  body {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    justify-content: center;
    padding: calc(1.5rem + env(safe-area-inset-top)) calc(1.5rem + env(safe-area-inset-right))
      calc(1.5rem + env(safe-area-inset-bottom)) calc(1.5rem + env(safe-area-inset-left));
    background: #ffc933;
    color: #1b1030;
    font: 1.125rem/1.5 system-ui, sans-serif;
  }
  h1 { font-size: 1.875rem; line-height: 1.2; font-weight: 800; }
  p { margin-top: 1rem; max-width: 65ch; }
  button {
    margin-top: 2rem;
    min-height: 3rem;
    padding: 0.75rem 1.5rem;
    border: 0;
    border-radius: 9999px;
    background: #1b1030;
    color: #fff;
    font: inherit;
    font-weight: 600;
  }
  button:focus-visible { outline: 3px solid #1b1030; outline-offset: 2px; }
</style>
</head>
<body>
<main>
<h1>${escape(title)}</h1>
<p>${escape(description)}</p>
<button type="button">${escape(retry)}</button>
</main>
<script>
  const reload = () => location.reload();
  document.querySelector("button").addEventListener("click", reload);
  addEventListener("online", reload);
  setInterval(async () => {
    if (document.hidden) return;
    const response = await fetch("/manifest.webmanifest", { cache: "no-store" }).catch(() => null);
    if (response?.ok) reload();
  }, ${RETRY});
</script>
</body>
</html>`;
}

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const escape = (text: string) => text.replace(/[&<>"]/g, (character) => ENTITIES[character]!);
