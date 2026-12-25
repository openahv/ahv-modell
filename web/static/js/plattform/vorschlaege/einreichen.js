// Einreichen, frühere Fassungen und «Wer kann das lesen?» (131). Die Seite /veroeffentlichen und der Arbeitsplatz stellen beides hin.

import { call } from "../api.js";
import { announce, askYesNo, clearErrors, clear, copyText, el, errorText, field, fromStage, onSubmit, patiently, showError } from "../bausteine.js";
import { interestInWords } from "../konten/interessen.js";
import { can, session } from "../sitzung.js";
import { textsOf } from "../texte.js";
import { formatDay } from "../zahlen.js";
import { editLink, publicLink, spotOf, submitWords } from "./arten.js";
import { leverName, leversKnown, rulesKnown } from "./worte.js";

const LICENSE = "CC-BY-4.0";
const REASONS = new Set(["new", "title", "person", "numbers", "after_decision", "open_report"]);

const pathOf = (item) => `/documents/${encodeURIComponent(item.id)}`;
const hasText = (text) => Boolean(text?.trim());
const published = (doc) => doc.editions.filter((edition) => edition.published_at);
const waitingOf = (doc) => doc.editions.find((edition) => edition.state === "waiting") ?? null;

/** Warum jemand nicht einreichen kann, als Schlüssel, sonst null. */
const barred = (member) => {
  if (member.role === "team") return "nicht.team";
  if (!member.verified) return "nicht.bestaetigt";
  return can("publish") ? null : "nicht.gesperrt";
};

/**
 * Formular «Einreichen» mit allem, was man vorher wissen soll, und darunter die früheren Fassungen.
 * @param {HTMLElement} host
 * @param {object} item Dokument in der Form Document
 * @param {{ onDone?: (edition: object) => void, onChange?: () => void, level?: number }} [options] onDone: «Fertig» nach dem Einreichen.
 *   onChange: eingereicht, zurückgenommen oder zurückgezogen. level: Stufe der Überschriften
 */
export async function showSubmit(host, item, { onDone = null, onChange = null, level = 3 } = {}) {
  const load = async () => {
    const [t, konten, rules, doc, member] = await Promise.all([
      submitWords(item.kind),
      textsOf("konten"),
      rulesKnown(),
      call("GET", pathOf(item)),
      session(),
    ]);
    const why = barred(member);
    const [profile, proofs] = why ? [null, null] : await Promise.all([call("GET", "/profile"), call("GET", "/verifications")]);
    return { t, konten, rules, doc, why, profile, proofs };
  };
  await patiently(host, load, (data) => build(data, { item, onDone, onChange, level }));
}

