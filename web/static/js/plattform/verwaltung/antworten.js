// Die drei Formulare zu einem Fall: antworten, an die Entwicklung geben, zu einem anderen Fall legen.
//
// Jedes gibt { node, begin } zurück. begin() setzt den Fokus, sobald es auf der Seite steht. refresh() gibt es, wo der Knopf die Zahl der angehakten
// Meldungen nennt. Was jemand schreibt, bleibt bis zum Senden gemerkt, auch wenn er zwischendurch einen anderen Fall öffnet.

import { ApiError } from "../api.js";
import { clear, el, field, onSubmit, showError } from "../bausteine.js";
import { loadData } from "../daten.js";
import { searchSite } from "../fragen/suchlogik.js";
import { hasAhvNumber } from "../hilfe/angaben.js";
import { settingInWords } from "../hilfe/anhang.js";
import { placeOfSpot } from "../hilfe/stellen.js";
import { sentenceFor } from "./fall-meldung.js";
import { hasContact, quoted } from "./oeffentlich.js";
import { ANSWERED_ON_SITE, hasGap, resultsFor, selectGap, TEMPLATES, templatesFor, templateWhenFixed } from "./vorlagen.js";

const LONGEST = { message: 4000, outcome: 600, title: 200, issue: 1500 };
const PAUSE = 300; // Millisekunden ohne Taste, bis die Suche antwortet
const drafts = new Map(); // Kennung des Falls und Formular -> Text. Nur in diesem Fenster, nie gespeichert

const wants = (reports) => reports.some((report) => report.wants_reply);
/** Alle Texte der Menschen in diesem Fall. Davon darf nichts wörtlich öffentlich werden. */
const wordsOf = (reports) =>
  reports.flatMap(({ body, context, messages }) => [
    body ?? "",
    context.chat?.question ?? "",
    ...messages.filter(({ author }) => author === "sender").map((message) => message.body),
  ]);

const refuse = (name, sentence) => Object.assign(new ApiError("invalid", { field: name }), { sentence });

/** Ein Formular mit einem Hauptknopf und «Zurück». Fehler stehen beim Feld, zu dem sie gehören. */
function formOf(t, { content, submit, cancel, run }) {
  const form = el(
    "form",
    { class: "v-form", novalidate: "" },
    content,
    el("div", { class: "p-buttons" }, submit, el("button", { type: "button", class: "knopf-leise", onclick: cancel }, t("fall.abbrechen"))),
  );
  onSubmit(form, async () => {
    try {
      await run();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      showError(form, error, error.sentence ?? sentenceFor(t, error));
    }
  });
  return form;
}

/** Der Satz an die Person mit dem, was dabei hilft: Er bleibt gemerkt, und eine AHV-Nummer oder eine offene Klammer hält ihn auf. */
function messageField(t, { key, label, preset = "", hint = null }) {
  const input = el("textarea", { maxlength: LONGEST.message, class: "v-message" });
  input.value = preset || drafts.get(key) || "";
  input.addEventListener("input", () => drafts.set(key, input.value));
  return {
    input,
    node: field(label, input, { hint, name: "message" }),
    set(text) {
      input.value = text;
      drafts.set(key, text);
    },
    /** @returns {string} der Text, oder er wirft mit dem Satz, der sagt, was fehlt */
    read({ required }) {
      const text = input.value.trim();
      if (!text && required) throw refuse("message", t("antwort.leer"));
      if (hasGap(text)) {
        selectGap(input);
        throw refuse("message", t("antwort.klammern"));
      }
      if (hasAhvNumber(text)) throw refuse("message", t("antwort.ahv"));
      return text;
    },
    sent: () => drafts.delete(key),
  };
}

/** Was öffentlich werden soll, darf nichts aus der Meldung und keine Angaben zu einem Menschen enthalten. */
function publicProblem(t, text, reports) {
  if (hasContact(text)) return t("github.angaben");
  const words = quoted(text, wordsOf(reports));
  return words ? t("github.zitat", { worte: words }) : null;
}

