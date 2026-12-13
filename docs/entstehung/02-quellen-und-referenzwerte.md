# Block 2: Quellen und Referenzwerte

## Ziel

Die amtlichen Daten beschaffen, auf denen das Modell steht, jede mit Fundstelle, Originaldatei und Prüfsumme. Daraus
die Referenzwerte ablegen, an denen sich das Modell später misst: die Finanzperspektiven des BSV, die Szenarien des
BFS und die Ist-Werte 2015–2025. Der Block legt auch fest, wie die Daten nachgeführt werden (`uv run ahv update-data`)
und was mit Dateien geschieht, die das Repo nicht weitergeben darf. Die amtlichen Startwerte der Parameter folgen mit
den Modulen, die sie brauchen.

## Bauauftrag für diesen Block

```text
Beschaffe die amtlichen Daten für OpenAHV und lege die Referenzwerte ab, an denen sich das Modell später misst.
Genauigkeit geht vor Tempo. Erfinde nie einen Wert und nie eine Adresse. Was du nicht sicher findest, hältst du als
offenen Punkt fest und sagst, wie das Modell ohne die Zahl rechnet.

ZIEL
Ein Quellenverzeichnis, in dem jede Quelle Herausgeber, Adresse, Abrufdatum, Nutzungsbedingungen und, wo es eine Datei
gibt, Prüfsumme und Ort der Originaldatei nennt. Dazu Referenzwerte in validation/reference/, jede Zeile mit Quelle
und Fundstelle, erzeugt per Skript aus den Originaldateien.

EINGABEN UND QUELLEN
- Finanzperspektiven der AHV des BSV vom 2.7.2026: geltende Ordnung und Finanzierung der 13. Altersrente, je zu
  konstanten und zu laufenden Preisen, mit den drei Szenarien; exogene Annahmen; Lesehilfe; Methodenbeschrieb und
  Expertise zum Gesamtmodell. Lies zuerst die öffentliche Dokumentation des BSV und halte fest, was öffentlich fehlt.
- Ausgaben der Finanzperspektiven 2016, 2018, 2020 und 2022 sowie die zwei Fassungen vom 22.5.2024 und 16.9.2024.
- BFS: Bevölkerungsszenarien 2025–2055 (Würfel und Publikation mit Anhang), Bevölkerung nach Alter und Geschlecht,
  Demografische Bilanz, Landesindex der Konsumentenpreise, Finanzen der AHV, Renten und Erwerbsstatistiken.
- BSV: Schweizerische Sozialversicherungsstatistik, AHV-Statistik, Rententabellen.
- compenswiss: Geschäftsbericht. EFV: Langfristperspektiven. Fedlex: alle Erlasse, die später Startwerte festlegen, je
  in der Fassung, in der der Wert steht. Suche auch bei ZAS, ESTV und SECO.
- Zwei Tatsachen belegst du mit Quelle: das Ergebnis der Abstimmung vom 29.11.2026 über die Zusatzfinanzierung der AHV
  und den Wortlaut von Art. 34ter AHVG (13. Altersrente).

REGELN
- Amtlich ist nur, wer in official_publishers steht, mit Adresse auf einer seiner Domains (Q-1.2). Beilagen auf
  newsd.admin.ch gelten nur nach Q-1.3, und das Feld retrieval nennt die Medienmitteilung.
- Jede Quelle hat die Pflichtfelder ihrer Art (Q-1.4). Jede Originaldatei hat eine SHA-256-Prüfsumme (Q-1.5).
- Ins Repo (data/raw/) kommt eine Datei nur, wenn ihre Quelle die Weitergabe ausdrücklich erlaubt. Prüfe die
  Nutzungsbedingungen jeder Datei und schreibe Wortlaut und Lesedatum ins Feld license. Alle anderen Dateien bekommen
  redistributable: false, eine Ladeanleitung (retrieval) und liegen nur lokal in data/raw-local/ (Q-1.6).
- Jeder Wert nennt seine Fundstelle: Blatt und Zelle, Seite und Zeile, oder die Auswahl im Würfel (Q-1.7).
- Zahlen aus dem Ausland und der Forschung sind Vergleichszahlen; sie tragen nie einen amtlichen Wert (Q-1.8).
- Referenzwerte liegen so im Repo, wie BSV und BFS sie publizieren, für alle drei Szenarien und mit ihrer Preisbasis.
  Verglichen wird immer in derselben Preisbasis (Q-3.1).
- Rohdaten in data/raw/ ändert niemand von Hand, nur uv run ahv update-data.
- Lies Excel-Dateien über Kopfzeilen und Beschriftungen, nicht über feste Spalten. Jedes Skript prüft den Aufbau der
  Datei und bricht mit einer Meldung ab, wenn er sich geändert hat.
- Ultracode (G-4.4): Mehrere unabhängige Agenten versuchen, jede Zahl, jede Fundstelle und jede Umrechnung zu
  widerlegen. Gib ihnen Originaldatei und Fundstelle, nicht dein Ergebnis. Routine (Einträge nach Vorgabe, Skripte,
  Prüfsummen, Formatumwandlung) gehört an Hilfsagenten mit Claude Sonnet.

ENTSCHEIDE, DIE GELTEN
Q-1.1 bis Q-1.9 (Quellen), Q-3.1 (Referenzwerte und Preisbasis), aus Q-2 die Entscheide Q-2.1, Q-2.6 und Q-2.7 (Art
der Parameter, amtlicher Horizont).

WAS ZU BAUEN IST
1. data/sources.yaml füllen: Quellen von BFS, BSV, EDI, EFV, compenswiss und Fedlex sowie Vergleichszahlen aus dem
   Ausland und der Forschung, je mit allen Feldern.
2. src/ahv_model/data_update.py: uv run ahv update-data holt jede Quelle mit Datei neu, vergleicht die Prüfsumme und
   meldet Änderungen; --apply legt neue Dateien ab und führt Prüfsumme und Abrufdatum nach; --only wählt Quellen. Der
   Befehl meldet sich bei den Servern mit dem Namen des Projekts, seiner Version und der Adresse des Repos.
3. Leser: px.py (PC-Axis-Würfel des BFS), excel.py (Helfer für Excel-Dateien), tables.py (Tabellen nach Alter mit
   Quelle und Fundstelle je Zeile, Q-2.8), reference.py (Format, Laden und Prüfen der Referenzwerte).
4. Referenzwerte, je eine CSV-Datei mit einem Skript scripts/reference_*.py, das mit --check meldet, ob die Datei
   aktuell ist: BSV-Finanzperspektiven 2025–2040, exogene Annahmen, BFS-Szenarien (Total, 0–19, 20–64, 65 und älter),
   Bevölkerung 2015–2025, Betriebsrechnung der AHV 2015–2025 (Kurzform und Detail), AHV-pflichtiges Einkommen,
   Ausgaben der Finanzperspektiven 2016–2022, die zwei Fassungen von 2024, Landesindex der Konsumentenpreise,
   Minimalrente 2001–2026. Plausibilisiere die Tabellen des BSV an Text und Grafiken derselben Publikation.
5. validation/reference/README.md: Format, Regeln, Bedeutung von low und high je Quelle, Liste der Dateien.
6. Methodenbericht: Kapitel «Datenquellen» und Seite «Datenstand» (aus data/sources.yaml erzeugt).

PRÜFUNG UND ABSCHLUSS
- Jeder Referenzwert führt auf Quelle und Fundstelle zurück. uv run ahv check prüft das Quellenverzeichnis (Dateien,
  Prüfsummen, Entscheid-Dateien, keine Datei in data/raw/ ohne Quelle) und jede Referenzdatei (Format, Quelle,
  Fundstelle, Schlüssel).
- Tests: tests/test_sources.py, test_data_update.py, test_px.py, test_excel.py, test_tables.py, test_reference.py,
  test_reference_bfs.py, test_reference_finanzen.py, test_reference_scripts.py. Gemeinsame Grössen zweier Dateien
  müssen übereinstimmen (Betriebsrechnung des BFS gegen Detail des BSV).
- uv run pytest, ruff, pyright und uv run ahv check sind grün.
- Bericht am Schluss: Liste der offenen Datenpunkte (nicht gefunden, mit dem Entscheid, wie das Modell ohne die Zahl
  rechnet) und der Fälle, in denen die Nutzungsbedingungen unklar sind.
```

