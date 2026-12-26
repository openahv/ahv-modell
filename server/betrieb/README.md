# Betrieb

Was Menschen mit Zugang zum Server brauchen: ein paar Befehle, ein paar geheime Werte und eine Anleitung für den Notfall. Alles andere macht das Team
in der Verwaltung, und das meiste läuft von selbst.

Eine Kopie der Datenbank einspielen: [zurueckspielen.md](zurueckspielen.md). Bitte einmal üben, bevor man es braucht. Das dauert 15 Minuten.

## Befehle

```bash
cd server
npm ci                                                # einmal
npx wrangler login                                    # einmal je Gerät, öffnet den Browser
npm run befehl                                        # zeigt alle Befehle
npm run befehl -- stand --wo echt                     # läuft alles?
```

Ohne `--wo` gilt ein Befehl nur für diesen Laptop. `--wo test` ist die Testumgebung, `--wo echt` die echte Seite. Jeder Befehl, der etwas ändert,
steht nachher im Protokoll der Verwaltung, mit «befehl» statt eines Namens. Den Grund bei `konto-sperren`, `konto-entsperren`, `konto-abmelden` und
`konto-zuruecksetzen` liest auch die Person, denn er steht wörtlich in ihrer Mail. Bitte ohne Namen und mit höchstens 400 Zeichen.

| Was ist los? | Befehl |
|---|---|
| **Das allererste Konto im Team**, oder jemand kommt neu dazu | `team-einladen anna@beispiel.ch`. Zeigt einen Link. Er gilt 14 Tage und nur für diese Adresse |
| Jemand verlässt das Team | `team-beenden anna@beispiel.ch`. Gilt sofort, auch auf angemeldeten Geräten. Danach auch den Zugang bei Cloudflare, GitHub und Infomaniak entfernen |
| Im Team hat jemand Gerät und Ersatzcodes verloren | Zuerst die Person anrufen und sicher sein, dass sie es ist. Dann `konto-zuruecksetzen anna@beispiel.ch Gerät verloren`. Nach 72 Stunden richtet sie den Zugang neu ein |
| Jemand kommt nicht mehr an die eigene Mail, zum Beispiel nach einem Stellenwechsel | Zuerst im Gespräch sicher sein, dass es wirklich diese Person ist. Dann `konto-adresse anna@alt.ch anna@neu.ch`. Danach kurz an die alte Adresse schreiben, falls dort noch jemand liest. Fehlt auch das Gerät, zusätzlich `konto-zuruecksetzen` |
| Ein Konto im Team ist in fremden Händen | `konto-sperren anna@beispiel.ch Verdacht auf Diebstahl`, später `konto-entsperren …`. Nur abmelden: `konto-abmelden …` |
| **Eine Lücke in der Anmeldung** ist bekannt, und die Aktualisierung fehlt noch | `anmeldung-schliessen`. Lesen und Rechnen gehen weiter. Nach der Aktualisierung `anmeldung-oeffnen` |
| Alles soll sofort zu sein | `riegel-zu Grund`, danach `riegel-auf` |
| Mail «Seit mehr als 36 Stunden gibt es keine neue Sicherung» | `stand` zeigt, was scheitert. Meistens ist der Schlüssel für den Speicher abgelaufen. Zeigt `stand` nichts, reicht wohl die Rechenzeit nicht mehr, weil die Datenbank gross geworden ist: in `wrangler.jsonc` den Wert `cpu_ms` verdoppeln und ausliefern. Danach `kopie-machen` |
| Welche Kopien gibt es? | `kopien` |
| **Einmal im Monat:** Lässt sich die neuste Kopie wirklich einspielen? | `kopie-pruefen`. Dauert zwei Minuten, läuft nur im Arbeitsspeicher und ändert nichts. Es fragt nach dem Zugang zum Speicher, dem Geheimnis und einem der zwei Schlüssel |
| Wie schnell ist das System, und verrät es etwas über fremde Konten? | `messen --wo test`, nach jedem grossen Umbau. Legt ein Konto an und räumt es wieder weg, darum nie auf der echten Seite |
| Zurückspielen | [zurueckspielen.md](zurueckspielen.md), mit `nach-ruecksprung`, `zurueckspielen` und, falls der Server aus Versehen Konten löschte, `loeschungen-zuruecknehmen` |
| Nach dem Zurückspielen bleibt ein geheimer Link zu, und die Meldung dazu fehlt | Zuerst mit der Person reden. Dann `link-zulassen K7M2QX`, mit der Kennung ihres Entwurfs |

Zum Einrichten gibt es dazu `schluessel`, `ablage-einrichten` und `ueben-einrichten`.

## Die Sicherung

Jede Nacht macht der Server eine Kopie beider Datenbanken und legt sie bei einem zweiten Anbieter in der Schweiz ab. Die Löschliste geht zusätzlich nach
jeder Änderung hinaus, spätestens fünf Minuten später. So kommt auch dann nichts Gelöschtes zurück, wenn beide Datenbanken zugleich verschwinden.

