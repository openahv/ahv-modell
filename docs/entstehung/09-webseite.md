# Block 9: Webseite

## Ziel

Eine öffentliche, statische Webseite für OpenAHV, die Laien und Fachleute verstehen: Wie steht es um die Finanzen der
AHV bis 2130, welche Annahmen stecken dahinter, und was ändert sich, wenn man sie ändert? Jede Zahl zeigt ihre Quelle
und ihren Entscheid und lässt sich nachrechnen. Die Seite hat keine eigenen Formeln: Sie liest ihre Zahlen aus einem
Export des Modells und rechnet eigene Einstellungen im Browser mit dem unveränderten Python-Kern. Keine Modellzahl
steht von Hand in einem Text. Dieser Block kommt mit Version 1.0 als neunter Commit dazu.

## Bauauftrag für diesen Block

```text
Baue eine öffentliche Webseite für OpenAHV im Ordner web/. Lies zuerst die Entscheide G-3.6 (Webseite), G-3.1 (Ein
Rechenkern), G-2.2 (Textkatalog) und Q-2.10 (Regler), den Katalog docs/entscheidungen/, die Kapitel des
Methodenberichts, run() in src/ahv_model/model.py und die Parameter mit ihren Reglerbereichen. Alle acht Blöcke vor
diesem stehen. Am Rechencode in src/ahv_model/ änderst du nichts; dazu kommt nur ein Export.

ZIEL
Eine Seite, auf der man sieht, wie es um die Finanzen der AHV bis 2130 steht, welche Annahmen dahinterstehen und was
sich ändert, wenn man eine Annahme ändert. Jede Zahl zeigt Quelle und Entscheid (Kürzel, verlinkt auf den Katalog mit
festem Anker) und lässt sich nachrechnen.

REGELN
- Keine zweite Formel. Die Seite rechnet nichts selbst: Jede Zahl kommt aus run() (G-3.1, G-3.6). JavaScript rechnet
  nur Bildschirmpunkte, Anzeigeeinheiten und je Jahr den kleinsten und grössten der drei Läufe für das Band.
- Keine Modellzahl von Hand. Ergebnisse, Werte von Parametern, Horizonte und Anzahlen stehen in den Texten als
  Zeichen, die der Bau aus dem Export füllt. Von Hand stehen nur Jahre, die sagen, welcher Wert gemeint ist, oder die
  ein Gesetz oder ein Entscheid nennt. Titel der Entscheide kommen aus dem Katalog, feste Hinweise des Modells aus dem
  Textkatalog des Modells.
- Jeder von Hand genannte Entscheid ist in web/decisions.yaml an seinen Titel gebunden. Führt der Katalog unter dem
  Kürzel einen anderen Titel, bricht der Bau ab, statt dass eine Zahl auf den falschen Entscheid zeigt.
- Zwei Pflichtsätze stehen zuoberst auf jeder Seite: «Alle Daten des Modells stammen aus öffentlichen Quellen
  offizieller Herausgeber; internationale Quellen und Fachliteratur dienen nur zum Vergleich und für Bandbreiten.» und
  «Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.»
- Datenschutz: keine Cookies, keine Tracker, keine Besucherzählung, keine Datei von einem fremden Server. Eine Content
  Security Policy in jeder Seite verbietet dem Browser, etwas von anderen Adressen zu laden. Die Seite liefert alle
  ihre Dateien selbst aus, auch die Laufzeit für den Rechner.
- Zugänglichkeit: bedienbar mit der Tastatur; jede Grafik hat eine Zusammenfassung und dieselben Zahlen als Tabelle;
  keine Aussage hängt allein an einer Farbe. Die Grafiken zeichnet die Seite selbst als SVG.
- Texte Deutsch (Schweiz, «ss»), in einem eigenen Katalog je Sprache unter web/texts/ (G-2.1, G-2.2). Herausgeberin
  ist die Organisation OpenAHV, Kontakt über GitHub (G-1.3); keine Personennamen.
- Lizenz: Der Code der Seite (web/, src/ahv_model/web_export.py) steht unter AGPL-3.0-or-later, ihre Texte unter CC BY
  4.0 (G-1.2).
- Routine, Tests und die Seiten «Methode» gehören an Hilfsagenten (G-4.2); das Ergebnis bleibt an den Regeln oben
  messbar.

ENTSCHEIDE, DIE GELTEN
G-3.6 (Webseite) mit seinen Teilregeln in G-1.2, G-2.2 und G-3.3; dazu G-3.1 (ein Rechenkern), G-3.4 (Rechenzeit),
G-1.3 (Herausgeber), Q-2.10 (Regler) und D-4.7 (fester Hinweis zu Ergebnissen nach 2040).

WAS ZU BAUEN IST
1. Export src/ahv_model/web_export.py (G-3.6, Teilregel 2):
   - site_data() ruft run() für Basis, Tief, Hoch und jede Szenariodatei auf und schreibt zu jeder Zahl die Quellen
     (Herausgeber, Stand, Fundstelle) und die Kürzel ihrer Entscheide;
   - calculate() rechnet die Einstellungen der Regler mit run(); ein Regler ist genau ein Wert eines Parameters mit
     Reglerbereich, innerhalb dieses Bereichs;
   - observed() liefert die amtlichen Ist-Werte der Jahre ab 2015 (Betriebsrechnung der AHV, Bevölkerung,
     Minimalrente) aus validation/reference/, je Wert mit Quelle und Fundstelle, back_calculation() die Rückrechnung
     des Modells, bsv_projections() die Finanzperspektiven des BSV als veröffentlicht (nur das Referenzszenario, in
     der Preisbasis der Quelle, ohne Umrechnung) und periods() die Zeiträume mit Inhalt, die der Lauf liefert.
2. Bau web/build.py: schreibt die Daten (je Lauf die ganze Jahrestabelle als CSV), füllt die Zeichen in den Texten,
   rendert den Katalog docs/entscheidungen/ als Seiten mit den festen Ankern (Formeln als MathML), macht aus den
   Kapiteln des Methodenberichts die Seiten «Methode», baut den Suchindex ohne fremden Dienst und packt das Modell für
   den Browser. Fehlt eine Zahl oder Tabelle des Berichts, bricht der Bau ab (nur --entwurf markiert die Stelle).
   Lokaler Server web/serve.py (nur 127.0.0.1). web/dist/ und web/vendor/ stehen nicht im Repo.
3. Seiten (web/texts/de/pages/): Start (Antwort und Grafik im ersten Bildschirm), Selbst rechnen, Szenarien, Annahmen
   und Quellen (jeder Parameter, jede Tabelle, jede Quelle mit Fundstelle, Stand, Nutzungsbedingungen, Prüfsumme und
   Entscheid), Entscheide, Grenzen und Prüfung, Über OpenAHV, Daten und seit wann es sie gibt.
4. «Woher?» an jeder Zahl: Dialog mit Wert (auch ungerundet), Lauf, Entscheiden mit Verweis, den wichtigsten Eingaben
   mit Herausgeber und Stand und dem Weg zum Nachrechnen (CSV der Jahrestabelle, Befehl uv run ahv run, Rechner). Bei
   einer Annahme steht vor der Quelle, wer sie festgelegt hat.
5. Zeitraum frei wählbar von 2015 bis 2130, im Hash der Adresse; Schnellwahl mit Zeiträumen, deren Jahre der Export
   aus dem Lauf liest; vor dem Basisjahr die amtlichen Ist-Werte als eigene Linie; zwei Schalter zeigen die
   Rückrechnung des Modells und die Finanzperspektiven des BSV neben den Reihen.
6. Rechner (Selbst rechnen): Auswahl der Regler in web/sliders.yaml (nur Parameter-IDs; Bezeichnung, Bereich, Schritt,
   Quelle und Entscheid kommen aus parameters/base.yaml), gruppiert nach Bevölkerung, Wirtschaft und zuletzt Gesetz
   (ein Regler auf einem Gesetzeswert ist eine Reform und gilt sofort; die Gruppe sagt das); alle übrigen Regler unter
   «Alle Regler»; fertige Beispiele in web/examples.yaml; Ergebnisstreifen auf dem Handy.
7. Rechnen im Browser (G-3.6, Teilregel 4): Pyodide (CPython als WebAssembly) lädt den unveränderten Code aus
   src/ahv_model/, die Parameter und die Tabellen und ruft calculate() auf. web/fetch_pyodide.py holt die Laufzeit
   einmal und prüft jede Datei gegen web/pyodide.json; der Rechner lädt sie erst mit «Rechner starten». Beim Start
   vergleicht ein Selbsttest den Basisfall mit den veröffentlichten Zahlen und rechnet nur, wenn keine Zahl um mehr
   als 10⁻⁹ relativ abweicht. Die einzige Stelle, an der die Seite rechnen lässt, ist web/static/js/rechenkern.js.
8. Suche über Seiten, Entscheide, Parameter, Quellen und Begriffe (mit Alltagswörtern wie «Rentenalter» für
   «Referenzalter»); der Katalog als Buch mit Inhaltsverzeichnis je Seite, Vor und Zurück und einer Übersicht.
9. Abhängigkeitsgruppe «web» in pyproject.toml (markdown-it-py, latex2mathml; nur für den Bau), web/ in der Typprüfung
   (pyright), die Ordner web/dist/ und web/vendor/ in .gitignore. Anleitung web/README.md.

PRÜFUNG UND ABSCHLUSS
- tests/test_web_export.py: Die exportierten Zahlen sind für jeden Lauf Bit für Bit die von run(), die Regler nehmen
  genau an, was das Modell annimmt, und jede Zahl nennt Quellen und Entscheide, die es gibt. Jeder Ist-Wert und jeder
  Wert des BSV steht mit Quelle und Fundstelle in seiner Referenzdatei.
- tests/test_web_site.py: Jeder Verweis und jeder Anker der gebauten Seite führt ans Ziel, keine Datei kommt von einem
  fremden Server, die Pflichtsätze stehen auf jeder Seite, die Zahlen in den Texten sind die des Exports, jedes von
  Hand genannte Kürzel meint den Entscheid mit diesem Titel, der Textkatalog hat jeden Schlüssel, den der Code
  verlangt, und das Paket für den Browser rechnet allein den Basisfall.
- tests/test_web_methode.py: die Kapitel des Methodenberichts als Seiten «Methode» und die Verweise des Katalogs
  hinein. tests/test_web_ux.py: Suche, Gruppen der Parameter, der Katalog als Buch, Rahmen, Startseite und Beispiele.
- Die Tests laufen auch in einem frischen Checkout (ohne geholte Laufzeit; der Test, der sie braucht, wird
  übersprungen). Die Rechnung im Browser selbst prüft der Selbsttest bei jedem Start.
- Für die Seiten «Methode» braucht der Bau die Ausgabe von uv run ahv build-docs. uv run ruff, uv run pyright, uv run
  ahv check und die Tests sind grün; die Ergebnisse des Modells bleiben bitgleich (scripts/vergleich_mit_main.py).
- Sieh die Seite im Browser an (Start, Rechner, Szenarien, Katalog, Handybreite), ohne Meldung in der Konsole.
- Bericht am Schluss: wie man die Seite startet, was offen ist. Wo die Seite läuft und was das kostet, entscheidet ein
  Mensch.
```

