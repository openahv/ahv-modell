// Was sich an einem eigenen Vorschlag änderte, ohne dass die Person etwas tat: Das Modell ist neu und ergibt andere Zahlen, oder das Team hat entschieden.
//
// Die Hinweise kommen mit der Sitzung, Form { kind, code }. Der code beginnt mit dem Code des Vorschlags, dahinter steht, worum es geht: «K7M2QX 2.1.0» die
// Fassung des Modells, «K7M2QX 3» die Fassung des Vorschlags. So kommt auch der nächste Hinweis an, wenn dieser weggeklickt ist. Was weggeklickt ist, merkt
// sich der Server, darum bleibt es auch auf dem zweiten Gerät weg. Die Zahlen stehen bei der Fassung: card von damals, card_now von heute.

import { formatSigned } from "../../format.js";
import { call } from "../api.js";
import { announce, clear, el, errorText, monthsInWords, ready } from "../bausteine.js";
import { can, session } from "../sitzung.js";
import { formatMonths, monthsPhrase } from "../zahlen.js";

const YEARS = ["2050", "2070"];
const isEnough = (value) => monthsPhrase(value).key === "monate.reicht";

/**
 * Was sich an den Zahlen einer Fassung änderte, in Sätzen. Was gerundet gleich bleibt, fehlt.
 * @param {object} before Form Card, mit dem Modell von damals @param {object} now mit dem heutigen
 */
export function changesIn(t, before, now) {
  const lines = [];
  for (const jahr of YEARS) {
    const [old, next] = [before.fund_months[jahr], now.fund_months[jahr]];
    if (old === null || next === null || monthsInWords(old) === monthsInWords(next)) continue;
    lines.push(
      isEnough(old) && isEnough(next)
        ? t("neues.monate", { jahr, neu: formatMonths(next), alt: formatMonths(old) })
        : t("neues.monate_anders", { jahr, neu: monthsInWords(next), alt: monthsInWords(old) }),
    );
  }
  const [old, next] = [before.pension_2050, now.pension_2050].map((value) => (value === null ? null : formatSigned(value, 0)));
  if (old !== null && next !== null && old !== next) lines.push(t("neues.rente", { neu: next, alt: old }));
  return lines;
}

const byNumber = (editions) => [...editions].sort((a, b) => b.number - a.number);

function wordsOf(t, { kind, code }, editions) {
  const newest = byNumber(editions);
  if (kind === "new_model") {
    const edition = newest.find(({ state, card_now: now }) => now && state === "public") ?? newest.find(({ card_now: now }) => now);
    const lines = edition ? changesIn(t, edition.card, edition.card_now) : [];
    return [t("neues.modell"), ...(lines.length ? lines : [t("neues.kaum")])].join(" ");
  }
  const number = Number(code.split(" ")[1]);
  const edition = newest.find((one) => one.number === number) ?? newest[0];
  if (!edition || !["public", "rejected", "hidden"].includes(edition.state)) return t("neues.entschieden");
  const said = t(`neues_fassung.${edition.state}`, { nummer: edition.number });
  return edition.reason && edition.state !== "public" ? `${said} ${t("neues.grund", { grund: edition.reason })}` : said;
}

const KINDS = new Set(["new_model", "edition_decided"]);
/** Die Hinweise zu einem Vorschlag, die die Person noch nicht weggeklickt hat. */
async function noticesFor(code) {
  const member = await session().catch(() => null);
  return (member?.notices ?? []).filter((one) => KINDS.has(one.kind) && one.code?.split(" ")[0] === code);
}

/**
 * Die Hinweise zu einem Vorschlag. Gibt es keinen, bleibt der Platz leer und niemand fragt den Server.
 * @param {{ t: Function, code: string, editions: () => object[] | Promise<object[]>, onDone?: () => void }} setup onDone: Der letzte Hinweis ist weg, und der
 *   Fokus braucht einen neuen Platz
 */
export function showNews({ t, code, editions, onDone = () => {} }) {
  const host = el("div", { class: "a-news", hidden: true });
  const draw = async () => {
    const notices = await noticesFor(code);
    if (!notices.length) {
      host.hidden = true;
      clear(host);
      return;
    }
    const [known] = await Promise.all([editions(), ready()]);
    clear(host).append(...notices.map((notice) => row(notice, known)));
    host.hidden = false;
  };
  function row(notice, known) {
    const seen = async ({ currentTarget: button }) => {
      button.disabled = true;
      try {
        await call("PUT", "/account/notices", { seen: [{ kind: notice.kind, code: notice.code }] });
        await session({ renew: true });
        await draw();
        if (host.hidden) onDone();
      } catch (error) {
        button.disabled = false;
        announce(errorText(error));
      }
    };
    return el(
      "p",
      {},
      wordsOf(t, notice, known),
      " ",
      notice.kind === "new_model" ? el("a", { href: "/aenderungen.html" }, t("neues.was")) : null,
      " ",
      can("save") ? el("button", { type: "button", class: "p-link", onclick: seen }, t("neues.verstanden")) : null, // gesperrt nimmt der Server es nicht an
    );
  }
  draw().catch(() => {}); // ohne Leitung steht der Hinweis beim nächsten Mal da
  return host;
}
