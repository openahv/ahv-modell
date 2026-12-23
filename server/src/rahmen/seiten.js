// Seiten, bei denen der Server Titel, Beschreibung und Vorschaubild in den gebauten Rahmen setzt: /vorschlag/…, /person/…, /grafik/…, /folien/….
// Alles andere auf der Seite holt der Browser über die Schnittstelle. Steht der Server, liefert Cloudflare trotzdem den Rahmen, nur ohne Vorschau.
//
// Ein Baustein gibt seine Seiten so ab:
//
//   export const pages = [{
//     pattern: /^\/vorschlag\/([2-9A-HJKMNP-TV-Z]{6})(?:\/([1-9]\d{0,3}))?$/,
//     file: "vorschlag.html",        gebaute Datei
//     stage: 2,                      vorher gibt es die Seite nicht
//     publicFrom: 3,                 vorher verrät der Server hier keinen Titel, denn dann braucht Lesen ein Konto
//     async preview([code, number]) { return { status: 200, title, description, image, index: true }; },
//   }];
//
// preview() gibt null zurück, wenn es das nicht gibt (404), und `{ status: 410 }` bei Gelöschtem. Bei Verborgenem und Gelöschtem stehen nie Titel
// oder Name darin. Texte kommen roh, das Schützen übernimmt diese Datei.

import { brake, files, setup } from "../plattform/index.js";
import { PAGE_HEADERS } from "./kopfzeilen.js";
import { checkSwitches } from "./schalter.js";

const SAFE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const safe = (text) => String(text).replace(/[&<>"']/g, (sign) => SAFE[sign]);
const oneLine = (text, limit) => String(text).replace(/\s+/g, " ").trim().slice(0, limit);

/** Setzt Titel und Vorschau in eine gebaute Seite. */
export function withPreview(html, { title, description, image, index = true }, address) {
  const meta = [];
  let page = html;
  // Ersetzt mit einer Funktion, denn «$&» in einem Titel hätte sonst eine Bedeutung.
  if (title) {
    const text = safe(oneLine(title, 200));
    page = page.replace(/<title>[^<]*<\/title>/, () => `<title>${text} · OpenAHV</title>`);
    meta.push(
      `<meta property="og:title" content="${text}">`,
      '<meta property="og:type" content="article">',
      '<meta property="og:site_name" content="OpenAHV">',
      `<meta property="og:url" content="${safe(address)}">`,
    );
  }
  if (description) {
    const text = safe(oneLine(description, 300));
    page = page.replace(/<meta name="description" content="[^"]*">/, () => `<meta name="description" content="${text}">`);
    meta.push(`<meta property="og:description" content="${text}">`);
  }
  if (image)
    meta.push(`<meta property="og:image" content="${safe(new URL(image, address))}">`, '<meta name="twitter:card" content="summary_large_image">');
  if (!index) meta.push('<meta name="robots" content="noindex">');
  return page.replace("</head>", () => `${meta.join("\n")}\n</head>`);
}

const respond = (request, status, body, headers = {}) =>
  new Response(request.method === "HEAD" ? null : body, { status, headers: { ...PAGE_HEADERS, ...headers } });

/** Die Fehlerseite der Webseite, mit dem richtigen Status. */
export async function notFound(request) {
  const page = await files.text("404.html");
  return respond(request, 404, page ?? "<!doctype html><title>Nicht gefunden</title><p>Diese Seite gibt es nicht.</p>", {
    "X-Robots-Tag": "noindex",
  });
}

/** @returns {Promise<Response>} */
export async function answerPage(request, { parts, connection }) {
  const url = new URL(request.url);
  if (!["GET", "HEAD"].includes(request.method)) return notFound(request);
  if (!(await brake(connection)))
    return respond(
      request,
      429,
      "<!doctype html><title>Zu viele Anfragen</title><p>Zu viele Anfragen. Bitte in einer Minute nochmals versuchen.</p>",
      { "Retry-After": "60" },
    );
  const { platform, stage } = setup();
  for (const page of Object.values(parts).flatMap((part) => part.pages ?? [])) {
    const match = page.pattern.exec(url.pathname);
    if (!match) continue;
    if (platform !== "on" || page.stage > stage) break;
    const html = await files.text(page.file);
    if (html === null) break;
    let preview = { status: 200, index: false };
    if (stage >= page.publicFrom) {
      try {
        await checkSwitches({ whenPaused: false, switch: null });
        preview = await page.preview(match.slice(1));
      } catch (error) {
        // Pause oder Störung: Der Rahmen kommt trotzdem, und die Seite sagt selbst, was los ist.
        if (setup().strict && error?.name !== "ApiError") throw error;
      }
      if (preview === null) break;
    }
    const headers = preview.index === false ? { "X-Robots-Tag": "noindex" } : {};
    return respond(request, preview.status ?? 200, withPreview(html, preview, `${url.origin}${url.pathname}`), headers);
  }
  return notFound(request);
}
