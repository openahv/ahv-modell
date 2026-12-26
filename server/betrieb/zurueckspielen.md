# Eine Kopie zurückspielen

Diese Anleitung braucht kein Vorwissen, nur Ruhe. Lies zuerst «Welcher Weg?». Danach folgst du einem einzigen Weg, von oben nach unten. Nach jedem
Schritt steht, was du sehen solltest. Siehst du etwas anderes, halt an und schau unten bei «Wenn etwas anders aussieht».

| Wort | Was es ist |
|---|---|
| Hauptdatenbank | Konten, Vorschläge, Notizen. Bei Cloudflare heisst sie `openahv`, in den Einstellungen `DB` |
| Zweite Datenbank | Sie weiss, was gelöscht, verborgen, zurückgezogen, gesperrt oder entzogen wurde, ohne Namen. Sie heisst `openahv-loeschliste`. Dank ihr kommt nichts davon wieder. **Darum setzt du sie nie zurück** |
| Riegel | Ein Schalter in der zweiten Datenbank. Ist er zu, geht nur noch lesen und rechnen. Solange er zu ist, wird nichts schlimmer, und es eilt nicht |
| Kopie | Beide Datenbanken, jede Nacht, verschlüsselt, bei Infomaniak in der Schweiz. Die Löschliste liegt dort zusätzlich nach jeder Änderung |
| Verwaltung | Die Seite `/verwaltung`, auf der das Team Vorschläge und Personen freigibt |

## Welcher Weg?

