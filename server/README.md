# Server der Plattform

Fachleute können auf OpenAHV eigene Vorschläge rechnen, begründen und veröffentlichen. Dafür braucht es Konten, eine Datenbank und
diesen kleinen Server. Wer nur schaut oder rechnet, braucht ihn nicht. Fällt er aus, läuft die Webseite weiter wie bisher.

Heute ist alles ausgeschaltet. In `web/site.yaml` steht `plattform: aus`, und dann entsteht genau die bisherige Seite.

## Starten

```bash
cd server
npm ci
npm run dev                    # http://localhost:8140, mit erfundenen Personen und Vorschlägen
npm run dev -- --port 8129     # eigener Port, --stufe 2 für eine frühere Stufe, --neu für eine frische Datenbank
```

Unter `http://localhost:8140/lokal` steht, wer man mit einem Klick sein kann, welche Mails hinausgegangen wären und welche Aufgaben sonst von
selbst laufen. Diese Seite gibt es nur auf dem Laptop. Die Webseite selbst baut `uv run python web/build.py`.

## Drei Zustände der Seite

| `OPENAHV_PLATTFORM=…` | Was man sieht                                                        | Wer antwortet                                                               |
| --------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `aus`                 | die Webseite ohne Plattform                                          | niemand                                                                     |
| `vorschau`            | alle Seiten mit erfundenen Personen, oben eine Leiste zum Umschalten | der nachgestellte Server im Browser (`web/static/js/plattform/attrappe.js`) |
| `an`                  | alle Seiten                                                          | dieser Server, auf dem Laptop mit denselben erfundenen Personen             |

```bash
OPENAHV_PLATTFORM=vorschau OPENAHV_STUFE=3 uv run python web/plattform.py     # nur die Plattform in web/dist, zwei Sekunden
uv run python web/plattform_beispiele.py                                      # nach einer Änderung am Modell: Zahlen der Beispiele neu rechnen
```

Beide Server lassen dieselben Personen durch und lehnen dieselben Eingaben ab. Rechte und Formen kommen bei beiden aus `schnittstelle.yaml`.

## Prüfen

| Befehl                    | Was er tut                                                                 | Dauer           |
| ------------------------- | -------------------------------------------------------------------------- | --------------- |
| `npm test`                | alle Tests in Node mit SQLite                                              | wenige Sekunden |
| `npm run test:d1`         | die Fälle der Datenbank im echten Motor von D1, ohne Konto                 | 1 bis 2 Minuten |
| `npm run test:workerd`    | der ganze Server in der Laufzeit von Cloudflare, ohne Konto                | 20 Sekunden     |
| `npm run test:gegenprobe` | lässt jede Regel der Datenbank einmal weg und schaut, ob ein Test es merkt | 30 Sekunden     |
| `npm run ordnen`          | bringt den Code in Form und meldet Fehler, `npm run pruefen` meldet nur    | 1 Sekunde       |
| `npm run erzeugen`        | leitet `src/rahmen/aufrufe.js` neu aus `schnittstelle.yaml` ab             | 1 Sekunde       |

## Wo was steht

| Ort                                                                                                                       | Inhalt                                                                                                                                                  |
| ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schnittstelle.yaml`                                                                                                      | Jeder Aufruf mit Recht, Form, Grenze und Stufe. **Der Server leitet alle Prüfungen daraus ab.** Was hier nicht steht, gibt es nicht                     |
| `migrations/`                                                                                                             | Die Tabellen und ihre Regeln. Die Datenbank verhindert selbst, dass etwas ohne Ja, ohne bestätigte Person oder ohne nachgerechnete Zahl öffentlich wird |
| `migrations-loeschliste/`                                                                                                 | Eine zweite Datenbank. Sie merkt sich, was nach dem Zurückspielen einer Sicherung nicht wiederkommen darf                                               |
| `src/rahmen/`                                                                                                             | Verteilung der Anfragen, Prüfung der Formen, Fehler, Kopfzeilen, Notbremsen, Seiten mit Vorschau                                                        |
| `src/plattform/`                                                                                                          | Datenbank, Mail, KI, Uhr, Zufall, geplante Aufgaben. **Nur hier steht etwas von Cloudflare**                                                            |
| `src/kern/`                                                                                                               | Wer fragt, was darf die Person, Grenzen, Protokoll, Löschliste                                                                                          |
| `src/konten/`, `dokumente/`, `notizen/`, `oeffentlich/`, `ergebnisse/`, `grafiken/`, `chat/`, `meldungen/`, `verwaltung/` | Die Bausteine. Jeder beantwortet die Aufrufe mit seinem Namen in `x-part`                                                                               |
| `werkzeuge/`                                                                                                              | Ableitung der Aufrufe, erfundene Beispiele                                                                                                              |
| `tests/`                                                                                                                  | Je Ordner von `src/` einer, dazu `hilfe/` mit einem ganzen Server im Speicher                                                                           |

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

```js
// src/notizen/index.js
import { rememberGone } from "../kern/loeschliste.js";
import { clock, db } from "../plattform/index.js";
import { ApiError } from "../rahmen/fehler.js";

