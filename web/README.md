# Webseite von OpenAHV

Statische Webseite zum Modell: Kernzahlen und Grafiken des Basisfalls und der Szenarien Tief und Hoch, je Zahl Quelle und
Entscheid, ein Rechner mit den Reglern des Modells und der Entscheidkatalog als Seiten. Die Seite rechnet nichts selbst:
Jede Zahl kommt aus `run()` (Entscheide G-3.1 und G-3.6).

## Starten

```bash
uv sync                               # einmal: Umgebung mit der Gruppe «web»
uv run python web/fetch_pyodide.py    # einmal: Laufzeit fürs Rechnen im Browser holen (23 MB, mit Prüfsummen)
uv run python web/build.py            # Seite bauen -> web/dist/
uv run python web/serve.py            # http://127.0.0.1:8137/
```

Ohne `fetch_pyodide.py` läuft alles ausser dem Rechner; die Seite sagt dann, was fehlt. `web/dist/` und `web/vendor/`
stehen nicht im Repo. Es braucht keinen bezahlten Dienst, kein Node und keinen Zugang zum Netz ausser für das einmalige
Holen der Laufzeit.

Die Seiten «Methode» entstehen aus den Kapiteln des Methodenberichts nach `uv run ahv build-docs`; fehlt dessen letztem
Lauf eine Zahl oder Tabelle, bricht der Bau ab, nur `web/build.py --entwurf` markiert die Stelle im Text und baut weiter.

## Woher die Zahlen kommen

| Schritt | Wo | Was |
|---|---|---|
| Export | `src/ahv_model/web_export.py` | ruft `run()` für Basis, Tief, Hoch und jede Szenariodatei mit den Modelljahren des Basisfalls auf; schreibt je Parameter Quellen (Herausgeber, Stand, Fundstelle) und Entscheide, je Ergebnisgrösse ihre Entscheide und wichtigsten Parameter |
| Vergangenheit | `src/ahv_model/web_export.py` | `observed()`: amtliche Ist-Werte ab 2015 aus `validation/reference/` (Betriebsrechnung der AHV, Bevölkerung, Minimalrente), je Wert Quelle und Fundstelle; drei Kennzahlen daraus mit den Funktionen des Modells. `back_calculation()`: die Rückrechnung des Modells ab 2015. `periods()`: Zeiträume, die aus einem Lauf abgelesen sind |
| Finanzperspektiven | `src/ahv_model/web_export.py` | `bsv_projections()`: die Finanzperspektiven des BSV nach geltender Ordnung (nur das Referenzszenario, Entscheid Q-3.1; laufende Preise und konstante Preise 2025) und frühere Fassungen, wo das BSV laufende Preise veröffentlicht hat; je Wert Quelle und Fundstelle, nichts umgerechnet |
| Bau | `web/build.py` | schreibt `daten/*.json`, je Lauf die ganze Jahrestabelle als CSV, dazu `beobachtet.csv`, `rueckrechnung.csv` und `bsv.csv`, setzt die Zahlen in die Texte ein, rendert den Katalog, packt das Modell für den Browser |
| Seiten | `web/static/js/` | zeigen die Zahlen; Grafiken als SVG, «Woher?» als Dialog |
| Rechner | `web/static/js/rechen-worker.js` | lädt den unveränderten Python-Code des Modells mit Pyodide und ruft `web_export.calculate_json` auf, das `run()` aufruft |

`tests/test_web_export.py` zeigt, dass die exportierten Zahlen Bit für Bit die von `run()` sind und dass die Regler die
Szenariodateien genau treffen, die nur einzelne Werte setzen. `tests/test_web_site.py` prüft den Bau.

**Keine Modellzahl von Hand.** Ergebnisse, Werte von Parametern, Horizonte und Anzahlen stehen in den Texten als
Zeichen, die der Bau aus dem Export füllt. Von Hand stehen nur Jahre, die sagen, welcher Wert gemeint ist («2040»),
oder die ein Gesetz oder ein Entscheid nennt:

| Zeichen | Bedeutung |
|---|---|
| `[[q fund_ratio base 2040]]` | Grösse, Lauf, Jahr; wird ein Knopf mit «Woher?» |
| `[[m fund_negative_first base]]` | ein Jahr, das der Export aus der Jahrestabelle abliest |
| `[[w leer 50 base]]`, `[[w unter 50 2040 base]]`, `[[w nie base]]` | Zahl der Monte-Carlo-Simulation (Entscheid L-4.6): Jahr «Fonds leer» beim Perzentil 10, 50 oder 90; Wahrscheinlichkeit eines Fonds unter 0 oder 50 Prozent in einem Jahr; Anteil der Läufe ohne leeren Fonds |
| `[[e mischindex_viertel 2030 2040]]` | was ein Beispiel aus `examples.yaml` gegenüber seinem Ausgangsszenario pro Jahr an Ausgaben spart, Mittel der Jahre, laufende Preise |
| `[[b gesetz]]`, `[[b bis]]` | Zahl des Beispiels «Referenzalter 66» («Reicht das?», Entscheid C-1.4): Fonds mit dem Satz des Gesetzes (`gesetz`), mit dem neutralen Satz (`neutral`), ohne Kürzung (`ohne`), das Jahr dazu (`jahr`), tiefster Stand (`tief`, `tief_jahr`), letztes Jahr unter einer Jahresausgabe (`bis`), die Sätze (`satz`, `satz_neutral`), jährlicher Gewinn und Lücke ohne Reform in Prozent der Ausgaben (`gewinn_von`, `gewinn_bis`, `luecke_von`, `luecke_bis`) |
| `[[p iv_debt_to_ahv base 2025 0]]` | Wert eines Parameters (Szenario, Jahr, Nachkommastellen) |
| `[[h inflation]]`, `[[h inflation 1]]` | amtlicher Horizont eines Parameters, wahlweise plus Jahre |
| `[[j base_year]]` | Jahr des Modells (`base_year`, `last_year`, `first_projection_year`, `first_observed_year`, `last_year_of_bsv_comparison`) |
| `[[n sliders]]` | Anzahl (Parameter, Regler, Quellen, Entscheide …) |
| `[[d C-2.1]]`, `[[k C-2.1]]` | Verweis auf einen Entscheid, mit Titel aus dem Katalog oder nur das Kürzel |
| `[[x note_after_bsv_long]]` | fester Hinweis des Modells im eigenen Wortlaut |
| `[[s version]]`, `[[u repo_url]]` | Stand des Baus, Adresse aus `site.yaml` |

## Seiten für Laien (Rechner, Blatt, Änderungen)

- **Rechner** (`static/js/rechner.js`, `karten.js`): Grafik, drei Kennzahlen und «Ihre Einstellungen» (Kreuz je Wert,
  «Alles zurücksetzen», «Link kopieren», Szenariodatei) stehen links fest, nur die Karten scrollen; auf dem
  Handy stehen sie oben und scrollen mit. Ist ein Topf eingeschaltet (Kapital pro Geburt, Solidaritätsfonds), stehen unter
  der Grafik des AHV-Fonds seine Grafik, seine Kennzahlen und «Wer zahlt was?» (`static/js/toepfe.js`, Zahlen aus
  `src/ahv_model/web_pots.py`). Der Rechner lädt beim Öffnen im Hintergrund (Balken), Einstellungen davor bleiben erhalten. Bricht ein Lauf
  ab, bleibt die letzte gültige Grafik stehen.
- **Annahmen-Karten:** je Regler eine Karte; zugeklappt eine Zeile (Name, Wert, Tempo, Zeichen), aufgeklappt Diagramm,
  Schnellwahl (tief, Referenz, hoch, Eigene Annahme), Stützpunkt, Tempo, Einordnung, «Herkunft und Methode». Drei Arten:
  Entwicklung (Diagramm mit gemessener Reihe, amtlicher Spanne, Fortsetzung, eigener Linie; Punkt ziehbar), Rate
  (Balken pro Jahr, Mittel), Gesetz (Treppenlinie, Startjahr, Übergang). Die Fortsetzung nach dem Horizont gehört zur
  Karte der amtlichen Reihe («Langfrist selbst einstellen»). Ein getipptes Tempo rechnet das Modell in den Stützpunkt
  um (`web_export.pace_support`). Welche Karten oben stehen, wählt `sliders.yaml`.