## Was dazukommt

Der Commit bringt die Webseite. Die wichtigsten Dateien:

- **Export (`src/ahv_model/`):** `web_export.py`. Der Rechencode ist unverändert.
- **Bau und Server:** `web/build.py`, `web/serve.py`, `web/fetch_pyodide.py`, `web/pyodide.json`, `web/README.md`.
- **Einstellungen:** `web/site.yaml` (Adressen und Navigation), `web/sliders.yaml` (Auswahl der Regler),
  `web/examples.yaml` (Beispiele für den Rechner), `web/decisions.yaml` (von Hand genannte Kürzel mit ihrem Titel).
- **Texte:** `web/texts/de/ui.yaml` (Oberfläche), `beispiele.yaml`, `suchwoerter.yaml` und sieben Seiten in
  `web/texts/de/pages/` (`index.md`, `rechner.md`, `szenarien.md`, `annahmen.md`, `daten.md`, `grenzen.md`,
  `ueber.md`).
- **Rahmen und Darstellung:** `web/templates/frame.html`, `web/static/css/site.css`, `web/static/bild/zeichen.svg` und
  15 Skripte in `web/static/js/` (unter anderem `rechen-worker.js` und `rechenkern.js` für den Browser, `grafik.js`,
  `zeitraum.js`, `zeitreihen.js`, `suchlogik.js`).
