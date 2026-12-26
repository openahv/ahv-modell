// Kopfzeilen, die jede Antwort des Servers trägt.

/** Regel für Seiten, dieselbe wie in web/templates/frame.html und web/serve.py. Ein Test vergleicht sie. */
export const PAGE_POLICY =
  "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'";

const COMMON = {
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Strict-Transport-Security": "max-age=31536000",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
};

/** Für /api/…: Nichts davon darf jemand zwischenspeichern, einbetten oder als Seite öffnen. */
export const API_HEADERS = {
  ...COMMON,
  "Cache-Control": "no-store",
  "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
  "Cross-Origin-Resource-Policy": "same-origin",
};

/** Für Seiten, die der Server ausliefert. Niemand darf sie in einem Rahmen zeigen, sonst liesse sich ein Klick stehlen. */
export const PAGE_HEADERS = {
  ...COMMON,
  "Cache-Control": "no-cache",
  "Content-Security-Policy": `${PAGE_POLICY}; frame-ancestors 'none'`,
  "Content-Type": "text/html; charset=utf-8",
  "X-Frame-Options": "DENY",
};
