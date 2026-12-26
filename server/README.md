# Server der Plattform

Fachleute können auf OpenAHV eigene Vorschläge rechnen, begründen und veröffentlichen. Dafür braucht es Konten, eine Datenbank und
diesen kleinen Server. Wer nur schaut oder rechnet, braucht ihn nicht. Fällt er aus, läuft die Webseite weiter wie bisher.

Heute ist alles ausgeschaltet. In `web/site.yaml` steht `plattform: aus`, und dann entsteht genau die bisherige Seite.

## Starten

```bash
uv sync --frozen && uv run python web/build.py     # einmal: die ganze Webseite nach web/dist
cd server && npm ci
npm run dev                                        # http://localhost:8140, die Seite fragt diesen Server
npm run vorschau                                   # dieselbe Seite, ein nachgestellter Server im Browser antwortet
```

Beide Befehle nehmen `-- --port 8129 --stufe 2` an. Mit `--neu` beginnt die Datenbank von vorn. Alle Personen und Vorschläge sind erfunden.

- **Mit `npm run dev`** steht unter `http://localhost:8140/lokal`, wer man mit einem Klick sein kann, welche Mails hinausgegangen wären und
  welche Aufgaben sonst von selbst laufen. Diese Seite gibt es nur auf dem Laptop.
- **Mit `npm run vorschau`** wählt man in der Leiste ganz oben, als wer man die Seite ansieht und welche Störung gerade gespielt wird. Der Code
  ist immer 123456. Die Seite `/muster` zeigt alle gemeinsamen Teile der Oberfläche.

Beide Server lassen dieselben Personen durch und lehnen dieselben Eingaben ab. Rechte und Formen kommen bei beiden aus `schnittstelle.yaml`.

Wer nur an der Oberfläche arbeitet, bringt eine Änderung mit `OPENAHV_PLATTFORM=vorschau OPENAHV_STUFE=3 uv run python web/plattform.py` in
die laufende Seite, das dauert zwei Sekunden. Wer am Server arbeitet, startet ihn nach einer Änderung neu. Nach einer Änderung am Modell rechnet `uv run python web/plattform_beispiele.py` die Zahlen der
Beispiele neu.

## Prüfen

| Befehl | Was er tut | Dauer |
|---|---|---|
| `npm test` | alle Tests in Node mit SQLite, auch die Teile der Oberfläche und der Vergleich beider Server | 1 bis 3 Minuten |
| `npm run test:seiten` | öffnet jede Seite in einem nachgebauten Browser, als fünf Personen, ohne Server und in einer Pause. `-- anmelden --text` nur eine, mit dem Text darauf | 1 Sekunde je Seite |
| `npm run test:d1` | die Fälle der Datenbank im echten Motor von D1, ohne Konto | 1 bis 2 Minuten |
| `npm run test:workerd` | der ganze Server in der Laufzeit von Cloudflare, ohne Konto | 20 Sekunden |
| `npm run test:gegenprobe` | lässt jede Regel der Datenbank einmal weg und schaut, ob ein Test es merkt | 30 Sekunden |
| `npm run ordnen` | bringt den Code in Form und meldet Fehler, `npm run pruefen` meldet nur | 1 Sekunde |
| `npm run erzeugen` | leitet `src/rahmen/aufrufe.js` neu aus `schnittstelle.yaml` ab | 1 Sekunde |

Jeder dieser Vorgänge endet von selbst, sobald er 2 GB Speicher braucht (`tests/hilfe/speicherwacht.js`). Auch ein einzelner Test hat die Wacht,
sobald er eine Seite (`happy-dom`) oder einen Server (`hilfe/server.js`) braucht: `node --test tests/browser/api.test.js`.
**Nie einen Knoten der Seite mit `assert.equal` vergleichen,** sondern `assert.ok(a === b)`: Scheitert der Vergleich, schreibt Node sonst den ganzen
Seitenbaum aus und füllt den Speicher, bis der Laptop abstürzt.

## Wo was steht