- **Tests:** `tests/test_web_export.py`, `tests/test_web_site.py`, `tests/test_web_methode.py`,
  `tests/test_web_ux.py`.
- **Gemeinsame Dateien, die wachsen:** `pyproject.toml` und `uv.lock` (Gruppe «web»), `.gitignore`, die
  Entscheidseiten G-1, G-2 und G-3 (Teilregeln zur Webseite) und die README.

## Quellen

Die Webseite trägt keinen eigenen Wert. Sie zeigt die Läufe des Modells und über den Export einige amtliche Reihen aus
`validation/reference/` (Block 2), je Wert mit Quelle und Fundstelle in `daten/beobachtet.csv` und `daten/bsv.csv`.
Die letzte Zeile ist die Laufzeit des Rechners; sie trägt keinen Wert.

| Herausgeber | Quelle (ID) | Fundstelle | Wofür |
|---|---|---|---|
| BSV | `bsv_svs_2026_ahv_finanzen` | Blatt «AHV_AVS_2.2», Jahre 2015–2025 (Datei `ahv_betriebsrechnung_detail_2015_2025.csv`) | beobachtete Betriebsrechnung der AHV |
| BFS | `bfs_demografische_bilanz_alter` | demografische Bilanz nach Alter, Jahre 2015–2025 (Datei `bfs_bevoelkerung_2015_2025.csv`) | beobachtete Bevölkerung |
| BSV | `bsv_svs_2026_ahv_renten_entwicklung` | Blatt «AHV_AVS_5.1», Minimum der Altersrente (Datei `ahv_minimalrente_2001_2026.csv`) | beobachtete Minimalrente |
| BSV | `bsv_fp_2026_geltende_ordnung`, `bsv_fp_2026_geltende_ordnung_nominal` | Blatt «Referenzszenario», Jahre 2025–2040 (Datei `bsv_finanzperspektiven_2026.csv`) | Finanzperspektiven des BSV als Vergleichsreihe, nur das Referenzszenario |
| BSV | `bsv_fp_2020`, `bsv_fp_2020_nominal`, `bsv_fp_2022`, `bsv_fp_2022_nominal` | Ausgaben der Fassungen 2020 und 2022 zu laufenden Preisen (Datei `bsv_finanzperspektiven_jahrgaenge.csv`) | Prognosen früherer Jahre neben den beobachteten Ausgaben |
| Pyodide-Projekt | Laufzeit für den Rechner | Version 314.0.8 mit numpy, pandas, pydantic und ruamel.yaml; Prüfsummen in `web/pyodide.json` und `pyodide-lock.json` | Rechnen im Browser |

