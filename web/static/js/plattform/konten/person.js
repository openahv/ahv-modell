// Wer bin ich, und wie zeige ich es? Das Profil und die Bestätigung der Person auf der Seite /konto. Einen Ausweis braucht es nie. Bestätigen tut immer ein
// Mensch, darum steht hier überall, bis wann er antwortet.

import { call } from "../api.js";
import { announce, clear, copyText, el, field, fromStage, patiently, showError } from "../bausteine.js";
import { session } from "../sitzung.js";
import { formatDay } from "../zahlen.js";
import { interestInWords, interestsQuestion } from "./interessen.js";
import { codeField, formOf, hasPage, linkButton, quietButton, toCard } from "./teile.js";

const PLACES = ["org_page", "own_site", "linkedin", "orcid", "other"];
const isNamed = (t, profile) => profile.display_name !== t("profil.noch_ohne_namen");

/** Eine Zeile «Name: Wert», leer fällt sie weg. */
const fact = (label, value, more = null) =>
  value ? el("div", {}, el("dt", {}, label), el("dd", {}, value, more ? el("span", { class: "p-hint" }, " ", more) : null)) : null;

/**
 * Der Weg gegen einen Entscheid des Teams. Er öffnet sich im Fenster «Hilfe», und eine andere Person entscheidet. Ob er noch geht, prüft der Server.
 * @param {string} hint bis wann es geht
 * @param {"person" | "konto"} against «konto» gilt der Sperre, «person» dem verborgenen Profil oder dem Nein zum Nachweis. Das sind zwei Entscheide
 */
export const objection = (t, hint, against = "person") =>
  hasPage("/meldung")
    ? [
        el(
          "p",
          {},
          quietButton(t("einspruch.erheben"), async () => (await import("../hilfe/fenster.js")).openHelp("appeal", against)),
        ),
        el("p", { class: "p-hint" }, hint),
      ]
    : null;
/** @param {string | null} until bis dahin geht ein Einspruch, null: hier geht keiner */
const objectionUntil = (t, until) => until && objection(t, t("einspruch.bis", { datum: formatDay(until) }));

// ---- Profil -------------------------------------------------------------------------------------------------------------------------------------------

/** Verborgen: vorläufig von der Seite, oder vom Team mit einer Regel und einem Satz. */
function showHidden(t, { preliminary, rule, reason, can_object_until: until }) {
  if (preliminary) return el("p", { class: "hinweis" }, t("profil.vorlaeufig"));
  return el(
    "div",
    { class: "hinweis" },
    el("p", {}, t("profil.verborgen_satz")),
    reason ? el("p", {}, t("profil.verborgen_grund", { grund: reason })) : null,
    rule ? el("p", {}, el("a", { href: `/regeln#${rule}` }, t("profil.verborgen_regel"))) : null,
    objectionUntil(t, until),
  );
}

function showProfile(t, profile, edit) {
  const { pending, answer } = profile;
  const waits = (name) => (pending?.[name] ? t("profil.wartet", { neu: pending[name], datum: formatDay(pending.answer_by) }) : null);
  const interests =
    profile.interests === null
      ? t("interessen.offen")
      : profile.interests.length
        ? el(
            "ul",
            {},
            profile.interests.map((entry) => el("li", {}, interestInWords(t, entry))),
          )
        : t("interessen.keine");
  return [
    profile.hidden ? showHidden(t, profile.hidden) : null,
    answer
      ? el(
          "p",
          { class: "hinweis" },
          t("profil.abgelehnt", { felder: answer.fields.map((name) => t(`profil.${name}`)).join(", ") }),
          " ",
          answer.reason,
        )
      : null,
    el(
      "dl",
      { class: "p-facts" },
      fact(t("profil.display_name"), isNamed(t, profile) ? profile.display_name : t("profil.kein_name"), waits("display_name")),
      fact(t("profil.headline"), profile.headline || (pending?.headline ? t("profil.noch_nichts") : ""), waits("headline")),
      fact(t("profil.speaks_for"), profile.speaks_for || (pending?.speaks_for ? t("profil.noch_nichts") : ""), waits("speaks_for")),
      fact(t("profil.about"), profile.about),
      fact(t("profil.website"), profile.website),
      fact(t("profil.interests"), interests),
      profile.handle
        ? fact(t("profil.adresse"), `${location.host}/person/${profile.handle}`, t(profile.visible ? "profil.sichtbar_ja" : "profil.sichtbar_nein"))
        : null,
    ),
    el(
      "div",
      { class: "p-buttons" },
      quietButton(t(!isNamed(t, profile) ? "profil.beginnen" : profile.interests === null ? "profil.ergaenzen" : "profil.aendern"), edit),
      profile.handle && hasPage("/person") ? el("a", { class: "knopf-leise", href: `/person/${profile.handle}` }, t("profil.ansehen")) : null,
    ),
  ];
}