## Was dazukommt

Der Commit bringt 112 neue Dateien; `data/sources.yaml` und weitere gemeinsame Dateien wachsen. Die wichtigsten:

- **Quellenverzeichnis und Rohdaten:** `data/sources.yaml` (mit Einträgen), 69 Originaldateien in `data/raw/`.
- **Code (`src/ahv_model/`):** `data_update.py` (`ahv update-data`), `px.py`, `excel.py`, `tables.py`, `reference.py`.
- **Skripte:** elf Skripte `scripts/reference_*.py` (BFS: `ahv_finanzen`, `bevoelkerung`, `lik`, `szenarien`; BSV:
  `2024`, `ahv_einkommen`, `ahv_finanzen_detail`, `exogene_annahmen`, `finanzperspektiven`, `jahrgaenge`,
  `minimalrente`).
- **Referenzwerte:** `validation/reference/README.md` und elf CSV-Dateien mit zusammen 3668 Werten.
- **Tests:** `test_sources.py`, `test_data_update.py`, `test_px.py`, `test_excel.py`, `test_tables.py`,
  `test_reference.py`, `test_reference_bfs.py`, `test_reference_finanzen.py`, `test_reference_scripts.py`.
- **Dokumentation:** Kapitel [Datenquellen](../methodenbericht/datenquellen.qmd) und Seite
  [Datenstand](../methodenbericht/datenstand.qmd); die Entscheide Q-1, Q-2 und Q-3.
