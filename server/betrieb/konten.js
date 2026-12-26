// Befehle rund um Konten. Alles andere entscheidet das Team in der Verwaltung. Diese hier braucht es, wenn dort noch niemand ist oder niemand mehr
// hineinkommt.

import { audit } from "../src/kern/index.js";
import { compareLists, rememberGone } from "../src/kern/loeschliste.js";
import { mailWorks } from "../src/konten/bibliothek.js";
import { cleanMail } from "../src/konten/codes.js";
import { createInvitation } from "../src/konten/einladen.js";
import { event } from "../src/konten/ereignisse.js";
import { pageUrl } from "../src/konten/mails.js";
import { lastCopy } from "../src/konten/nachtkopie.js";
import { decidePerson, LONGEST_REASON, OPERATOR } from "../src/konten/entscheide.js";
import { clock, db, queueMail, secondDb } from "../src/plattform/index.js";
import { switchStep } from "../src/rahmen/schalter.js";
import { Refused } from "./abbruch.js";

const time = new Intl.DateTimeFormat("de-CH", { timeZone: "Europe/Zurich", dateStyle: "long", timeStyle: "short" });
export const inWords = (text) => (text ? time.format(new Date(text)) : "noch nie");

/** Zahlen zum Vergleichen, vor und nach dem Zurückspielen. */
export async function inNumbers() {
  const { members, documents, editions } = await db.one(
    "SELECT (SELECT count(*) FROM member) AS members, (SELECT count(*) FROM document WHERE deleted_at IS NULL) AS documents, (SELECT count(*) FROM visible_edition) AS editions",
  );
  return `${members} Konten, ${documents} Dokumente, ${editions} öffentliche Fassungen`;
}

export const brakesInWords = async () =>
  (await db.all("SELECT name, is_on FROM switch ORDER BY name")).map((entry) => `${entry.name} ${entry.is_on ? "an" : "AUS"}`).join(", ");

async function accountOf(address) {
  const row = await db.one(
    "SELECT m.id, m.role, m.status, u.email FROM member m JOIN auth_user u ON u.id = m.id WHERE u.email = ?1 OR m.id = ?1",
    cleanMail(address ?? ""),
  );
  if (!row) throw new Refused("Zu dieser Adresse gibt es kein Konto.");
  return row;
}

async function decide(decision, [address, ...words], done, { say }) {
  const reason = words.join(" ").trim();
  if (!reason) throw new Refused("Es fehlt der Grund. Er geht wörtlich in die Mail an die Person und steht im Protokoll, bitte ohne Namen.");
  if (reason.length > LONGEST_REASON) throw new Refused(`Der Grund hat ${reason.length} Zeichen, höchstens ${LONGEST_REASON} passen in die Mail.`);
  const { id } = await accountOf(address);
  await decidePerson(id, { decision, reason }, OPERATOR).catch((error) => {
    throw error.code === "conflict" ? new Refused("Das ist schon so.") : error;
  });
  say(done);
}

async function setSwitch(on, { say }) {
  const before = await db.value("SELECT is_on FROM switch WHERE name = 'sign_in'");
  if (before === (on ? 1 : 0)) throw new Refused(`Die Anmeldung ist schon ${on ? "offen" : "zu"}.`);
  await db.batch([switchStep("sign_in", on, OPERATOR.id), audit(OPERATOR, "switch.set", "schalter:sign_in", `${on ? "an" : "aus"}, per Befehl`)]);
  say(on ? "Die Anmeldung ist offen. Wer vorher angemeldet war, ist es wieder." : "Die Anmeldung ist zu. Alle Sitzungen ruhen, lesen geht weiter.");
}