/** Der Haken für «Was wurde daraus?» und der Satz dazu, den alle lesen. */
function outcomeField(t, { found, chosen, label }) {
  const check = el("input", { type: "checkbox" });
  const input = el("textarea", { maxlength: LONGEST.outcome, class: "v-outcome" });
  input.value = found.details.outcome;
  const box = field(t("antwort.satz"), input, { name: "outcome" });
  const show = () => {
    box.hidden = !check.checked;
  };
  check.checked = found.details.outcome_public;
  check.addEventListener("change", () => {
    show();
    if (check.checked) input.focus();
  });
  show();
  return {
    input,
    node: el(
      "div",
      { class: "v-public" },
      el("label", { class: "p-check" }, check, el("span", {}, label, el("small", {}, t("antwort.oeffentlich_satz")))),
      box,
    ),
    read() {
      if (!check.checked) return found.details.outcome_public ? { outcome_public: false } : {};
      const outcome = input.value.trim();
      if (!outcome) throw refuse("outcome", t("antwort.satz_leer"));
      const problem = publicProblem(t, outcome, chosen());
      if (problem) throw refuse("outcome", problem);
      return { outcome, outcome_public: true };
    },
  };
}

// ---- Antworten ------------------------------------------------------------------------------------------------------------------------------

export function answerForm(page, { found, chosen, decide, preset, cancel }) {
  const { t, h } = page;
  const { kind, may_publish: mayPublish, reports, reason } = found.details;
  const isWanted = wants(reports);
  const message = messageField(t, {
    key: `${found.ref} answer`,
    label: t("antwort.text"),
    preset: preset.text,
    hint: isWanted ? t("antwort.absender") : t("antwort.niemand"),
  });

  // Danach: ein Ergebnis, «ask» oder «open», wie in vorlagen.js
  const after = el(
    "select",
    {},
    [
      ...resultsFor(kind).map((name) => [name, t("antwort.zu", { ergebnis: h(`ergebnis.${name}`) })]),
      ...(isWanted ? [["ask", t("antwort.fragen")]] : []),
      ["open", t("antwort.offen")],
    ].map(([value, label]) => el("option", { value }, label)),
  );
  const version = el("input", { maxlength: 20, autocomplete: "off" });
  const versionBox = field(t("antwort.version"), version, { name: "fixed_version" });
  const outcome = mayPublish ? outcomeField(t, { found, chosen, label: t("antwort.oeffentlich") }) : null;
  const submit = el("button", { type: "submit", class: "knopf" });
  const showAfter = () => {
    const isEnd = after.value !== "ask" && after.value !== "open";
    versionBox.hidden = after.value !== "fixed";
    if (outcome) outcome.node.hidden = !isEnd;
    const howMany = chosen().length;
    submit.textContent =
      after.value === "ask" ? t("antwort.frage_senden") : howMany > 1 ? t("antwort.senden_alle", { zahl: howMany }) : t("antwort.senden");
  };
  after.addEventListener("change", showAfter);

  let inserted = "";
  const choose = (name) => {
    if (!name) return;
    const text = t(`vorlage.${name}_text`);
    // Eigene Worte verschwinden nie. Steht schon etwas da, kommt die Vorlage darunter
    const own = message.input.value.trim();
    message.set(own && own !== inserted ? `${own}\n\n${text}` : text);
    inserted = text;
    if ([...after.options].some(({ value }) => value === TEMPLATES[name])) after.value = TEMPLATES[name];
    showAfter();
    selectGap(message.input);
  };
  const template = el(
    "select",
    { onchange: ({ target }) => choose(target.value) },
    el("option", { value: "" }, t("antwort.eigene")),
    templatesFor(kind).map((name) => el("option", { value: name }, t(`vorlage.${name}`))),
  );

  // Passende Stellen unserer Seite. Zuerst zu dem, was gemeldet wurde, danach zu dem, was hier jemand sucht
  const search = el("input", { type: "search", maxlength: 200, autocomplete: "off" });
  const hits = el("ul", {});
  const links = el("div", { class: "v-links", hidden: !ANSWERED_ON_SITE.has(kind) }, field(t("fall.auf_der_seite"), search), hits);
  const insert = (address) => {
    const { input } = message;
    const text = input.value;
    message.set(text.includes("[Link]") ? text.replace("[Link]", address) : `${text}${text && !/\s$/.test(text) ? " " : ""}${address}`);
    if (!selectGap(input)) input.setSelectionRange(input.value.length, input.value.length);
  };
  const hitRow = ({ title, link }) => {
    const add = () => insert(new URL(link, location.href).href);
    return el(
      "li",
      {},
      el("a", { href: link, target: "_blank", rel: "noopener" }, title),
      " ",
      el(
        "button",
        { type: "button", class: "p-link", "aria-label": t("fall.link_einfuegen_zu", { titel: title }), onclick: add },
        t("fall.link_einfuegen"),
      ),
    );
  };
  let asked = 0;
  async function showLinks(words) {
    asked += 1;
    const mine = asked;
    const found = await searchSite(words, "", { count: 3 });
    if (mine === asked) clear(hits).append(...(found.length ? found.map(hitRow) : [el("li", { class: "p-hint" }, t("fall.nichts_auf_der_seite"))]));
  }
  let timer = 0;
  search.addEventListener("input", () => {
    clearTimeout(timer);
    timer = setTimeout(() => showLinks(search.value), PAUSE);
  });
  async function showLikely() {
    const [{ body, subject, context }] = reports;
    const place = subject ? await placeOfSpot(subject).catch(() => null) : null;
    await showLinks([context.chat?.question ?? body ?? "", place?.label ?? ""].join(" "));
  }

  const node = formOf(t, {
    content: [
      reports.some(({ person_gone: gone }) => gone === 2) ? el("p", { class: "hinweis wichtig" }, t("antwort.kein_name")) : null,
      field(t("antwort.vorlage"), template),
      message.node,
      links,
      field(t("antwort.danach"), after),
      versionBox,
      outcome?.node,
    ],
    submit,
    cancel,
    async run() {
      const what = after.value;
      const isEnd = what !== "ask" && what !== "open";
      const text = message.read({ required: wants(chosen()) || !isEnd });
      await decide({
        do: isEnd ? "close" : what === "ask" ? "ask" : "answer",
        ...(text ? { message: text } : {}),
        ...(isEnd ? { result: what, ...outcome?.read() } : {}),
        ...(what === "fixed" && version.value.trim() ? { fixed_version: version.value.trim() } : {}),
      });
      message.sent();
    },
  });
  if (preset.result && resultsFor(kind).includes(preset.result)) after.value = preset.result;
  showAfter();
  return {
    node,
    refresh: showAfter,
    begin() {
      const likely = reason === "issue_closed" ? templateWhenFixed(kind) : "";
      if (likely && !message.input.value) {
        template.value = likely;
        choose(likely);
      } else if (message.input.value) message.input.focus();
      else template.focus();
      if (ANSWERED_ON_SITE.has(kind)) showLikely();
    },
  };
}