- **Entstehung:** diese Seite (`docs/entstehung/02-quellen-und-referenzwerte.md`)

## Quellen

Nach diesem Block führt das Verzeichnis [`data/sources.yaml`](../../data/sources.yaml) 151 Quellen: BFS 51, BSV 37,
Fedlex 26, EFV 5, compenswiss 3, EDI 2 und 27 weitere von anderen Herausgebern (ein Gutachten im Auftrag des BSV,
Vergleichszahlen aus dem Ausland und der Forschung nach Entscheid Q-1.8). Einträge der Art Entscheid kommen mit den
Blöcken dazu, deren Annahmen sie begründen (im Endstand 51). 69 Originaldateien liegen im Repo, 51 nur lokal, weil
ihre Nutzungsbedingungen die Weitergabe nicht erlauben oder offenlassen; für sie stehen Adresse, Prüfsumme und
Ladeanleitung im Eintrag.

### Quellen der Referenzwerte

| Herausgeber | Quelle (ID) | Fundstelle | Datei |
|---|---|---|---|
| BSV | `bsv_fp_2026_geltende_ordnung`, `bsv_fp_2026_geltende_ordnung_nominal` | Finanzperspektiven der AHV gemäss geltender Ordnung vom 2.7.2026 (konstante und laufende Preise), Blätter «Referenzszenario», «Szenario tief», «Szenario hoch»: Zeile 8 Spaltenköpfe, Zeilen 12–27 die Jahre 2025–2040 | lokal |
| BSV | `bsv_fp_2026_finanzierung_13`, `bsv_fp_2026_finanzierung_13_nominal` | Variante «Finanzierung der 13. Altersrente»: Blatt «Finanzierung 13 rente» (nominal «… NOM»), Zeilen 12–27 die Jahre 2025–2040; Blatt «Massnahmen Fin 13 rente», Zeilen 12–27 | lokal |
| BSV | `bsv_fp_2026_geltende_ordnung_pdf`, `bsv_fp_2026_finanzierung_13_pdf` | PDF-Fassung mit Grafik und Lesehilfe (PDF-Seiten 2–5, Seite 1 ist das Deckblatt); dient dem Plausibilisieren der Excel-Tabellen | lokal |
| BSV | `bsv_fp_2026_exogene_annahmen` | S. 1, Tabelle «Exogene Annahmen, Indikatoren»: Blöcke «Alle Szenarien», «Referenzszenario», «Szenario hoch», «Szenario tief»; Spalten 2026 bis 2029, 2030–2039, 2040 | lokal |
| BSV | `bsv_fp_2026_lesehilfe` | S. 3–5, Kommentare 1–17 zu den Spalten der Tabelle | lokal |
| BFS | `bfs_szenarien_2025_altersklassen` | PX-Würfel «nach Altersklasse» der Szenarien 2025: Szenario-Variante, Staatsangehörigkeit, Geschlecht, Altersklasse, Jahr 2024–2075; Bevölkerungsstand am 31. Dezember | Repo |
| BFS | `bfs_demografische_bilanz_alter` | PX-Würfel «Demografische Bilanz nach Alter»: Jahr 1971–2025, Alter 0 bis 98 und «99 Jahre und mehr», Komponente «Bestand am 31. Dezember» | Repo |
| BFS | `bfs_ahv_finanzen` | Tabelle T 13.04.01.01, Blätter «2020-2025» bis «1948-1979» (Jahre in Zeile 5): Einnahmen, Beiträge, Beiträge der öffentlichen Hand, Kapitalertrag, Ausgaben, Rechnungssaldo, Umlageergebnis, Kapital | Repo |
| BSV | `bsv_svs_2026_ahv_finanzen` | Blatt «AHV_AVS_2.2» (Jahre in Zeile 3): Beiträge (Zeile 4), Bund (6), Mehrwertsteuer (11), Spielbankenabgabe (12), Einnahmen ohne Kapitalertrag (19), Ausgabenposten (24–44), Ausgaben (47), Umlageergebnis (48), Kapital (51) | lokal |
| BSV | `bsv_svs_2026_rahmendaten` | Blatt «VW_EC_3»: AHV-pflichtiges Einkommen in Mio. Franken (Zeile 11), Beitragszahlende (Zeile 9) | lokal |
| BSV | `bsv_svs_2026_ahv_renten_entwicklung` | Blatt «AHV_AVS_5.1»: Minimum (Zeile 4) und Maximum (Zeile 5) der Altersrente, 1948–2026 | lokal |
| BFS | `bfs_lik_indexierungstabellen` | Blatt «Index_y»: Jahresdurchschnitte des Landesindexes der Konsumentenpreise auf elf Indexbasen, 1914–2025 | Repo |
| BSV | `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2020_nominal`, `bsv_fp_2022`, `bsv_fp_2022_nominal` | Ausgaben der Finanzperspektiven aus dem Archiv des BSV; je Datei Blatt und Zellbereich (z. B. 2016: Blatt «AHV_gO», Zeilen 10–30, Spalten B, G, H, I, K) | lokal |
| BSV, EDI | `bsv_fp_2024_vernehmlassung`, `bsv_fp_2024_korrektur` | Tabellen vom 22.5.2024 (Anhang des Erläuternden Berichts, PDF-Seiten 30 und 31) und vom 16.9.2024 (PDF-Seiten 2 und 3) | lokal |
| EDI | `edi_abstimmung_2026_11_29` | Mitteilung vom 29.11.2026, Ergebnis im ersten Absatz: Volk und Stände lehnen die Zusatzfinanzierung ab | keine Datei |
| Fedlex | `as_2025_704` | S. 1: Art. 34ter Abs. 1 bis 3 und Art. 46 Abs. 2bis AHVG (13. Altersrente), in Kraft ab 1.1.2026 | Repo |