Alle Parameter, Tabellen und Quellen des Modells zeigt die Seite «Womit das Modell rechnet» mit Fundstelle, Stand,
Nutzungsbedingungen, Prüfsumme und Entscheid; die Seite «Daten und seit wann es sie gibt» nennt jede amtliche
Statistik, die das Modell braucht, mit Herausgeber, Link zum Original und erstem Jahr, ab dem sie vorliegt.

### Wie gesucht wurde

- **Rechnen im Browser statt Rechen-API:** Zur Wahl standen eine Rechen-API (FastAPI in einem Container, Hosting in
  der Schweiz) und der Python-Kern im Browser. Gemessen wurde der Lauf von 2025 bis 2130 im Repo, in Pyodide unter
  Node und im Browser. Gewählt ist der Browser, weil derselbe Kern unverändert läuft, die Seite keinen Server braucht,
  keine Einstellung das Gerät verlässt und ein Lauf mit 0,12 bis 0,25 Sekunden schnell genug ist. Der Preis sind der
  Start (einmal rund 23 MB und rund 25 Sekunden) und die letzte Stelle: Die grösste gemessene relative Abweichung
  gegen den Lauf im Repo ist 3,8 · 10⁻¹². Massgebend bleiben die Zahlen aus dem Repo ([Entscheid G-3.6
  (Webseite)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-6)).
