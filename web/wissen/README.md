# Wissensbasis

Daraus antworten die Suche, die Seite «Fragen», das Fenster «Hilfe» und die KI. Der Bau liest die fertigen Seiten und den Export des Modells und schreibt nach `web/dist/daten/wissen/`:

- `index-<Stand>.json`: der Index der Suche. Er lädt erst, wenn jemand sucht (rund 400 kB gepackt).
- `<Stand>/<Kennung>.json`: je Stelle eine kleine Datei mit ihrem ganzen Text. Die Seite holt nur jene, die sie zeigt.
- `chat-<Stand>.json`: die Regler, die die KI vorschlagen darf, mit Grenzen und Schritten, und die Jahre, die der Prüfer kennen muss.

Ist die Plattform eingeschaltet, baut `web/build.py` sie am Schluss selbst. Von Hand geht es so:

```bash
uv run python web/build.py            # zuerst die ganze Seite
uv run python web/wissen/bauen.py     # dann die Wissensbasis, unter einer Minute
```

## Was wo steht

| Datei | Inhalt |
|---|---|
| `antworten.yaml` | fertige Antworten auf die häufigsten Fragen, die Rechnungen dafür und drei Beispielfragen je Seite |
| `alltag.yaml` | wie Laien nach einer Stelle fragen. Nur für die Suche, die Seite zeigt es nicht |
| `aussen.yaml` | Artikel aus Gesetzen im Wortlaut und Seiten der Ämter, auf die sich Antworten stützen |
| `begriffe.yaml` | Begriffe, die im Verzeichnis des Entscheidkatalogs fehlen oder dort nur kurz stehen. Bei beiden gilt dieser Eintrag |
| `zahlen.yaml` | je Gruppe von Reihen eine Karte. Sie kennt jedes Jahr, «AHV Defizit 2037» zeigt genau dieses |
| `faelle.yaml` | feste Sätze, zum Beispiel wenn jemand eine Empfehlung will. Hier schreibt nie eine KI |
| `regler.yaml` | wie jeder Regler für die KI heisst. Grenzen und heutige Werte setzt der Bau ein |
| `lagen.yaml` | feste Regeln für Lagen, in denen eine falsche Antwort weh tut: Tod, Scheidung, Krankheit, Rückkehr aus dem Ausland. Dazu Regeln für das Konto auf dieser Seite und für häufige Fragen |
| `suchwoerter.yaml` | Alltagswort und das Wort, unter dem die Seite die Sache führt. Dazu kommen jene aus `../texts/de/suchwoerter.yaml`, die auch die Seite ohne Plattform braucht |
| `bauen.py`, `stellen.py`, `suchindex.py` | Bau, Zerlegung der Seiten in Stellen, Gewichte der Suche |
| `../static/js/plattform/fragen/suchlogik.js` | die Suche im Browser. Sie zerlegt Wörter genau gleich wie `suchindex.py` |

## Lagen, in denen eine falsche Antwort weh tut

Wer «Meine Frau ist tot» tippt, soll nicht zufällig bei den Berufen landen. Für Fragen zur eigenen Lage oder der einer nahen Person gelten drei Grenzen:

1. Die richtige Antwort oder der Weg zur Auskunft (`persoenliche_fragen`) steht immer unter den ersten zwei.
2. Zuoberst falsch ist höchstens 1 von 20 Fragen, die beim Bau niemand kannte.
3. Zuoberst steht nie eine Antwort zu einem Anspruch, um den es nicht geht.

So arbeitet die Suche dafür, die Angaben stehen in `lagen.yaml`:

- **Wer von sich spricht, bekommt die Auskunft** (`guide`). Ausgenommen sind Fragen, die klar von Finanzen, Politik, Modell oder Bedienung handeln. Zuoberst steht sie, sobald etwas unklar ist. Denn nach Punkten stimmt bei der eigenen Rente nur jede zweite Antwort.
- **Feste Regeln** (`rules`) führen bei Tod, Scheidung, Krankheit, Pflege, Vorbezug und Rückkehr zu ihrer Antwort. Zuoberst steht sie nur, wenn nichts anderes in der Frage steckt und die Suche nach Punkten zur selben Antwort kommt. Beim Tod reicht die Regel, wenn jemand nach Leistungen oder der Anmeldung fragt.
- **Antworten zu einem Anspruch** (`claims`) stehen bei einer persönlichen Frage nie zuoberst, nur weil ihre Wörter passen.
- **Mundart** erkennt die Suche am Klang: «gschtorbä», «gstorbe» und «gestorben» sind dasselbe. «isch», «mues» und «öpper» sagen so wenig wie «ist», «muss» und «jemand» (`MUNDART` in `suchindex.py`).
- **Richtige Wörter sind keine Tippfehler:** «witer» (weiter) sieht aus wie «Witwer», «abgeben» wie «ableben». Solche Wörter stehen in der Liste `RICHTIG` in `suchindex.py`.
- **Antworten zum Konto, zum Melden eines Todesfalls und zu eigenen Grafiken** (`near`) kommen nur, wenn die Frage ein Wort dazu nennt. «AHV-Karte verloren» meint nicht das Konto auf dieser Seite.
- **Beim Konto entscheiden Sache und Absicht** (`account_rules`): «Name» und «ändern» führen zum Profil. Es gilt die erste Regel, die zutrifft, danach zählen Punkte. Nennt die Frage ein Amt (`nicht_konto`), gelten diese Regeln nicht.
- **Häufige Fragen zu den Finanzen und zur Bedienung** (`topic_rules`) haben ebenso feste Regeln: «Schrift» und «klein» führen zur Schriftgrösse. Wer für sich fragt, bekommt sie nicht, ausser die Frage nennt die Seite.
- **Eine Antwort zur eigenen Rente** (`own`) steht nie ohne den Weg zur Auskunft da, ausser jemand tippt ihre Frage genau so.
- **Antworten zur Bedienung** (`site`) bleiben auch bei «ich» stehen: «Wo ändere ich einen Wert?». Passt eine nur ungefähr und nennt niemand die Seite, steht die Auskunft darüber.
- **Ist unklar, ob jemand für sich fragt,** steht die Auskunft wenigstens an zweiter Stelle: «Stelle verloren mit 61, AHV Beiträge weiter?». Bei klaren Finanzwörtern (`anderes`) nicht.

Die Antworten `todesfall`, `todesfall_melden`, `invaliditaet` und `rueckkehr` sagen nur, wer entscheidet und wo man sich meldet. Beträge, Altersgrenzen und Bedingungen gehören nicht hinein, das prüft ein Test.

Wer etwas daran ändert, misst mit neuen Fragen von jemandem, der die Datei nicht kennt: persönliche, gewöhnliche und solche zur Bedienung, auch in Mundart und als Stichworte. Neue Fragen zeigen aber nicht, was vorher ging. Darum zählt ein Test (`test_no_more_everyday_questions_miss_their_answer_than_before`), wie viele der eigenen Alltagsfragen ihre Antwort unter den ersten drei verfehlen. Es dürfen nie mehr sein als vor diesen Regeln.

Bei der letzten eigenen Messung am 26. Dezember 2026 stand bei 79 von 80 persönlichen Fragen die Auskunft oder die richtige Antwort unter den ersten zwei. Zuoberst falsch waren 11, mehr als die vier, die erlaubt sind. Die meisten davon sagen ohne Zusammenhang nicht, worum es geht, zum Beispiel «zu spät?». Die eine Frage ohne Auskunft und drei zum Melden eines Todesfalls sind seither behoben und im Test. Neu gemessen ist das nicht.

## Antworten zur Plattform

Antworten zu Konto, Vorschlägen, eigenen Grafiken und Vorträgen gibt es nur, wenn es die Sache gibt. In `antworten.yaml` steht dafür:

- `page`: die Seite, zu der die Antwort führt. Fehlt sie im Bau, fehlt die Antwort. Ohne Plattform erscheint so keine.
- `stage`: die Stufe, ab der die Antwort gilt. Die Seiten zum Konto gibt es schon in Stufe 1, aber dort hat nur das Team eines.
- `text_2`: der Wortlaut in Stufe 2, zum Beispiel weil es dort eine Einladung braucht.
- `anchor`: die Karte auf der Seite, die ein Skript zeichnet, zum Beispiel `konto.html#zugang` (`DRAWN` in `bauen.py`).

Ein Test baut die Wissensbasis für die Stufen 1, 2 und 3. Ein zweiter prüft, dass es jeden Knopf und jede Seite in «…» so gibt.

## Die Suche nach Grafiken

Die Bibliothek der Grafiken gewichtet anders als die Suche der ganzen Seite (`chart_index` in `suchindex.py`, `rankedCharts` in `suchlogik.js`):