| Ort | Inhalt |
|---|---|
| `schnittstelle.yaml` | Jeder Aufruf mit Recht, Form, Grenze und Stufe. **Der Server leitet alle Prüfungen daraus ab.** Was hier nicht steht, gibt es nicht |
| `migrations/` | Die Tabellen und ihre Regeln. Die Datenbank verhindert selbst, dass etwas ohne Ja, ohne bestätigte Person oder ohne nachgerechnete Zahl öffentlich wird |
| `migrations-loeschliste/` | Eine zweite Datenbank. Sie merkt sich, was nach dem Zurückspielen einer Sicherung nicht wiederkommen darf |
| `src/rahmen/` | Verteilung der Anfragen, Prüfung der Formen, Fehler, Kopfzeilen, Notbremsen, Seiten mit Vorschau |
| `src/plattform/` | Datenbank, Mail, KI, Uhr, Zufall, geplante Aufgaben. **Nur hier steht etwas von Cloudflare** |
| `src/kern/` | Wer fragt, was darf die Person, Grenzen, Protokoll, Löschliste |
| `src/konten/`, `dokumente/`, `notizen/`, `oeffentlich/`, `ergebnisse/`, `grafiken/`, `chat/`, `meldungen/`, `verwaltung/` | Die Bausteine. Jeder beantwortet die Aufrufe mit seinem Namen in `x-part` |
| `werkzeuge/` | Ableitung der Aufrufe, erfundene Beispiele, Ausliefern |
| `tests/` | Je Ordner von `src/` einer, dazu `hilfe/` mit einem ganzen Server im Speicher |

## Wie eine Anfrage läuft

Jede Anfrage geht durch dieselben Schritte in derselben Reihenfolge. Ein Baustein kommt erst am Schluss an die Reihe und kann keinen
Schritt vergessen.

1. **Adresse.** Nur die eigene. Unter jeder anderen gibt es nichts, auch nicht unter der einer alten Auslieferung.
2. **Bremse.** 300 Anfragen je Anschluss und Minute, gezählt ohne Datenbank.
3. **Aufruf und Stufe.** Was noch nicht offen ist, antwortet wie etwas, das es nicht gibt.
4. **Herkunft.** Eine fremde Webseite kann nichts auslösen.
5. **Riegel und Notbremsen.**
6. **Person und Recht.**
7. **Form.** Pfad, Angaben, Grösse und Inhalt. Ein unbekanntes Feld ist ein Fehler.
8. **Grenze** je Konto oder Anschluss.
9. **Baustein.** In Tests und auf dem Laptop prüft der Server danach auch die Antwort gegen die Schnittstelle.

Fehlt zu einem Aufruf noch die Funktion, antwortet er mit 503 und der Kopfzeile `X-Kommt-Noch`.

## Einen Aufruf bauen

`src/notizen/` ist ganz gebaut und dient als Muster, samt `tests/notizen/`. Die Seite dazu ist `muster-notizen` in `web/`. Kurz gesagt geht es so:

```js
// src/notizen/index.js, gekürzt
import { rememberGone } from "../kern/loeschliste.js";
import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

export const routes = {
  // DELETE /notes/{id}, Recht «member», nur eigene. Alles bis hierher hat der Server schon geprüft.
  async deleteNote({ path, member }) {
    const own = await db.value("SELECT 1 FROM note WHERE id = ? AND owner_id = ? AND deleted_at IS NULL", path.id, member.id);
    if (!own) throw new ApiError("not_found");
    await rememberGone(path.id, "erased");
    await db.run("UPDATE note SET deleted_at = ?, body = ' ', anchor = '', … WHERE id = ? AND owner_id = ?", clock.now(), path.id, member.id);
  },
};
```

```js
// tests/notizen/notizen.test.js
const server = await newServer({ stage: 2 });
await addMember("p1");
const answer = await server.call("DELETE", "/notes/gibt-es-nicht-gibt-es", null, { cookie: await signIn("p1") });
assert.equal(answer.status, 404);
```

Im Test steht die Uhr still, bis er `advanceClock({ days: 1 })` aus `src/plattform/uhr.js` ruft. Vor jeder Frage an die Datenbank wartet der
Testserver kurz. So fällt auf, wenn zwei Anfragen zur selben Zeit einander überschreiben. Steht ein Aufruf, bekommt er Fälle in
`tests/browser/gleich.test.js`, damit der nachgestellte Server im Browser gleich antwortet.

Das bekommt jede Funktion, alles schon geprüft:

| Angabe | Inhalt |
|---|---|
| `path`, `query`, `body` | Teile der Adresse, Angaben nach dem Fragezeichen, Inhalt |
| `member` | die angemeldete Person mit `id`, `role`, `status`, `verified`, `fresh`. Null bei einem Besuch |
| `firstStep` | dieselbe Form, aber nur bei einer halben Anmeldung ohne zweiten Faktor. Dann ist `member` null, ausser bei Aufrufen mit dem Recht `first_step` |
| `connection` | Prüfwert des Anschlusses, jeden Tag ein anderer. Nie die IP-Adresse |
| `later(promise)` | Arbeit, die nach der Antwort weiterläuft, zum Beispiel ein Versand |
| `signal` | bricht ab, sobald die Person das Fenster schliesst. Gehört in jeden Aufruf der KI. Sicher erfährt es der Server nur, wenn die Antwort schon läuft: Bei Antworten Stück für Stück darum zuerst den Strom beginnen und erst darin die KI fragen |
| `header(name)`, `origin`, `call` | eine Kopfzeile, die eigene Adresse, der Eintrag aus der Schnittstelle |

Zurück kommt der Inhalt der Antwort, `undefined` heisst 204. Er enthält genau die Felder, die in der Schnittstelle stehen. In Tests und auf
dem Laptop gibt ein Feld zu viel oder zu wenig einen Fehler, damit nie aus Versehen etwas Privates mitgeht. Für einen anderen Status, eine
Kopfzeile oder ein Cookie gibt es `reply(…)`, für eine Antwort Stück für Stück `events(…)`, beide in `src/rahmen/antwort.js`. Fehler wirft man
mit `new ApiError("not_found")`, die Wörter stehen in der Schnittstelle unter `Error`.

- **Fremdes** gibt dieselbe Antwort wie etwas, das es nicht gibt. Darum steht in jeder Frage an die Datenbank die Person dabei. Ob jemandem ein
  Dokument gehört, sagt `ownerOf(id)` aus `src/dokumente/arbeitsfassung.js`.
- **Werte stehen nie im SQL-Text,** immer als Fragezeichen. Ein Test liest den Quelltext darauf durch. Gesucht wird mit
  `instr(lower(spalte), lower(?)) > 0`, denn D1 nimmt in `LIKE` höchstens 50 Bytes an.
- **Steuerzeichen kommen nicht in die Datenbank.** Die Verteilung macht aus U+000B einen Umbruch und nimmt die übrigen weg, bevor sie die Form
  prüft (`cleanAll()` in `web/static/js/plattform/zeichen.js`). Passwörter bleiben, wie sie sind. NUL und halbe Zeichen lehnt sie weiter ab.
- **Zweimal dasselbe ist kein Fehler.** Geht eine Antwort verloren, sendet der Browser nochmals. Neues trägt darum eine Kennung vom Browser, und wer
  dasselbe nochmals speichert, bekommt den gültigen Stand mit 200. Nur ein anderer Inhalt mit altem Stand gibt 409.
- **Ein Abgleich mit `since` greift 30 Sekunden zurück,** sonst fehlt für immer, was genau dazwischen gespeichert wurde. Der Browser übergeht, was er
  schon hat.
- **Welches Modell die Seite zeigt,** steht in `daten/plattform/modell.json`. Der Server liest es mit `files.json(…)`, der Browser mit
  `currentModel()`. Für Grafiken und Vorträge gibt es `modell-grafiken.json` mit einem eigenen Prüfwert, weil sie auch Reihen der
  Faktengrafiken zeigen: `siteModel("chart")` und `currentModel("chart")`.
- **Was zusammengehört, geschieht zusammen.** Es gibt keine Transaktion mit Fragen dazwischen, nur Bündel: `db.batch([step, step])`. Wer
  etwas schreibt, das zu einer fremden Handlung gehört, gibt darum einen Schritt zurück, zum Beispiel `audit(…)` und `queueMail(…)`.
- **Nichts Persönliches ins Protokoll.** Kein Name, keine Mail, kein Schlüssel, keine IP-Adresse. Die steht dem Baustein gar nicht zur
  Verfügung, er bekommt nur einen Prüfwert des Anschlusses, der jeden Tag ein anderer ist.
- **Eigene Aufgaben** meldet ein Baustein mit `task(name, every, run)` an, Mails, die warten dürfen, mit `queueMail(…)`.
- Was andere Bausteine abfragen können (`exportFor`, `noticesFor`, `cases`, `caseOf`), steht in `src/rahmen/bausteine.js`.

## Lebenslauf eines Vorschlags

Gilt gleich für eigene Grafiken und Folien.