function build(data, { item, onDone, onChange, level }) {
  const { t, konten, rules, why } = data;
  let { doc, profile, proofs } = data;
  const isProposal = item.kind === "proposal";
  const heading = (text, more = {}) => el(`h${level}`, more, text);
  const card = (title, ...content) => el("section", { class: "p-card" }, heading(title), ...content);
  const workLink = (text = t("seite.zum_arbeitsplatz")) => el("a", { href: editLink(item), target: "_blank" }, text);
  const accountLink = () => el("a", { class: "knopf-leise p-small", href: "/konto", target: "_blank" }, t("wer.aendern"));
  const fieldError = () => el("p", { class: "p-error", hidden: true });

  const editions = el("div", {});
  const formPlace = el("div", {});
  const root = el("div", { class: "e-submit" }, formPlace, editions);

  async function refresh() {
    doc = await call("GET", pathOf(item));
    if (!why) [profile, proofs] = await Promise.all([call("GET", "/profile"), call("GET", "/verifications")]);
    paint();
  }

  // ---- Frühere Fassungen ----

  async function withdraw(edition, { title, text, yes, done }) {
    if (!(await askYesNo(title, text, { yes, danger: true }))) return;
    try {
      await call("POST", `${pathOf(item)}/editions/${edition.number}/withdraw`, { what: edition.published_at ? "published" : "waiting" });
      await refresh();
    } catch (error) {
      // Das Fenster war alt. Es zeigt jetzt den neuen Stand, und die Person entscheidet nochmals.
      if (error.code === "conflict") await refresh().catch(() => {});
      showError(editions, error, error.code === "conflict" ? t("fassung.veraltet") : undefined);
      return;
    }
    reset();
    announce(done);
    onChange?.();
    editions.querySelector("[tabindex]")?.focus();
  }

  function editionRow(edition) {
    const rule = rules.find(({ id }) => id === edition.reason_code);
    const n = { nummer: edition.number };
    const isTakenBack = edition.state === "withdrawn" && !edition.published_at;
    const dates = [
      edition.published_at
        ? t("fassung.erschienen", { datum: formatDay(edition.published_at) })
        : t("fassung.eingereicht", { datum: formatDay(edition.submitted_at) }),
      edition.ended_at ? t(`beendet.${edition.state}`, { datum: formatDay(edition.ended_at) }) : null,
      edition.state === "waiting" && edition.answer_by ? t("fassung.antwort", { datum: formatDay(edition.answer_by) }) : null,
    ].filter(Boolean);
    return el(
      "li",
      {},
      el(
        "p",
        {},
        el("strong", {}, t("fassung.name", n)),
        ": ",
        isTakenBack ? t("fassung.zurueckgenommen") : t(`fassung.${edition.state}`),
        ", ",
        dates.join(", "),
      ),
      edition.reason ? el("p", {}, t("fassung.grund", { grund: edition.reason })) : null,
      rule ? el("p", {}, el("a", { href: rule.link }, t("fassung.regel", { regel: rule.name }))) : null,
      ...objection(t, konten, edition.can_object_until, spotOf(doc, edition.number)),
      edition.published_at && edition.state !== "hidden"
        ? el("p", {}, el("a", { href: publicLink(doc, edition.number), target: "_blank" }, t("fassung.ansehen", n)))
        : null,
      edition.state === "waiting"
        ? el(
            "button",
            {
              type: "button",
              class: "knopf-leise p-small",
              onclick: () =>
                withdraw(edition, {
                  title: t("fassung.nehmen_frage", n),
                  text: t(edition.place ? "fassung.nehmen_platz" : "fassung.nehmen_text"),
                  yes: t("fassung.nehmen_ja"),
                  done: t("fassung.genommen"),
                }),
            },
            t("fassung.nehmen", n),
          )
        : null,
    );
  }

  function paintEditions() {
    // Zurückziehen trifft alles, darum steht der Knopf einmal
    const live = published(doc).find((edition) => edition.state === "public" || edition.state === "hidden");
    clear(editions);
    if (!doc.editions.length) return;
    editions.append(
      heading(t("fassung.frueher"), { tabindex: -1 }),
      el("ul", { class: "e-editions" }, doc.editions.map(editionRow)),
      ...(live
        ? [
            el(
              "div",
              { class: "p-buttons" },
              el(
                "button",
                {
                  type: "button",
                  class: "knopf-leise p-small",
                  onclick: () => withdraw(live, { title: t("ziehen.frage"), text: t("ziehen.text"), yes: t("ziehen.ja"), done: t("ziehen.fertig") }),
                },
                t("ziehen.knopf"),
              ),
            ),
          ]
        : []),
    );
  }

  if (why) {
    formPlace.append(el("div", { class: "hinweis" }, el("p", {}, t(why)), el("a", { href: "/konto" }, t("weg.konto"))));
    paintEditions();
    return root;
  }

  // ---- Formular ----

  const seen = el("div", {});
  const gaps = el("div", {});
  const who = el("div", {});
  const behalf = el("div", {});
  const next = el("div", {});
  const buttons = el("div", {});
  let choice = null; // «self» oder «org», nichts ist vorgewählt
  let speaksFor = null;

  const summary = el("textarea", { maxlength: 400 });
  summary.value = doc.draft.summary ?? ""; // Grafik und Vortrag haben im Entwurf keine
  const change = el("textarea", { maxlength: 400 });
  const counted = (label, input, name) => {
    const count = () => t("worte.zahl", { zahl: input.value.length });
    const box = field(label, input, { name, hint: count() });
    input.addEventListener("input", () => {
      box.querySelector(".p-hint").textContent = count();
    });
    return box;
  };
  const summaryField = counted(t("worte.zusammenfassung"), summary, "summary");
  const changeField = counted(t("worte.neu"), change, "change_note");

  const check = (name, text, more) => {
    const input = el("input", { type: "checkbox" });
    const box = el(
      "div",
      { dataset: { field: name } },
      el("label", { class: "p-check" }, input, el("span", {}, text, el("small", {}, ` ${more}`))),
      fieldError(),
    );
    return { input, box };
  };
  const consent = check("consent", konten("einwilligung.publish"), konten("einwilligung.publish_mehr"));
  const license = check("license", t("ja.lizenz"), t("ja.lizenz_mehr"));

  const form = el(
    "form",
    { novalidate: true },
    card(t("ansicht.titel"), seen),
    // Was einer Grafik oder Folie fehlt, sagt schon die Werkstatt (grafiken/teilen.js)
    isProposal ? card(t("leer.titel"), gaps) : null,
    card(t("wer.titel"), who, behalf),
    card(t("worte.titel"), summaryField, changeField),
    card(t("dann.titel"), next),
    card(t("ende.titel"), el("p", {}, t("ende.zurueckziehen")), el("p", {}, t("ende.loeschen"))),
    card(t("ja.titel"), consent.box, license.box, buttons),
  );

  function paintSeen() {
    clear(seen).append(
      el("p", {}, t("ansicht.karte")),
      el("div", { dataset: { field: "title" } }, el("p", {}, `${t("ansicht.titel_feld")}: `, el("strong", {}, doc.title)), fieldError()),
      isProposal ? el("p", {}, el("a", { href: editLink(item, "/text"), target: "_blank" }, t("ansicht.vorschau"))) : "",
    );
  }

  function paintGaps() {
    const { goal, steps, objections, open } = doc.draft;
    const main = objections.find((one) => one.main && hasText(one.text));
    const found = [
      hasText(goal.text) ? null : t("leer.ziel"),
      steps.length ? null : t("leer.massnahmen"),
      ...steps.flatMap((step, index) => {
        const name = step.title.trim() || t("leer.massnahme", { nummer: index + 1 });
        return [hasText(step.why) ? null : t("leer.begruendung", { name }), step.evidence.length ? null : t("leer.belege", { name })];
      }),
      main ? (hasText(main.answer) ? null : t("leer.einwand_antwort")) : t("leer.einwand"),
      open.some((one) => hasText(one.text)) ? null : t("leer.fragen"),
    ].filter(Boolean);
    clear(gaps).append(
      el("p", {}, t("leer.erklaerung")),
      found.length
        ? el(
            "ul",
            { class: "e-gaps" },
            found.map((text) => el("li", {}, text)),
          )
        : el("p", {}, t("leer.nichts")),
    );
  }

  function paintWho() {
    const proof = proofs.items.find((one) => one.status === "confirmed");
    const row = (label, ...value) => el("div", {}, el("dt", {}, label), el("dd", {}, ...value));
    const { interests } = profile;
    const given = interests?.length
      ? el(
          "ul",
          {},
          interests.map((entry) => el("li", {}, interestInWords(konten, entry))),
        )
      : t("wer.keine_interessen");
    clear(who).append(
      el("p", {}, t("wer.so")),
      el(
        "dl",
        { class: "p-facts" },
        row(t("wer.name"), profile.display_name),
        profile.headline ? row(t("wer.taetigkeit"), konten("absender.eigene_angabe", { taetigkeit: profile.headline })) : null,
        proof ? row(t("wer.bestaetigung"), proof.public_label) : null,
        interests === null ? null : row(t("wer.interessen"), given),
      ),
      el("p", { class: "hinweis", hidden: !profile.pending }, t("wer.wartet")),
      el("div", { dataset: { field: "interests" } }, interests === null ? el("p", { class: "hinweis" }, t("wer.offen")) : null, fieldError()),
      el(
        "div",
        { class: "p-buttons" },
        accountLink(),
        el("button", { type: "button", class: "knopf-leise p-small", onclick: reload }, t("wer.neu_laden")),
      ),
    );
  }

  // Nur neu zeichnen, wenn sich die Organisation ändert, sonst ginge die Wahl verloren
  function paintBehalf() {
    const organisation = profile.speaks_for || "";
    if (organisation === speaksFor) return;
    speaksFor = organisation;
    choice = null;
    if (!organisation) {
      clear(behalf).append(el("p", {}, t("wer.nur_selbst")));
      return;
    }
    const option = (value, text) =>
      el(
        "label",
        { class: "p-check" },
        el("input", {
          type: "radio",
          name: "on_behalf",
          value,
          onchange: () => {
            choice = value;
          },
        }),
        el("span", {}, text),
      );
    clear(behalf).append(
      el(
        "fieldset",
        { dataset: { field: "on_behalf" } },
        el("legend", {}, t("wer.fuer")),
        option("self", t("wer.selbst")),
        option("org", t("wer.organisation", { name: organisation })),
        el("p", { class: "p-hint" }, t("wer.organisation_satz")),
        fieldError(),
      ),
    );
  }

  function queueText(place) {
    if (place === 1) return t("dann.platz_naechste");
    return place === 2 ? t("dann.platz_eine") : t("dann.platz", { zahl: place - 1 });
  }

  function paintNext() {
    const { waits, because, answer_by: answerBy, place } = doc.next_edition;
    const waiting = waitingOf(doc);
    clear(next).append(
      el("p", {}, t(waits ? "dann.wartet" : "dann.sofort")),
      ...(waits
        ? [
            el(
              "ul",
              {},
              because.filter((one) => REASONS.has(one)).map((one) => el("li", {}, t(`weil.${one}`))),
            ),
            place ? el("p", {}, queueText(place)) : answerBy ? el("p", {}, t("dann.bis", { datum: formatDay(answerBy) })) : null,
          ].filter(Boolean)
        : []),
      ...(waiting
        ? [el("p", { class: "hinweis" }, t("dann.ersetzt", { nummer: waiting.number }), waiting.place ? ` ${t("dann.platz_verloren")}` : null)]
        : []),
    );
    changeField.hidden = !published(doc).length;
    clear(buttons).append(
      profile.interests === null
        ? el("p", { class: "p-hint" }, t("wer.offen"))
        : el("div", { class: "p-buttons" }, el("button", { type: "submit", class: "knopf" }, t(waits ? "ja.knopf" : "ja.knopf_sofort"))),
    );
  }

  function paint() {
    paintSeen();
    if (isProposal) paintGaps();
    paintWho();
    paintBehalf();
    paintNext();
    paintEditions();
  }

  async function reload() {
    clearErrors(form);
    try {
      await refresh();
    } catch (error) {
      showError(form, error);
      return;
    }
    announce(t("fehler.neu_geladen"));
  }

  function reset() {
    consent.input.checked = false;
    license.input.checked = false;
    if (!form.isConnected) clear(formPlace).append(form);
  }

  function done(edition) {
    const waits = edition.state === "waiting";
    let sentence = t(fromStage(3) ? "danach.erschienen" : "danach.erschienen_konto", { nummer: edition.number });
    if (waits) sentence = t(published(doc).length ? "danach.wartet_alte" : "danach.wartet", { nummer: edition.number });
    let when = null;
    if (waits && edition.place) when = queueText(edition.place);
    else if (waits && edition.answer_by) when = t("dann.bis", { datum: formatDay(edition.answer_by) });
    const result = el(
      "div",
      { class: "p-card", role: "status" },
      el("p", { tabindex: -1 }, sentence),
      when ? el("p", {}, when) : null,
      waits ? null : el("p", {}, el("a", { href: publicLink(doc) }, t("danach.ansehen"))),
      onDone
        ? el("div", { class: "p-buttons" }, el("button", { type: "button", class: "knopf", onclick: () => onDone(edition) }, t("danach.fertig")))
        : null,
    );
    clear(formPlace).append(result);
    result.querySelector("[tabindex]").focus();
  }

  /** Der Fehler steht beim Feld, das der Server nennt, sonst über dem Knopf. */
  async function explain(error) {
    const show = (text, ...more) => {
      showError(form, error, text);
      const place = [...form.querySelectorAll(".p-error")].find((one) => !one.hidden);
      place?.append(...more.flatMap((node) => [" ", node]));
    };
    const name = error.field ?? "";
    if (error.code === "conflict")
      return show(t("fehler.geaendert"), el("button", { type: "button", class: "knopf-leise p-small", onclick: reload }, t("fehler.neu_laden")));
    if (error.code === "invalid" && name.startsWith("draft")) {
      const known = await leversKnown().catch(() => null);
      const lever = known && name.split(".").find((part) => Object.hasOwn(known.levers, part));
      return show(lever ? t("fehler.entwurf_regler", { regler: leverName(known, lever) }) : t("fehler.entwurf"), workLink());
    }
    const own = { title: "fehler.titel", summary: "fehler.zusammenfassung", change_note: "fehler.neu", on_behalf: "fehler.fuer" }[name];
    if (error.code === "invalid" && own) return show(t(own), ...(name === "title" ? [workLink()] : []));
    if (["interests_missing", "not_verified"].includes(error.code)) return show(errorText(error), accountLink());
    return show(errorText(error));
  }

  onSubmit(form, async () => {
    const hasChange = published(doc).length > 0;
    const stop = (name, text) => showError(form, { field: name }, text);
    if (!summary.value.trim()) return stop("summary", t("worte.zusammenfassung_fehlt"));
    if (hasChange && !change.value.trim()) return stop("change_note", t("worte.neu_fehlt"));
    if (speaksFor && choice === null) return stop("on_behalf", t("wer.waehlen"));
    if (!consent.input.checked) return stop("consent", errorText({ name: "ApiError", code: "consent_missing" }));
    if (!license.input.checked) return stop("license", t("ja.lizenz_fehlt"));
    let edition;
    try {
      edition = await call("POST", `${pathOf(item)}/editions`, {
        revision: doc.revision,
        summary: summary.value,
        ...(hasChange ? { change_note: change.value } : {}),
        on_behalf: choice === "org",
        consent: { text_version: konten("einwilligung.publish_fassung") },
        license: LICENSE,
      });
    } catch (error) {
      if (error.name !== "ApiError") throw error;
      return explain(error);
    }
    done(edition);
    // Die Fassung ist da. Kommt der neue Stand nicht an, bleibt der Satz trotzdem richtig
    await refresh().catch(() => {});
    onChange?.();
  });

  formPlace.append(form);
  paint();
  return root;
}

