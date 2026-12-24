# Webseite von OpenAHV

Statische Webseite zum Modell: Kernzahlen und Grafiken des Basisfalls und der Szenarien Tief und Hoch, je Zahl Quelle und
Entscheid, ein Rechner mit den Reglern des Modells und der Entscheidkatalog als Seiten. Die Seite rechnet nichts selbst:
Jede Zahl kommt aus `run()` (Entscheide G-3.1 und G-3.6).

## Starten

```bash
uv sync                               # einmal: Umgebung mit der Gruppe «web»
uv run python web/fetch_pyodide.py    # einmal: Laufzeit fürs Rechnen im Browser holen (23 MB, mit Prüfsummen)
uv run python web/build.py            # Seite bauen -> web/dist/
uv run python web/build.py --seiten index ueber    # nur diese Seiten neu, mit den Zahlen des letzten ganzen Baus, dazu Skripte und Stile
uv run python web/serve.py            # http://127.0.0.1:8137/
```

Ohne `fetch_pyodide.py` läuft alles ausser dem Rechner; die Seite sagt dann, was fehlt. `web/dist/` und `web/vendor/`
stehen nicht im Repo. Es braucht keinen bezahlten Dienst und keinen Zugang zum Netz ausser für das einmalige Holen der
Laufzeit. Node braucht der Bau nur, wenn die [Plattform](#schalter-plattform) eingeschaltet ist.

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
oder die ein Gesetz oder ein Entscheid nennt, und auf der Seite «Annahmen» ein paar gerundete Grössen («rund 6 Prozent»):

| Zeichen | Bedeutung |
|---|---|
| `[[q fund_ratio base 2040]]` | Grösse, Lauf, Jahr; wird ein Knopf mit «Woher?» |
| `[[m fund_used_up_first base]]` | ein Jahr, das der Export aus der Jahrestabelle abliest |
| `[[a ohne_darlehen base 2040]]`, `[[a darlehen base 2040]]`, `[[a gedeckt base]]` | Zahl neben «aufgebraucht» (Entscheid D-2.1): Fonds ohne das Darlehen an die IV in Prozent der Ausgaben; das Darlehen; Anteil der Ausgaben, den die laufenden Einnahmen im ersten Jahr ohne Geld decken |
| `[[a tief base]]`, `[[a tief_jahr base]]` | tiefster Stand des Fonds eines Laufs in Prozent der Ausgaben und sein Jahr |
| `[[v fund]]` | erstes Jahr, in dem eine Grösse ihre Schwelle gegen das BSV verfehlt (Entscheid D-4.1); hält sie immer, bricht der Bau ab |
| `[[w leer 50 base]]`, `[[w bis 2050 base]]`, `[[w nie base]]`, `[[w unter 50 2040 base]]` | Zahl der Monte-Carlo-Simulation (Entscheid L-4.6): Jahr, in dem das Geld im Fonds aufgebraucht ist, beim Perzentil 10, 50 oder 90; Anteil der Läufe, in denen es bis zu einem Jahr aufgebraucht ist; Anteil der Läufe, in denen bis zum Schluss Geld angelegt ist; Wahrscheinlichkeit eines Fonds unter 0 oder 50 Prozent in einem Jahr (mit dem Darlehen an die IV) |
| `[[w zehntel bis 2050 low]]`, `[[w zehntel nie base]]` | dieselben Anteile in Zehnteln der Läufe, «rund 7» oder «5 bis 6»: Für die Seite sind sie genau genug |
| `[[e mischindex_viertel 2030 2040]]` | was ein Beispiel aus `examples.yaml` gegenüber seinem Ausgangsszenario pro Jahr an Ausgaben spart, Mittel der Jahre, laufende Preise |
| `[[g mehrwertsteuer 2031]]`, `[[g lohnprozent 2031]]` | was ein Mehrwertsteuer-Punkt oder ein Lohnprozent der AHV in einem Jahr des Basisfalls bringt, Preise von 2025 (Entscheid D-3.2) |
| `[[t kapital_pro_geburt]]` | reale Rendite der Töpfe eines Beispiels, ab der der AHV-Fonds im letzten Jahr höher steht als ohne sie (Entscheid D-5.2) |
| `[[b gesetz]]`, `[[b bis]]` | Zahl des Beispiels «Referenzalter 66» («Reicht das?», Entscheid C-1.4): Fonds mit dem Satz des Gesetzes (`gesetz`), mit dem neutralen Satz (`neutral`), ohne Kürzung (`ohne`), das Jahr dazu (`jahr`), tiefster Stand (`tief`, `tief_jahr`), letztes Jahr unter einer Jahresausgabe (`bis`), die Sätze (`satz`, `satz_neutral`), jährlicher Gewinn und Lücke ohne Reform in Prozent der Ausgaben (`gewinn_von`, `gewinn_bis`, `luecke_von`, `luecke_bis`) |
| `[[p iv_debt_to_ahv base 2025 0]]`, `[[p iv_debt_interest base 2026 1%]]` | Wert eines Parameters (Szenario, Jahr, Nachkommastellen); mit `%` ein Anteil in Prozent |
| `[[h inflation]]`, `[[h inflation 1]]` | amtlicher Horizont eines Parameters, wahlweise plus Jahre |
| `[[j base_year]]` | Jahr des Modells (`base_year`, `last_year`, `first_projection_year`, `first_observed_year`, `last_year_of_bsv_comparison`) |
| `[[n sliders]]` | Anzahl (Parameter, Regler, Quellen, Entscheide …) |
| `[[d C-2.1]]`, `[[k C-2.1]]` | Verweis auf einen Entscheid, mit Titel aus dem Katalog oder nur das Kürzel |
| `[[x note_after_bsv_long]]` | fester Hinweis des Modells im eigenen Wortlaut |
| `[[s version]]`, `[[u repo_url]]` | Stand des Baus, Adresse aus `site.yaml` |

Dieselben Zeichen gelten in `ui.yaml`; dort werden sie zu Text ohne Knopf. Sätze, die eine Richtung oder ein Urteil nennen («am
stärksten», «hält die Schwelle», «steigt danach wieder»), prüft `tests/test_web_sentences.py` gegen einen Lauf.

## Seiten für Laien (Rechner, Blatt, Änderungen)

- **Rechner** (`static/js/rechner.js`, `karten.js`): Links steht das Ergebnis fest, in dieser Reihenfolge: Einstellungen
  (Schild mit Kreuz je Wert), drei Kennzahlen, Grafik des AHV-Fonds, direkt darunter die Grafiken der eingeschalteten Töpfe, «Reicht das?»,
  Knöpfe («Alles zurücksetzen», «Link kopieren», Datei), Wirkung je Einstellung und «Wie viel fehlt?». Nur die Karten rechts scrollen mit der Seite. Auf dem Handy bleibt allein die
  Grafik stehen, solange die Karten durchlaufen; was genauer erklärt, steht dort unter den Karten. Ist ein Topf eingeschaltet
  (Kapital pro Geburt, Solidaritätsfonds), kommt zuerst seine Grafik, dann Kennzahlen und «Wer zahlt was?»
  (`static/js/toepfe.js`, Zahlen aus `src/ahv_model/web_pots.py`). Bricht ein Lauf ab, bleibt die letzte gültige Grafik
  stehen.
- **Solange der Rechner lädt:** Werte lassen sich schon einstellen. Für die fertigen Beispiele, jede unsichere Annahme mit jedem Wert und die
  Links aus `links.yaml` steht das Ergebnis sofort da (`vorab.js`): Der Bau hat es mit demselben Modell gerechnet (`daten/beispiel-<id>.json`
  und `daten/vorab-<kennung>.json`, genau die Antwort des Modells im Browser). Für jede andere Einstellung steht «…», nie die Zahl ohne
  Einstellung. **Wer einen Link in ein Dokument setzt, trägt ihn in `links.yaml` ein.** Ein Eintrag kostet den Bau etwa eine halbe Sekunde.
- **Wenn das Laden hängt:** Steht ein Schritt des Modells länger als eine Minute, bietet der Rechner «Neu laden» an. Startet gar kein Skript,
  etwa weil der Browser beim Aufschalten einer neuen Fassung alte und neue Dateien mischt, tut es `wache.js`. Sie hängt von keiner anderen
  Datei ab und sucht nach 20 Sekunden, was noch `data-laedt` trägt. Jeder Platzhalter «… wird geladen» braucht darum diese Marke.
- **Start beim Messwert:** Was er allein ausmacht, rechnet der Bau (`web_export.measured_start_levels`, in `daten/regler.json`). So steht der
  Satz dazu zugleich mit dem Ergebnis da.
- **Was ein Link zeigt:** `regler=<id>` öffnet die Karte eines Reglers, `topf=birth_capital` oder `topf=solidarity_fund` die Grafik eines Topfs. Stellt der
  Link nur eine unsichere Annahme um, öffnet er deren Karte, bei mehreren ihren Abschnitt. Sonst beginnt die Seite oben. Auf dem Handy bleibt
  das Ziel gleich unter der Grafik des Fonds, bis jemand die Seite bedient. Nach einem Link ist nie eine gespeicherte Variante offen, ausser
  er gleicht ihr genau (`openedBy` in `speicher.js`).
- **Welche Antwort gilt** (`lauf.js`, Entscheid G-3.6, Punkt 9): Ein Lauf, der schon rechnet, lässt sich nicht abbrechen. Seine Antwort kommt nur
  auf den Bildschirm, wenn sie zur Einstellung gehört, die dann dasteht (Szenario, Regler und Zieljahr des Finanzierungsbedarfs). Sonst bleibt
  «rechnet» stehen, bis der Lauf der neuen Einstellung fertig ist. Nur beim Ziehen darf die Grafik ein Stück hinter dem Regler herlaufen.
- **Annahmen-Karten** (`karten.js`, `prognose.js`): je Regler eine Karte; zugeklappt eine Zeile (Name, Wert, Tempo, Zeichen).
  Aufgeklappt steht rechts neben der Grafik des Fonds eine kleine Prognose dieser einen Grösse: Messwerte, die Szenarien von BFS
  oder BSV und die eigene Linie, darunter jeder Punkt oder jede Stufe genau (Jahr, Wert, Übergang), dann «So rechnen andere» mit
  Zahlen und Messstatistik (`src/ahv_model/web_statistics.py`). Eine Entwicklung geht durch beliebig viele Punkte, auch von Hand
  gezeichnet; ein Gesetz hat beliebig viele Stufen (Entscheide Q-2.12 und Q-2.13). Die Fortsetzung nach dem Horizont gehört zur
  Karte der amtlichen Reihe. Ein getipptes Tempo rechnet das Modell in den Stützpunkt um (`web_export.pace_support`). Welche
  Karten oben stehen, wählt `sliders.yaml`.
- **Ziehen im Diagramm** (`ziehen.js`, `prognose.js`): mit Maus oder Finger. Jeder Schritt zeichnet das Diagramm neu, und auf dem Handy gelten
  dabei drei Regeln, jede an einem Browser gemessen. (1) Das Ende einer Berührung meldet der Browser nur dem Punkt, den der Finger berührt hat. Dessen
  Bild bleibt darum unsichtbar in der Seite, bis er loslässt. (2) Chrome beachtet `touch-action` bei einem Punkt in einem SVG nicht und schiebt die
  Seite, darum das `preventDefault` bei `touchstart`. (3) Oberhalb kommen beim ersten Schritt Zeilen dazu. Nicht jeder Browser gleicht das aus,
  darum hält `inPlace` in `rechner.js` das Diagramm an seinem Platz.
- **Mitrechnen beim Ziehen:** Solange ein Punkt oder Regler bewegt wird, rechnet das Modell nur den Lauf selbst (`need: false`, rund
  80 Millisekunden) und die Linie des Fonds geht mit; den Finanzierungsbedarf und die Wirkung je Einstellung rechnet es beim Loslassen.
- **Unsichere Annahmen** (`unsicher.js`, Daten `daten/unsicher.json`, Entscheid L-3.6): je Annahme die Frage, der Wert des Modells und die anderen
  belegten Werte als Knöpfe, dazu Grund, Quellen und wer es klären könnte. Eine andere Annahme ist eine Einstellung wie ein Regler
  (`assumption.<kennung>`, Wert ist ihr Name), steht also im Link, in Varianten und in der Wirkung je Einstellung. Die Zahlen auf den Knöpfen
  gelten für die Annahme allein; mit Reformen zusammen rechnet das Modell. Was nur zum Szenario Basis passt, fällt mit «tief» und «hoch» weg.
  `rechner.html#unsicher` öffnet den Abschnitt, `rechner.html#u-<kennung>` die Karte einer Annahme (so verweist auch die Suche darauf).
  Bis der Rechner steht, trägt der Platzhalter der Seite die Marke `unsicher`, damit der Link auch ohne JavaScript ein Ziel hat.
  `rechner.html#assumption.<kennung>=<wert>` schaltet um. Was ein Link nennt und der Rechner nicht kennt, steht im Hinweis über dem Ergebnis.
- **Meine Varianten** (`varianten.js`, Speicher in `speicher.js`): Einstellungen unter einem Namen speichern, vergleichen, kopieren, als
  Link (`vorstellen.html#varianten=…`, gepackt) oder Datei weitergeben. Sie liegen nur im Browser: Varianten, letzter Stand und
  Texte in `localStorage` (`openahv.varianten`), Ergebnisse der Läufe in `IndexedDB` (`openahv`), je Version und Commit des Modells.
  Fremde Links und Dateien gehen durch `checked()`: Es kommen nur Texte und Werte hinein, die ein Regler zulässt.
  Fünf Farben gibt es; sie gehören den Varianten, die gerade in der Grafik stehen, weitere sind grau (`spreadColours`).
- **Nichts verlieren beim Neuzeichnen** (`ruhe.js`): Karten und Folien entstehen bei jedem neuen Ergebnis neu. Das wartet, solange eine
  Maustaste gedrückt ist oder jemand schreibt, sonst geht ein Klick oder ein Text verloren.
- **Vorstellen** (`vorstellen.html`, `vorstellen.js`): macht aus den Varianten eine Geschichte, eine Aussage mit Grafik je Abschnitt; beim
  Vorführen ist jeder Abschnitt eine Folie. Die Überschriften entstehen aus den Zahlen der Läufe (Jahr, in dem das Geld aufgebraucht ist,
  Stand am Ende des Zeitraums) und werten nicht. Der Vergleich und «Wie lange das Geld reicht» nennen dasselbe Jahr, das Ende des gewählten
  Zeitraums (`folientitel.js` wählt den Satz). Titel, Einleitung, Name und Erklärungen schreibt die Person selbst. Wie eine Einstellung in
  Worten heisst, steht für alle Seiten in `beschreibung.js`.
- **Bilder und Zahlen:** Unter jeder Grafik der Seite gibt es ein Bild (`bild.js`, mit Titel, Zeichenerklärung und Quelle, immer in derselben
  Breite gezeichnet), die Tabelle und eine CSV-Datei. CSV-Dateien mit deutschem Text beginnen mit der Kennung für UTF-8, sonst zeigt Excel
  die Umlaute falsch (`CSV_MARK` in `format.js`, `web_export.CSV_ENCODING`).
- **Womit das Modell rechnet** (`annahmen.html`): Die fünf Teile (wichtigste Annahmen, Gesetz, Abgeleitetes, alle
  Parameter, Vergleich mit dem BSV) schreibt `src/ahv_model/web_sheet.py` aus dem Export; Seite und
  `daten/annahmenblatt.csv` stammen aus derselben Struktur (`daten/annahmenblatt.json`). Mit Einstellungen in der
  Adresse erscheint die Spalte «Ihre Einstellung».
- **Änderungen** (`aenderungen.html`): `CHANGELOG.md` des Repos, ein Abschnitt je Version. Offen ist die neuste Version; «Unveröffentlicht»
  steht zugeklappt darüber.
- **Begriffe am Wort:** Seiten mit `begriffe: ja` im Kopf erklären die Begriffe des Katalogs beim Darüberfahren, auf dem
  Handy beim Antippen zwischen den Zeilen;
  `abschnitte: zu` klappt die Abschnitte zu. Messung der Seite: `scripts/messung_webseite.js`.

## Aufbau

```
web/
├── build.py            Bau der Seite
├── serve.py            lokaler Server (nur 127.0.0.1), sendet dieselbe Sicherheitsregel wie die Seiten
├── fetch_pyodide.py    holt die gepinnte Python-Laufzeit, prüft jede Datei gegen ihre SHA-256
├── pyodide.json        Fassung, Bezugsadresse und Prüfsummen der Laufzeit
├── translate_packages.py  übersetzt Pakete und Modell beim Bau, damit der Rechner schneller startet
├── site.yaml           Adressen (diese Seite, Repo, Kontakt), Schalter und Reihenfolge der Navigation
├── plattform.py        Plattform für Fachleute: legt Menü, Kopf, Fuss und eigene Seiten über die fertige Seite
├── sliders.yaml        Auswahl der Regler der Hauptansicht (nur IDs; alles andere kommt aus base.yaml)
├── examples.yaml       fertige Beispiele für den Rechner (Ausgangsszenario und Reglerwerte)
├── links.yaml          Links, deren Ergebnis der Bau vorrechnet (so steht es sofort da, wenn jemand sie öffnet)
├── weiterrechnen.yaml  Auswahl der Infobox «Womit das Modell weiterrechnet» (nur IDs; Werte aus base.yaml)
├── decisions.yaml      von Hand genannte Kürzel mit dem Titel des gemeinten Entscheids
├── templates/frame.html  Rahmen jeder Seite; templates/plattform/: Menü, Konto und Fuss mit der Plattform
├── texts/de/ui.yaml    Textkatalog der Oberfläche
├── texts/de/beispiele.yaml   Titel und Text der Beispiele; texts/de/suchwoerter.yaml: Alltagswörter der Suche
├── texts/de/herkunft.md      Kasten «Woher die Zahlen stammen» (steht, wo eine Seite <!--herkunft--> hat)
├── texts/de/pages/     Seiten als Markdown mit HTML-Blöcken; 404.md: die Seite für Adressen, die es nicht gibt (Links ab «/»)
├── texts/de/plattform/ Seiten und Texte der Plattform
├── wissen/             Suche und fertige Antworten der Plattform, mit eigener Anleitung (wissen/README.md)
└── static/             CSS, Skripte, Zeichen; js/plattform/ und css/plattform/ nur mit der Plattform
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
- **Aufbau einer Abbildung** (`static/js/grafik.js`): Sichtbar sind Titel, Zeitraum, Linien, Legende und ein Lesesatz.
  Vergleichsreihen (BSV, Rückrechnung, Bandbreite, Fächer), Herkunft der Jahre, Werte und Hinweise stehen unter «Mehr zu
  dieser Grafik».
- **Herkunft der Jahre** (`static/js/herkunft.js`, Entscheide L-1.5 und Q-2.6): Jede Abbildung zeigt über der Fläche ein
  Band mit vier Herkünften: beobachtet (grau), Annahmen von BFS und BSV (blau, bis zum Horizont des BSV), Bevölkerung vom
  BFS und eigene Annahmen zur Wirtschaft (gestreift, bis zum Horizont des BFS), nur eigene Annahmen (orange). Die Jahre
  kommen aus `model.horizons`; Legende, Zeiger, «Woher?» und der Lesesatz unter der Grafik nennen dieselben Herkünfte.
  Die Linien des Modells heissen «Rechnung OpenAHV, Szenario «BFS …»», weil BFS und BSV nur Annahmen liefern. Endet der
  Zeitraum nach dem ersten Horizont, steht unter «Mehr zu dieser Grafik» die Infobox «Womit das Modell weiterrechnet»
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

**Schneller Start:** Die Pakete kommen als Quelltext, und Python übersetzt ihn bei jedem Besuch neu. Darum übersetzt
`translate_packages.py` Pakete und Modell einmal beim Bau, mit derselben Fassung von Python wie die Laufzeit; `uv` holt sie.
Die Quelltexte bleiben unverändert und geprüft daneben liegen, das Übersetzte steht in `modell/uebersetzt.zip`. Fehlt `uv`
oder diese Fassung, baut die Seite ohne diese Datei, der Rechner startet dann langsamer. Er wartet auch nicht auf sie: Ist sie
bei langsamer Verbindung noch unterwegs, wenn alles andere da ist, startet er ohne sie. Der Selbsttest prüft in beiden
Fällen alle Zahlen. Laufzeit, Pakete und Modell lädt `rechen-worker.js` gleichzeitig.

`static/js/rechenkern.js` ist die einzige Stelle, an der die Seite rechnen lässt. Eine Rechen-API liesse sich dort
anschliessen, ohne die Seiten zu ändern.

Gemessen beim Bau der Seite (Dezember 2026, Pyodide 314.0.8, ein Laptop; Entscheid G-3.6 stützt sich darauf):

| | Python im Repo | Pyodide in Node | Pyodide im Browser |
|---|---|---|---|
| Ein Lauf 2025–2130 | 21–26 ms | 72 ms (erster Lauf 154 ms) | 120–250 ms |
| Start bis zum ersten Lauf | 5 s | rund 22 s | 8–10 s, ohne die Vorarbeit des Baus 15–16 s (22.12.2026, je zwei Messungen im Wechsel auf demselben Laptop; unter Last bis dreimal so lang) |
| Zahlen gegen den Lauf im Repo | – | grösste relative Abweichung 3,8 · 10⁻¹² (Basis, Tief, Hoch; 12’932 Werte je Lauf) | Selbsttest: alle 2’968 Werte auf mindestens 11 Stellen gleich |

Die Laufzeit ist unkomprimiert rund 23 MB gross, das Übersetzte dazu 8 MB. Was der Bau schon gelesen und geprüft hat
(`modell/gelesen.pickle`, `src/ahv_model/web_start.py`), spart am meisten: Dieser Schritt dauert 1 statt 9 Sekunden.

## Schalter «quellcode_oeffentlich»

Das Repo ist öffentlich, darum steht in `site.yaml` `quellcode_oeffentlich: true`, und die Seiten verlinken auf GitHub.
Mit `false` (für ein privates Repo) sagen die Seiten, der Quellcode
werde mit der Veröffentlichung des Repos offengelegt, nennen den Kontakt über GitHub erst «sobald das Repo öffentlich
ist» und zeigen keinen Link auf github.com: Der Bau lässt solche Links als Text stehen (`without_github_links`), und die
Skripte der Seite fragen den Wert in `daten/seite.json` (`repoFile` in `kern.js`). Sätze in zwei Fassungen stehen in den
Seitendateien als Zeilen mit `@offen ` und `@zu ` am Anfang, Texte der Skripte und des Rahmens in `ui.yaml` mit dem
Schlüssel und dem Schlüssel mit der Endung `_zu` (`CLOSED_TEXTS` in `build.py`). Nach jedem Wechsel des Schalters die
Seite neu bauen.

## Schalter «plattform»

Die Plattform für Fachleute (Konten, Vorschläge, Grafiken, KI, Meldungen) steht hinter `plattform` in `site.yaml`. Mit `aus` entsteht
genau die Seite, die diese Anleitung beschreibt, ohne eine einzige Datei der Plattform. `vorschau` zeigt alles mit erfundenen Personen, und
nichts wird gesendet. Mit `an` fragen die Seiten den Server aus dem Ordner `server/`. `plattform_stufe` sagt, wie viel davon offen ist. `an` in
`site.yaml` geht erst, wenn dort eine verantwortliche Stelle steht.

`build.py` baut zuerst die Seite wie mit `aus`. Danach legt `plattform.py` Menü, Kopf, Fuss und eigene Seiten darüber und bewahrt die
unberührten Seiten in `web/dist-vorrat/` auf. Darum genügt nach dem ersten ganzen Bau `uv run python web/plattform.py`, das dauert zwei Sekunden.
Für einen Bau auf dem eigenen Gerät setzen `OPENAHV_PLATTFORM` und `OPENAHV_STUFE` beide Schalter. `serve.py` zeigt nur die Seite mit `aus`, für
die anderen Zustände dient der Server ([server/README.md](../server/README.md)).

- **Node ab Version 22** braucht der Bau mit der Plattform. Die Grafiken zum Nachschauen zeichnen dabei dieselben Skripte wie später im Browser.
- **Teile mit eigenem Bau** (`fakten/`, `recht/`, `wissen/`) haben eine Datei `bauen.py`, die `build.py` aufruft. Was sie schreiben, nennt `PARTS` in
  `plattform.py`. Nur so nimmt `aus` es wieder weg.
- **Neue Seiten** sind Dateien in `texts/de/plattform/seiten/`. Was in ihrem Kopf steht, erklärt `plattform.py` ganz oben.
- **Seiten, die es schon gibt,** haben ihre zweite Fassung in derselben Datei. Zeilen mit `@ohne ` gelten ohne Plattform, Zeilen mit `@mit ` nur mit
  ihr. In den Entscheiden stehen solche Absätze zwischen `<!--plattform-->` und `<!--/plattform-->`. Auf GitHub sieht man sie immer.
- **Zeilen, die vom Bau abhängen,** tragen am Ende `<!--ab 2-->` (ab dieser Stufe), `<!--wenn grafiken-->` oder `<!--ohne grafiken-->` (je nachdem,
  ob es die Seite in diesem Bau gibt). `<!--wenn quellcode-->` gilt, solange der Quellcode öffentlich ist. Das alles gilt für Seiten der Plattform,
  `@mit`-Zeilen und Vorlagen.
- **Der nachgestellte Server und die erfundenen Personen** (`attrappe.js`, `vorschau.js`, `beispiele.js`) gibt es nur in der Vorschau. Die echte Seite
  trägt sie nicht.
- **Tests:** `tests/test_web_plattform.py` für den Einbau, `tests/test_web_plattform_ganz.py` für die ganze Seite in jedem Zustand.

## Ausliefern

`web/dist/` ist ein Ordner mit statischen Dateien; jeder Webserver genügt. Er sollte

- `.wasm` als `application/wasm` und `.mjs` als `text/javascript` senden,
- Textdateien und `.wasm` komprimieren (die Laufzeit schrumpft dabei deutlich),
- die Sicherheitsregel aus `serve.py` (`POLICY`) als Kopfzeile senden; sie steht auch in jeder Seite,
- keine Cookies setzen und keine Besucherzählung einbauen.

Wo die Seite läuft und was das kostet, entscheidet ein Mensch.