- **Laufzeit:** Pyodide kommt von der amtlichen Verteilung des Pyodide-Projekts, nicht von einem Dienst, den die Seite
  einbindet. `fetch_pyodide.py` prüft jede Kerndatei gegen `web/pyodide.json` und jedes Paket gegen die Prüfsumme in
  `pyodide-lock.json`. Die Prüfsummen stimmen mit jenen des npm-Pakets «pyodide» in derselben Version überein, also
  über zwei Bezugswege.
- **Amtliche Reihen vor dem Basisjahr:** Die Seite zeigt nur, was als Referenzwert im Repo liegt (ab 2015). Die
  Tabelle des BSV im Repo reicht bis 1948 und der Würfel des BFS bis 1971; frühere Jahre würden neue Skripte und einen
  Entscheid zu den Brüchen der Statistik brauchen. Ist-Werte zu Preisen von 2025 gibt es nicht, weil das Modell keine
  Funktion hat, die Jahre vor 2025 umrechnet; die Seite rechnet nichts um.
- **Frühere Ausgaben des BSV:** Gezeigt werden nur jene, die das BSV zu laufenden Preisen veröffentlicht hat (2020 und
  2022). Die Ausgaben 2016, 2018 und 2024 liegen nur zu konstanten Preisen eines früheren Jahres vor und fehlen darum.

## Entscheide

**G-3 Technik und Aufbau**

- [Entscheid G-3.6 (Webseite)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-6)

Die Teilregeln zur Webseite stehen in drei weiteren Entscheiden:

- [Entscheid G-1.2 (Lizenzen)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-2), Teilregel 4: Lizenzen von Code und Texten der Seite
- [Entscheid G-2.2 (Textkatalog und Übersetzung)](../entscheidungen/G-2-sprachen-und-texte.md#g-2-2), Teilregel 5: eigener Textkatalog je Sprache
- [Entscheid G-3.3 (Werkzeuge)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-3), Teilregel 8: Werkzeuge für den Bau der Seite und Pyodide im Browser

Die Seite stützt sich ausserdem auf [Entscheid G-3.1 (Ein
Rechenkern)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-1), [Entscheid G-3.4
(Rechenzeit)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-4), [Entscheid G-1.3
(Herausgeber)](../entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-3), [Entscheid Q-2.10 (Regler und
Reglerbereiche)](../entscheidungen/Q-2-parameter.md#q-2-10) und [Entscheid D-4.7 (Hinweis bei Ergebnissen nach
2040)](../entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7).

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Fable 5.2; die Seiten «Methode» mit Claude Opus 5.5, Routine und Tests mit Claude Sonnet.

**Geprüft mit:** der erste Stand der Seite mit Claude Opus 5.5 (Zahlen und Technik) und Claude Sonnet 5.5 (Texte);
die späteren Teile (freier Zeitraum, Vergleichsreihen des BSV, Suche, Seiten «Methode») mit den Tests der Webseite
(`test_web_export.py`, `test_web_site.py`, `test_web_methode.py`, `test_web_ux.py`) und dem Selbsttest des Rechners,
noch nicht von einem anderen Modell.
Offen: Die Seite ist mit Bildschirmlesern und mit Personen ohne Vorwissen noch nicht getestet. Wo sie läuft und was
das kostet, entscheidet ein Mensch.

## Weiter lesen

- [Entscheid G-3.6 (Webseite)](../entscheidungen/G-3-technik-und-aufbau.md#g-3-6)
- [Methodenbericht, Kapitel «Datenquellen»](../methodenbericht/datenquellen.qmd)
- [Qualitätssicherung](../qualitaetssicherung.md) und [Grenzen und offene Punkte](../grenzen-und-offene-punkte.md)