Weitere Quellen, die erst spätere Blöcke tragen, stehen auf deren Seiten. Das Verzeichnis nennt zu jeder Quelle alle
Felder, bei den BFS-Würfeln auch die BFS-Nummer und die Asset-Nummer; die Seite
[Datenstand](../methodenbericht/datenstand.qmd) zeigt das Abrufdatum jeder Quelle.

### Wie gesucht wurde

- **BSV:** Ausgangspunkt war die Seite «Finanzielle Lage und Perspektiven der AHV» (`bsv.admin.ch/de/finanzen-ahv`)
  mit den Abschnitten zu den beiden Varianten, «Ergänzende Unterlagen», «Expertisen», «Modellbeschreibung und
  technische Dokumentation» und dem Archiv der Finanzperspektiven (Ausgaben 2016 bis 2022). Das Feld `retrieval` jedes
  Eintrags nennt Abschnitt und Eintrag, unter dem die Datei steht. Die Statistik stammt von der Seite
  `bsv.admin.ch/de/svs`. Die Fussnoten der Excel-Tabellen der Sozialversicherungsstatistik stehen in Textfeldern der
  Dateien, nicht in Zellen und nicht im PDF; sie sind aus den Dateien selbst gelesen. Das Gesamtmodell des BSV ist
  öffentlich nur in einer externen Expertise beschrieben (`bss_expertise_atlas_2026`); das steht unter den offenen
  Fragen im Kapitel «Datenquellen».
- **BFS:** Jede Datei hat im Katalog des BFS eine feste Adresse mit Asset-Nummer
  (`dam-api.bfs.admin.ch/hub/api/dam/assets/<Nummer>/master`). Eine neue Ausgabe bekommt eine neue Nummer, darum
  bleibt die Prüfsumme einer Ausgabe gültig. Das Publikationsdatum und die Nutzungsbedingung je Datei stammen aus dem
  Katalog. Die Würfel sind PC-Axis-Dateien, die `px.py` liest.