| Zustand | Wer liest es? | Adresse ohne Nummer | Adresse mit Nummer | Liste, Vergleich, Suche |
|---|---|---|---|---|
| Entwurf, wartet | die Person, beim Warten auch das Team | wie vorher | gibt es nicht | nein |
| Öffentlich | alle | neuste Fassung | diese Fassung, bei alten mit Hinweis auf die neue | nur die neuste |
| Zurückgezogen, alle Fassungen | alle | nur ein Hinweis mit Datum | Text und Zahlen mit Warnband | nein |
| Verborgen, alle Fassungen | Person und Team | «zurzeit nicht sichtbar» | gleich | nein |
| Gelöscht, die Nummer kommt nie wieder | niemand | «gelöscht am …», Status 410 | gleich | nein |

Eine neue Fassung erscheint sofort, wenn Titel, Person und Einstellungen gleich bleiben und nur der Text anders ist. Alles andere wartet auf
das Team, ebenso jede Fassung nach einem Ablehnen, Verbergen oder Zurückziehen. **Zahlen des Modells schickt der Browser der Fachperson nie mit.** Eine Person
im Team rechnet den Vorschlag beim Freigeben nach, und nur dieses Ergebnis steht auf der Seite.

Zurückziehen trifft auch eine Fassung, die noch wartet. Solange ein Vorschlag verborgen ist, zeigt auch sein geheimer Link nichts. Im Papierkorb lässt
sich weder ein Link erstellen noch etwas einreichen.

Beim Zurückziehen sagt der Aufruf mit, was die Person vor sich hat: eine wartende Fassung oder den erschienenen Vorschlag. Hat das Team inzwischen
freigegeben, geschieht nichts, und die Seite zeigt den neuen Stand. Sonst zöge ein altes Fenster alles endgültig zurück.

Für das Team gibt es drei Ansichten in `web/static/js/plattform/vorschlaege/freigabe.js`:

- `showApproval`: lesen, Unterschied zur Fassung davor, nachrechnen, freigeben. Vor jedem Rechnen löst der Browser drei bekannte Beispiele.
- `showCorrection`: eine erschienene Fassung nochmals rechnen und eine falsche Zahl ersetzen, nur mit Grund. Die Seite nennt danach das Datum.
- `showRecompute`: nach einer neuen Version des Modells alles nochmals rechnen. Bis dahin steht auf jeder Karte, mit welchem Modell sie gerechnet ist.

Was andere sehen, liest der Server nur aus sechs Sichten der Datenbank (`migrations/0302_sichten.sql`) und aus der Liste des Gelöschten.

## Tabellen und Regeln ändern

- Jeder Baustein hat einen Nummernkreis: 00xx Rahmen, 01xx Konten, 02xx Dokumente und Notizen, 03xx Fassungen und Ergebnisse, 04xx Merkliste,
  05xx KI, 06xx Meldungen und Verwaltung.
- **Solange es keine echte Datenbank gibt,** ändert man die Datei selbst. Danach kommt jede Änderung in eine neue Datei. Eine ältere lokale Datenbank
  meldet sich dann beim Start und braucht einmal `npm run dev -- --neu`.
- Vorher und nachher laufen alle Fälle aus `tests/datenmodell/faelle.js`. Zu jeder Änderung gehört ein neuer Fall, der ohne sie scheitert.

## Ausliefern

Vorgesehen ist ein Worker bei Cloudflare mit einer Datenbank in der EU. `wrangler.jsonc` enthält drei getrennte Umgebungen mit je eigenen
Datenbanken: die echte Seite, eine geschützte Testumgebung und die Vorschau je Zweig. Konten, Datenbanken und geheime Werte legt ein Mensch an.
Der Server läuft auch in Node ohne Cloudflare (`src/node.js`), ein Umzug bleibt damit möglich.

Ausliefern tut immer ein Mensch, nie eine KI. Vorher prüfen kann es jeder, das lädt nichts hoch und braucht kein Konto:

```bash
npm run ausliefern -- --probe
```

`npm run ausliefern -- test --stufe 2` geht in die Testumgebung, `npm run ausliefern` ist die echte Seite. Schalter und Stufe liest der Befehl aus
`web/site.yaml` und gibt sie dem Server mit. Er weigert sich, wenn die gebaute Seite nicht dazu passt, älter ist als der Code, wenn etwas nicht
festgehalten ist oder in `wrangler.jsonc` noch eine Angabe fehlt.

Zuerst spielt er neue Dateien aus `migrations/` ein, dann kommt der Server. Einige Sekunden lang arbeitet also noch der alte Server mit den neuen
Tabellen. Sobald es die echte Seite gibt, legt eine neue Datei darum nur etwas dazu. Was wegfällt, nimmt erst das nächste Ausliefern weg.