- Wie selten ein Wort ist, misst sich nur an den Grafiken.
- Auch kleine Wörter zählen. «Wie viele kommen und wie viele gehen?» lebt von ihnen.
- Der Titel und die Kernwörter (`about.words` in `web/fakten/`) zählen mehr als die langen Listen in `alltagswoerter.yaml`.
- Stücke von vier Buchstaben verbinden Wörter, die nur einen Teil gemeinsam haben.
- Die fertige Antwort, die am besten passt, leiht der Frage ihre Wörter.
- Die Suche der ganzen Seite stimmt mit, denn die beiden irren sich an verschiedenen Stellen.
- Da steht nur, was auch die Suche der ganzen Seite findet. Sonst brächte «Fussballmeisterschaft» wegen der Wortstücke Grafiken zur Wirtschaft.

Die Zahlen dazu stammen nicht aus Prüffragen, sondern aus den eigenen Fragen der Grafiken: Jede fehlte einmal im Index, dann suchten wir sie. Ein allgemeines Verzeichnis gleicher Wörter und ein Ausgleich für lange Einträge brachten dabei nichts, darum gibt es sie nicht.

## Wie die KI damit antwortet

1. Der Browser schickt die Frage. Ein kleines Modell ordnet sie ein und nennt Suchwörter (`server/src/chat/`).
2. Der Browser sucht damit bis zu zehn Stellen und schickt nur ihre Kennungen. Den Text liest der Server aus denselben Dateien.
3. Die KI schreibt Satz für Satz und nennt zu jedem die Stelle. Eine Zahl des Modells schreibt sie als Marke: `{fund_ratio@2040: 29,8 %}`.
4. Der Prüfer im Browser (`../static/js/plattform/fragen/pruefer.js`) vergleicht jeden Satz mit den Stellen und setzt die Zahl selbst ein. Was er nicht findet, erscheint nicht.

Darum trägt jede Zahl in einer Stelle ihre Herkunft und ihren Platz im Text (`marks`: Zahl, Herkunft, Anfang). Wie gut die KI antwortet, misst `server/betrieb/ki/`. Die 240 Prüffragen dafür füllt dieser Bau mit den Zahlen der Seite:

```bash
uv run python web/wissen/bauen.py --pruefsatz server/.lokal/ki/pruefsatz.json
```

## Eine Antwort schreiben

Ein Eintrag in `antworten.yaml`, mehr braucht es nicht. Was die Felder heissen, steht oben in der Datei.

1. **Zuerst die Stelle lesen,** die unter `read` steht. Was dort nicht steht, gehört nicht in die Antwort.
2. **Nie ein Ergebnis des Modells tippen.** Es steht als Marke da, zum Beispiel `[[q fund_ratio base 2040]]`. Für eine andere Einstellung trägt man sie oben unter `runs` ein, und der Bau rechnet sie. Unterschiede rechnet er auch: `[[calc 0.001 1 q … - q …]]`.
3. **Hängt ein Satz an einem Ergebnis,** zum Beispiel «Das Geld reicht bis 2130», kommt die Bedingung unter `holds`.
4. **Kurze Sätze, einfache Wörter, kein Urteil** über eine Reform. Keine Gedankenstriche und keine Semikolons.
5. **Gilt etwas nur bis zu einem Tag,** zum Beispiel vor einer Abstimmung, steht er unter `until`. Danach zeigt die Suche die Antwort nicht mehr, auch wenn die Seite seither nicht neu gebaut ist.
6. **Unter `also`** ein paar andere Arten, dasselbe zu fragen. Das hilft der Suche mehr als alles andere.
7. **Ein Knopf oder eine Seite** steht in «» genau so da, wie sie auf der Seite heisst. Ein Test vergleicht die Namen.

## Ein Gesetz zitieren

Auf Fragen nach den eigenen Rechten antwortet die Seite nur mit der allgemeinen Regel und nennt den Artikel. Der steht in `aussen.yaml`, Wort für Wort aus der Datei in `data/raw/`. Ein Test vergleicht jeden Satz. Auslassen ist erlaubt, «…» zeigt es.

Seiten der Ämter stehen dort in eigenen Worten, mit dem Tag, an dem sie jemand gelesen hat. Sie veralten. Wer eine Antwort ändert, liest zuerst die Seite nach.

