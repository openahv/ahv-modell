# Eine Kopie zurückspielen

Diese Anleitung braucht kein Vorwissen, nur Ruhe. Lies zuerst den Abschnitt «Welcher Weg?». Danach folgst du einem einzigen Weg, von oben nach unten.
Nach jedem Schritt steht, was du sehen solltest. Siehst du etwas anderes, halt an und schau unten bei «Wenn etwas anders aussieht».

Was gelöscht, verborgen, zurückgezogen, gesperrt oder entzogen wurde, bleibt es auch danach. Darum kümmert sich eine Liste in einer zweiten Datenbank.
**Diese zweite Datenbank (`openahv-loeschliste`) spielst du nie zurück.**

## Welcher Weg?

| Was ist passiert? | Weg | Dauer |
|---|---|---|
| Du willst es zuerst üben | [Üben](#üben-auf-dem-laptop) | 15 Minuten |
| Ein Fehler oder ein Versehen hat Daten zerstört. Bei Cloudflare kommst du noch hinein | [Weg A](#weg-a-zurück-auf-eine-minute) | 20 Minuten |
| Die Datenbank ist gelöscht, oder das ganze Konto bei Cloudflare ist weg | [Weg B](#weg-b-aus-der-kopie-in-der-schweiz) | 1 bis 2 Stunden |

## Vorher, bei jedem Weg

1. Öffne ein Fenster für Befehle im Ordner `server` des Repos.
2. Führ aus: `npm ci`. Das dauert eine Minute.
3. Schreib auf, wie spät es ist. Am Schluss notierst du unten, wie lange es gedauert hat.

---

## Üben auf dem Laptop

Hier kannst du nichts kaputt machen. Alles liegt im Ordner `server/.lokal` und besteht aus erfundenen Personen.

1. **Seite starten:** `npm run dev`. Fehlt die gebaute Seite, sagt der Befehl, wie du sie baust.
   Du siehst: `http://localhost:8140/`. Öffne `http://localhost:8140/lokal`, dort steht eine Liste mit Personen.
2. **Seite wieder beenden** mit Ctrl+C.
3. **Speicher und erste Kopie einrichten:** `npm run befehl -- ueben-einrichten`
   Du siehst: «Bereit. Die erste Kopie heisst …».
4. **Etwas zerstören:** `npm run befehl -- konto-sperren beispiel-c@beispiel.test Übung`
   Diese Person wird erst nach der Kopie gesperrt. In der Kopie ist sie es also noch nicht.
5. **Kopien ansehen:** `npm run befehl -- kopien`
   Du siehst eine Zeile mit Datum und Zahl der Konten.
6. **Zurückspielen:** `npm run befehl -- zurueckspielen`, dann `ja`.
   Du siehst: «Die Kopie ist echt, vollständig und lesbar», danach «Löschliste angewendet: gesperrt …» und eine Stichprobe.
7. **Stichprobe:** Stimmen die Zahlen ungefähr mit der Zeile aus Schritt 5 überein? Dann weiter.
8. **Riegel öffnen:** `npm run befehl -- riegel-auf`
9. **Prüfen:** `npm run befehl -- konto-sperren beispiel-c@beispiel.test Übung`
   Du siehst: «Das ist schon so.» Die Person ist also gesperrt geblieben, obwohl die Kopie älter war. Genau das ist der Sinn der Liste.

---

## Weg A: zurück auf eine Minute

Cloudflare kann die Hauptdatenbank auf jede Minute der letzten 30 Tage zurücksetzen.

1. **Zeitpunkt festlegen.** Wann war zum letzten Mal alles gut? Nimm die Minute davor, zum Beispiel `2027-03-01T14:35:00+01:00`. Im Sommer endet die
   Zeit auf `+02:00`.
2. **Anmelden:** `npx wrangler login`. Im Browser bestätigen.
3. **Riegel schliessen:** `npm run befehl -- riegel-zu Zurückspielen --wo echt`
   Du siehst: «Der Riegel ist zu.» Lesen und Rechnen gehen auf der Seite weiter, alles andere wartet.
4. **Zurücksetzen,** mit deinem Zeitpunkt. Es fragt nach, antworte mit `y`:
   `npx wrangler d1 time-travel restore openahv --timestamp=2027-03-01T14:35:00+01:00`
   Du siehst: «Database openahv restored». Darüber steht ein «bookmark» für den Stand von vorher. Schreib ihn auf. Damit kommst du zurück, falls der
   Zeitpunkt falsch war.
5. **Aufräumen:** `npm run befehl -- nach-ruecksprung --wo echt`
   Du siehst: «Löschliste angewendet» und eine Stichprobe mit den Zahlen und den drei neusten Vorschlägen.
6. **Stichprobe:** Passt das zu dem, was du erwartest? Wenn nicht, geh zu Schritt 4 mit einem anderen Zeitpunkt.
7. **Riegel öffnen:** `npm run befehl -- riegel-auf --wo echt`
8. **Selbst anmelden** auf der Seite und einen Vorschlag öffnen.
9. **Weitersagen.** Alle müssen sich neu anmelden. Was zwischen deinem Zeitpunkt und dem Riegel gespeichert wurde, ist weg. Das Team entscheidet, wem es
   das schreibt. Stehen in der Stichprobe Kennungen unter «Wieder verborgen», schaut das Team sie in der Verwaltung nochmals an.

---

## Weg B: aus der Kopie in der Schweiz

Du brauchst aus dem Passwortspeicher: den geheimen Schlüssel für die Kopien (eine Zeile, beginnt mit `openahv-kopie-`), Kennung und Schlüssel des
Speichers, das Geheimnis des Servers und das Kennwort des Postfachs.

1. **Anmelden:** `npx wrangler login`, mit dem Konto, in dem die neue Datenbank liegen soll. Gibt es das alte Konto nicht mehr, zuerst bei Cloudflare ein
   neues eröffnen.
2. **Neue Hauptdatenbank anlegen.** Der Ort lässt sich nachher nie mehr ändern:
   `npx wrangler d1 create openahv --jurisdiction eu`
   Du siehst eine `database_id`. Trag sie in `server/wrangler.jsonc` ein, ganz oben bei `"binding": "DB"`.
   Heisst es «already exists», gibt es die alte noch. Dann nimm den Namen `openahv-neu` und trag auch ihn ein.
3. **Gibt es die zweite Datenbank noch?** Schau nach mit `npx wrangler d1 list`.
   - Steht `openahv-loeschliste` da: nichts tun. Sie ist neuer als jede Kopie.
   - Steht sie nicht da: `npx wrangler d1 create openahv-loeschliste --jurisdiction eu` und die Kennung bei `"binding": "STOP_LIST"` eintragen.
4. **Kopien ansehen:** `npm run befehl -- kopien --wo echt`
   Es fragt nach Kennung und Schlüssel des Speichers. Beim Einfügen siehst du nichts, das ist richtig so.
   Du siehst eine Liste, die neuste zuoberst.
5. **Einspielen:** `npm run befehl -- zurueckspielen --wo echt`, dann die geheimen Werte einfügen und mit `ja` bestätigen.
   Ohne weitere Angabe ist es die neuste Kopie. Eine andere nimmst du mit ihrem Namen aus Schritt 4 am Ende der Zeile.
   Du siehst: «Die Kopie ist echt, vollständig und lesbar», danach die Zahl der Zeilen, die Löschliste und eine Stichprobe.
6. **Geheime Werte eintragen,** nur in einem neuen Konto. Einzeln, jeder fragt nach dem Wert:
   `npx wrangler secret put OPENAHV_GEHEIMNIS`, dann dasselbe mit `OPENAHV_POSTFACH_KENNWORT`, `OPENAHV_ABLAGE_KENNUNG` und `OPENAHV_ABLAGE_SCHLUESSEL`.
   **Es muss dasselbe Geheimnis sein wie vorher.** Mit einem neuen gelten die Codes aus den Apps nicht mehr.
7. **Ausliefern:** die geänderte `wrangler.jsonc` festhalten (committen), dann `npm run ausliefern`.
8. **Adresse umziehen,** nur in einem neuen Konto: die Domain bei Cloudflare hinzufügen und bei Infomaniak die zwei neuen Namensserver eintragen. Das kann
   bis zu einem Tag dauern und liegt nicht in unserer Hand.
9. **Riegel öffnen:** `npm run befehl -- riegel-auf --wo echt`
10. **Selbst anmelden** und einen Vorschlag öffnen. Danach `npm run befehl -- kopie-machen --wo echt`, damit es bald wieder eine Kopie gibt.
11. **Weitersagen** wie bei Weg A. Verloren ist höchstens, was seit der letzten Kopie geschah, also ein Tag.

---

## Wenn etwas anders aussieht

| Meldung | Was sie heisst |
|---|---|
| «Zuerst den Riegel schliessen» | Schritt 3 bei Weg A fehlt noch |
| «… Einträge der Löschliste sind in der Hauptdatenbank wieder da» | Das Aufräumen fehlt noch: `nach-ruecksprung`. Vorher lässt sich der Riegel nicht öffnen |
| «Die Hauptdatenbank ist nicht leer» | Du bist auf Weg B, aber in `wrangler.jsonc` steht noch die alte Datenbank. Entweder Weg A nehmen oder Schritt 2 bei Weg B |
| «Dieser Schlüssel öffnet die Kopie nicht» | Es gibt zwei Schlüssel, für jede Person einen. Einer der beiden genügt, aber er muss zu dieser Kopie gehören. Frag die andere Person |
| «Diese Kopie hat nicht unser Server gemacht, oder jemand hat sie verändert» | Meistens ist das Geheimnis des Servers falsch eingefügt. Stimmt es, dann benutz diese Kopie nicht und nimm die davor |
| «Das Stück … fehlt oder ist beschädigt» | Nimm die Kopie davor |
| «In wrangler.jsonc fehlen noch die Kennungen der Datenbanken» | Schritt 2 bei Weg B |
| «Die Datenbank ist noch in Gebrauch» | Beim Üben läuft noch `npm run dev`. Beenden mit Ctrl+C |
| Etwas anderes | Der Riegel bleibt zu, bis du ihn öffnest. Es eilt also nicht. Schreib die Meldung ab und hol dir Hilfe |

## Wie oft und wie lange?

Alle drei Monate einmal üben. Ziel: höchstens vier Stunden, und höchstens ein Tag ist verloren.

| Datum | Wer | Weg | Dauer | Was hakte |
|---|---|---|---|---|