- **Womit das Modell rechnet** (`annahmen.html`): Die fünf Teile (wichtigste Annahmen, Gesetz, Abgeleitetes, alle
  Parameter, Vergleich mit dem BSV) schreibt `src/ahv_model/web_sheet.py` aus dem Export; Seite und
  `daten/annahmenblatt.csv` stammen aus derselben Struktur (`daten/annahmenblatt.json`). Mit Einstellungen in der
  Adresse erscheint die Spalte «Ihre Einstellung».
- **Änderungen** (`aenderungen.html`): `CHANGELOG.md` des Repos, ein Abschnitt je Version.
- **Begriffe am Wort:** Seiten mit `begriffe: ja` im Kopf erklären die Begriffe des Katalogs beim Darüberfahren;
  `abschnitte: zu` klappt die Abschnitte zu. Messung der Seite: `scripts/messung_webseite.js`.

## Aufbau

```
web/
├── build.py            Bau der Seite
├── serve.py            lokaler Server (nur 127.0.0.1), sendet dieselbe Sicherheitsregel wie die Seiten
├── fetch_pyodide.py    holt die gepinnte Python-Laufzeit, prüft jede Datei gegen ihre SHA-256
├── pyodide.json        Fassung, Bezugsadresse und Prüfsummen der Laufzeit
├── site.yaml           Adressen (Repo, Kontakt) und Reihenfolge der Navigation
├── sliders.yaml        Auswahl der Regler der Hauptansicht (nur IDs; alles andere kommt aus base.yaml)
├── examples.yaml       fertige Beispiele für den Rechner (Ausgangsszenario und Reglerwerte)
├── weiterrechnen.yaml  Auswahl der Infobox «Womit das Modell weiterrechnet» (nur IDs; Werte aus base.yaml)
├── decisions.yaml      von Hand genannte Kürzel mit dem Titel des gemeinten Entscheids
├── templates/frame.html  Rahmen jeder Seite
├── texts/de/ui.yaml    Textkatalog der Oberfläche
├── texts/de/beispiele.yaml   Titel und Text der Beispiele; texts/de/suchwoerter.yaml: Alltagswörter der Suche
├── texts/de/herkunft.md      Kasten «Woher die Zahlen stammen» (steht, wo eine Seite <!--herkunft--> hat)
├── texts/de/pages/     Seiten als Markdown mit HTML-Blöcken
└── static/             CSS, Skripte, Zeichen
```

- **Übersetzen** (Entscheide G-2.1 und G-2.2): Eine weitere Sprache ist ein weiterer Ordner `texts/<sprache>/` mit
  denselben Schlüsseln und Seiten; `build(dist, language="fr")` baut sie. Die Bezeichnungen der Parameter stehen im Feld
  `label` von `parameters/base.yaml`, die festen Hinweise des Modells in `src/ahv_model/texts/`.
- **Regler:** Jeder Regler ist genau ein Parameter mit `slider` (Entscheid Q-2.10); Bereich und Schritt kommen aus der
  Parameterdatei. Ein Regler setzt einen Wert; auf einem Zeitpfad gilt er ab dem Jahr nach dem Basisjahr. Die Seite
  koppelt keine Regler und erfindet keine Pfade.
- **Katalog:** `docs/entscheidungen/*.md` wird zu `entscheide/*.html`, mit den festen Ankern (`#c-2-1`); Formeln werden
  beim Bau zu MathML.
- **Methode:** Die Kapitel des Methodenberichts (`docs/_quarto.yml`, Reihenfolge und Teile von dort) werden zu
  `methode/*.html`, das Vorwort `index.qmd` zu `methode/vorwort.html`, die Liste der Kapitel zu `methode/index.html`.
  Der Bau liest die Teilmenge von Quarto, die der Bericht braucht: Zahlen `{{< var … >}}` aus `docs/_variables.yml`,
  Tabellen `{{< generated … >}}` aus `docs/_generated/`, Gleichungen mit Marke (`{#eq-…}`, nummeriert je Kapitel),
  Überschriften mit `{#sec-…}`, Hinweisblöcke `::: {.callout-…}`, Definitionslisten. Alles andere bricht den Bau mit
  Datei und Stelle ab. Die Grafiken (Plotly) lässt die Seite weg, weil sie ein Programm von einem fremden Server laden;
  an ihrer Stelle steht ein Hinweis. Im Katalog werden `@eq-…` und «Kapitel «…»» (mit «, Abschnitt «…»») zu Links;
  ein Verweis ohne Ziel bricht den Bau ab.
  **Voraussetzung:** `docs/_variables.yml` und `docs/_generated/` stehen nicht im Repo, sie schreibt
  `uv run ahv build-docs` (dauert einige Minuten; der Bau der Seite ruft es nicht auf). Fehlen sie, baut die Seite ohne
  «Methode»: kein Eintrag in der Navigation, der Katalog verweist ohne Links, die Schlussmeldung sagt es. Stammen sie
  aus einem älteren Lauf, steht an jeder fehlenden Zahl oder Tabelle ein Vermerk, und die Schlussmeldung zählt sie.