- **Beilagen zu Medienmitteilungen:** Die Ausgaben vom 22.5.2024 und 16.9.2024 liegen als Beilagen auf
  `newsd.admin.ch`. Der Eintrag nennt die Medienmitteilung mit Herausgeber, Datum, Titel und Adresse auf `admin.ch`;
  `uv run ahv check` prüft das ([Entscheid Q-1.3 (Beilagen auf
  newsd.admin.ch)](../entscheidungen/Q-1-quellen.md#q-1-3)).
- **Fedlex:** Die Erlasse kommen als PDF vom Dateispeicher `fedlex.data.admin.ch`, je Fassung mit eigenem Pfad. Die
  Seiten unter `www.fedlex.admin.ch` taugen nicht als Beleg, weil sie auch für Adressen, die es nicht gibt, eine Seite
  ohne Fehlermeldung zeigen. Bei Erlassen ist die Amtliche Sammlung massgebend.
- **Nutzungsbedingungen:** Für jede Datei wurden sie gelesen und mit Wortlaut und Datum im Feld `license`
  festgehalten. Das BFS gibt sie je Datei im Katalog an; für BSV, EDI und EFV verlangen die Bedingungen des Bundes
  (`admin.ch/de/rechtliches`) für jede Reproduktion die schriftliche Zustimmung; bei compenswiss steht keine Regel zur
  Weiterverwendung. Solche Dateien bleiben lokal ([Entscheid Q-1.6
  (Nutzungsbedingungen)](../entscheidungen/Q-1-quellen.md#q-1-6)).
- **Gegenprüfung:** Mehrere unabhängige Agenten bekamen Originaldatei und Fundstelle, nicht das Ergebnis, und suchten
  Fehler in Zahlen, Fundstellen und Umrechnungen ([Entscheid G-4.4 (Gegenprüfung beim
  Bau)](../entscheidungen/G-4-pruefung-und-freigabe.md#g-4-4)).

## Entscheide

**Q-1 Quellen**

- [Entscheid Q-1.1 (Amtliche Quellen als Grundlage)](../entscheidungen/Q-1-quellen.md#q-1-1)
- [Entscheid Q-1.2 (Amtliche Herausgeber und ihre Adressen)](../entscheidungen/Q-1-quellen.md#q-1-2)
- [Entscheid Q-1.3 (Beilagen auf newsd.admin.ch)](../entscheidungen/Q-1-quellen.md#q-1-3)
- [Entscheid Q-1.4 (Arten von Quellen)](../entscheidungen/Q-1-quellen.md#q-1-4)
- [Entscheid Q-1.5 (Originaldateien und Prüfsummen)](../entscheidungen/Q-1-quellen.md#q-1-5)
- [Entscheid Q-1.6 (Nutzungsbedingungen)](../entscheidungen/Q-1-quellen.md#q-1-6)
- [Entscheid Q-1.7 (Fundstelle je Wert)](../entscheidungen/Q-1-quellen.md#q-1-7)
- [Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der Forschung)](../entscheidungen/Q-1-quellen.md#q-1-8)
- [Entscheid Q-1.9 (Jährliche Aktualisierung der Daten)](../entscheidungen/Q-1-quellen.md#q-1-9)

**Q-3 Referenzwerte**

- [Entscheid Q-3.1 (Referenzwerte und Preisbasis)](../entscheidungen/Q-3-referenzwerte.md#q-3-1)

**Q-2 Parameter**

- [Entscheid Q-2.1 (Arten von Parametern)](../entscheidungen/Q-2-parameter.md#q-2-1)
- [Entscheid Q-2.6 (Amtlicher Horizont und Fortsetzung)](../entscheidungen/Q-2-parameter.md#q-2-6)
- [Entscheid Q-2.7 (Horizonte der amtlichen Quellen)](../entscheidungen/Q-2-parameter.md#q-2-7)

## Gebaut mit und geprüft mit

**Gebaut mit:** Claude Fable 5.2 mit Ultracode (Entscheid G-4.4), Routinearbeit (Einträge, Skripte, Prüfsummen) mit
Claude Sonnet. Den Endstand hat Claude Opus 5.5 durchgesehen und überarbeitet (Code-Review, Docstrings, Texte).

**Geprüft mit:** Claude Sonnet 5.5 (mehrere unabhängige Prüfer, ein Skeptiker) und zusätzlich Claude Opus 5.5, dazu
`/code-review` von Anthropic und die automatischen Tests des Blocks. Sie lassen jedes Skript seine Referenzdatei aus
der Originaldatei neu erzeugen, soweit die Originaldatei auf dem Rechner liegt.

## Weiter lesen

- [Methodenbericht, Kapitel «Datenquellen»](../methodenbericht/datenquellen.qmd)
- [Methodenbericht, Seite «Datenstand»](../methodenbericht/datenstand.qmd)
- [Referenzwerte (README)](../../validation/reference/README.md)