// ---- Wer kann das lesen? --------------------------------------------------------------------------------------------------------------------

/** Ein bis drei Sätze zum Stand. */
function whoReads(t, doc) {
  const link = doc.link.state === "open"; // vorläufig Verborgenes zeigt der Link nicht, auch wenn es ihn noch gibt
  const live = doc.editions.filter((edition) => edition.state === "public");
  if (doc.status === "hidden") return link ? [t("liest.verborgen_fassung"), t("liest.alle_link")] : [t("liest.verborgen")];
  if (live.length) {
    const since = live.map((edition) => edition.published_at).sort()[0];
    return [
      t(fromStage(3) ? "liest.alle" : "liest.alle_konto", { datum: formatDay(since) }),
      waitingOf(doc) ? t("liest.alle_wartet") : null,
      link ? t("liest.alle_link") : null,
    ];
  }
  const gone = doc.editions.some((edition) => edition.state === "withdrawn" && edition.published_at);
  const rest = waitingOf(doc) ? [t("liest.team"), link ? t("liest.team_link") : null] : [link ? t("liest.link") : gone ? null : t("liest.nur_ich")];
  return [gone ? t("liest.zurueckgezogen") : null, ...rest];
}

/** Bis wann ein Einspruch geht, und der Knopf dazu. Danach steht nichts mehr da. @param {string} spot der Entscheid, zum Beispiel «grafik:K7M2QX/2» */
function objection(t, konten, until, spot) {
  if (!until || until <= new Date().toISOString()) return [];
  async function object({ currentTarget }) {
    const dialog = currentTarget.closest("dialog[open]");
    const { openHelp } = await import("../hilfe/fenster.js"); // lädt erst, wenn es jemand braucht
    // Das Fenster «Hilfe» läge hinter dem Formular, wenn dieses in einem Fenster steht, und liesse sich nicht bedienen. Darum geht jenes zuerst zu.
    dialog?.close();
    await openHelp("appeal", spot);
  }
  return [
    el("p", { class: "p-hint" }, t("fassung.einspruch", { datum: formatDay(until) })),
    el("p", {}, el("button", { type: "button", class: "knopf-leise p-small", onclick: object }, konten("einspruch.erheben"))),
  ];
}