const nameInput = (t, profile) =>
  el("input", {
    autocomplete: "name",
    minlength: 2,
    maxlength: 80,
    required: true,
    value: profile.pending?.display_name ?? (isNamed(t, profile) ? profile.display_name : ""),
  });

/** Name und Tätigkeit. Mehr braucht es nicht, um sich zu bestätigen. */
function nameFields(t, profile) {
  const name = nameInput(t, profile);
  const headline = el("input", { autocomplete: "organization-title", maxlength: 120, value: profile.pending?.headline ?? profile.headline });
  const node = el(
    "div",
    {},
    field(t("profil.display_name"), name, { hint: t("profil.name_hinweis"), name: "display_name" }),
    field(t("profil.headline"), headline, { hint: t("profil.headline_hinweis"), name: "headline" }),
  );
  return { node, read: () => ({ display_name: name.value, headline: headline.value }) };
}

function editProfile(t, profile, { save, cancel }) {
  const names = nameFields(t, profile);
  const speaksFor = el("input", { maxlength: 120, value: profile.pending?.speaks_for ?? profile.speaks_for });
  const about = el("textarea", { maxlength: 1200 }, profile.about);
  const website = el("input", { type: "url", maxlength: 300, placeholder: "https://", value: profile.website ?? "" });
  const visible = el("input", { type: "checkbox", checked: profile.visible });
  const interests = interestsQuestion(t, profile.interests);
  return formOf(
    [
      profile.handle ? el("p", { class: "p-hint" }, t("profil.team_schaut")) : null,
      names.node,
      field(t("profil.speaks_for"), speaksFor, { hint: t("profil.speaks_for_hinweis"), name: "speaks_for" }),
      interests.node,
      field(t("profil.about"), about, { name: "about" }),
      field(t("profil.website"), website, { name: "website" }),
      el("label", { class: "p-check" }, visible, el("span", {}, t("profil.sichtbar"), el("small", {}, t("profil.sichtbar_text")))),
    ],
    t("profil.speichern"),
    (form) =>
      save(
        {
          ...names.read(),
          speaks_for: speaksFor.value,
          about: about.value,
          website: website.value.trim() || null,
          interests: interests.read(),
          visible: visible.checked,
        },
        form,
      ),
    quietButton(t("fenster.abbrechen"), cancel),
  );
}

/** Im Team braucht es nur den Namen. Er steht im Protokoll der Verwaltung, öffentlich nirgends. */
function teamName(t, profile, save) {
  const name = nameInput(t, profile);
  return formOf(field(t("profil.display_name"), name, { hint: t("profil.team_hinweis"), name: "display_name" }), t("profil.speichern"), (form) =>
    save({ display_name: name.value }, form),
  );
}

// ---- Bestätigung -------------------------------------------------------------------------------------------------------------------------------------

const wayName = (t, { method, place }) => t(method === "back_link" ? `weg.ort.${place}` : `weg.${method}`);