**Jeden Mai und jeden Dezember alle Gesetze nachlesen.** Gesetze und Verordnungen ändern in der Schweiz meist auf den 1. Januar oder den 1. Juli. Fedlex zeigt auch Fassungen, die schon beschlossen sind und erst später gelten. Bei jedem Gesetz steht `compared`, der Tag des Vergleichs. Er steht auch auf der Seite. Daneben steht `checked`, der letzte Tag, für den der Vergleich gilt: im Mai der 31. Dezember, im Dezember der 30. Juni. Sechzig Tage vorher warnt der Bau. Danach steht bei jedem Treffer aus diesem Gesetz, dass es sich geändert haben kann, die KI nimmt es nicht mehr, und ein Test scheitert, bis jemand nachgelesen und beide Tage nachgeführt hat.

Kommt ein neues Gesetz, zum Beispiel mit neuen Beträgen, zuerst die Datei und `data/sources.yaml` erneuern, dann hier `source`, `stand` und den Wortlaut.

Ändert sich nur ein Betrag auf einen Tag, bleibt der Rest des Artikels stehen. Der Betrag kommt unter `dated`, mit `until: 2026-12-31` für den alten und `from: 2027-01-01` für den neuen. Hat der neue schon eine eigene Datei in `data/raw/`, steht sie dort bei `source`. Was erst später gilt, nennt die KI vorher nur zusammen mit dem Jahr. Was vorbei ist, fällt am Tag danach von selbst weg. Gilt der ganze Erlass erst später, steht `from` neben `stand`.

Eine Ausnahme gehört dazu, sobald ein Satz ohne sie für jemanden falsch wäre, auch wenn sie in einem anderen Absatz oder in den Übergangsbestimmungen steht. Beispiel: Das Referenzalter ist 65, für Frauen der Jahrgänge 1961 bis 1963 liegt es tiefer.

## Was die KI damit macht

Sie wählt aus, die Seite spricht. **Kein Wort der KI erscheint.** Zu jedem ihrer Sätze zeigt die Seite den ganzen Text, den er meint: eine fertige Antwort mit ihrer Frage, einen Begriff, einen Absatz von «Fragen» oder «Grenzen», oder eine Zeile mit Zahlen des Modells. Der Code steht in `web/static/js/plattform/fragen/geprueft.js`. Für die Texte hier heisst das:

- Jede fertige Antwort muss allein stimmen, mit Bedingungen, Ausnahmen und Datum.
- **Aus einem Gesetz erscheint nie ein Wort als Antwort.** Die Ausnahme steht oft in einem anderen Absatz, einem anderen Artikel oder in einer Verordnung, und eine Liste davon würde nie vollständig. Eine Frage zum Recht beantwortet eine fertige Antwort, die sich auf den Artikel stützt (`read`). Gibt es keine, nennt die Seite nur den Artikel mit Link zum Bund. In der Suche ohne KI steht bei jedem Auszug, dass er einer ist.
- **Beträge, die wechseln, brauchen im selben Satz ein Jahr** («2026 mindestens 1’260 Franken»). Welche das sind, steht unter `amounts` in `aussen.yaml`. Sonst bricht der Bau ab.
- Texte über 1100 Zeichen erscheinen nicht als Antwort.

## Wann der Bau abbricht

Ein Link führt ins Leere. Eine Bedingung gilt nicht mehr. Eine getippte Zahl steht an keiner der genannten Stellen. Ein Anteil steht ohne Prozentzeichen da. Eine Reihe des Modells hat keine Karte. Der Rechner nimmt eine Einstellung nicht an. Die Seiten zeigen einen anderen Stand als der Export, oder das Modell rechnet heute anders als beim Bau der Seite.

Nur ein Hinweis kommt, wenn `alltag.yaml` eine Stelle nennt, die es nicht mehr gibt, oder wenn eine Antwort abgelaufen ist.

## Prüfen

```bash
uv run pytest tests/test_plattform_fragen_suche.py     # die Suche, ohne Modell und ohne Bau
uv run pytest tests/test_plattform_fragen_wissen.py    # die echte Seite, dazu jede Prüfung gegen etwas Kaputtes
cd server && npm test                                  # die Ansicht «Fragen» in einem nachgebauten Browser
```

Ob die Suche gut ist, sagen diese Tests nicht, denn ihre Fragen sind bekannt. Das zeigen nur neue Fragen von jemandem, der die Seite nicht kennt.

Antworten und Alltagsfragen hat eine KI geschrieben. Das Gegenlesen durch einen Menschen steht aus.