- **Zeitraum der Abbildungen** (`static/js/zeitraum.js`): Startjahr und Endjahr gelten für alle Abbildungen einer Seite
  und stehen im Hash der Adresse (`#von=2015&bis=2040`), neben den Reglern des Rechners. Wählbar ist vom ersten Jahr mit
  amtlichen Ist-Werten bis zum letzten Modelljahr. Die Schnellwahl bietet feste Längen ab dem Basisjahr und Zeiträume,
  die der Export aus dem Lauf abliest (`periods()`: bis der Fonds unter null fällt, die Jahre der schnellsten Alterung),
  dazu den Rückblick und den Horizont der Finanzperspektiven des BSV.
- **Herkunft der Jahre** (`static/js/herkunft.js`, Entscheide L-1.5 und Q-2.6): Jede Abbildung zeigt über der Fläche ein
  Band mit vier Herkünften: beobachtet (grau), Annahmen von BFS und BSV (blau, bis zum Horizont des BSV), Bevölkerung vom
  BFS und eigene Annahmen zur Wirtschaft (gestreift, bis zum Horizont des BFS), nur eigene Annahmen (orange). Die Jahre
  kommen aus `model.horizons`; Legende, Zeiger, «Woher?» und der Lesesatz unter dem Titel nennen dieselben Herkünfte.
  Die Linien des Modells heissen «Rechnung OpenAHV, Szenario «BFS …»», weil BFS und BSV nur Annahmen liefern. Endet der
  Zeitraum nach dem ersten Horizont, steht unter der Abbildung die Infobox «Womit das Modell weiterrechnet»
  (`weiterrechnen.yaml`, `model.continuation` im Export); ihr Link `rechner.html#regler=<id>` öffnet den Regler.
  `herkunft.js` hat keine Abhängigkeit; ein Test führt es in Node aus.
- **Jahre vor dem Basisjahr:** Die Abbildungen zeigen dort die amtlichen Ist-Werte als eigene Linie mit einem Punkt je
  Jahr, zu laufenden Preisen; Beträge zu Preisen von 2025 gibt es für diese Jahre nicht, weil die amtlichen Zahlen so
  nicht vorliegen und die Seite nichts selbst umrechnet. Wahlweise steht die Rückrechnung des Modells daneben.
- **Vergleichsreihen:** Zwei Schalter gelten für alle Abbildungen der Seite und stehen in der Adresse: `bsv=1` zeigt
  die Finanzperspektiven des BSV (strichpunktiert; die geltenden bis 2040, mit Jahren vor dem Basisjahr auch frühere
  Fassungen zu laufenden Preisen), `rueck=1` die Rückrechnung des Modells (gepunktet). Beide Reihen kommen aus den
  amtlichen Referenzdateien über den Export; die Seite rechnet keine Preisbasis um.
- **Reine Funktionen** (`static/js/zeitreihen.js`): Wert einer Reihe in einem Jahr, CSV einer Abbildung, Zeitraum und
  Schalter aus und in die Adresse. Die Datei hat keine Abhängigkeit; ein Test führt sie in Node aus.
- **Kürzel der Entscheide:** Die Entscheide der Parameter, Tabellen und Szenariodateien kommen bei jedem Bau aus den
  Parameterdateien. Kürzel, die von Hand in einem Text (`[[d C-3.4]]`) oder bei einer Grösse des Exports (`QUANTITIES`)
  stehen, sind in `decisions.yaml` an den Titel ihres Entscheids gebunden. Führt der Katalog unter einem Kürzel einen
  anderen Entscheid, etwa nach einer Umnummerierung, bricht der Bau mit einer Liste der Stellen ab. Wer ein Kürzel
  ergänzt oder ändert, trägt es dort mit dem Titel aus dem Katalog ein.
