# Faktengrafiken

Zwölf Fragen zur AHV, jede mit einer Grafik, die man drucken darf. Titel, Antwort, Lesehilfe, Quelle, Erlaubnis und Adresse stehen im Bild selbst, denn Bilder wandern ohne ihre Seite weiter.

Aus jeder Beschreibung `<name>.yaml` macht der Bau:

- `grafiken/<name>.html`: die Seite dazu, mit der Tabelle und dem Bild. Sie geht auch ohne JavaScript.
- `grafiken/<name>.svg` und `<name>-quadrat.svg`: das ganze Bild, quer und quadratisch. Diese Adressen bleiben, andere Seiten binden sie ein.
- `grafiken/<name>.csv`: die Zahlen für Excel.
- `daten/fakten/<name>.json`: Inhalt und Werte für `drawChart`, zum Beispiel in einem Vorschlag oder auf einer Folie.

Dazu kommen die Bibliothek (`grafiken.html`) und ihr Verzeichnis (`daten/fakten/verzeichnis.json`).

Ist die Plattform eingeschaltet, baut `web/build.py` das alles selbst. Allein geht es in Sekunden, wenn die Seite schon einmal gebaut ist:

```bash
uv run python web/fakten/bauen.py
```

## Was wo steht

| Datei | Inhalt |
|---|---|
| `<name>.yaml` | eine Grafik: Frage, Antwort, Reihen, Rechnung, Lesehilfe, Prüfwerte, Wörter für die Suche |
| `eigene.yaml` | wie jede Reihe heisst, wenn jemand sie in eine eigene Grafik nimmt, und mit welchen sie sich eine Achse teilen darf |
| `alltagswoerter.yaml` | was Menschen eintippen, wenn sie eine Grafik suchen. Nur für die Suche, auf keiner Seite zu sehen |
| `data/` | Quellen, die nur Grafiken brauchen, samt den Originalen. Aufgebaut wie `data/` im Hauptordner |
| `quellen.yaml` | wie jede Quelle im Bild heisst und was man mit ihren Zahlen darf, im Wortlaut des Amts |
| `werte/*.csv` | die amtlichen Zahlen, jede mit der Zelle, in der sie im Original steht. Nie von Hand ändern |
| `fakten_daten.py` | liest die Beschreibungen, rechnet die Reihen und prüft alles |
| `fakten_seiten.py` | Seiten, Tabellen und Bibliothek als HTML |
| `bauen.py`, `zeichnen.mjs` | der Bau. Er ruft denselben Zeichner auf wie der Browser |
| `../static/js/plattform/grafiken/` | der Zeichner, das Ablesen, die Bibliothek und die Merkliste |
| `../texts/de/plattform/grafiken.yaml`, `bau/grafiken.yaml` | alle Sätze der Oberfläche |
| `../../scripts/fakten_werte.py` | schreibt `werte/` aus den Originaldateien |

## Eine Grafik dazulegen

1. **Quelle eintragen.** Nur amtliche oder wissenschaftliche. Datei, Prüfsumme und Nutzungsbedingungen gehören in `data/sources.yaml`, wenn auch das Modell sie benutzt, sonst in `web/fakten/data/sources.yaml`. Beide sind gleich aufgebaut. Kurzname und Erlaubnis in `quellen.yaml`. Erlaubt der Herausgeber selbst weniger als das Gesetz, steht beides da (`against`), denn wer drucken will, muss es wissen. Dateien des BSV bleiben draussen, ihre Zahlen kommen mit der Fundstelle hinein.
2. **Zahlen holen.** In `scripts/fakten_werte.py` eine Funktion schreiben, dann `uv run python scripts/fakten_werte.py <tabelle>`. Das Skript bricht ab, wenn eine Überschrift anders heisst oder ein Jahr fehlt.
3. **Beschreibung schreiben.** Am einfachsten eine ähnliche kopieren.
4. **Wörter sammeln,** damit man die Grafik auch findet (nächster Abschnitt).
5. **Prüfen:** `uv run pytest tests/test_plattform_grafiken_fakten.py`, dann das Bild in Farbe, in Grau und auf dem Telefon ansehen.
6. **Zeigen Sie das Bild jemandem, der die Seite nicht kennt.** Fragen Sie, was es sagt und was nicht. Was diese Person falsch versteht, verstehen andere auch falsch.

## Damit man eine Grafik findet

Die Suche kennt nur Wörter, keinen Sinn. «Notvorrat» führt nur darum zum AHV-Fonds, weil das Wort in `alltagswoerter.yaml` steht.

1. In die Beschreibung gehören etwa zehn Fragen (`questions`) und fünfzehn naheliegende Wörter (`words`).
2. In `alltagswoerter.yaml` kommen gut hundert Wörter dazu, auf die man selbst nie käme: «Zahltag», «Kässeli», «Poschtizettel». Lassen Sie jemanden, der unsere Wörter nicht kennt, Fragen vieler verschiedener Menschen aufschreiben, und übernehmen Sie, was für diese eine Grafik spricht.
3. Messen Sie danach mit neuen Fragen, die beim Sammeln niemand gesehen hat. Mindestens 27 von 30 sollen die richtige Grafik unter den ersten drei haben. Mit Fragen, die man schon kennt, misst man nur das eigene Gedächtnis.

## Damit man die Reihen in eigene Grafiken nehmen kann

Auf der Seite `/grafik` stellen Fachleute Reihen aus verschiedenen Grafiken zusammen. «Frauen» genügt dort nicht mehr als Name. Jede gezeigte Reihe braucht darum einen Eintrag in `eigene.yaml`, sonst bricht der Bau ab:

- `name` steht für sich, zum Beispiel «Erwerbsquote ab 65, Frauen». `short` passt neben eine Linie, höchstens 26 Zeichen.
- `axis` sagt, was in dasselbe Bild darf. Fehlt es, gilt die Einheit. Bei Franken muss dastehen, zu welchen Preisen: «Franken von damals» und «Franken von 2025» teilen sich nie eine Achse.
- Eine Reihe, die niemand mischen soll, weil unten kein gewöhnliches Jahr steht, kommt unter `not`.

Eine neue Grösse des Modells kommt unter `model` dazu. Sie nennt nur die Spalte aus `web_export.py`, nie eine Formel, und Franken immer zu Preisen von 2025.

## Wie die Sätze sein müssen

- **Der Titel ist eine Frage** in Alltagswörtern, die Antwort steht gleich darunter. Beide bevorzugen niemanden. «Wie stark stiegen Mindestrente, Löhne und Preise?» ist neutral, «Steigen die Renten so stark wie die Löhne?» misst nur an den Löhnen.
- **Die Antwort steht überall ganz:** im Bild, auf der Karte und in der Vorschau eines Links. Eine halbe täuscht, auch wenn jede Zahl stimmt. Höchstens 240 Zeichen, wenn die Zahlen eingesetzt sind.
- **Keine Zahl aus den Daten ist getippt.** Sie steht als Marke da, zum Beispiel `{anteil@2025}`. Alle Formen stehen oben in `saetze.js`. Wer doch eine Zahl tippt, etwa ein Alter, erklärt sie unter `typed`.
- **Hängt ein Satz an den Daten,** zum Beispiel «zuletzt von 2014 bis 2019», kommt die Bedingung unter `holds`. Stimmt sie mit neuen Zahlen nicht mehr, bricht der Bau ab.
- **`reading` übersetzt eine Zahl** in den Alltag. **`misreading` sagt, was man leicht falsch versteht.** Beide stehen im Bild. Darum verweist dort nichts auf eine Tabelle oder einen Abschnitt, den es nur auf der Seite gibt.
- **`breaks` nennt jeden Bruch in den Daten:** Lücken, Schätzungen, neue Zählweisen. Mit `short` steht er auch in der Zeichnung.
- Keine Gedankenstriche, keine Semikolons, «ss» statt «ß».

## Was der Zeichner nicht zulässt

Niemand kann diese Regeln abschalten, auch nicht für eine eigene Grafik.

- Balken und Flächen beginnen bei null, und es gibt nur eine y-Achse.
- Jahre haben gleiche Abstände. Fehlt ein Jahr, bleibt eine Lücke.
- Gemessenes ist durchgezogen. Szenarien, Rechnungen und Jahre, die ein Amt selbst nur geschätzt hat, sind gestrichelt und liegen auf hellem Grund.
- Das Etikett (Fakt, Szenario des Bundes, Rechnung) entsteht aus den Daten.
- Jede Reihe erkennt man auch ohne Farbe.
- Ein markierter Wert ohne Platz bricht den Bau ab. Ebenso ein Text, der der Grafik zu wenig Platz lässt.

## Wann der Bau abbricht

Eine Zahl weicht vom Prüfwert aus einer zweiten Quelle ab. Eine Bedingung unter `holds` stimmt nicht mehr. Eine getippte Zahl ist nicht erklärt. Eine Marke zeigt auf ein Jahr ohne Wert. Eine Quelle ist genannt und nicht gebraucht, oder gebraucht und nicht genannt. Eine Grafik verweist auf eine, die es nicht gibt. Im Bild fehlt der Platz.

## PowerPoint-Dateien prüfen

Die Tests lesen jede Datei zurück und vergleichen die Zahlen. Ob ein Programm sie auch öffnet, prüft man von Hand, wenn sich `powerpoint.js`, `folienbau.js` oder die mitgelieferte PptxGenJS geändert hat. Auf GitHub läuft das nicht, weil es jeden Lauf verlängern würde.

**Mit LibreOffice**, im Ordner `server/`:

```
node --disable-warning=ExperimentalWarning tests/grafiken/in-libreoffice.js
```

Liegt LibreOffice nicht im Suchpfad, kommt der ganze Pfad dahinter, unter Windows meist `"C:/Program Files/LibreOffice/program/soffice.com"`. Zu jedem Testvortrag steht danach «gut» oder «FALSCH» mit der Zahl der Seiten. Das zeigt, dass die Datei aufgeht und keine Folie fehlt. Wie die Folien aussehen, zeigt es nicht.

**Mit PowerPoint:** in der Werkstatt einen Vortrag mit Linien, Balken und Flächen bauen, mit dem Knopf «Für PowerPoint» speichern und öffnen. PowerPoint darf keine Reparatur anbieten, und hinter jeder Grafik müssen unter «Daten bearbeiten» die Zahlen stehen.

## Neue Zahlen vom Amt

1. Die Originaldatei wie im Repo üblich erneuern (`docs/aktualisieren.md`).
2. `uv run python scripts/fakten_werte.py` schreibt die Tabellen neu.
3. In den Beschreibungen das letzte Jahr ändern, bei `x`, `marks`, in den Marken der Sätze und in `measure`.
4. Neue Prüfwerte aus einer zweiten Quelle unter `checks` eintragen.
5. Bauen. Was nicht mehr stimmt, meldet sich.
