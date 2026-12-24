// VORLÄUFIG (131): schlichte Karten ohne Bild. Reihenfolge und Zahlen kommen schon vom Server.

import { call } from "../api.js";
import { byline, clear, el, monthsInWords, payerScale, ready, whoPays } from "../bausteine.js";

/**
 * Zeigt ausgeloste Vorschläge, alle gleich gross und im selben Massstab.
 * @param {HTMLElement} host
 * @param {{ count?: number, search?: string, lot?: number, patience?: number }} [options] patience: Millisekunden, danach bleibt der Platz leer
 * @returns {Promise<number>} wie viele neue Karten da sind. 0 heisst: keine oder kein Server. Dann bleibt stehen, was vorher dort stand
 */
export async function showCards(host, { count = 3, search = "", lot = null, patience = 3000 } = {}) {
  await ready();
  const query = new URLSearchParams({ kind: "proposal", ...(search ? { search } : {}), ...(lot ? { lot } : {}) });
  let items = [];
  try {
    ({ items } = await call("GET", `/public/documents?${query}`, null, { patience }));
  } catch (error) {
    if (error.name !== "ApiError") throw error;
  }
  const shown = items.slice(0, count);
  if (!shown.length) return 0;
  const scale = payerScale(shown.map((item) => item.card.who_pays));
  clear(host).append(
    el(
      "ul",
      { class: "kacheln" },
      shown.map((item) =>
        el(
          "li",
          { class: "p-card" },
          el("h3", {}, el("a", { href: `/vorschlag/${item.code}` }, item.title)),
          byline(item.author, { short: true }),
          el("p", {}, item.summary),
          el("p", { class: "p-hint" }, `2050: ${monthsInWords(item.card.fund_months["2050"])}`),
          whoPays(item.card.who_pays, { scale }),
        ),
      ),
    ),
  );
  return shown.length;
}