| Was ist passiert? | Weg | Dauer |
|---|---|---|
| Du willst es zuerst üben | [Üben](#üben-auf-dem-laptop) | 15 Minuten |
| Jemand im Team hat etwas verborgen, gesperrt oder entzogen, auch absichtlich | Kein Zurückspielen. Das Team macht es in der Verwaltung rückgängig | |
| Ein Fehler oder ein Versehen hat Daten zerstört. Bei Cloudflare kommst du noch hinein, und die Datenbank gibt es noch | [Weg A](#weg-a-zurück-auf-eine-minute) | 20 Minuten |
| Die Datenbank ist gelöscht, oder das ganze Konto bei Cloudflare ist weg | [Weg B](#weg-b-aus-der-kopie-in-der-schweiz) | 1 bis 2 Stunden |

## Vorher, bei jedem Weg

1. **Schreib auf, wie spät es ist.** Am Schluss trägst du die Dauer in die Tabelle ganz unten ein.
2. **Ruf die zweite Person an,** ausser beim Üben. Ihre Nummer steht auf dem Blatt für den Notfall. Es liegt ausgedruckt bei euch beiden und im
   Passwortspeicher unter «OpenAHV Notfall». War es ein Angriff, macht zuerst, was dort steht. Sonst zerstört die fremde Person gleich weiter.
3. **Öffne ein Fenster für Befehle.** Unter Windows: Start, `cmd` eintippen, Enter. Auf dem Mac: «Terminal».
4. **Geh in den Ordner `server`** des Repos und führ `npm ci` aus. Das dauert eine Minute.

**Auf einem neuen Gerät** zuerst die Programme holen, unter Windows mit `winget install Git.Git OpenJS.NodeJS.LTS astral-sh.uv`, auf dem Mac mit
`brew install git node uv`. Dann das Fenster schliessen, ein neues öffnen und Zeile für Zeile:

```bash
git clone https://github.com/openahv/ahv-modell
cd ahv-modell/server
npm ci
```

---

## Üben auf dem Laptop

Hier kannst du nichts kaputt machen. Alles liegt im Ordner `server/.lokal` und besteht aus erfundenen Personen.

1. **Seite einmal starten:** `npm run dev`. Fehlt die gebaute Seite, sagt der Befehl, wie du sie baust.
   Du siehst: `http://localhost:8140/`. Öffne `http://localhost:8140/lokal`, dort steht eine Liste mit Personen. Dann die Seite mit Ctrl+C beenden.
2. **Speicher und erste Kopie einrichten:** `npm run befehl -- ueben-einrichten`
   Du siehst: «Bereit. Die erste Kopie heisst …».
3. **Zahlen aufschreiben:** `npm run befehl -- stand`
   Schreib die Zeile «Daten» auf.
4. **Nach der Kopie geschieht noch etwas:** `npm run befehl -- konto-sperren beispiel-c@beispiel.test Übung`
   Du siehst: «Gesperrt.» In der Kopie ist diese Person noch nicht gesperrt.
5. **Jetzt das Unglück.** Lösch die Datei `openahv.sqlite` im Ordner `server/.lokal`. Das ist die Hauptdatenbank.
6. **Nachsehen:** `npm run befehl -- stand`
   Du siehst: «Daten: 0 Konten, 0 Dokumente, 0 öffentliche Fassungen». Alles ist weg.
7. **Kopien ansehen:** `npm run befehl -- kopien`
   Du siehst eine Zeile mit Datum und Zahl der Konten.
8. **Zurückspielen:** `npm run befehl -- zurueckspielen`
   Der Befehl nennt eine Datei mit dem geheimen Schlüssel zum Üben. Öffne sie, kopier die ganze Zeile, füg sie ein und drück Enter. Beim Einfügen siehst
   du nichts, das ist richtig so. Danach `ja`.
   Du siehst: «Die Kopie ist echt, vollständig und lesbar», später «Löschliste angewendet: gesperrt 2» und eine Stichprobe. Zwei sind es, weil eine der
   erfundenen Personen von Anfang an gesperrt ist.
9. **Vergleichen:** Nimm die Zahlen aus der Stichprobe und jene aus Schritt 3. Konten und Dokumente sind gleich viele. Öffentliche Fassungen sind es eine
   weniger, denn von einer gesperrten Person ist nichts öffentlich.
10. **Riegel öffnen:** `npm run befehl -- riegel-auf`
    Du siehst: «Der Riegel ist offen.»
11. **Ist die Person noch gesperrt?** `npm run befehl -- konto-sperren beispiel-c@beispiel.test Übung`
    Du siehst: «Das ist schon so.» Sie ist also gesperrt geblieben, obwohl die Kopie älter war. Genau das ist der Sinn der Löschliste. Dass der Befehl
    dabei mit einem Fehler endet, ist richtig.
12. **Aufräumen:** Lösch den Ordner `server/.lokal`. Beim nächsten `npm run dev` entsteht er neu, und du kannst nochmals üben.

Weg A und das Einspielen von Weg B übst du auch in der Testumgebung: dieselben Schritte mit `--wo test` statt `--wo echt`, und bei Befehlen mit
`wrangler` am Ende `--env test`.

---

## Weg A: zurück auf eine Minute

Cloudflare kann die Hauptdatenbank auf jede Minute der letzten 30 Tage zurücksetzen.

1. **Anmelden:** `npx wrangler login`. Im Browser mit deinem eigenen Zugang bestätigen («OpenAHV Cloudflare» im Passwortspeicher).
2. **Riegel schliessen,** damit nichts dazukommt: `npm run befehl -- riegel-zu Zurückspielen --wo echt`
   Du siehst: «Der Riegel ist zu.» Er bleibt zu, bis du ihn in Schritt 8 öffnest, auch nach dem Zurücksetzen.
3. **Zahlen aufschreiben:** `npm run befehl -- stand --wo echt`, die Zeile «Daten». Damit vergleichst du in Schritt 7.
4. **Zeitpunkt festlegen.** Wann war zum letzten Mal alles gut? Hilfe geben die Meldungen der Leute und bei GitHub die letzten Änderungen unter «Commits».
   Nimm die Minute davor, im Zweifel lieber früher. Du kannst es nachher mit einem anderen Zeitpunkt nochmals tun.
   Schreibweise: `2027-03-01T14:35:00+01:00`. Im Sommer endet die Zeit auf `+02:00`.

   **Nur wenn der Server selbst aus Versehen gelöscht hat:** Das steht nun auf der Löschliste und würde in Schritt 6 gleich nochmals gelöscht. Führ darum
   jetzt mit deinem Zeitpunkt aus: `npm run befehl -- loeschungen-zuruecknehmen 2027-03-01T14:35:00+01:00 --wo echt`. Der Befehl zählt auf, was seither
   gelöscht wurde, und fragt. Wer sein Konto selbst gelöscht hat, bleibt in jedem Fall gelöscht.
5. **Zurücksetzen,** mit deinem Zeitpunkt. Bei «OK to proceed» antwortest du mit `y`:
   `npx wrangler d1 time-travel restore DB --timestamp=2027-03-01T14:35:00+01:00`
   Du siehst: «Database DB restored back to bookmark». Darunter steht nach «To undo this operation» eine lange Kennung. **Kopier sie in eine Datei.**
   War der Zeitpunkt falsch, kommst du damit zurück: `npx wrangler d1 time-travel restore DB --bookmark=KENNUNG`, und danach nochmals ab Schritt 5.
6. **Aufräumen:** `npm run befehl -- nach-ruecksprung --wo echt`
   Du siehst: «Löschliste angewendet», den Stand der Notbremsen und eine Stichprobe mit den Zahlen und den drei neusten Vorschlägen. Bricht der Befehl ab,
   führ ihn nochmals aus. Zweimal schadet nicht. Zählt er Personen ohne Mail-Adresse auf, schreib die Liste ab.
7. **Vergleichen** mit Schritt 3. Sind es viel weniger, als du erwartest, war der Zeitpunkt zu früh. Fehlt noch immer etwas, war er zu spät. Dann nochmals
   ab Schritt 5.
8. **Riegel öffnen:** `npm run befehl -- riegel-auf --wo echt`
9. **Selbst anmelden** auf der Seite, mit deinem eigenen Konto. Vorher ging das nicht, denn der Riegel war zu. Öffne einen Vorschlag.
10. **Weitersagen.** Alle müssen sich neu anmelden. Was zwischen deinem Zeitpunkt und dem Riegel gespeichert wurde, ist weg. Besprecht zu zweit, wem ihr
    das schreibt. Stand in Schritt 6 «Wieder verborgen» mit Kennungen wie `Q5KB9T`, schaut das Team diese Vorschläge in der Verwaltung nochmals an.

---

## Weg B: aus der Kopie in der Schweiz

**Das brauchst du aus dem Passwortspeicher:** «OpenAHV Speicher» (Kennung und Schlüssel), «OpenAHV Geheimnis», «OpenAHV Sicherung» (eine Zeile, beginnt
mit `openahv-kopie-`, jede der zwei Personen hat ihre eigene) und «OpenAHV GitHub». In einem neuen Konto dazu «OpenAHV Postfach», «OpenAHV Infomaniak»
und eine Zahlkarte.

Schritte mit **(neues Konto)** gelten nur, wenn das ganze Konto bei Cloudflare weg ist. Den Riegel musst du hier nicht schliessen, das macht Schritt 5.

1. **Anmelden:** `npx wrangler login`. Gibt es das alte Konto nicht mehr, zuerst bei Cloudflare ein neues eröffnen und den bezahlten Plan wählen
   («Workers Paid», 5 Dollar im Monat). Nimm dafür deine eigene Mail-Adresse. Adressen auf `@openahv.ch` bekommen bis Schritt 8 keine Post.
2. **Neue Hauptdatenbank anlegen.** Der Ort lässt sich nachher nie mehr ändern:
   `npx wrangler d1 create openahv --jurisdiction eu`
   Du siehst: «Successfully created DB» und eine `database_id`. Fragt der Befehl, ob er sie selbst eintragen soll («add it on your behalf»), antworte mit `n`.
   Öffne die Datei `server/wrangler.jsonc` mit einem Texteditor. Beim ersten `"binding": "DB"` ersetzt du die alte `database_id` durch die neue.
   Heisst es «already exists», nimm im Befehl den Namen `openahv-neu` und ersetz in der Datei auch den `database_name`.
3. **Gibt es die zweite Datenbank noch?** `npx wrangler d1 list`
   - Steht `openahv-loeschliste` in der Liste, ist nichts zu tun.
   - Fehlt sie: `npx wrangler d1 create openahv-loeschliste --jurisdiction eu`, wieder mit `n` antworten und die Kennung in derselben Datei beim ersten
     `"binding": "STOP_LIST"` eintragen. Ihr Inhalt kommt in Schritt 5 aus dem Speicher und ist höchstens fünf Minuten alt.
4. **Kopien ansehen:** `npm run befehl -- kopien --wo echt`
   Es fragt nach «Kennung für den Speicher» und «Schlüssel für den Speicher». Beim Einfügen siehst du nichts, das ist richtig so.
   Du siehst eine Liste, die neuste zuoberst.
5. **Einspielen:** `npm run befehl -- zurueckspielen --wo echt`
   Es fragt der Reihe nach: Kennung und Schlüssel des Speichers, «Geheimnis des Servers», «Geheimer Schlüssel für die Kopien». Zuletzt mit `ja` bestätigen.
   Ohne weitere Angabe ist es die neuste Kopie. Für eine andere schreibst du ihren Namen aus Schritt 4 hinter `zurueckspielen`.
   Du siehst: «Die Kopie ist echt, vollständig und lesbar», danach die Zahl der Zeilen, die Löschliste und eine Stichprobe. Passen die Zahlen?
6. **Geheime Werte eintragen (neues Konto).** Einzeln, jeder fragt nach dem Wert:
   `npx wrangler secret put OPENAHV_GEHEIMNIS`, dann dasselbe mit `OPENAHV_POSTFACH_KENNWORT`, `OPENAHV_ABLAGE_KENNUNG` und `OPENAHV_ABLAGE_SCHLUESSEL`.
   Beim ersten fragt es, ob es den Worker «openahv» anlegen soll. Antworte mit `y`.
   **Es muss dasselbe Geheimnis sein wie vorher.** Mit einem neuen gelten die Codes aus den Apps nicht mehr.
7. **Ausliefern,** damit der Server die neue Datenbank kennt. Zeile für Zeile. Die vierte baut die Seite und dauert ein paar Minuten:

   ```bash
   git switch -c neue-datenbank
   git commit -am "Neue Datenbank nach dem Zurückspielen"
   cd ..
   uv run python web/build.py
   cd server
   npm run ausliefern
   ```

8. **Adresse umziehen (neues Konto).** Das kann bis zu einem Tag dauern und liegt nicht in unserer Hand. So lange ist die Seite nicht erreichbar.
   1. Bei Infomaniak («OpenAHV Infomaniak») die Domain öffnen und DNSSEC ausschalten.
   2. Bei Cloudflare «Add a domain», `openahv.ch`, Gratisplan. Vergleich die Einträge, die Cloudflare findet, mit der Tabelle «Einträge der Domain» in
      [README.md](README.md). Fehlt dort einer, trag ihn ein. Sonst kommt keine Mail mehr an.
   3. Cloudflare nennt zwei Namensserver. Trag sie bei Infomaniak ein.
   4. Sobald Cloudflare «Active» meldet: «Workers & Pages», `openahv`, «Settings», «Domains & Routes», «Add», «Custom domain», `openahv.ch`.
   5. Bei Cloudflare unter «DNS», «Settings» DNSSEC wieder einschalten und den Eintrag, den es zeigt, bei Infomaniak eintragen.
9. **Riegel öffnen,** sobald die Seite im Browser wieder erscheint: `npm run befehl -- riegel-auf --wo echt`
10. **Selbst anmelden,** mit deinem eigenen Konto, und einen Vorschlag öffnen. Danach `npm run befehl -- kopie-machen --wo echt`, damit es bald wieder eine Kopie gibt.
11. **Die neue Kennung auf GitHub bringen,** sonst zeigt das nächste Ausliefern wieder auf die alte Datenbank: `git push -u origin neue-datenbank`, dann auf
    GitHub einen Pull Request eröffnen. Die zweite Person schaut ihn an und führt ihn zusammen. Bei einem neuen Konto auch die Bremsen gegen eine hohe Rechnung wieder einschalten, siehe [README.md](README.md).
12. **Weitersagen** wie bei Weg A. Verloren ist höchstens, was seit der letzten Kopie geschah, also ein Tag. Gelöschtes bleibt gelöscht.

---

## Wenn etwas anders aussieht

| Meldung | Was sie heisst |
|---|---|
| «Zuerst den Riegel schliessen» | Schritt 2 bei Weg A fehlt noch |
| «… Einträge der Löschliste sind in der Hauptdatenbank wieder da» oder «Die Datenbank wurde zurückgesetzt, seit der Riegel zu ist» | Das Aufräumen fehlt noch: `nach-ruecksprung`. Vorher lässt sich der Riegel nicht öffnen |
| «Dafür ist es hier zu spät» | Weg A, die Ausnahme in Schritt 4: Du bist schon bei Schritt 6. Geh mit der Kennung aus Schritt 5 zurück und mach bei Schritt 4 weiter |
| «Achtung: … neuere Kopien hat nicht unser Server gemacht» | Jemand Fremdes hat vielleicht den Zugang zum Speicher. Lesen oder löschen konnte die Person damit nichts. Mach hier weiter, und wechselt danach zu zweit den Zugang, siehe [README.md](README.md) unter «Geheime Werte» |
| «Hier gibt es absichtlich keinen Speicher» | Das ist die Testumgebung. Kopien gibt es nur auf der echten Seite |
| «Die Hauptdatenbank ist nicht leer» | Du bist auf Weg B, aber in `wrangler.jsonc` steht noch die alte Datenbank: Schritt 2. Oder ein früherer Versuch brach mittendrin ab: Leg in Schritt 2 nochmals eine neue an, mit dem Namen `openahv-neu2` |
| «Die zweite Datenbank ist nur halb gefüllt» | Ein früherer Versuch brach mittendrin ab. Leg in Schritt 3 eine neue an, mit dem Namen `openahv-loeschliste-neu`, und ersetz in der Datei auch den `database_name` |
| «Dieser Schlüssel öffnet die Kopie nicht» | Es gibt zwei Schlüssel, für jede Person einen. Einer der beiden genügt, aber er muss zu dieser Kopie gehören. Frag die zweite Person nach ihrem |
| «Diese Kopie hat nicht unser Server gemacht, oder jemand hat sie verändert» | Meistens ist das Geheimnis des Servers falsch eingefügt. Stimmt es, dann benutz diese Kopie nicht und nimm die davor |
| «Das Stück … fehlt oder ist beschädigt» | Nimm die Kopie davor |
| «Der Speicher sagt Nein: … 403» | Kennung oder Schlüssel des Speichers stimmen nicht. Nochmals einfügen, ohne Leerzeichen |
| «In wrangler.jsonc fehlen noch die Kennungen der Datenbanken» | Schritt 2 bei Weg B |
| «Die Datenbank ist noch in Gebrauch» | Beim Üben läuft noch `npm run dev`. Beenden mit Ctrl+C |
| «… kann nicht geladen werden, da die Ausführung von Skripts … deaktiviert ist» | Du bist in PowerShell. Nimm unter Windows das Fenster `cmd` |
| «Multiple environments are defined» | In Ordnung. Ohne Zusatz ist die echte Seite gemeint |
| «Please tell me who you are» | Git kennt dich auf diesem Gerät noch nicht. Es zeigt zwei Befehle. Führ sie mit deinem Namen und deiner Adresse aus |
| «Nicht ausgeliefert: …» | Der Satz danach sagt, was fehlt. Meistens muss die Seite neu gebaut werden |
| `riegel-zu` scheitert | Dann ist auch die zweite Datenbank weg oder Cloudflare gestört. Schau auf [cloudflarestatus.com](https://www.cloudflarestatus.com). Ist sie weg, nimm Weg B |
| Etwas anderes | Der Riegel bleibt zu, bis du ihn öffnest. Es eilt also nicht. Schreib die Meldung ab und besprich sie mit der zweiten Person |

## Wie oft und wie lange?

Einmal im Monat `npm run befehl -- kopie-pruefen --wo echt`: Er spielt die neuste echte Kopie im Arbeitsspeicher ein, zählt nach und ändert nichts. Das
dauert zwei Minuten.

Alle drei Monate einmal üben. Ziel: höchstens vier Stunden, und höchstens ein Tag ist verloren. Trag jede Übung hier ein und bring die Zeile wie jede
Änderung über einen Pull Request ins Repo.

| Datum | Wer | Weg | Dauer | Was hakte |
|---|---|---|---|---|
| 24.12.2026 | Claude Sonnet 5.6, ohne Kenntnis des Projekts | Üben | 3 Minuten | Die Wege A und B waren an fünfzehn Stellen unklar und sind seither neu geschrieben |
| 24.12.2026 | Claude Sonnet 5.6, ein zweiter Agent | Üben, neue Fassung | 72 Sekunden | Neun Stellen in den Wegen A und B, alle behoben |