- **Lesen kann sie nur, wer einen der zwei geheimen Schlüssel hat.** Sie liegen bei zwei Personen im Passwortspeicher. Gehen beide verloren, sind alle
  Kopien wertlos.
- **Löschen kann sie niemand,** auch nicht der Server und nicht der Anbieter. Nach 26 Tagen endet die Sperre, und spätestens am 30. Tag ist die Kopie weg.
- **Bleibt sie aus,** versucht es der Server jede Stunde wieder. Nach 36 Stunden bekommt das Team jeden Tag eine Mail. Dieselbe Mail kommt, wenn in
  `wrangler.jsonc` die Angabe `OPENAHV_ABLAGE` fehlt. In der Testumgebung steht dort absichtlich `keine`.
- Sitzungen, Codes und wartende Mails kommen nicht hinein. Nach dem Zurückspielen gelten sie ohnehin nicht mehr.

### Einmal einrichten, 30 Minuten

Das macht die Person, die für die Technik verantwortlich ist, zusammen mit einer zweiten.

1. **Zwei Schlüssel machen.** Jede der zwei Personen führt auf ihrem eigenen Gerät `npm run befehl -- schluessel person-1` aus (die andere mit
   `person-2`). Die erste Zeile ist geheim und kommt in den Passwortspeicher. Die zweite ist öffentlich.
2. **Beide öffentlichen Zeilen eintragen,** in `server/wrangler.jsonc` unter `vars` bei `OPENAHV_KOPIE_FUER`, mit Komma getrennt.
3. **Speicher bestellen.** Bei Infomaniak in der Public Cloud ein eigenes Projekt «openahv-sicherung» anlegen, darin unter «Object Storage» Kennung und
   Schlüssel erzeugen. Beides gleich in den Passwortspeicher. Die Adresse heisst zum Beispiel `https://s3.gva2.infomaniak.cloud/openahv-sicherung` und
   kommt in `wrangler.jsonc` nach `OPENAHV_ABLAGE`.
4. **Speicher einrichten und prüfen:** `npm run befehl -- ablage-einrichten --wo echt`. Der Befehl stellt die Sperre ein und versucht danach selbst zu
   löschen. Er meldet «bereit», wenn das scheitert. Meldet er etwas anderes, den Speicher nicht benutzen.
5. **Die geheimen Werte dem Server geben,** siehe unten.
6. **Nach dem ersten Ausliefern** `npm run befehl -- kopie-machen --wo echt`, eine Stunde warten, dann `npm run befehl -- kopien --wo echt`.

## Zum ersten Mal ausliefern, 45 Minuten

Datenbanken, Speicher und geheime Werte gibt es schon, siehe unten und oben. Alles im Ordner `server`. Zuerst die Testumgebung: überall `--env test`
anhängen und beim Ausliefern `npm run ausliefern -- test --stufe 3`.