/** Was bei einem angefangenen oder erledigten Beleg zu tun ist. `giveName` ist das Formular für den Namen, wenn nur noch er fehlt. */
function showProof(t, proof, { answerBy, giveName, refresh }) {
  const row = (state, ...content) =>
    el("li", { class: "p-proof" }, el("strong", {}, wayName(t, proof)), el("span", { class: "p-badge" }, state), ...content);
  const { status, next } = proof;
  if (status === "confirmed")
    return row(
      t("beleg.confirmed"),
      el("p", {}, proof.public_label),
      el("p", { class: "p-hint" }, t("beleg.gilt_bis", { datum: formatDay(proof.expires_at) })),
    );
  if (status !== "pending")
    return row(t(`beleg.${status}`), proof.reason ? el("p", {}, proof.reason) : null, objectionUntil(t, proof.can_object_until));
  const finish = async (form, body = {}) => {
    const after = await call("POST", `/verifications/${encodeURIComponent(proof.id)}/complete`, body);
    if (after.next?.do === "set_link") showError(form, { code: "invalid" }, t("beleg.link_fehlt"));
    else await refresh();
  };
  if (next.do === "enter_code") {
    const code = codeField(t("code.feld"), { hint: t("beleg.code_hinweis") });
    const form = formOf(code.node, t("schritt.weiter"), () => finish(form, { code: code.read() }));
    const again = async () => {
      try {
        await call("POST", "/verifications", { method: proof.method, address: proof.address });
      } catch (error) {
        showError(form, error);
        return;
      }
      await refresh();
      announce(t("code.nochmals_gesendet"));
    };
    return row(
      t("beleg.begonnen"),
      el("p", {}, t("beleg.code_an", { mail: proof.address })),
      form,
      el("p", { class: "p-hint" }, t("code.nichts"), " ", linkButton(t("code.nochmals"), again)),
    );
  }
  if (next.do === "set_link") {
    const please = t("beleg.link_bitte", { seite: proof.address, link: next.text });
    const toCopy = (node, text, label) =>
      el(
        "p",
        { class: "p-copy" },
        node,
        quietButton(label, () => copyText(text)),
      );
    return row(
      t("beleg.begonnen"),
      el("p", {}, t("beleg.link_setzen", { seite: proof.address }), " ", ["linkedin", "orcid"].includes(proof.place) ? t("beleg.link_profil") : null),
      toCopy(el("code", {}, next.text), next.text, t("teilen.kopieren")),
      proof.place === "org_page"
        ? el(
            "details",
            {},
            el("summary", {}, t("beleg.link_bitten")),
            el("p", {}, t("beleg.link_bitten_text")),
            toCopy(el("span", {}, `«${please}»`), please, t("beleg.link_bitte_kopieren")),
          )
        : null,
      formOf(null, t("beleg.link_gesetzt"), (form) => finish(form)),
    );
  }
  if (next.do === "enter_name") return row(t("beleg.begonnen"), el("p", {}, t("beleg.nur_name")), giveName());
  const by = answerBy ? t("beleg.antwort_bis", { datum: formatDay(answerBy) }) : "";
  return row(
    t("beleg.wartet"),
    proof.link_found === null ? null : el("p", {}, t(proof.link_found ? "beleg.link_gefunden" : "beleg.link_schauen")),
    el("p", {}, t(next.do === "wait_for_call" ? "beleg.termin" : "beleg.team"), " ", by),
  );
}

/** Drei Wege zur Wahl. Beim Beginnen speichert die Seite zuerst den Namen, denn um ihn geht es. */
function chooseWay(t, begin) {
  const way = (method, content, label, read) =>
    el(
      "details",
      { name: "p-way", class: "p-way" },
      el(
        "summary",
        {},
        el("span", {}, el("strong", {}, t(`weg.${method}`)), el("small", {}, t(`weg.${method}_fuer`))),
        el("span", { class: "p-badge" }, t(`weg.${method}_dauer`)),
      ),
      formOf([el("p", {}, t(`weg.${method}_text`)), content], label, (form) => begin(form, { method, ...read() })),
    );
  const address = el("input", { type: "email", maxlength: 254, required: true });
  const page = el("input", { type: "url", maxlength: 500, required: true, placeholder: "https://" });
  const place = el(
    "select",
    { required: true },
    el("option", { value: "" }, t("weg.ort_waehlen")),
    PLACES.map((name) => el("option", { value: name }, t(`weg.ort.${name}`))),
  );
  return el(
    "div",
    { class: "p-ways-to" },
    way("org_email", field(t("weg.org_email_feld"), address, { hint: t("weg.org_email_hinweis"), name: "address" }), t("mail.senden"), () => ({
      address: address.value.trim(),
    })),
    way(
      "back_link",
      [field(t("weg.ort"), place, { name: "place" }), field(t("weg.back_link_feld"), page, { name: "address" })],
      t("schritt.weiter"),
      () => ({
        place: place.value,
        address: page.value.trim(),
      }),
    ),
    way("call", null, t("weg.call_knopf"), () => ({})),
  );
}

// Zwei schwache Belege aus verschiedenen Quellen genügen, ein schwacher allein nicht. Die Seite sagt es, bevor jemand umsonst wartet.
const handedIn = (proofs) => proofs.filter((proof) => ["wait_for_team", "wait_for_call"].includes(proof.next?.do));
const isEnough = (proofs) => handedIn(proofs).some((proof) => proof.strength === "strong") || handedIn(proofs).length > 1;
const isHalf = (proofs) => handedIn(proofs).length > 0 && !isEnough(proofs);

// ---- Zusammen --------------------------------------------------------------------------------------------------------------------------------------------

/**
 * @param {(key: string, values?: object) => string} t
 * @param {object} member
 * @returns {HTMLElement[]} eine Karte oder zwei, die sich selbst laden
 */
