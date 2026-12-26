// Team und Schalter. Zuerst ein Satz, ob alles läuft, und Einzelheiten nur dort, wo etwas nicht stimmt. Darunter die Schalter, der Dienst, die Ferien, die
// Mengen und ganz unten die Pause für alles.

import { ApiError, call } from "../api.js";
import { announce, el, errorText, field, fromStage, onSubmit, openDialog, patiently, showError } from "../bausteine.js";
import { formatMoment } from "../zahlen.js";
import { sentenceFor } from "./fall-meldung.js";
import { showRecompute } from "../vorschlaege/freigabe.js";

const NEARLY_FULL = 0.8; // wie die Warnung per Mail
const MANY = 3; // so viele überfällige Aufgaben stehen einzeln da, sonst alle in einem Satz
const SWITCHES = ["tickets", "chat", ...(fromStage(2) ? ["registration", "publishing"] : []), "sign_in"];

export function status({ t }, host) {
  const place = el("div", {});
  host.append(el("h2", {}, t("teil.schalter")), place);

  // Kommt später eine Aufgabe oder Menge dazu, die hier noch keinen Namen hat, steht da, wie sie heisst
  const wordOr = (read, name) => {
    try {
      return read();
    } catch {
      return name;
    }
  };
  const jobName = (name) => wordOr(() => t(`lauf.${name}`), name);
  const amountKey = (name) => (/^(?:chat|question)/.test(name) ? "ki" : name); // wie in den Mails, server/src/verwaltung/mails.js
  const amountName = (name) => wordOr(() => t(`menge.${amountKey(name)}`), name);
  const load = () => patiently(place, () => call("GET", "/admin/status"), show);
  /** Führt eine Änderung aus, sagt es und zeigt den neuen Stand. */
  const saved = async (said) => {
    announce(said);
    await load();
  };

  // ---- Läuft alles? -------------------------------------------------------------------------------------------------------------------------
  /** Sätze zu allem, was nicht stimmt. Leer heisst: Es läuft. */
  function problemsOf({ jobs, limits, waiting_results: waiting }) {
    const good = jobs
      .map((job) => job.last_ok_at)
      .filter(Boolean)
      .sort()
      .at(-1);
    const late = jobs.filter(({ state }) => state === "overdue");
    const isMany = late.length > MANY;
    const bad = jobs.filter(({ state }) => state === "failed" || (state === "overdue" && !isMany));
    // Fehlt alles auf einmal, ist nicht jede Aufgabe kaputt, sondern der Zeitplan
    const isSilent = jobs.length > 0 && jobs.every(({ state }) => state === "overdue");
    const sentences = isSilent
      ? [good ? t("lage.still", { wann: formatMoment(good) }) : t("lage.nie")]
      : bad.map((job) => {
          const name = jobName(job.name);
          if (job.state === "failed") return t("lage.gescheitert", { name, wann: formatMoment(job.last_error_at), grund: job.last_error });
          return job.last_ok_at ? t("lage.ueberfaellig", { name, wann: formatMoment(job.last_ok_at) }) : t("lage.nie_gelaufen", { name });
        });
    if (isMany && !isSilent) sentences.push(t("lage.viele", { zahl: late.length }));
    for (const { name, used, of } of limits) {
      if (used < NEARLY_FULL * of) continue;
      const after = wordOr(() => t(`menge.${amountKey(name)}_folge`), "");
      sentences.push(t("lage.menge", { name: amountName(name), verbraucht: used, von: of, folge: after }).trim());
    }
    if (waiting) sentences.push(t("lage.rechnen", { zahl: waiting }));
    return sentences;
  }
  function statusNodes(state) {
    const { jobs, limits, switches } = state;
    const problems = problemsOf(state);
    const backup = jobs.find(({ name }) => name === "sicherung")?.last_ok_at;
    const off = Object.keys(switches).filter((name) => !switches[name] && name !== "platform");
    const table = (heads, rows) =>
      el(
        "table",
        { class: "v-table" },
        el(
          "thead",
          {},
          el(
            "tr",
            {},
            heads.map((head) => el("th", { scope: "col" }, head)),
          ),
        ),
        el(
          "tbody",
          {},
          rows.map((cells) =>
            el(
              "tr",
              {},
              cells.map((cell) => el("td", {}, cell)),
            ),
          ),
        ),
      );
    return el(
      "section",
      { class: `v-status ${problems.length ? "v-trouble" : "v-fine"}` },
      el("h3", {}, t("lage.titel")),
      problems.length
        ? [
            el("p", {}, t("lage.nicht_gut")),
            el(
              "ul",
              {},
              problems.map((sentence) => el("li", {}, sentence)),
            ),
          ]
        : el("p", {}, t("lage.gut"), " ", backup ? t("lage.gut_sicherung", { wann: formatMoment(backup) }) : null),
      off.length ? el("p", {}, t("lage.aus", { namen: off.map((name) => t(`schalter.${name}`)).join(", ") })) : null,
      el(
        "details",
        {},
        el("summary", {}, t("lage.einzelheiten")),
        table(
          [t("lage.lauf"), t("lage.zuletzt"), t("lage.zustand")],
          jobs.map((job) => [jobName(job.name), job.last_ok_at ? formatMoment(job.last_ok_at) : "", t(`lage.${job.state}`)]),
        ),
        table(
          [t("lage.menge_titel"), t("lage.verbraucht")],
          limits.map(({ name, used, of }) => [amountName(name), t("lage.von", { verbraucht: used, von: of })]),
        ),
      ),
    );
  }

  // ---- Schalter -----------------------------------------------------------------------------------------------------------------------------
  function turn(name, on) {
    const label = t(`schalter.${name}`);
    const isPause = name === "platform";
    const isDanger = !on && (isPause || name === "sign_in");
    const word = on ? (isPause ? "pause.ende" : "schalter.einschalten") : isPause ? "pause.knopf" : "schalter.ausschalten";
    const question = isPause ? t(on ? "pause.frage_ende" : "pause.frage") : t(on ? "schalter.frage_an" : "schalter.frage_aus", { name: label });
    const reason = el("input", { maxlength: 300, autocomplete: "off" });
    const form = el(
      "form",
      {},
      on ? null : el("p", {}, t(isPause ? "pause.satz" : `schalter.${name}_satz`)),
      field(t("schalter.grund"), reason, { hint: t("schalter.grund_satz"), name: "reason" }),
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: isDanger ? "p-danger" : "knopf" }, t(word))),
    );
    const dialog = openDialog(question, form, { keep: true });
    onSubmit(form, async () => {
      if (!reason.value.trim()) {
        const place_ = form.querySelector("[data-field=reason] .p-error");
        place_.textContent = t("person.grund_fehlt");
        place_.hidden = false;
        reason.focus();
        return;
      }
      try {
        await call("PUT", `/admin/switches/${name}`, { on, reason: reason.value.trim() });
      } catch (error) {
        return showError(form, error, sentenceFor(t, error));
      }
      dialog.close();
      if (name === "sign_in") place.replaceChildren(el("p", { class: "hinweis wichtig", role: "alert" }, t("schalter.zu")));
      else await saved(t("schalter.gemacht"));
    });
    reason.focus();
  }
  const switchRow = (name, on) =>
    el(
      "li",
      {},
      el("span", {}, el("strong", {}, t(`schalter.${name}`)), el("small", {}, t(`schalter.${name}_satz`))),
      el("span", { class: `p-badge p-badge-${on ? "good" : "urgent"}` }, t(on ? "schalter.an" : "schalter.aus")),
      el(
        "button",
        {
          type: "button",
          class: "knopf-leise p-small",
          "aria-label": `${t(`schalter.${name}`)}: ${t(on ? "schalter.ausschalten" : "schalter.einschalten")}`,
          onclick: () => turn(name, !on),
        },
        t(on ? "schalter.ausschalten" : "schalter.einschalten"),
      ),
    );

  // ---- Einstellungen ------------------------------------------------------------------------------------------------------------------------
  /** Ein Formular aus mehreren Einstellungen. Gespeichert wird nur, was sich geändert hat, damit im Protokoll nichts Leeres steht. */
  function settingsForm(settings, inputs, { extra = null, check = () => null } = {}) {
    const reason = el("input", { maxlength: 300, autocomplete: "off" });
    const why = field(t("schalter.grund"), reason, { hint: t("schalter.grund_satz"), name: "reason" });
    // Ein halb getipptes Datum gibt der Browser als leer weiter, und leer hiesse: keine Ferien
    const isHalf = ({ input }) => input.validity?.badInput === true;
    const changed = () => Object.entries(inputs).filter(([name, one]) => one.input.value !== settings[name] || isHalf(one));
    const askWhy = () => {
      why.hidden = !changed().length;
    };
    const form = el(
      "form",
      { novalidate: "", oninput: askWhy, onchange: askWhy },
      Object.entries(inputs).map(([name, { input, label, hint = null }]) => field(label, input, { hint, name })),
      why,
      el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf-leise" }, t("einstellung.speichern")), extra),
    );
    onSubmit(form, async () => {
      const wrong = check(inputs);
      if (wrong) return showError(form, new ApiError("invalid", { field: wrong.name }), wrong.text);
      askWhy();
      const [half] = changed().filter(([, one]) => isHalf(one));
      if (half) return showError(form, new ApiError("invalid", { field: half[0] }), t("einstellung.geht_nicht"));
      if (changed().length && !reason.value.trim()) return showError(form, new ApiError("invalid", { field: "reason" }), t("person.grund_fehlt"));
      for (const [name, { input }] of changed()) {
        try {
          await call("PUT", `/admin/settings/${name}`, { value: input.value, reason: reason.value.trim() });
        } catch (error) {
          if (error.code !== "invalid") throw error;
          return showError(form, new ApiError("invalid", { field: name }), t("einstellung.geht_nicht"));
        }
        settings[name] = input.value;
      }
      await saved(t("einstellung.gespeichert"));
    });
    askWhy();
    return form;
  }
  const choose = (value, options) => {
    const node = el(
      "select",
      {},
      options.map(([key, label]) => el("option", { value: key }, label)),
    );
    node.value = value;
    return node;
  };

  function teamNodes({ settings, team }) {
    const active = team.filter((one) => one.status === "active");
    const people = [["", t("team.niemand")], ...active.map(({ id, name, you }) => [id, you ? t("team.sie", { name }) : name])];
    const known = (id) => (people.some(([key]) => key === id) ? id : "");
    return el(
      "section",
      { class: "p-card" },
      el("h3", {}, t("team.titel")),
      settingsForm(settings, {
        on_duty: { input: choose(known(settings.on_duty), people), label: t("team.dienst"), hint: t("team.dienst_satz") },
        deputy: { input: choose(known(settings.deputy), people), label: t("team.vertretung"), hint: t("team.vertretung_satz") },
      }),
      el(
        "ul",
        { class: "p-rows" },
        team
          .filter(({ you }) => !you)
          .map(({ id, name, status: state }) =>
            el(
              "li",
              {},
              el("span", {}, name),
              state === "blocked" ? el("span", { class: "p-badge p-badge-urgent" }, t("finden.gesperrt")) : null,
              el("a", { href: `#finden/${encodeURIComponent(id)}`, "aria-label": t("team.zugang_zu", { name }) }, t("team.zugang")),
            ),
          ),
      ),
      el("p", { class: "p-hint" }, el("strong", {}, t("team.neu")), ". ", t("team.neu_satz")),
    );
  }
  /** Ohne Anfang rückten auch Fristen nach hinten, die vor den Ferien ablaufen. */
  function checkDays({ away_from: { input: from }, away_until: { input: until } }) {
    if (from.validity?.badInput || until.validity?.badInput) return null; // sagt settingsForm
    if (!from.value !== !until.value) return { name: from.value ? "away_until" : "away_from", text: t("ferien.beide") };
    return until.value < from.value ? { name: "away_until", text: t("ferien.verkehrt") } : null;
  }
  function holidayNodes({ settings }) {
    const day = (name) => {
      const input = el("input", { type: "date" });
      input.value = settings[name];
      return { input, label: t(`ferien.${name}`), hint: name === "away_until" ? t("ferien.satz") : null };
    };
    const days = { away_from: day("away_from"), away_until: day("away_until") };
    const end = async () => {
      try {
        for (const name of Object.keys(days)) await call("PUT", `/admin/settings/${name}`, { value: "", reason: t("ferien.geloescht") });
        await saved(t("einstellung.gespeichert"));
      } catch (error) {
        announce(sentenceFor(t, error));
      }
    };
    return el(
      "section",
      { class: "p-card" },
      el("h3", {}, t("ferien.titel")),
      settingsForm(settings, days, {
        check: checkDays,
        extra: settings.away_until ? el("button", { type: "button", class: "p-link", onclick: end }, t("ferien.beenden")) : null,
      }),
    );
  }
  function amountNodes({ settings, providers }) {
    const number = (name, max) => {
      const input = el("input", { type: "number", min: 0, max, inputmode: "numeric" });
      input.value = settings[name];
      return { input, label: t(`einstellung.${name}`), hint: t(`einstellung.${name}_satz`) };
    };
    const provider = choose(
      settings.chat_provider,
      providers.map(({ id, name, model, country }) => [id, [name, model, country].filter(Boolean).join(", ")]),
    );
    return el(
      "section",
      { class: "p-card" },
      el("h3", {}, t("einstellung.titel")),
      settingsForm(settings, {
        ...(providers.length
          ? { chat_provider: { input: provider, label: t("einstellung.chat_provider"), hint: t("einstellung.chat_provider_satz") } }
          : {}),
        chat_per_day: number("chat_per_day", 120),
        ...(fromStage(3) ? { new_publishers_per_week: number("new_publishers_per_week", 1000) } : {}),
      }),
      providers.length ? null : el("p", { class: "hinweis" }, t("einstellung.chat_provider_keiner")),
    );
  }

  // ---- Nach einem neuen Modell ----------------------------------------------------------------------------------------------------------------
  // Der Abschnitt entsteht nur einmal. Sonst bräche das Rechnen ab, sobald jemand daneben einen Schalter umlegt
  let leave = () => {};
  let isGone = false;
  function recomputeNode() {
    const space = el("div", {});
    showRecompute(space).then(
      ({ stop }) => {
        if (isGone) stop();
        else leave = stop;
      },
      (error) => space.append(el("p", { class: "p-hint" }, errorText(error))),
    );
    return el("section", { class: "p-card" }, el("h3", {}, t("rechnen.titel")), el("p", { class: "p-hint" }, t("rechnen.satz")), space);
  }
  const recompute = fromStage(2) ? recomputeNode() : null;

  // ---- Alles --------------------------------------------------------------------------------------------------------------------------------
  function show(state) {
    const { switches } = state;
    const pause = switches.platform
      ? el(
          "section",
          { class: "v-pause" },
          el("h3", {}, t("pause.titel")),
          el("p", {}, t("pause.satz")),
          el("button", { type: "button", class: "p-danger", onclick: () => turn("platform", false) }, t("pause.knopf")),
        )
      : el(
          "section",
          { class: "hinweis wichtig" },
          el("h3", {}, t("pause.ist")),
          el("p", {}, t("pause.ist_satz")),
          el("button", { type: "button", class: "knopf", onclick: () => turn("platform", true) }, t("pause.ende")),
        );
    return [
      switches.platform ? null : pause,
      statusNodes(state),
      recompute,
      el(
        "section",
        { class: "p-card" },
        el("h3", {}, t("schalter.titel")),
        el(
          "ul",
          { class: "p-rows v-switches" },
          SWITCHES.map((name) => switchRow(name, switches[name])),
        ),
      ),
      el("div", { class: "v-two" }, teamNodes(state), el("div", {}, holidayNodes(state), amountNodes(state))),
      switches.platform ? pause : null,
    ].filter(Boolean);
  }
  load();
  return () => {
    isGone = true;
    leave();
  };
}