// ---- An die Entwicklung ---------------------------------------------------------------------------------------------------------------------

const ISSUE = /^\s*(?:#|https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/issues\/)?(\d{1,7})(?:[#?/]\S*)?\s*$/;

/** Was unter dem Text von selbst steht: Stelle, Modell, Einstellung, Gerät und die Kennung, damit die Entwicklung den Fall wiederfindet. */
async function footOf(t, { code, context }, place) {
  const link = context.setting && (await settingInWords(context.setting)).link;
  return [
    place && t("github.fuss_stelle", { stelle: place.label }),
    context.model_version && t("github.fuss_modell", { modell: context.model_version }),
    link && t("github.fuss_einstellung", { adresse: new URL(link, location.href).href }),
    context.device && t("github.fuss_geraet", { geraet: context.device }),
    t("github.fuss_meldung", { kennung: code }),
  ].filter(Boolean);
}

export function issueForm(page, { found, chosen, decide, path, cancel }) {
  const { t } = page;
  const { reports, may_publish: mayPublish } = found.details;
  const title = el("input", { maxlength: LONGEST.title, autocomplete: "off" });
  const text = el("textarea", { maxlength: LONGEST.issue, class: "v-issue" });
  const foot = el("p", { class: "v-foot" });
  let footLines = [];
  let start = ""; // Der Titel beginnt mit der Stelle, dahinter kommt nur noch, was nicht stimmt
  const [{ subject }] = reports;
  const placed = subject ? placeOfSpot(subject).catch(() => ({ label: subject })) : Promise.resolve(null);
  placed.then(async (place) => {
    if (place && !title.value) {
      start = `${place.label}: `;
      title.value = start;
    }
    footLines = await footOf(t, reports[0], place);
    foot.replaceChildren(...footLines.flatMap((entry) => [entry, el("br", {})]));
  });
  const ownTitle = () => (title.value.startsWith(start) ? title.value.slice(start.length) : title.value).trim();

  // ---- Die Prüfung läuft beim Tippen mit und hält das Öffnen auf ----
  const isClean = el("ul", { class: "v-checks" });
  const problem = () => publicProblem(t, `${ownTitle()}\n${text.value}`, reports);
  const check = () => {
    const found_ = problem();
    clear(isClean).append(
      ...(found_ ? [el("li", { class: "v-bad" }, found_)] : [el("li", {}, t("github.kein_zitat")), el("li", {}, t("github.keine_angaben"))]),
      el("li", { class: "v-look" }, t("github.selbst")),
    );
  };
  for (const input of [title, text]) input.addEventListener("input", check);
  check();

  const opener = el("form", { class: "v-public-text", novalidate: "" });
  const openButton = el("button", { type: "submit", class: "knopf-leise" }, t("github.oeffnen"));
  opener.append(
    el("h3", {}, t("github.oeffentlich")),
    field(t("github.titel"), title, { name: "title" }),
    field(t("github.text"), text, { hint: t("github.vorgabe"), name: "text" }),
    foot,
    isClean,
    el("div", { class: "p-buttons" }, openButton),
    el("p", { class: "p-hint" }, t("github.oeffnen_satz")),
  );
  onSubmit(opener, async () => {
    try {
      if (ownTitle().length < 5) throw refuse("title", t("github.titel_leer"));
      const bad = problem();
      if (bad) throw refuse("text", bad);
    } catch (error) {
      return showError(opener, error, error.sentence);
    }
    const { repo_url: address } = await loadData("seite");
    const words = [text.value.trim(), footLines.join("\n")].filter(Boolean).join("\n\n");
    globalThis.open(`${address}/issues/new?title=${encodeURIComponent(title.value.trim())}&body=${encodeURIComponent(words)}`, "_blank", "noopener");
    number.focus();
  });
  loadData("seite")
    .then(({ quellcode_oeffentlich: isPublic }) => {
      if (!isPublic) opener.replaceChildren(el("p", { class: "hinweis" }, t("github.ohne_repo")));
    })
    .catch(() => {});

  // ---- Danach: die Nummer und ein Satz an die Person ----
  const number = el("input", { inputmode: "text", autocomplete: "off", maxlength: 200 });
  const message = messageField(t, {
    key: `${found.ref} issue`,
    label: t("github.satz"),
    preset: "",
    hint: wants(reports) ? null : t("antwort.niemand"),
  });
  if (!message.input.value && wants(reports)) message.set(t("github.satz_vorgabe"));
  const outcome = mayPublish ? outcomeField(t, { found, chosen, label: t("github.bekannt") }) : null;
  const form = formOf(t, {
    content: [field(t("github.nummer"), number, { hint: t("github.nummer_satz"), name: "number" }), message.node, outcome?.node],
    submit: el("button", { type: "submit", class: "knopf" }, t("github.vermerken")),
    cancel,
    async run() {
      const issue = Number(ISSUE.exec(number.value)?.[1] ?? 0);
      if (!issue) throw refuse("number", t("github.nummer_falsch"));
      const words = message.read({ required: wants(chosen()) });
      await decide({ number: issue, ...(words ? { message: words } : {}), ...outcome?.read() }, `${path}/issue`);
      message.sent();
    },
  });
  const begin = () => {
    title.focus();
    placed.then(() => title.setSelectionRange(title.value.length, title.value.length));
  };
  return { node: el("div", {}, opener, form), begin };
}

// ---- Zu einem anderen Fall ------------------------------------------------------------------------------------------------------------------

export function mergeForm(page, { found, others, decide, preset, titleOf, cancel }) {
  const { t } = page;
  const targets = [
    ...(preset.into
      ? [
          {
            ref: preset.into.code,
            name: t("fall.meldung_kurz", { kennung: preset.into.code }),
            more: t("dazu.bei_entwicklung", { nummer: preset.into.github_issue }),
          },
        ]
      : []),
    ...others().map((item) => ({ ref: item.ref, name: titleOf(item), more: item.title })),
  ];
  const choices = targets.map(({ ref, name, more }, index) => {
    const input = el("input", { type: "radio", name: "into", value: ref, checked: index === 0 && preset.into ? "" : null });
    return el("label", { class: "h-choice" }, input, el("span", {}, name, el("small", {}, more)));
  });
  const message = messageField(t, { key: `${found.ref} merge`, label: t("dazu.nachricht"), hint: t("dazu.nachricht_satz") });
  if (preset.into && !message.input.value) message.set(t("dazu.vorgabe"));
  const box = el(
    "fieldset",
    { class: "h-choices", dataset: { field: "into" } },
    el("legend", { class: "h-label" }, t("dazu.titel")),
    choices,
    el("p", { class: "p-error", hidden: true }),
  );
  const node = formOf(t, {
    content: [box, el("p", { class: "p-hint" }, t("dazu.satz")), message.node],
    submit: el("button", { type: "submit", class: "knopf" }, t("dazu.knopf")),
    cancel,
    async run() {
      const into = node.querySelector("input[name=into]:checked")?.value;
      if (!into) throw refuse("into", t("dazu.waehlen"));
      const words = message.read({ required: false });
      await decide({ do: "merge", into, ...(words ? { message: words } : {}) });
      message.sent();
    },
  });
  return { node, begin: () => node.querySelector("input[name=into]")?.focus() };
}
