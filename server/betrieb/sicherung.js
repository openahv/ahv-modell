// Befehle rund um die Sicherung. Der Weg durch ein Zurückspielen steht Schritt für Schritt in zurueckspielen.md.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { pathToFileURL } from "node:url";
import { audit } from "../src/kern/index.js";
import { compareLists, forgetGone, goneEntries, NO_MAIL, takeOver } from "../src/kern/loeschliste.js";
import { listCopies, loadInto, newestList, newKeyPair, readCopy, secretKey, Unusable } from "../src/kern/sicherung.js";
import { BY_ITSELF } from "../src/konten/aufraeumen.js";
import { OPERATOR } from "../src/konten/entscheide.js";
import { copyNow, noteCopy } from "../src/konten/nachtkopie.js";
import { applyList } from "../src/konten/wiederherstellen.js";
import { openLink } from "../src/oeffentlich/sperre.js";
import { clock, db, secondDb } from "../src/plattform/index.js";
import { sqliteDriver } from "../src/plattform/sqlite.js";
import { Refused } from "./abbruch.js";
import { brakesInWords, inNumbers, inWords } from "./konten.js";

const STORAGE = ["OPENAHV_ABLAGE", "OPENAHV_ABLAGE_KENNUNG", "OPENAHV_ABLAGE_SCHLUESSEL"];
const practiceKey = (folder) => join(folder, "schluessel-zum-ueben.txt");

// ---- Riegel ---------------------------------------------------------------------------------------------------------------------------------

const gate = () => secondDb.one("SELECT is_open, reason, changed_at FROM gate WHERE id = 1");
const setGate = (open, reason) =>
  secondDb.run("UPDATE gate SET is_open = ?, reason = ?, changed_at = ? WHERE id = 1", open, reason.slice(0, 200), clock.now());

/** @returns {Promise<string>} seit wann er zu ist */
async function closedGate() {
  const { is_open, changed_at } = (await gate()) ?? {};
  if (is_open !== 0) throw new Refused("Zuerst den Riegel schliessen: npm run befehl -- riegel-zu «Grund»");
  return changed_at;
}

/** Steht im Protokoll der Hauptdatenbank, dass dies geschah, seit der Riegel zuging? */
const since = async (time, ...actions) =>
  (await db.value("SELECT 1 FROM audit_log WHERE action IN (SELECT value FROM json_each(?)) AND at >= ? LIMIT 1", JSON.stringify(actions), time)) !==
  null;

// ---- Nach dem Zurückspielen -----------------------------------------------------------------------------------------------------------------

const NAMES = {
  erased: "gelöscht",
  editions_erased: "Fassungen gelöscht",
  hidden: "verborgen",
  withdrawn: "zurückgezogen",
  link_closed: "geheimer Link geschlossen",
  blocked: "gesperrt",
  team_ended: "nicht mehr im Team",
  revoked: "Bestätigung entzogen",
  renamed: "neuer Name",
  factor_removed: "Passkey oder App entfernt",
  password_gone: "altes Passwort",
  codes_gone: "alte Ersatzcodes",
  mail_changed: "neue Mail-Adresse",
};