export const commands = {
  stand: {
    what: "zeigt, ob alles läuft: Riegel, Notbremsen, Zahlen, letzte Sicherung",
    async run({ say }) {
      const gate = await secondDb.one("SELECT is_open, reason, changed_at FROM gate WHERE id = 1");
      const team = await db.value("SELECT count(*) FROM member WHERE role = 'team' AND status = 'active'");
      const failed = await db.all(
        "SELECT name, last_error, last_error_at FROM job_run WHERE last_error_at IS NOT NULL AND last_error_at > coalesce(last_ok_at, '') ORDER BY name",
      );
      say(`Riegel: ${gate?.is_open === 1 ? "offen" : `zu seit ${inWords(gate?.changed_at)}, ${gate?.reason || "ohne Grund"}`}`);
      say(`Notbremsen: ${await brakesInWords()}`);
      say(`Daten: ${await inNumbers()}. Im Team: ${team}`);
      say(`Letzte Sicherung: ${inWords(await lastCopy())}`);
      for (const { name, last_error, last_error_at } of failed) say(`Gescheitert: ${name}, ${inWords(last_error_at)}, ${last_error}`);
      await compareLists().then(
        () => say("Löschliste: stimmt mit der Datenbank überein"),
        (error) => say(`Löschliste: ${error.message}`),
      );
    },
  },

  "team-einladen": {
    args: "<mail>",
    what: "lädt eine Person ins Team ein und zeigt den Link für ihr Konto",
    async run({ args: [address], say }) {
      const email = cleanMail(address ?? "");
      if (!mailWorks(email)) throw new Refused("Es fehlt die Mail-Adresse, oder sie stimmt nicht.");
      if (await db.value("SELECT 1 FROM auth_user WHERE email = ?", email))
        throw new Refused(
          "Zu dieser Adresse gibt es schon ein Konto. Fürs Team braucht es ein eigenes mit einer anderen Adresse, denn wer freigibt, veröffentlicht nichts.",
        );
      await db.run("DELETE FROM invitation WHERE email = ? COLLATE NOCASE AND role = 'team'", email); // Eine zweite ersetzt die erste
      const { token, expires_at } = await createInvitation({ email, organisation: "OpenAHV", by: OPERATOR.id, role: "team" });
      say(
        `Diesen Link persönlich weitergeben, am besten im Gespräch oder in einem verschlüsselten Chat:\n\n  ${pageUrl(`/konto-erstellen#${token}`)}\n`,
      );
      say(`Er gilt bis ${inWords(expires_at)}, nur für ${email} und nur einmal. Beim Eröffnen kommt zusätzlich ein Code an diese Adresse.`);
    },
  },

  "team-beenden": {
    args: "<mail>",
    what: "nimmt jemandem die Rolle im Team, sofort und auf allen Geräten",
    async run({ args: [address], ask, say }) {
      const { id, role } = await accountOf(address);
      if (role !== "team") throw new Refused("Diese Person ist nicht im Team.");
      const others = await db.value("SELECT count(*) FROM member WHERE role = 'team' AND status = 'active' AND id <> ?", id);
      if (!others) say("Achtung: Danach ist niemand mehr im Team. Laden Sie gleich jemanden ein mit «team-einladen».");
      if ((await ask("Rolle beenden? (ja/nein) ")).trim() !== "ja") throw new Refused("Nichts geändert.");
      await db.batch([
        ["UPDATE member SET role = 'member' WHERE id = ?", id],
        ["DELETE FROM auth_session WHERE userId = ?", id],
        event(id, "sessions_ended", "Team OpenAHV"),
        audit(OPERATOR, "account.end_team", `konto:${id}`, "Rolle beendet, per Befehl"),
        queueMail("team_ended", { member: id }),
      ]);
      await rememberGone(id, "team_ended");
      say("Beendet. Die Person ist überall abgemeldet und hat ab jetzt ein gewöhnliches Konto.");
    },
  },

  "konto-sperren": {
    args: "<mail> <grund>",
    what: "sperrt ein Konto, auch eines im Team",
    run: ({ args, ...tools }) => decide("block", args, "Gesperrt. Herausgeben und Löschen geht für die Person weiterhin.", tools),
  },
  "konto-entsperren": {
    args: "<mail> <grund>",
    what: "hebt eine Sperre auf",
    run: ({ args, ...tools }) => decide("unblock", args, "Entsperrt.", tools),
  },
  "konto-abmelden": {
    args: "<mail> <grund>",
    what: "meldet ein Konto auf allen Geräten ab",
    run: ({ args, ...tools }) => decide("end_sessions", args, "Alle Geräte sind abgemeldet.", tools),
  },
  "konto-zuruecksetzen": {
    args: "<mail> <grund>",
    what: "nimmt einem Konto Passkeys, App und Passwort. Zuerst sicher sein, dass wirklich diese Person fragt",
    run: ({ args, ...tools }) =>
      decide(
        "reset_factors",
        args,
        "Zurückgesetzt. In 72 Stunden kann die Person unter «Ich komme nicht mehr hinein» mit dem Code aus der Mail neu beginnen.",
        tools,
      ),
  },

  "konto-adresse": {
    args: "<alte mail oder kennung> <neue mail>",
    what: "gibt einem Konto eine andere Mail-Adresse. Zuerst im Gespräch sicher sein, dass wirklich diese Person fragt",
    async run({ args: [before = "", after = ""], ask, say }) {
      const email = cleanMail(after);
      if (!mailWorks(email)) throw new Refused("Es fehlt die neue Adresse, oder sie stimmt nicht.");
      const { id, email: old } = await accountOf(before);
      const name = await db.value("SELECT display_name FROM profile WHERE member_id = ?", id);
      if ((await ask(`«${name}» bekommt statt ${old} die Adresse ${email}. (ja/nein) `)).trim() !== "ja") throw new Refused("Nichts geändert.");
      await db
        .batch([
          ["UPDATE auth_user SET email = ?, updatedAt = ? WHERE id = ?", email, clock.now(), id],
          ["DELETE FROM mail_code WHERE member_id = ?", id],
          ["DELETE FROM auth_token WHERE value = ?", id],
          event(id, "email_changed", "Team OpenAHV"),
          audit(OPERATOR, "account.change_mail", `konto:${id}`, "nach einem Gespräch mit der Person, per Befehl"),
        ])
        .catch((error) => {
          throw error.kind === "unique" ? new Refused("Zu dieser neuen Adresse gibt es schon ein Konto.") : error;
        });
      await rememberGone(id, "mail_changed");
      say("Die neue Adresse gilt. Hat die Person auch keinen Zugang mehr, danach «konto-zuruecksetzen».");
    },
  },

  "anmeldung-schliessen": { what: "schliesst die Anmeldung für alle, zum Beispiel bei einer Lücke", run: (tools) => setSwitch(false, tools) },
  "anmeldung-oeffnen": { what: "öffnet sie wieder. Das geht nur hier, weil auch das Team draussen ist", run: (tools) => setSwitch(true, tools) },
};