1. **Kennungen eintragen.** Die vier `database_id` aus `npx wrangler d1 create` kommen in `wrangler.jsonc`.
2. **Angaben ansehen:** In `wrangler.jsonc` unter `vars` stehen Mailserver
   ([Angaben von Infomaniak](https://www.infomaniak.com/de/support/faq/468/service-mail-e-mail-ports-und-protokolle-imap-smtp-pop3-fur-einen-client-konfigurieren))
   und Postfach schon. `OPENAHV_ABLAGE` und `OPENAHV_KOPIE_FUER` kommen aus dem Abschnitt «Die Sicherung». Fehlt etwas, liefert der Befehl unten nicht
   aus und nennt es beim Namen. Danach kommt die Änderung wie jede andere als Pull Request nach `main`.
3. **Geheime Werte eintragen,** siehe nächster Abschnitt. Beim ersten fragt es, ob es den Worker anlegen soll. Antwort: `y`.
4. **Seite bauen,** im Hauptordner: `uv run ahv build-docs`, dann `uv run python web/build.py`. Für die Testumgebung danach die Plattform einschalten.
   Unter Windows im Fenster `cmd` nacheinander `set OPENAHV_PLATTFORM=an`, `set OPENAHV_STUFE=3` und `uv run python web/plattform.py`, dann dieses
   Fenster schliessen.
5. **Ausliefern:** `npm run ausliefern`. Der Befehl legt zuerst die Tabellen an oder ergänzt sie, dann kommt der Server.
6. **Adresse verbinden:** bei Cloudflare «Workers & Pages», `openahv`, «Settings», «Domains & Routes», «Add», «Custom domain», `openahv.ch`. Für die
   Testumgebung `openahv-test` und `test.openahv.ch`.
7. **Prüfen:** `npm run befehl -- stand --wo echt`. Du siehst: «Riegel: offen», «Daten: 0 Konten» und «Löschliste: stimmt mit der Datenbank überein».

### Bremsen gegen eine hohe Rechnung

Jede steht vor der nächsten, und keine ist für sich allein perfekt. Alle vier bei Cloudflare, in einem neuen Konto wieder einschalten.

1. **Regel gegen Massen:** Domain öffnen, «Security rules», «Create rule», «Rate limiting rules». Wenn «URI Path» mit `/api/` beginnt, je IP höchstens
   50 Anfragen in 10 Sekunden, sonst «Block» für 10 Sekunden.
2. **Ausgabengrenze:** «Billing», «Spend Management», Zeile «Workers», 5 Dollar. Darüber hält der Server an, lesen und rechnen gehen weiter.
3. **Mail bei 3 Dollar:** «Billing», «Billable Usage», «Create budget alert».
4. **Karte mit eigener Monatsgrenze** hinterlegen.

### Einträge der Domain

Sie stehen bei Cloudflare unter «DNS». Ohne sie kommt keine Mail an, oder sie landet im Spam.

| Art | Name | Wert |
|---|---|---|
| MX | `openahv.ch` | `mta-gw.infomaniak.ch`, Priorität 10 |
| TXT, SPF | `openahv.ch` | `v=spf1 include:spf.infomaniak.ch -all` |
| TXT, DKIM | steht bei Infomaniak unter «Mail», «DKIM» | steht am selben Ort |
| TXT, DMARC | `_dmarc.openahv.ch` | `v=DMARC1; p=none; rua=mailto:konto@openahv.ch`, nach zwei ruhigen Wochen `p=reject` |

## Geheime Werte

Sie stehen an genau zwei Orten: beim Dienst und im Passwortspeicher der zwei Personen, unter dem Namen in der ersten Spalte. Nie im Repo, in einer Mail
oder in einem Chat, auch nicht im Chat mit einer KI. Eintragen: `npx wrangler secret put NAME`, dann einfügen. Für die Testumgebung mit `--env test` und
mit eigenen Werten. Sie macht keine Kopien und braucht darum nur die ersten zwei.

Daneben hat jede der zwei Personen ihren eigenen Zugang zu Cloudflare, Infomaniak und GitHub, mit zweitem Faktor: «OpenAHV Cloudflare», «OpenAHV
Infomaniak» und «OpenAHV GitHub». Diese Zugänge laufen auf eine Mail-Adresse ausserhalb von `openahv.ch`. Sonst kommt niemand mehr hinein, wenn die Domain
steht. Unter «OpenAHV Notfall» liegt das Blatt mit den Namen und Nummern.

| Im Passwortspeicher | Name beim Dienst | Was es ist | Wenn es jemand Fremdes hat |
|---|---|---|---|
| «OpenAHV Geheimnis» | `OPENAHV_GEHEIMNIS` | Zufall, mindestens 64 Zeichen. Erzeugen: `node -e "console.log(crypto.randomUUID() + crypto.randomUUID())"` | Neu setzen. Danach sind alle abgemeldet. Wer sich mit Passwort und App anmeldet, braucht einmal «Ich komme nicht mehr hinein» mit einem Ersatzcode. Passkeys gehen weiter. Das alte noch 30 Tage im Passwortspeicher behalten, die Kopien von vorher sind damit unterschrieben |
| «OpenAHV Postfach» | `OPENAHV_POSTFACH_KENNWORT` | Kennwort des Postfachs, von dem die Codes kommen | Bei Infomaniak ein neues erzeugen und eintragen |
| «OpenAHV Speicher» | `OPENAHV_ABLAGE_KENNUNG`, `OPENAHV_ABLAGE_SCHLUESSEL` | Zugang zum Speicher der Kopien | Bei Infomaniak löschen und neu erzeugen. Lesen oder löschen konnte damit niemand etwas |
| «OpenAHV Sicherung» | keiner, der Server kennt ihn nicht | Geheimer Schlüssel für die Kopien. Eine Zeile je Person, nur im Passwortspeicher | Neues Paar machen, die öffentliche Zeile ersetzen. Frühere Kopien bleiben für die fremde Person lesbar, bis sie nach 30 Tagen verschwinden, falls sie an den Speicher kommt. Darum auch den Zugang zum Speicher wechseln |

**Beim Zurückspielen braucht es dasselbe `OPENAHV_GEHEIMNIS` wie vorher.** Mit einem anderen erkennt niemand mehr, ob die Kopie echt ist, und die Codes
aus den Apps gelten nicht mehr.

## Was von selbst läuft

| Wann | Was | Scheitert es |
|---|---|---|
| alle 5 Minuten | wartende Mails. Kopie der Löschliste, falls sie sich geändert hat | Mails bis zu acht Mal in zwei Tagen, die Liste beim nächsten Lauf |
| jede Stunde, in einem eigenen Lauf | Sicherung, falls die letzte älter ist als ein Tag | nächste Stunde wieder, nach 36 Stunden Mail ans Team |
| jede Stunde | Abgelaufene Sitzungen, Codes und Zähler löschen. Unbenutzte Konten nach zwei Mails löschen, höchstens fünf je Stunde. Nachschauen, ob die Sicherung noch läuft | nächste Stunde wieder |
| jede Nacht | Bestätigungen laufen ab, vorher zwei Mails. Belege, Ereignisse, Adressen und das Protokoll nach ihrer Frist löschen. Löschliste vergleichen | nächste Nacht wieder, `stand` und die Verwaltung zeigen es |

Die Fristen stehen in `src/konten/aufraeumen.js` und in der Datenschutzerklärung. Ein Test vergleicht beide.
