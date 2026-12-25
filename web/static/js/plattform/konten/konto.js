// «Konto und Sicherheit»: Bestätigung und Profil, Zugang, angemeldete Geräte, eigene Daten. Ein gesperrtes Konto sieht nur noch die eigenen Daten und den
// Weg zum Einspruch, denn herunterladen, löschen und sich wehren geht immer.

import { call, callAll } from "../api.js";
import { mayLeave } from "../arbeitsplatz/abmelden.js";
import { announce, askYesNo, el, errorText, field, fromStage, onSubmit, openDialog, patiently, showError, startPage } from "../bausteine.js";
import { can, forgetSignIn } from "../sitzung.js";
import { formatDay, formatMoment } from "../zahlen.js";
import { canPasskey } from "./passkey.js";
import { objection, personCards } from "./person.js";
import { codeField, formOf, mailInput, quietButton, saveFile, signOut, toCard, turnTo } from "./teile.js";
import { appForm, askIfKept, passkeyForm, passwordForm, recoveryCodes } from "./zugang.js";

function show({ t, member, place }) {
  const isBlocked = !can("save");
  const card = (id, title, ...content) =>
    el("section", { class: "p-card", id, "aria-labelledby": `${id}-titel` }, el("h2", { id: `${id}-titel` }, title), content);
  /** Eine Zeile mit Knopf. Mehrere gleiche Knöpfe brauchen einen Namen, der sagt, worum es geht. */
  const row = (title, hint, ...buttons) =>
    el("li", {}, el("span", {}, title, hint ? el("small", {}, hint) : null), el("div", { class: "p-acts" }, buttons));
  const small = (label, run, what = null) =>
    el("button", { type: "button", class: "knopf-leise p-small", "aria-label": what ? `${label}: ${what}` : null, onclick: run }, label);
  /**
   * Führt etwas aus, sagt danach, wie es ging, und lädt mit `reload` die Liste neu. Gibt es den Eintrag nicht mehr, war das vielleicht der erste Klick, und
   * nur die Antwort kam nie an.
   */
  const doing =
    (run, said, reload = null) =>
    async () => {
      try {
        if ((await run()) === false) return;
        announce(said);
      } catch (error) {
        announce(errorText(error));
        if (error.code !== "not_found") return;
      }
      reload?.();
    };

  // ---- Zugang -------------------------------------------------------------------------------------------------------------------------------------
  const access = el("div", {});
  const loadAccess = () => {
    toCard(access);
    return patiently(access, () => call("GET", "/account/factors"), showAccess);
  };
  /** Zeigt statt der Liste einen Schritt. Danach steht wieder die Liste da. */
  const step = (title, ...content) => turnTo(access, title, ...content, quietButton(t("fenster.abbrechen"), loadAccess));
  const done = (said) => () => {
    announce(said);
    loadAccess();
  };

  function showAccess({ email, passkeys, app, password, recovery_codes_left: left, recovery_codes_open: open }) {
    const canRemove = passkeys.length + (app ? 1 : 0) > 1;
    const remove = (id, what) => {
      const sure = () =>
        askYesNo(t("zugang.entfernen_frage", { was: what }), t("zugang.entfernen_text"), { yes: t("zugang.entfernen"), danger: true });
      const run = async () => (await sure()) && (await call("DELETE", `/account/factors/${encodeURIComponent(id)}`));
      return doing(run, t("zugang.entfernt"), loadAccess);
    };
    const newApp = () => step(t("app.titel"), el("p", {}, t("app.text")), appForm(t, done(t("zugang.eingerichtet"))));
    const withPassword = () => step(t("passwort.titel"), el("p", {}, t("passwort.text")), passwordForm(t, { email }, newApp));
    const newPassword = () => step(t("passwort.neues"), passwordForm(t, { email, label: t("profil.speichern") }, done(t("passwort.gespeichert"))));
    const newCodes = async () => {
      // Mit dem Klick sind die alten weg. Das soll niemand erst danach erfahren
      if (left > 0 && !(await askYesNo(t("codes.neu_frage"), t("codes.neu_text"), { yes: t("codes.neu_ja") }))) return;
      const codes = recoveryCodes(t, { label: t("codes.fertig"), cancel: loadAccess }, loadAccess);
      turnTo(access, t("codes.titel"), el("p", {}, t("codes.text")), codes);
    };
    const newDevice = () => step(t("zugang.weiteres"), el("p", {}, t("zugang.weiteres_text")), passkeyForm(t, done(t("zugang.eingerichtet"))));
    return [
      open ? el("div", { class: "hinweis wichtig" }, askIfKept(t, open, { done: loadAccess, renew: newCodes })) : null,
      left === 0 ? el("p", { class: "hinweis wichtig" }, t("codes.keine")) : null,
      el(
        "ul",
        { class: "p-rows" },
        passkeys.map((entry) =>
          row(
            entry.name,
            t("zugang.seit", { datum: formatDay(entry.added_on) }),
            canRemove ? small(t("zugang.entfernen"), remove(entry.id, entry.name), entry.name) : null,
          ),
        ),
        canPasskey() ? row(t("zugang.weiteres"), t("zugang.weiteres_warum"), small(t("zugang.dazunehmen"), newDevice)) : null,
        app
          ? row(
              t("zugang.passwort_app"),
              t("zugang.ist_eingerichtet"),
              small(t("passwort.aendern"), newPassword),
              small(t("app.neue"), newApp),
              canRemove ? small(t("zugang.entfernen"), remove("app", t("zugang.passwort_app")), t("zugang.passwort_app")) : null,
            )
          : row(t("zugang.passwort_app"), t(password ? "zugang.halb" : "zugang.nicht_noetig"), small(t("zugang.einrichten"), withPassword)),
        row(t("codes.titel_kurz"), t("codes.uebrig", { zahl: left }), small(t("codes.neu"), newCodes)),
        row(
          t("mail.titel"),
          email || t("mail.fehlt"),
          small(t(email ? "mail.aendern" : "mail.eintragen"), () => changeMail(email)),
        ),
      ),
    ].filter(Boolean);
  }

  function changeMail(before) {
    const mail = mailInput();
    step(
      t("mail.neue"),
      el("p", {}, before ? t("mail.neue_text", { mail: before }) : t("mail.erste_text")),
      formOf(field(t("mail.neue"), mail, { name: "email" }), t("mail.senden"), async (form) => {
        const email = mail.value.trim();
        if (email.toLowerCase() === before.toLowerCase()) {
          showError(form, { field: "email" }, t("mail.gleiche"));
          return;
        }
        await call("PATCH", "/account", { email });
        const code = codeField(t("code.feld"), { name: "email_code" });
        step(
          t("mail.neue"),
          el("p", { class: "hinweis", role: "status" }, t("mail.neue_unterwegs", { mail: email })),
          formOf(code.node, t("schritt.weiter"), async () => {
            await call("PATCH", "/account", { email, email_code: code.read() });
            done(t("mail.geaendert"))();
          }),
        );
        code.input.focus();
      }),
    );
  }

  // ---- Geräte und Ereignisse ------------------------------------------------------------------------------------------------------------------------
  const devices = el("div", {});
  const loadDevices = () => {
    toCard(devices);
    return patiently(
      devices,
      () => callAll("/account/sessions"),
      (items) =>
        el(
          "ul",
          { class: "p-rows" },
          items.map(({ id, device, since, current }) => {
            const end = doing(() => call("DELETE", `/account/sessions/${encodeURIComponent(id)}`), t("geraete.abgemeldet"), loadDevices);
            const name = device || t("geraete.unbekannt");
            return row(
              name,
              current ? t("geraete.dieses") : t("geraete.seit", { zeit: formatMoment(since) }),
              current ? null : small(t("geraete.abmelden"), end, name),
            );
          }),
        ),
    );
  };
  const everywhere = async () => {
    if (!(await askYesNo(t("geraete.ueberall"), t("geraete.ueberall_text"), { yes: t("geraete.ueberall") }))) return;
    if (!(await mayLeave())) return;
    try {
      await signOut("/session?everywhere=1");
    } catch (error) {
      announce(errorText(error));
      return;
    }
    forgetSignIn({ signedOut: true });
    location.assign("/");
  };
  const events = el("div", {});
  const eventList = el(
    "details",
    {
      ontoggle: ({ target }) =>
        target.open &&
        patiently(
          events,
          () => call("GET", "/account/events"),
          ({ items }) =>
            items.length
              ? [
                  el(
                    "ul",
                    { class: "p-rows" },
                    items.map(({ kind, at, device }) => row(t(`ereignis.${kind}`), [formatMoment(at), device].filter(Boolean).join(", "))),
                  ),
                  el("p", { class: "p-hint" }, t("ereignis.fremd")),
                ]
              : null,
        ),
    },
    el("summary", {}, t("ereignis.titel")),
    events,
  );

  // ---- Eigene Daten ---------------------------------------------------------------------------------------------------------------------------------
  const download = doing(async () => {
    const data = await call("GET", "/account/export", null, { patience: 60_000 });
    saveFile(`openahv-meine-daten-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2), "application/json");
  }, t("daten.geladen"));

  async function showConsents() {
    const host = el("div", {});
    const dialog = openDialog(t("daten.einwilligungen"), host);
    const eraseInstead = () => {
      dialog.close();
      erase();
    };
    const load = async () => {
      const [consents, documents] = await Promise.all([callAll("/consents"), fromStage(3) ? callAll("/documents").catch(() => []) : []]);
      return consents.map((entry) => ({ ...entry, title: documents.find((document) => document.id === entry.document)?.title }));
    };
    const draw = () =>
      patiently(host, load, (consents) =>
        consents.map(({ purpose, document, title, given_at }) =>
          el(
            "section",
            {},
            el("h3", {}, purpose === "account" ? t("daten.speichern") : t("daten.veroeffentlichen", { titel: title || t("daten.ein_vorschlag") })),
            el("p", { class: "p-hint" }, t("daten.seit", { datum: formatDay(given_at) })),
            el("p", {}, `«${t(`einwilligung.${purpose}`)} ${t(`einwilligung.${purpose}_mehr`)}»`),
            purpose === "account"
              ? [el("p", { class: "p-hint" }, t("daten.speichern_zurueck")), quietButton(t("daten.konto_loeschen"), eraseInstead)]
              : quietButton(
                  t("daten.zurueckziehen"),
                  doing(async () => {
                    if (!(await askYesNo(t("daten.zurueckziehen"), t("daten.zurueckziehen_text"), { yes: t("daten.zurueckziehen"), danger: true })))
                      return false;
                    await call("DELETE", `/consents/publish?document=${encodeURIComponent(document)}`);
                    draw();
                    return true;
                  }, t("daten.zurueckgezogen")),
                ),
          ),
        ),
      );
    draw();
  }

  function erase() {
    const word = el("input", { autocomplete: "off", autocapitalize: "off", required: true });
    const form = el(
      "form",
      {},
      field(t("loeschen.tippen", { wort: t("loeschen.wort") }), word, { name: "wort" }),
      el(
        "div",
        { class: "p-buttons" },
        el("button", { type: "submit", class: "p-danger" }, t("loeschen.endgueltig")),
        quietButton(t("loeschen.behalten"), () => dialog.close()),
      ),
    );
    const dialog = openDialog(t("loeschen.titel"), [
      el("p", {}, t("loeschen.was")),
      el("p", { class: "p-hint" }, t("loeschen.ausnahme")),
      el("p", {}, quietButton(t("loeschen.vorher"), download)),
      form,
    ]);
    onSubmit(form, async () => {
      if (word.value.trim().toLowerCase() === t("loeschen.wort")) await eraseNow(dialog);
      else showError(form, { field: "wort" }, t("loeschen.falsches_wort", { wort: t("loeschen.wort") }));
    });
    word.focus();
  }
  let isUnclear = false;
  async function eraseNow(dialog) {
    dialog.close(); // Vielleicht fragt gleich das nächste Fenster nach dem Faktor
    try {
      await call("DELETE", "/account");
    } catch (error) {
      // Schwieg der Server einmal, ging vielleicht nur seine Antwort verloren. Ist die Person danach nicht mehr angemeldet, ist das Konto weg
      isUnclear ||= error.code === "offline";
      const now = isUnclear ? await call("GET", "/session").catch(() => null) : null;
      if (now?.signed_in !== false) {
        announce(isUnclear && !now ? t("loeschen.unklar") : errorText(error));
        return;
      }
    }
    forgetSignIn({ signedOut: true });
    turnTo(place, t("loeschen.fertig"), el("p", {}, t("loeschen.fertig_text")), el("p", {}, el("a", { href: "/" }, t("loeschen.start"))));
  }

  // ---- Seite ----------------------------------------------------------------------------------------------------------------------------------------
  const data = card(
    "daten",
    t("daten.titel"),
    el(
      "ul",
      { class: "p-rows" },
      row(t("daten.herunterladen"), t("daten.herunterladen_text"), small(t("daten.laden"), download)),
      row(t("daten.einwilligungen"), t("daten.einwilligungen_text"), small(t("daten.ansehen"), showConsents)),
      row(t("loeschen.titel"), t("loeschen.kurz"), small(t("loeschen.knopf"), erase)),
    ),
  );
  if (isBlocked) {
    const why = el(
      "div",
      { class: "hinweis wichtig" },
      el("p", {}, t("fehler.blocked")),
      el("p", {}, t("sperre.grund")),
      objection(t, t("sperre.einspruch"), "konto"),
    );
    place.append(why, data, el("div", { class: "p-card" }, eventList));
    return;
  }
  loadAccess();
  loadDevices();
  place.append(
    el(
      "div",
      { class: "p-two" },
      el("div", {}, personCards(t, member), data),
      el(
        "div",
        {},
        card("zugang", t("zugang.karte"), access),
        card("geraete", t("geraete.titel"), devices, el("div", { class: "p-buttons" }, quietButton(t("geraete.ueberall"), everywhere)), eventList),
      ),
    ),
  );
  // Wer mit «#person» kommt, zum Beispiel aus einer Mail, landet dort. Beim Laden gab es diese Karte noch nicht
  if (location.hash) stayAt(document.getElementById(location.hash.slice(1)));
}

/** Springt zu einer Karte und bleibt dort, während die Karten darüber noch laden und wachsen. Sobald die Person selbst etwas tut, hört das auf. */
function stayAt(card) {
  if (!card) return;
  const jump = () => card.scrollIntoView();
  jump();
  const growing = new ResizeObserver(jump);
  growing.observe(card.closest(".p-two"));
  for (const what of ["pointerdown", "wheel", "touchmove", "keydown", "focusin", "click"])
    document.addEventListener(what, () => growing.disconnect(), { once: true, passive: true });
}

const page = await startPage("konten", { needs: "member" });
if (page) show(page);