/** Wendet die Liste an und sagt, was das Team danach tun muss. */
async function cleanUp({ say, closedAt }) {
  const found = await applyList(closedAt);
  const words = Object.entries(found)
    .filter(([, count]) => count)
    .map(([what, count]) => `${NAMES[what]} ${count}`);
  say(`Löschliste angewendet: ${words.join(", ") || "sie ist leer"}.`);
  say("Alle Sitzungen, geheimen Links, offenen Einladungen und wartenden Mails sind aus. Jede Person meldet sich neu an.");
  await compareLists();
  const hidden = await db.all(
    "SELECT DISTINCT d.code FROM edition e JOIN document d ON d.id = e.document_id WHERE e.reason_code = 'zurueckgespielt' ORDER BY 1",
  );
  const people = await db.value("SELECT count(*) FROM profile WHERE hidden_rule = 'zurueckgespielt'");
  if (hidden.length) say(`Wieder verborgen, das Team entscheidet neu: ${hidden.map((row) => row.code).join(", ")}`);
  if (people) say(`Verborgene Profile, das Team entscheidet neu: ${people}`);
  const links = await db.all(
    "SELECT d.code FROM link_gate g JOIN document d ON d.id = g.document_id WHERE g.rule = 'zurueckgespielt' ORDER BY d.code",
  );
  if (links.length)
    say(`Geheime Links, die das Team geschlossen hatte: ${links.map((row) => row.code).join(", ")}. Sie bleiben zu, bis jemand neu entscheidet.
Steht die Meldung dazu nicht mehr in der Verwaltung, öffnet «link-zulassen» den Link wieder.`);
  const renamed = (await goneEntries("renamed")).length;
  if (renamed) say(`Neuer Name: ${renamed} Personen. War er noch nicht in der Kopie, bekommen sie eine Mail und bestätigen sich neu.`);
  const lost = await db.all(
    "SELECT m.id, p.display_name FROM member m JOIN auth_user u ON u.id = m.id JOIN profile p ON p.member_id = m.id WHERE instr(u.email, ?) > 0",
    NO_MAIL,
  );
  if (lost.length) {
    say(
      `\nDiese Personen haben seither ihre Mail-Adresse geändert, und die neue kennt niemand mehr. Mit Fingerabdruck, Gesicht oder PIN kommen sie hinein`,
    );
    say("und tragen sie neu ein. Die andern melden sich, dann hilft «konto-adresse».");
    for (const { id, display_name } of lost) say(`  ${id}  ${display_name}`);
  }
  say(`\nNotbremsen, so wie damals: ${await brakesInWords()}. War vorhin eine davon AUS, bitte wieder ausschalten.`);
  const sample = await db.all("SELECT code, title FROM document WHERE public_edition IS NOT NULL ORDER BY updated_at DESC LIMIT 3");
  say(`\nStichprobe. Stimmt das ungefähr?\n  ${await inNumbers()}`);
  for (const { code, title } of sample) say(`  ${code}  ${title}`);
  say("\nWenn ja: npm run befehl -- riegel-auf (mit demselben --wo)");
}

// ---- Zurückspielen --------------------------------------------------------------------------------------------------------------------------

/** Auf dem Laptop kommt die alte Hauptdatenbank zur Seite, und eine leere entsteht. Die zweite bleibt stehen, genau wie im Ernstfall. */
function freshLocalFile(environment, folder) {
  const name = "openahv.sqlite";
  const old = join(folder, `alt-${clock.now().slice(0, 19).replace(/:/g, "-")}`);
  environment.driver.raw.close();
  mkdirSync(old, { recursive: true });
  for (const end of ["", "-wal", "-shm"])
    if (existsSync(join(folder, name + end))) {
      try {
        renameSync(join(folder, name + end), join(old, name + end));
      } catch {
        throw new Refused("Die Datenbank ist noch in Gebrauch. Beenden Sie zuerst «npm run dev».");
      }
    }
  const raw = new DatabaseSync(join(folder, name));
  raw.exec("PRAGMA foreign_keys = ON");
  environment.driver = sqliteDriver(raw);
  return {
    old,
    /** Daran erkennt «npm run dev» die Fassung der Tabellen. */
    keepVersion() {
      const before = new DatabaseSync(join(old, name), { readOnly: true });
      raw.exec(`PRAGMA user_version = ${before.prepare("PRAGMA user_version").get().user_version}`);
      before.close();
    },
  };
}

/** Die zweite Datenbank ist erst ganz da, wenn der Riegel drinsteht. Er kommt beim Einspielen als Letztes. */
const hasGate = () => gate().then(Boolean, () => false);
async function loadSecond(second) {
  await loadInto(secondDb, { ...second, tables: second.tables.map((entry) => (entry.name === "gate" ? { ...entry, rows: [] } : entry)) });
  await secondDb.run("INSERT INTO gate (id, is_open, reason, changed_at) VALUES (1, 0, 'Zurückspielen', ?)", clock.now());
}

