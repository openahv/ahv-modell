# OpenAHV

OpenAHV ist ein offenes, nachprüfbares Projektionsmodell der Finanzen der Alters- und Hinterlassenenversicherung (AHV)
der Schweiz für die Jahre 2025 bis 2130. Jede Zahl lässt sich bis zu ihrer Quelle zurückverfolgen, jede Annahme hat
einen Entscheid mit Begründung, und jede Formel steht im Methodenbericht.

> **Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.** Das Modell wurde mit Claude (KI von
> Anthropic) gebaut und von Claude-Modellen in eigenen Sitzungen, mit Tests und mit einem zweiten Rechenblatt geprüft. Fragen, Einwände und Prüfungen von Fachleuten sind ausdrücklich erwünscht (siehe [Mitarbeit](#mitarbeit);
> [Entscheid G-4.8 (Qualitätssicherung am Endstand)](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8)).

## Was das Modell kann

- **Geltende Ordnung nachbauen.** Das Modell rechnet die AHV nach heutigem Recht: Demografie (Modul A), Erwerb und
  Lohnsumme (B), Leistungen (C), Finanzierung und Fonds (D). Es vergleicht sich mit den Bevölkerungsszenarien des
  Bundesamtes für Statistik (BFS, bis 2055) und den Finanzperspektiven des Bundesamtes für Sozialversicherungen (BSV,
  bis 2040). Die zulässigen Abweichungen (Prüfschwellen) standen vor dem Vergleich fest
  ([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](docs/entscheidungen/V-1-grundsaetze.md#v-1-1)). Den Abgleich mit dem BSV
  erfüllt das Modell nicht; es wird mit der offen ausgewiesenen Abweichung verwendet
  ([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6)).
- **Über die amtlichen Horizonte hinaus rechnen.** Bis 2130, in drei Szenarien: Tief, Basis und Hoch nach den
  Szenarien «tief», Referenz und «hoch» des BFS. Jede Annahme nach dem amtlichen Horizont ist als eigene Annahme
  markiert und begründet ([Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)](docs/entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5)).
- **Unsicherheit zeigen.** Zusätzliche Parametersätze (etwa eine andere Geburtenrate oder Rendite), die Sensitivität
  jeder Annahme und eine Zerlegung des Umlageergebnisses (Einnahmen ohne Kapitalertrag minus Ausgaben) nach seinen
  Einflussgrössen.
- **Sich an der Vergangenheit messen.** Eine Rückrechnung der Jahre 2015 bis 2025, für die es Ist-Werte gibt, und eine
  Prüfung früherer Prognosen mit dem Wissen ihrer Zeit, mit den verfehlten Prüfschwellen in Zahlen.
- **Alles offenlegen.** Jedes Ergebnis enthält alle Zwischengrössen, sodass sich ein Stichjahr von Hand nachrechnen
  lässt. Der Methodenbericht entsteht aus dem Modell: Seine Tabellen und Zahlen kommen aus einem Lauf; wo eine Zahl
  von Hand im Text steht, prüft sie meist ein Test gegen einen Lauf
  ([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](docs/entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)).

Was das Modell nicht kann und welche Annahmen am stärksten wirken, steht im Methodenbericht in den Kapiteln «Grenzen»
und «Unklarheiten und Streitpunkte». Die Ergebnisse zeigen das geltende Recht ohne Reformen. Einzelne Reformen lassen sich mit
Reglern und Szenariodateien rechnen, etwa ein anderes Referenzalter, ein anderer Mischindex oder ein höherer Plafond für Ehepaare.
Zwei angelegte Töpfe (Kapital pro Geburt und Solidaritätsfonds) beschreibt das Kapitel «Reformmodule». Im Basisfall sind sie aus.

## Herkunft der Daten

Alle Daten stammen aus öffentlichen Quellen offizieller Herausgeber
([Entscheid Q-1.1 (Amtliche Quellen als Grundlage)](docs/entscheidungen/Q-1-quellen.md#q-1-1)). Die Schweizer Daten kommen vom Bund und seinen
Anstalten: BFS, BSV, Eidgenössisches Departement des Innern (EDI), Eidgenössische Finanzverwaltung (EFV),
Eidgenössische Steuerverwaltung (ESTV), Staatssekretariat für Migration (SEM), Staatssekretariat für Wirtschaft (SECO),
Zentrale Ausgleichsstelle (ZAS), compenswiss (Ausgleichsfonds AHV/IV/EO) und für die Gesetze Fedlex. Internationale
Quellen und Fachliteratur (UNO, Eurostat, ausländische Rentenbehörden, Fachartikel) dienen nur zum Vergleich und für
Bandbreiten ([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der Forschung)](docs/entscheidungen/Q-1-quellen.md#q-1-8)).

Das Quellenverzeichnis [`data/sources.yaml`](data/sources.yaml) nennt zu jeder Quelle Herausgeber, Link, Abrufdatum
und Nutzungsbedingungen, zu jeder Originaldatei zusätzlich ihre Prüfsumme. Jeder Wert in den Parameterdateien verweist auf eine Quelle mit
Fundstelle (Tabelle, Seite oder Zelle). `uv run ahv check` prüft das bei jeder Änderung.

## Schnellstart

Du brauchst [uv](https://docs.astral.sh/uv/). Für den Methodenbericht brauchst du zusätzlich
[Quarto](https://quarto.org).

```bash
uv sync                      # Umgebung einrichten
uv run ahv run               # Basisfall rechnen, Jahrestabellen zeigen
uv run ahv run --scenario high                                    # Szenario Hoch
uv run ahv run --scenario parameters/scenarios/alternative_rendite_minus_1.yaml  # zusätzlicher Parametersatz
uv run ahv check             # Quellen, Parameter, Szenarien, Toleranzen prüfen, Parametersätze probehalber rechnen
uv run pytest                # Tests
uv run ahv vergangenheit     # Prüfung an der Vergangenheit
uv run ahv slides            # Folien (PowerPoint) eines Szenarios; braucht einen Browser, siehe unten
uv run quarto render docs    # Methodenbericht bauen
```

In Python ist `run()` der einzige Rechenkern; Grafiken, Berichte und Tests rufen ihn alle auf
([Entscheid G-3.1 (Ein Rechenkern)](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-1)):

```python
from pathlib import Path

from ahv_model.model import load_inputs, run

results = run(load_inputs("base"))  # oder "low", "high", Path("parameters/scenarios/<Datei>.yaml")
results.yearly.loc[2040, ["expenditure", "fund", "fund_ratio"]]
```

### Browser für Grafiken und Folien

`uv run ahv slides` und jeder Export einer Grafik als Bild brauchen einen Browser, den kaleido (die Bildausgabe von
Plotly) im Hintergrund startet. Modell, Tests und Methodenbericht brauchen ihn nicht.

- **Schon installiert?** kaleido sucht Chrome, Chromium, Edge, Brave und Vivaldi auf dem Suchpfad und an den üblichen
  Orten. Liegt der Browser anderswo, nennt die Umgebungsvariable `BROWSER_PATH` seine Datei.
- **Sonst Chrome holen.** `uv run plotly_get_chrome` lädt «Chrome for Testing» von `storage.googleapis.com` in den
  Ordner der Benutzerdaten (unter Windows `%LOCALAPPDATA%\plotly\choreographer\deps`). Das ist ein Download aus dem
  Internet; er läuft nur, wenn du den Befehl ausführst.
- **Linux.** In schlanken Umgebungen fehlen oft Systembibliotheken. kaleido nennt dafür:

  ```bash
  sudo apt update
  sudo apt-get install libnss3 libatk-bridge2.0-0 libcups2 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 \
    libgbm1 libxkbcommon0 libpango-1.0-0 libcairo2 libasound2
  ```

Der Devcontainer installiert keinen Browser (siehe [`.devcontainer/README.md`](.devcontainer/README.md)).

## Aufbau

Das Modell trennt vier Schichten:

| Schicht | Inhalt | Ordner | Wer ändert |
|---|---|---|---|
| Daten | Was Bund und Ämter veröffentlichen, unverändert | `data/` | nur Skripte |
| Annahmen | Werte mit Quelle, Einheit, Szenariowerten und Reglerbereich | `parameters/` | Parameterdateien |
| Mechanik | Formeln | `src/ahv_model/` | Code mit Tests |
| Darstellung | Grafiken, Berichte, Folien | `charts/`, `docs/` | liest nur Ergebnisse |

```
ahv-modell/
├── README.md, CONTRIBUTING.md, SECURITY.md
├── CLAUDE.md                     Regeln und Wegweiser für die KI, mit der am Modell gearbeitet wird
├── LICENSE, LICENSE-docs         Lizenzen für Code und für Doku und aufbereitete Daten
├── CITATION.cff, CHANGELOG.md    Zitierangaben; Änderungen je Version
├── pyproject.toml, uv.lock       Projekt und gesperrte Abhängigkeiten
├── .devcontainer/                gleiche Entwicklungsumgebung auf jedem Rechner
├── .github/workflows/            Prüfungen bei jedem Pull Request
├── .claude/                      Einstellungen und Schutz des Hauptzweigs (`main`) beim Arbeiten mit KI
├── src/ahv_model/                Rechenkern (run) und Module A bis D, Szenarien, Berichte
├── parameters/
│   ├── base.yaml                 alle Annahmen mit Quelle, Einheit, Szenariowerten, Reglerbereich
│   ├── assumptions.yaml          zweiter belegter Wert der zwölf unsichersten Annahmen
│   ├── sensitivity.yaml          Bandbreiten der Sensitivität
│   └── scenarios/                zusätzliche Parametersätze (nur Abweichungen)
├── data/
│   ├── sources.yaml              Quellenverzeichnis
│   ├── raw/                      Originaldateien, nie von Hand verändert
│   ├── raw-local/                nicht im Repo: Originale ohne Erlaubnis zur Weitergabe oder über 50 MB
│   └── processed/                aufbereitete Tabellen, nur durch Skripte erzeugt
├── scripts/                      Daten aufbereiten, Referenzwerte schreiben, Prüfwerkzeuge
├── validation/                   Referenzwerte von BFS und BSV, Toleranzen, Testplan der Vergangenheit
├── web/                          Webseite (statisch, rechnet im Browser mit run())
├── tests/
├── charts/                       Grafiken (werden erzeugt)
└── docs/                         Methodenbericht (Quarto), Entscheide, Entstehung
```

## Dokumentation

- **Methodenbericht:** `docs/` (Quarto): ein Kapitel in einfachen Worten, je ein Kapitel pro Modul sowie Kapitel zu
  Datenquellen, Parametern, Validierung, Grenzen und «Unklarheiten und Streitpunkte». Dieses Kapitel gibt es auch als
  PDF: `uv run ahv pdf` (Datei `out/unklarheiten.pdf`).
- **Entscheide:** [`docs/entscheidungen/`](docs/entscheidungen/README.md). Jede Frage, die das Modell beantworten
  musste, hat einen Entscheid mit Kürzel (zum Beispiel C-2.1), Begründung, Quellen und verworfenen Alternativen. Das
  Register «Geprüft und bewusst so belassen» nennt Befunde, die geprüft und mit Grund nicht geändert wurden.
- **Entstehung:** [`docs/entstehung/`](docs/entstehung/README.md), je Bauschritt Ziel, Bauauftrag, Quellen,
  Entscheide und Prüfung. Der Grundstand besteht aus neun Commits, acht Bauschritten und der Webseite: Jeder enthält
  den fertigen Stand seines Schritts, der vorher mehrfach geprüft wurde (andere KI-Modelle, Tests, Nachrechnung).
  Seither kommt jede Änderung als eigener Pull Request dazu. Was sie ändert, steht in [`CHANGELOG.md`](CHANGELOG.md).
- **Webseite:** [`web/`](web/README.md), Kernzahlen und Grafiken der Szenarien, zu jeder Zahl Quelle und
  Entscheid, ein Rechner mit den Reglern des Modells und der Entscheidkatalog als Seiten. Sie rechnet im Browser
  mit demselben Rechenkern `run()` ([Entscheid G-3.6 (Webseite)](docs/entscheidungen/G-3-technik-und-aufbau.md#g-3-6)).
- **Qualitätssicherung:** [`docs/qualitaetssicherung.md`](docs/qualitaetssicherung.md), alle Prüfungen am Endstand
  mit Ergebnis.
- **Grenzen und offene Punkte:** [`docs/grenzen-und-offene-punkte.md`](docs/grenzen-und-offene-punkte.md), was das
  Modell nicht kann und was offen ist, je mit Entscheid.

## Zitierweise

Ein Zitat nennt die Version und den Datenstand, denn dieselbe Mechanik gibt mit neuen Daten andere Zahlen
([Entscheid G-1.7 (Zitierbarkeit)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-7)). Die
Zitierangaben stehen in [`CITATION.cff`](CITATION.cff); GitHub zeigt daraus eine fertige Angabe. Zum Beispiel:

> OpenAHV-Projektteam (2026): OpenAHV – Projektionsmodell der AHV-Finanzen, Version X.Y.Z, Datenstand «Daten
> BSV 07/2026». https://github.com/openahv/ahv-modell

Version und Datenstand jeder Fassung stehen in [`CHANGELOG.md`](CHANGELOG.md). Eine DOI über Zenodo ist für jede Version
vorgesehen, aber noch nicht angelegt.

## Mitarbeit

Neues hinzufügen und Bestehendes überprüfen ist ausdrücklich erwünscht, auch und gerade durch Fachleute von aussen
([Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).

- **Fragen, Fehler, Einwände:** als [Issue](https://github.com/openahv/ahv-modell/issues), am besten mit Quelle und
  Fundstelle.
- **Änderungen:** als Pull Request (Änderungsvorschlag auf GitHub). Jeder Pull Request wird geprüft, zeigt, wie er die Ergebnisse verschiebt, und
  kommt mit Versionsnummer und Eintrag in `CHANGELOG.md` in den Hauptzweig. Ändert sich ein Entscheid, steht darin, ab
  welcher Version er gilt und was vorher galt.

Wie das im Einzelnen geht, steht in [`CONTRIBUTING.md`](CONTRIBUTING.md). Sicherheitslücken meldest du vertraulich,
wie in [`SECURITY.md`](SECURITY.md) beschrieben.

## Herausgeber

Herausgeberin ist die Organisation [OpenAHV](https://github.com/openahv) auf GitHub, ohne Bindung an eine Partei,
einen Verband oder eine Firma. Kontakt über GitHub: Issues und Pull Requests in diesem Repo
([Entscheid G-1.3 (Herausgeber)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-3)).

## Lizenzen

Nach [Entscheid G-1.2 (Lizenzen)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-2):

- **Code:** AGPL-3.0-or-later ([`LICENSE`](LICENSE)). Wer eine veränderte Fassung öffentlich betreibt, auch nur als
  Webseite, muss deren Code offenlegen.
- **Dokumentation, Grafiken, aufbereitete Daten, Parameterdateien und Texte der Webseite:** CC BY 4.0
  ([`LICENSE-docs`](LICENSE-docs)).
- **Rohdaten:** Es gelten die Bedingungen ihrer Quelle (Feld `license` in `data/sources.yaml`).

## Name

OpenAHV (französisch OpenAVS) ist der Name dieses Modells und seiner Organisation auf GitHub. Veränderte Fassungen sind
erlaubt, dürfen aber **nicht unter dem Namen OpenAHV auftreten**
([Entscheid G-1.1 (Name und Namensschutz)](docs/entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-1)).