export const routes = {
  // DELETE /notes/{id}, Recht «member», nur eigene. Alles bis hierher hat der Server schon geprüft.
  async deleteNote({ path, member }) {
    if (!(await db.value("SELECT 1 FROM note WHERE id = ? AND owner_id = ?", path.id, member.id))) throw new ApiError("not_found");
    await rememberGone(path.id, "erased");
    await db.run("UPDATE note SET deleted_at = ?, body = ' ' WHERE id = ? AND owner_id = ?", clock.now(), path.id, member.id);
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

Das bekommt jede Funktion, alles schon geprüft:

| Angabe                           | Inhalt                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `path`, `query`, `body`          | Teile der Adresse, Angaben nach dem Fragezeichen, Inhalt                                                                                       |
| `member`                         | die angemeldete Person mit `id`, `role`, `status`, `verified`, `fresh`. Null bei einem Besuch                                                  |
| `firstStep`                      | dieselbe Form, aber nur bei einer halben Anmeldung ohne zweiten Faktor. Dann ist `member` null, ausser bei Aufrufen mit dem Recht `first_step` |
| `connection`                     | Prüfwert des Anschlusses, jeden Tag ein anderer. Nie die IP-Adresse                                                                            |
| `later(promise)`                 | Arbeit, die nach der Antwort weiterläuft, zum Beispiel ein Versand                                                                             |
| `header(name)`, `origin`, `call` | eine Kopfzeile, die eigene Adresse, der Eintrag aus der Schnittstelle                                                                          |

Zurück kommt der Inhalt der Antwort, `undefined` heisst 204. Für einen anderen Status, eine Kopfzeile oder ein Cookie gibt es `reply(…)`, für eine
Antwort Stück für Stück `events(…)`, beide in `src/rahmen/antwort.js`. Fehler wirft man mit `new ApiError("not_found")`, die Wörter stehen in
der Schnittstelle unter `Error`.

- **Fremdes** gibt dieselbe Antwort wie etwas, das es nicht gibt. Darum steht in jeder Frage an die Datenbank die Person dabei.
- **Was zusammengehört, geschieht zusammen.** Es gibt keine Transaktion mit Fragen dazwischen, nur Bündel: `db.batch([step, step])`. Wer
  etwas schreibt, das zu einer fremden Handlung gehört, gibt darum einen Schritt zurück, zum Beispiel `audit(…)` und `queueMail(…)`.
- **Nichts Persönliches ins Protokoll.** Kein Name, keine Mail, kein Schlüssel, keine IP-Adresse. Die steht dem Baustein gar nicht zur
  Verfügung, er bekommt nur einen Prüfwert des Anschlusses, der jeden Tag ein anderer ist.
- **Eigene Aufgaben** meldet ein Baustein mit `task(name, every, run)` an, Mails, die warten dürfen, mit `queueMail(…)`.
- Was andere Bausteine abfragen können (`exportFor`, `noticesFor`, `cases`, `caseOf`), steht in `src/rahmen/bausteine.js`.

## Lebenslauf eines Vorschlags

Gilt gleich für eigene Grafiken und Folien.

| Zustand                               | Wer liest es?                         | Adresse ohne Nummer         | Adresse mit Nummer                                | Liste, Vergleich, Suche |
| ------------------------------------- | ------------------------------------- | --------------------------- | ------------------------------------------------- | ----------------------- |
| Entwurf, wartet                       | die Person, beim Warten auch das Team | wie vorher                  | gibt es nicht                                     | nein                    |
| Öffentlich                            | alle                                  | neuste Fassung              | diese Fassung, bei alten mit Hinweis auf die neue | nur die neuste          |
| Zurückgezogen, alle Fassungen         | alle                                  | nur ein Hinweis mit Datum   | Text und Zahlen mit Warnband                      | nein                    |
| Verborgen, alle Fassungen             | Person und Team                       | «zurzeit nicht sichtbar»    | gleich                                            | nein                    |
| Gelöscht, die Nummer kommt nie wieder | niemand                               | «gelöscht am …», Status 410 | gleich                                            | nein                    |

Eine neue Fassung erscheint sofort, wenn sie sich nur im Text von der öffentlichen unterscheidet. Alles andere wartet auf das Team, ebenso
jede Fassung nach einem Ablehnen, Verbergen oder Zurückziehen. **Zahlen des Modells schickt der Browser der Fachperson nie mit.** Eine Person
im Team rechnet den Vorschlag beim Freigeben nach, und nur dieses Ergebnis steht auf der Seite.

Was andere sehen, liest der Server nur aus fünf Sichten der Datenbank (`migrations/0302_sichten.sql`) und aus der Liste des Gelöschten.

## Tabellen und Regeln ändern

- Jeder Baustein hat einen Nummernkreis: 00xx Rahmen, 01xx Konten, 02xx Dokumente und Notizen, 03xx Fassungen und Ergebnisse, 04xx Merkliste,
  05xx KI, 06xx Meldungen und Verwaltung.
- **Solange es keine echte Datenbank gibt,** ändert man die Datei selbst. Danach kommt jede Änderung in eine neue Datei.
- Vorher und nachher laufen alle Fälle aus `tests/datenmodell/faelle.js`. Zu jeder Änderung gehört ein neuer Fall, der ohne sie scheitert.

## Ausliefern

Vorgesehen ist ein Worker bei Cloudflare mit einer Datenbank in der EU. `wrangler.jsonc` enthält drei getrennte Umgebungen mit je eigenen
Datenbanken: die echte Seite, eine geschützte Testumgebung und die Vorschau je Zweig. Konten, Datenbanken und geheime Werte legt ein Mensch an.
Der Server läuft auch in Node ohne Cloudflare (`src/node.js`), ein Umzug bleibt damit möglich.