/** Entstand sie erst nach der Kopie? Dann hat jemand sie eben angelegt, samt Tabellen, und sie weiss nichts von früher. */
const isYounger = async (time) =>
  (await secondDb.value("SELECT strftime('%Y-%m-%dT%H:%M:%fZ', min(applied_at)) FROM d1_migrations").catch(() => null)) > time;

const isEmpty = async (target) =>
  (await target.value(
    "SELECT count(*) FROM sqlite_master WHERE name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\'",
  )) === 0;

const refusedIfUnusable = (error) => {
  throw error instanceof Unusable ? new Refused(error.message) : error;
};

/** Sucht die gewünschte oder die neuste Kopie, fragt nach dem geheimen Schlüssel und öffnet sie. */
async function openCopy({ wanted, askSecret, say, where, folder }) {
  const all = await listCopies({ check: true });
  if (!all.length) throw new Refused("Im Speicher liegt keine vollständige Kopie.");
  if (wanted && !all.some((entry) => entry.folder === wanted))
    throw new Refused("Diese Kopie gibt es nicht. Welche es gibt, zeigt: npm run befehl -- kopien");
  const copy = all.find((entry) => entry.ours && (!wanted || entry.folder === wanted));
  if (!copy)
    throw new Refused(
      "Diese Kopie hat nicht unser Server gemacht, oder jemand hat sie verändert. Meistens ist das Geheimnis des Servers falsch eingefügt.",
    );
  const foreign = wanted ? 0 : all.indexOf(copy);
  if (foreign) say(`Achtung: ${foreign} neuere Kopien hat nicht unser Server gemacht. Sie zählen nicht. Hat jemand Fremdes den Zugang zum Speicher?`);
  const rows = Object.entries(copy.rows).reduce((sum, [name, count]) => sum + (name.startsWith("main.") ? count : 0), 0);
  say(`Kopie vom ${inWords(copy.finished_at)}, ${rows} Zeilen.`);
  const practice = where === "lokal" && existsSync(practiceKey(folder));
  if (practice) say(`Zum Üben steht der geheime Schlüssel in ${practiceKey(folder)}. Die ganze Zeile kopieren und hier einfügen.`);
  const line = await askSecret("Geheimer Schlüssel für die Kopien, beginnt mit «openahv-kopie-»: ");
  const key = await secretKey(line || !practice ? line : readFileSync(practiceKey(folder), "utf8")).catch(() => {
    throw new Refused("Das ist kein geheimer Schlüssel für die Sicherung.");
  });
  const opened = (promise) =>
    promise.catch((error) => {
      if (error.code === "ERR_JWE_DECRYPTION_FAILED") throw new Refused("Dieser Schlüssel öffnet die Kopie nicht. Gehört er zur anderen Person?");
      refusedIfUnusable(error);
    });
  const content = await opened(readCopy(copy.folder, key));
  // Auch die Löschliste liegt für sich allein im Speicher, und meistens ist sie neuer als die Kopie
  const alone = await opened(newestList(key));
  say("Die Kopie ist echt, vollständig und lesbar.");
  return {
    copy,
    main: content.main,
    list: alone && alone.finished_at >= copy.finished_at ? alone : { finished_at: copy.finished_at, second: content.second },
  };
}