- **Reihenfolge der Regler:** zuerst die Annahmen (Bevölkerung, Wirtschaft), zuletzt die Gruppe «Gesetz». Ein Regler
  auf einem Gesetzeswert ist eine Reform und gilt sofort; die Gruppe sagt das in ihrem Hinweis.

## Rechnen im Browser

Die Laufzeit ist Pyodide (CPython als WebAssembly) mit numpy, pandas, pydantic und ruamel.yaml. Alle Dateien liefert
die Webseite selbst aus. `fetch_pyodide.py` holt sie beim Bau von der amtlichen Verteilung und prüft die Kerndateien
gegen `pyodide.json` und jedes Paket gegen die Prüfsumme in `pyodide-lock.json`. Neue Fassung: `version` und `source`
in `pyodide.json` ändern, `uv run python web/fetch_pyodide.py --pin`, Rechner im Browser prüfen (Selbsttest).

Der Rechner prüft nach dem Start, dass der Basisfall im Browser die veröffentlichten Zahlen trifft (relative Abweichung
unter 10⁻⁹). Bit für Bit gleich sind sie nicht immer, weil die Laufzeit andere Fassungen von numpy und pandas enthält
als `uv.lock`; massgebend sind die Zahlen aus dem Repo.

`static/js/rechenkern.js` ist die einzige Stelle, an der die Seite rechnen lässt. Eine Rechen-API liesse sich dort
anschliessen, ohne die Seiten zu ändern.

Gemessen beim Bau der Seite (Dezember 2026, Pyodide 314.0.8, ein Laptop; Entscheid G-3.6 stützt sich darauf):

| | Python im Repo | Pyodide in Node | Pyodide im Browser |
|---|---|---|---|
| Ein Lauf 2025–2130 | 21–26 ms | 72 ms (erster Lauf 154 ms) | 120–250 ms |
| Start bis zum ersten Lauf | 5 s | rund 22 s | rund 25–30 s, einmal je Besuch |
| Zahlen gegen den Lauf im Repo | – | grösste relative Abweichung 3,8 · 10⁻¹² (Basis, Tief, Hoch; 12’932 Werte je Lauf) | Selbsttest: alle 2’968 Werte auf mindestens 11 Stellen gleich |

Die Laufzeit ist unkomprimiert rund 23 MB gross.

## Schalter «quellcode_oeffentlich»

Das Repo ist öffentlich, darum steht in `site.yaml` `quellcode_oeffentlich: true`, und die Seiten verlinken auf GitHub.
Mit `false` (für ein privates Repo) sagen die Seiten, der Quellcode
werde mit der Veröffentlichung des Repos offengelegt, nennen den Kontakt über GitHub erst «sobald das Repo öffentlich
ist» und zeigen keinen Link auf github.com: Der Bau lässt solche Links als Text stehen (`without_github_links`), und die
Skripte der Seite fragen den Wert in `daten/seite.json` (`repoFile` in `kern.js`). Sätze in zwei Fassungen stehen in den
Seitendateien als Zeilen mit `@offen ` und `@zu ` am Anfang, Texte der Skripte und des Rahmens in `ui.yaml` mit dem
Schlüssel und dem Schlüssel mit der Endung `_zu` (`CLOSED_TEXTS` in `build.py`). Nach jedem Wechsel des Schalters die
Seite neu bauen.

## Ausliefern

`web/dist/` ist ein Ordner mit statischen Dateien; jeder Webserver genügt. Er sollte

- `.wasm` als `application/wasm` und `.mjs` als `text/javascript` senden,
- Textdateien und `.wasm` komprimieren (die Laufzeit schrumpft dabei deutlich),
- die Sicherheitsregel aus `serve.py` (`POLICY`) als Kopfzeile senden; sie steht auch in jeder Seite,
- keine Cookies setzen und keine Besucherzählung einbauen.

Wo die Seite läuft und was das kostet, entscheidet ein Mensch.