/** «Wer kann das lesen?» mit dem geheimen Link: ein, aus, neuer Link. */
export async function showShare(host, item) {
  const load = async () => {
    const [t, konten, doc, member, rules] = await Promise.all([
      submitWords(item.kind),
      textsOf("konten"),
      call("GET", pathOf(item)),
      session(),
      rulesKnown(),
    ]);
    return { t, konten, doc, member, rules };
  };
  await patiently(host, load, ({ t, konten, doc, member, rules }) => {
    const root = el("div", { class: "e-share" });
    const why = barred(member);

    async function set(body, said) {
      try {
        Object.assign(doc, await call("PUT", `${pathOf(item)}/share`, body));
      } catch (error) {
        showError(root, error);
        return;
      }
      draw();
      root.querySelector("[tabindex]").focus();
      announce(said);
    }

    async function renew() {
      if (await askYesNo(t("link.frage"), t("link.frage_text"), { yes: t("link.frage_ja") })) await set({ on: true, renew: true }, t("link.ist_neu"));
    }

    const button = (label, run, className = "knopf-leise") => el("button", { type: "button", class: className, onclick: run }, label);

    function controls() {
      if (why) {
        const text = { "nicht.team": t("nicht.teilen_team"), "nicht.gesperrt": t("nicht.teilen_gesperrt") }[why] ?? t("nicht.teilen");
        return [el("div", { class: "hinweis" }, el("p", {}, text), el("a", { href: "/konto" }, t("weg.konto")))];
      }
      // Vorläufig zu, bis das Team entschieden hat. Bis dahin lehnt der Server jede Änderung am Link ab
      if (doc.link.state === "paused") return [el("p", { class: "hinweis" }, t("link.pause"))];
      if (["barred", "closed"].includes(doc.link.state)) {
        const rule = rules.find(({ id }) => id === doc.link.rule);
        return [
          el("p", { class: "hinweis" }, t(doc.link.state === "closed" ? "link.abgeschaltet" : "link.gesperrt")),
          doc.link.reason ? el("p", {}, t("fassung.grund", { grund: doc.link.reason })) : null,
          rule ? el("p", {}, el("a", { href: rule.link }, t("fassung.regel", { regel: rule.name }))) : null,
          ...objection(t, konten, doc.link.can_object_until, `entwurf:${doc.code}`),
        ];
      }
      const address = doc.share_token ? `${location.origin}/teilen#${doc.share_token}` : null;
      const shown = address && el("input", { readonly: true, value: address, onfocus: (event) => event.target.select?.() });
      return [
        el("p", {}, t(doc.link.named ? "link.wer" : "link.wer_ohne_name")),
        address ? field(t("link.adresse"), shown) : null,
        el(
          "div",
          { class: "p-buttons" },
          address
            ? [
                button(t("link.kopieren"), () => copyText(address), "knopf"),
                button(t("link.neu"), renew),
                button(t("link.aus"), () => set({ on: false }, t("link.ist_aus"))),
              ]
            : button(t("link.ein"), () => set({ on: true }, t("link.ist_ein")), "knopf"),
        ),
      ];
    }

    function draw() {
      clear(root).append(
        ...[
          el("p", { tabindex: -1 }, whoReads(t, doc).filter(Boolean).join(" ")),
          ...controls(),
          el("p", { class: "p-hint" }, t("link.notizen")),
        ].filter(Boolean),
      );
    }
    draw();
    return root;
  });
}