async function restore({ args: [wanted], ask, askSecret, say, where, environment, folder }) {
  const { copy, main, list } = await openCopy({ wanted, askSecret, say, where, folder });
  say("Alles, was nach dieser Kopie geschah, ist verloren.");
  if (where !== "lokal" && !(await isEmpty(db)))
    throw new Refused("Die Hauptdatenbank ist nicht leer. Eine Kopie kommt immer in eine neue, siehe zurueckspielen.md, Weg B.");
  const alone = await isEmpty(secondDb);
  if (!alone && !(await hasGate()))
    throw new Refused(
      "Die zweite Datenbank ist nur halb gefüllt, ein früherer Versuch brach ab. Bitte auch für sie eine neue anlegen, Weg B, Schritt 3.",
    );
  if ((await ask(`Jetzt einspielen, Ort: ${where}? (ja/nein) `)).trim() !== "ja") throw new Refused("Nichts geändert.");
  const local = where === "lokal" ? freshLocalFile(environment, folder) : null;

  // Die zweite Datenbank zuerst: Gibt es sie noch, ist sie neuer als jede Kopie und bleibt. Dann der Riegel, erst danach die Hauptdatenbank
  if (alone) await loadSecond(list.second);
  const young = !alone && (await isYounger(copy.finished_at));
  if (young) {
    const { columns, rows } = list.second.tables.find((entry) => entry.name === "stop_list");
    await takeOver(rows.map((row) => Object.fromEntries(columns.map((column, index) => [column, row[index]]))));
  }
  say(
    alone || young
      ? `Die zweite Datenbank ist neu. Die Löschliste kommt darum auch aus dem Speicher, vom ${inWords(list.finished_at)}.`
      : "Die zweite Datenbank gibt es noch. Ihre Löschliste ist neuer als die Kopie und gilt.",
  );
  await setGate(false, "Zurückspielen");
  const { rows: loaded, loose } = await loadInto(db, main);
  say(`${loaded} Zeilen eingespielt.${loose ? ` ${loose} fehlen, weil während der Kopie etwas dazukam oder gelöscht wurde.` : ""}`);
  await noteCopy(copy.finished_at);
  if (local) {
    local.keepVersion();
    say(`Die bisherige Datenbank liegt in ${local.old}`);
  }
  await cleanUp({ say, closedAt: await closedGate() });
}

/** Spielt eine Kopie im Arbeitsspeicher ein, mit allem, was dazugehört. Weder die Datenbank noch der Speicher ändern sich. */
async function tryOut({ args: [wanted], askSecret, say, where, environment, folder }) {
  const { copy, main, list } = await openCopy({ wanted, askSecret, say, where, folder });
  const memory = () => {
    const raw = new DatabaseSync(":memory:");
    raw.exec("PRAGMA foreign_keys = ON");
    return sqliteDriver(raw);
  };
  Object.assign(environment, { driver: memory(), secondDriver: memory() });
  await loadSecond(list.second);
  const { rows, loose } = await loadInto(db, main);
  const wantedRows = Object.entries(copy.rows).reduce((sum, [name, count]) => sum + (name.startsWith("main.") ? count : 0), 0);
  if (rows + loose !== wantedRows) say(`Achtung: ${wantedRows} Zeilen stehen im Verzeichnis, ${rows} liessen sich einspielen.`);
  await applyList(clock.now());
  await compareLists();
  say(`Sie lässt sich einspielen: ${await inNumbers()}. Die Löschliste ist vom ${inWords(list.finished_at)} und passt dazu.`);
  say("Geändert hat sich nichts, alles lief nur im Arbeitsspeicher.");
}