export function personCards(t, member) {
  const profilePlace = el("div", {});
  const proofPlace = el("div", {});
  let profile = null;
  let loading = null; // beide Karten brauchen dasselbe Profil
  const readProfile = async () => {
    loading ??= call("GET", "/profile");
    loading.catch(() => {
      loading = null;
    });
    profile = await loading;
  };
  /** Speichert das Profil. Stimmt der Name nicht, steht der Grund bei seinem Feld in `host`, und es kommt false zurück. */
  const save = async (values, host) => {
    try {
      profile = await call("PUT", "/profile", { ...values, revision: profile.revision });
    } catch (error) {
      if (error.field !== "display_name") throw error;
      showError(host, error, t("profil.name_falsch"));
      return false;
    }
    loading = Promise.resolve(profile);
    session({ renew: true }).catch(() => {}); // der Name oben rechts
    drawProfile();
    return true;
  };
  const saveAndSay = async (values, form) => {
    const isSaved = await save(values, form);
    if (isSaved) announce(t("profil.gespeichert"));
    return isSaved;
  };

  const isTeam = member.role === "team";
  const canConfirm = !isTeam && fromStage(2);
  const viewProfile = () => (isTeam ? [teamName(t, profile, saveAndSay)] : showProfile(t, profile, edit).filter(Boolean));
  const drawProfile = () => {
    toCard(profilePlace);
    clear(profilePlace).append(...viewProfile());
  };
  function edit() {
    const form = editProfile(t, profile, {
      async save(values, host) {
        if ((await saveAndSay(values, host)) && canConfirm) drawProofs();
      },
      cancel: drawProfile,
    });
    clear(profilePlace).append(form);
    form.querySelector("input").focus();
  }

  function viewProofs({ items, answer_by: answerBy }) {
    const isConfirmed = items.some((proof) => proof.status === "confirmed");
    const isWaiting = isEnough(items);
    const isInvited = items.some((proof) => proof.next?.do === "enter_name");
    const isBegun = items.some((proof) => ["enter_code", "set_link"].includes(proof.next?.do));
    const names = isNamed(t, profile) || isInvited ? null : nameFields(t, profile);
    const giveName = () => {
      const { node, read } = nameFields(t, profile);
      return formOf(node, t("schritt.weiter"), async (form) => {
        if (await save(read(), form)) await showStep();
      });
    };
    const begin = async (_form, proof) => {
      if (names) {
        const wanted = names.read();
        if (wanted.display_name.trim().length < 2) {
          showError(names.node, { field: "display_name" }, t("beleg.zuerst_name"));
          return;
        }
        if (!(await save(wanted, names.node))) return;
      }
      await call("POST", "/verifications", proof);
      await showStep();
    };
    const choice = [names?.node, el("h3", {}, t("beleg.waehlen")), chooseWay(t, begin)];
    return [
      el("p", {}, t(isConfirmed ? "beleg.ist_bestaetigt" : "beleg.warum")),
      items.length
        ? el(
            "ul",
            { class: "p-proofs" },
            items.map((proof) => showProof(t, proof, { answerBy, giveName, refresh: showStep })),
          )
        : null,
      isHalf(items) ? el("p", { class: "hinweis" }, t("beleg.noch_einer")) : null,
      isConfirmed || isWaiting || isInvited || isBegun
        ? el("details", {}, el("summary", {}, t(isConfirmed ? "beleg.erneuern" : isBegun ? "beleg.andere_adresse" : "beleg.anderer_weg")), ...choice)
        : choice,
    ]
      .flat()
      .filter(Boolean);
  }
  const drawProofs = () =>
    patiently(
      proofPlace,
      async () => {
        const [proofs] = await Promise.all([call("GET", "/verifications"), readProfile()]);
        return proofs;
      },
      viewProofs,
    );

  /** Lädt neu und geht zum obersten Beleg, dort geht es weiter. Der Knopf von eben ist weg. */
  async function showStep() {
    await drawProofs();
    const first = proofPlace.querySelector(".p-proof");
    if (!first) return;
    first.tabIndex = -1;
    first.focus();
  }

  patiently(profilePlace, readProfile, viewProfile);
  if (canConfirm) drawProofs();
  const card = (id, title, content) =>
    el("section", { class: "p-card", id, "aria-labelledby": `${id}-titel` }, el("h2", { id: `${id}-titel` }, title), content);
  return [
    canConfirm ? card("person", t(member.verified ? "beleg.titel_bestaetigt" : "beleg.titel"), proofPlace) : null,
    card("profil", t(isTeam ? "profil.titel_team" : "profil.titel"), profilePlace),
  ].filter(Boolean);
}