export const commands = {
  "riegel-zu": {
    args: "<grund>",
    what: "schliesst die Plattform ganz. Lesen geht weiter, sonst nichts",
    async run({ args, say }) {
      const reason = args.join(" ").trim();
      if (!reason) throw new Refused("Es fehlt der Grund.");
      const { is_open, changed_at } = (await gate()) ?? {};
      if (is_open === 0) return say(`Der Riegel ist schon zu, seit ${inWords(changed_at)}.`);
      await setGate(false, reason);
      await db.batch([audit(OPERATOR, "gate.close", "riegel", reason)]).catch(() => {}); // Die Hauptdatenbank kann gerade kaputt sein
      say("Der Riegel ist zu. Die Seite zeigt nur noch, was gebaut ist, und nichts läuft von selbst.");
    },
  },
  "riegel-auf": {
    what: "öffnet sie wieder, wenn die Löschliste zur Datenbank passt",
    async run({ say }) {
      const closedAt = await closedGate();
      // Das Schliessen steht im Protokoll. Fehlt es dort, kam die Hauptdatenbank seither von früher zurück, und alte Sitzungen und Links lebten wieder
      if (!(await since(closedAt, "gate.close", "backup.restored")))
        throw new Refused("Die Datenbank wurde zurückgesetzt, seit der Riegel zu ist. Zuerst: npm run befehl -- nach-ruecksprung");
      await compareLists().catch((error) => {
        throw new Refused(`${error.message}\nZuerst: npm run befehl -- nach-ruecksprung`);
      });
      await setGate(true, "");
      await db.batch([audit(OPERATOR, "gate.open", "riegel", "die Löschliste passt zur Datenbank")]);
      say("Der Riegel ist offen.");
    },
  },
  "loeschungen-zuruecknehmen": {
    args: "<seit>",
    what: "nur nach einem Fehler, vor dem Zurücksetzen: Was der Server seit diesem Zeitpunkt selbst löschte, darf zurückkommen",
    async run({ args: [start = ""], ask, say }) {
      const closedAt = await closedGate();
      if (Number.isNaN(Date.parse(start))) throw new Refused("Es fehlt der Zeitpunkt, zum Beispiel 2027-03-01T14:35:00+01:00");
      if (await since(closedAt, "backup.restored"))
        throw new Refused(
          "Dafür ist es hier zu spät. Die Datenbank ist schon zurückgesetzt und weiss nicht mehr, wer was löschte. Geht mit der Kennung aus Schritt 5 zurück, führt dann diesen Befehl aus und danach nochmals Schritt 5.",
        );
      const from = new Date(start).toISOString();
      const log = await db.all("SELECT substr(object, 7) AS id, reason FROM audit_log WHERE action = 'account.erase' AND at > ?", from);
      const accounts = new Map(log.map(({ id, reason }) => [id, reason]));
      const erased = (await goneEntries("erased")).filter((entry) => entry.at > from).map((entry) => entry.subject);
      const byServer = erased.filter((id) => Object.values(BY_ITSELF).includes(accounts.get(id)));
      const things = erased.filter((id) => !accounts.has(id));
      say(`Seit ${inWords(from)} gelöscht:`);
      say(`  ${erased.length - byServer.length - things.length} Konten auf Wunsch der Person. Sie bleiben gelöscht`);
      say(
        `  ${byServer.length} Konten vom Server selbst${byServer.length ? `: ${[...new Set(byServer.map((id) => accounts.get(id)))].join(", ")}` : ""}`,
      );
      say(`  ${things.length} Vorschläge, Notizen oder Meldungen. Wer sie löschte, steht nirgends`);
      const back = [];
      for (const [what, ids] of [
        ["Dürfen diese Konten zurückkommen?", byServer],
        ["Dürfen auch diese Vorschläge, Notizen und Meldungen zurückkommen? Darunter ist auch, was Menschen selbst löschten.", things],
      ])
        if (ids.length && (await ask(`${what} (ja/nein) `)).trim() === "ja") back.push(...ids);
      if (!back.length) throw new Refused("Nichts geändert.");
      for (const id of back) await forgetGone(id, "erased");
      await db.batch([audit(OPERATOR, "list.forget", "loeschliste", `${back.length} Einträge seit ${from}`)]);
      say(`${back.length} Einträge gestrichen. Jetzt zurücksetzen, sonst sind sie weiterhin weg.`);
    },
  },
  "link-zulassen": {
    args: "<kennung des entwurfs>",
    what: "lässt den geheimen Link zu einem Entwurf wieder zu, wenn nach dem Zurückspielen die Meldung dazu fehlt",
    async run({ args: [code = ""], say }) {
      await openLink(code.toUpperCase(), OPERATOR, { reason: "die Meldung dazu fehlt nach dem Zurückspielen, per Befehl" }).catch((error) => {
        if (error.code === "not_found")
          throw new Refused("Diesen Entwurf gibt es nicht. Es fehlt die Kennung, zum Beispiel K7M2QX, oder sie stimmt nicht.");
        throw error.code === "conflict" ? new Refused("Dieser Link ist nicht geschlossen.") : error;
      });
      say("Der Link ist wieder zugelassen. Die Person bekommt eine Mail und schaltet ihn an ihrem Arbeitsplatz ein.");
    },
  },
  "nach-ruecksprung": {
    what: "räumt nach «wrangler d1 time-travel» auf: Sitzungen aus, Löschliste anwenden",
    async run(tools) {
      await cleanUp({ ...tools, closedAt: await closedGate() });
    },
  },

  kopien: {
    needs: STORAGE,
    what: "zeigt, welche Kopien im Speicher liegen",
    async run({ say }) {
      const copies = await listCopies();
      for (const { folder, finished_at, rows } of copies)
        say(
          `${folder}  fertig ${inWords(finished_at)}, ${rows["main.member"]} Konten, ${rows["main.document"]} Dokumente, ${rows["main.edition"]} Fassungen`,
        );
      if (!copies.length) say("Keine vollständige Kopie.");
    },
  },
  "kopie-machen": {
    what: "macht jetzt eine Kopie, auf der echten Seite in der nächsten Stunde",
    async run({ say, where }) {
      if (where !== "lokal") {
        await db.run("UPDATE job_run SET last_ok_at = NULL WHERE name = 'sicherung'");
        return say("Bestellt. Der Server macht sie beim nächsten Lauf, immer sieben Minuten nach der vollen Stunde.");
      }
      const { folder } = await copyNow();
      say(`Fertig: ${folder}`);
    },
  },
  "kopie-pruefen": {
    args: "[kopie]",
    needs: [...STORAGE, "OPENAHV_GEHEIMNIS"],
    offline: (where) => where !== "lokal", // Die echte Datenbank fasst dieser Befehl gar nicht erst an
    what: "spielt die neuste oder eine bestimmte Kopie zur Probe im Arbeitsspeicher ein. Ändert nichts. Einmal im Monat",
    run: tryOut,
  },
  zurueckspielen: {
    args: "[kopie]",
    needs: [...STORAGE, "OPENAHV_GEHEIMNIS"],
    what: "spielt die neuste oder eine bestimmte Kopie in eine leere Datenbank ein. Zuerst zurueckspielen.md lesen",
    run: restore,
  },

  schluessel: {
    args: "<name>",
    offline: true,
    what: "macht für eine Person ein neues Paar Schlüssel für die Sicherung",
    async run({ args: [name], say }) {
      const pair = await newKeyPair(name ?? "").catch((error) => {
        throw new Refused(error.message);
      });
      say(
        `1. Diese Zeile ist geheim. Sie kommt nur in den Passwortspeicher dieser Person, unter dem Namen «OpenAHV Sicherung»:\n\n  ${pair.secret}\n`,
      );
      say(
        `2. Diese Zeile ist öffentlich. Sie kommt in server/wrangler.jsonc nach OPENAHV_KOPIE_FUER, mehrere mit Komma getrennt:\n\n  ${pair.open}\n`,
      );
      say("Danach dieses Fenster schliessen. Ohne die geheime Zeile kann niemand die Kopien öffnen, auch wir nicht.");
    },
  },
  "ueben-einrichten": {
    what: "richtet auf diesem Laptop alles ein, um das Zurückspielen zu üben: Speicher, Schlüssel, eine erste Kopie",
    async run({ say, where, environment, folder }) {
      if (where !== "lokal") throw new Refused("Geübt wird nur auf dem Laptop.");
      const path = join(folder, "geheim.json");
      const secrets = JSON.parse(readFileSync(path, "utf8"));
      if (!existsSync(practiceKey(folder))) {
        const pair = await newKeyPair("ueben");
        writeFileSync(practiceKey(folder), `${pair.secret}\n`, { mode: 0o600 });
        Object.assign(secrets, { OPENAHV_ABLAGE: pathToFileURL(join(folder, "ablage/")).href, OPENAHV_KOPIE_FUER: pair.open });
        writeFileSync(path, JSON.stringify(secrets), { mode: 0o600 });
      }
      Object.assign(environment.secrets, secrets);
      const copy = await copyNow();
      say(`Bereit. Die erste Kopie heisst ${copy.folder} und liegt in ${join(folder, "ablage")}.`);
      say("Weiter geht es in betrieb/zurueckspielen.md unter «Üben».");
    },
  },
};
