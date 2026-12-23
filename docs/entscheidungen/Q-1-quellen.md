# Q-1 Quellen

Teil von [Q Quellen und Daten](README.md#q-quellen-und-daten). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Jede Zahl des Modells verweist auf einen Eintrag im
Quellenverzeichnis `data/sources.yaml`. Diese Entscheide legen fest, welche Quellen gelten, welche Herausgeber amtlich
sind, wie Originaldateien und ihre Nutzungsbedingungen behandelt werden, wie man einen Wert in seiner Quelle
wiederfindet und wie neue Daten jedes Jahr ins Modell kommen.

<a id="q-1-1"></a>

## Q-1.1 Amtliche Quellen als Grundlage

**Frage:** Woher stammen die Daten des Modells, und was gilt, wenn eine amtliche Zahl und eine eigene Schätzung
auseinandergehen?

**Entscheid:** Alle Daten stammen aus öffentlichen Quellen offizieller Herausgeber, Schweizer Werte vom Bund und seinen
Anstalten, und wo eine amtliche Zahl vorliegt, geht sie jeder eigenen Schätzung vor.

1. Schweizer Werte kommen von BFS, BSV, EDI, EFV, ESTV, SEM, SECO, ZAS, compenswiss und für Gesetze von Fedlex.
2. Quellen aus dem Ausland und der Forschung (UNO, Eurostat, ausländische Rentenbehörden, Fachartikel) dienen nur zum
   Vergleich und für Bandbreiten ([Entscheid Q-1.8 (Vergleichszahlen aus dem Ausland und der Forschung)](Q-1-quellen.md#q-1-8)).
3. Auch wo das Modell eine amtliche Zahl bezweifelt, gilt sie im Basisfall; eine Alternative läuft als eigener
   Parametersatz daneben ([Entscheid Q-2.5 (Szenariodateien)](Q-2-parameter.md#q-2-5)).

**Begründung:** Das Modell baut die geltende Ordnung so nach, wie der Bund sie rechnet, und rechnet von dort aus über
die amtlichen Horizonte hinaus. Das gelingt nur mit denselben Daten: den Bevölkerungsszenarien des BFS, den Finanzperspektiven und der
Statistik des BSV, der Betriebsrechnung und den Gesetzen. Amtliche Zahlen sind öffentlich, für alle gleich zugänglich
und die gemeinsame Grundlage der politischen Debatte. Wer das Modell prüft, kann jede Zahl beim Herausgeber
nachschlagen. Das Kapitel «Datenquellen» zeigt, welcher Bereich aus welcher Quelle kommt und welche amtlichen Zahlen
das Modell nicht gefunden hat.

Eine eigene Schätzung kann im Einzelfall besser sein. Stünde sie aber im Basisfall, wäre nicht mehr zu erkennen, ob
eine Abweichung vom BSV aus der Mechanik oder aus einer eigenen Annahme kommt. Darum gilt im Basisfall die
veröffentlichte Zahl, und jede eigene Alternative läuft als markierter Parametersatz mit Begründung und Wirkung daneben.
So bleibt der Basisfall nachprüfbar, und die Zweifel sind trotzdem sichtbar.

**Quellen:** Das Quellenverzeichnis `data/sources.yaml` nennt jeden Herausgeber, zum Beispiel
`bfs_szenarien_2025_altersklassen` (BFS, Bevölkerungsszenarien 2025–2055) und `bsv_fp_2026_geltende_ordnung` (BSV,
Finanzperspektiven der AHV vom 2.7.2026, Blätter «Referenzszenario», «Szenario tief», «Szenario hoch»).

**Verworfene Alternativen:**

- Eigene Prognose einer Grösse, für die es eine amtliche gibt (etwa der Grenzgängerinnen und Grenzgänger): Das Modell
  wiche ohne Not vom Bund ab, und Abweichungen liessen sich nicht mehr der Mechanik zuordnen.
- Basisfall mit Werten, die aus dem Ergebnis des BSV zurückgerechnet sind: Solche Werte sind nicht veröffentlicht und
  passen das Modell an eine fremde Projektion an ([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)).
- Quellen aus dem Ausland als Startwerte: Sie beschreiben die Schweiz nicht amtlich.

**Wirkung:** Der Basisfall rechnet mit den veröffentlichten Werten. Wie stark schon kleine Verschiebungen
veröffentlichter Annahmen wirken, zeigt der BSV-Nachbau, der vier Annahmen des BSV je um 0,02 Prozentpunkte senkt:
Der Fonds liegt 2040 um 2’973 Mio. Franken tiefer als im Basisfall
([Kernzahlen der Läufe](kernzahlen.md#bsv_nachbau), Datei `parameters/scenarios/bsv_nachbau.yaml`).

**Im Modell:** `data/sources.yaml` (Feld `publisher` jeder Quelle, Liste `official_publishers`); Art `official` der
Parameter ([Entscheid Q-2.1 (Arten von Parametern)](Q-2-parameter.md#q-2-1)).

**Regler:** nein, Grundsatz der Datenwahl. Die einzelnen Werte haben ihre eigenen Regler.

**Geprüft:** `uv run ahv check` weist einen Parameter der Art `official` ohne amtliche Quelle ab (`_check_kind` in
`src/ahv_model/parameters.py`, Test `test_official_parameter_needs_an_official_source` in `tests/test_parameters.py`).
Das Kapitel «Datenquellen» des Methodenberichts listet alle Quellen.

**Festgelegt von:** der KI (Claude).

<a id="q-1-2"></a>

## Q-1.2 Amtliche Herausgeber und ihre Adressen

**Frage:** Welche Herausgeber gelten als amtlich, und woran erkennt das Modell eine amtliche Quelle?

**Entscheid:** Amtlich sind nur die Herausgeber der Liste `official_publishers` mit ihren Web-Domains, das EDI
eingeschlossen auch für Startwerte, und die Liste ändert sich nur per Entscheid.

1. Die Liste: BFS (`bfs.admin.ch`, `disseminate.stats.swiss`), BSV (`bsv.admin.ch`, `sozialversicherungen.admin.ch`,
   `newsd.admin.ch`), EDI (`edi.admin.ch`, `newsd.admin.ch`), ZAS, compenswiss, EFV, ESTV, SEM, SECO und für
   Gesetzestexte Fedlex (`fedlex.admin.ch`, `fedlex.data.admin.ch`).
2. Eine Quelle dieser Herausgeber hat ihre Adresse auf einer ihrer Domains oder einer Subdomain.
3. Amtlich ist eine Quelle der Art Datensatz, Publikation oder Gesetz eines dieser Herausgeber.
4. Für `newsd.admin.ch` gilt eine engere Regel ([Entscheid Q-1.3 (Beilagen auf newsd.admin.ch)](Q-1-quellen.md#q-1-3)).

**Begründung:** «Amtlich» muss maschinell prüfbar sein, sonst könnte ein frei geschriebener Herausgeber jede Datei zu
einem amtlichen Wert machen. Darum gehört zu jedem Herausgeber die Liste der Domains, auf denen er publiziert, und das
Modell prüft die Adresse jeder Quelle dagegen. Die Liste umfasst die Ämter des Bundes, deren Daten das Modell braucht,
und Fedlex für die Erlasse.

Das EDI steht auf der Liste, weil es das Departement des BSV ist: Es führt die Geschäfte der AHV auf Stufe Departement,
veröffentlicht Berichte zu ihnen und hat die Untersuchung zu den Finanzperspektiven 2024 in Auftrag gegeben und
veröffentlicht (`edi_untersuchung_finanzperspektiven_2025`). Für das EDI gilt dieselbe Regel wie für alle anderen
Herausgeber der Liste, also auch für Startwerte: Ob ein Wert amtlich ist, hängt am Herausgeber und an der Adresse,
nicht am Zweck des Werts. Zurzeit belegen Quellen des EDI Aussagen der Prüfung an der Vergangenheit und den
Rechtsstand, keinen Startwert: Die Mitteilung des EDI vom 29.11.2026 belegt, dass Volk und Stände die
Zusatzfinanzierung der AHV abgelehnt haben und sie nicht zur geltenden Ordnung gehört
([Entscheid L-1.2 (Geltende Ordnung als Rechtsstand)](L-1-szenarien-und-rechtsstand.md#l-1-2)).

`disseminate.stats.swiss` ist die Schnittstelle der Datenplattform des BFS. Das BFS publiziert die
Grenzgängerstatistik nur noch dort; sein Katalog führt den Datensatz ohne Datei und verweist auf diese Adresse
(Asset 37006682). Eingetragen ist nur dieser eine Rechner, weil nur er gebraucht wird.

**Quellen:**

- `bfs_grenzgaengerstatistik` (BFS, Grenzgängerstatistik), Fundstelle: Feld `url` (Adresse auf
  `disseminate.stats.swiss`) und Feld `notes` (Verweis im Katalog des BFS, Asset 37006682).
- `edi_untersuchung_finanzperspektiven_2025` (EDI, Bericht über die Administrativuntersuchung), Fundstelle: Rz. 25–27
  (Anordnung durch das EDI).
- `edi_abstimmung_2026_11_29` (EDI, Volk und Stände lehnen AHV-Zusatzfinanzierung ab), Fundstelle: erster Absatz
  (Ergebnis der Abstimmung, Beleg für den Rechtsstand in
  [Entscheid L-1.2 (Geltende Ordnung als Rechtsstand)](L-1-szenarien-und-rechtsstand.md#l-1-2)).

**Verworfene Alternativen:**

- Amtlich nach dem Namen des Herausgebers allein: Ein frei geschriebener Name machte jede Adresse amtlich.
- Das EDI nur für Aussagen der Prüfung an der Vergangenheit zulassen: Für einen Herausgeber gälten zwei Regeln, ohne
  sachlichen Grund.
- Die ganze Plattform `stats.swiss` eintragen: weiter als nötig; je enger die Liste, desto sicherer die Prüfung.

**Wirkung:** keine auf die Kernzahlen. Die Liste bestimmt, welche Werte als amtlich gelten dürfen.

**Im Modell:** `official_publishers` in `data/sources.yaml`; `SourceRegistry.is_official` und die Prüfung der Adressen
(`_check_official_addresses`, `on_domain`) in `src/ahv_model/sources.py`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_sources.py` (`test_official_publishers_and_their_domains_change_only_by_decision`,
`test_official_publisher_must_publish_on_its_domain`,
`test_official_means_dataset_publication_or_law_of_an_official_publisher`).

**Festgelegt von:** der KI (Claude).

<a id="q-1-3"></a>

## Q-1.3 Beilagen auf newsd.admin.ch

**Frage:** Wann gilt eine Datei auf dem gemeinsamen Beilagenserver der Bundesverwaltung als amtliche Quelle?

**Entscheid:** `newsd.admin.ch` gilt als Domain von BSV und EDI nur für deren Beilagen zu Medienmitteilungen des BSV,
des EDI oder des Bundesrates zu einem Geschäft des EDI, und die Quelle nennt die Medienmitteilung in einem festen Satz.

1. Die Beilage selbst stammt vom BSV oder vom EDI (Titelblatt oder Impressum).
2. Das Feld `retrieval` nennt in einem Satz und in dieser Reihenfolge, wer die Medienmitteilung herausgab, ihr Datum,
   ihren Titel in «…» und ihre Adresse auf `admin.ch`, zum Beispiel «Medienmitteilung des BSV vom 16.09.2024 «Titel»,
   https://www.admin.ch/…».
3. Bei einer Medienmitteilung des Bundesrates steht zusätzlich das Amt der Beilage: «Beilage des EDI (oder des BSV) …
   zur Medienmitteilung des Bundesrates vom …».

**Begründung:** `newsd.admin.ch` ist der Server, auf dem die ganze Bundesverwaltung die Beilagen zu ihren
Medienmitteilungen ablegt. Die Domain allein sagt darum nicht, welches Amt eine Datei herausgegeben hat. Einige
amtliche Fassungen liegen aber nur dort, so die Finanzperspektiven des BSV vom 22.5.2024 und vom 16.9.2024 in ihrer
veröffentlichten Form, die der Test zur Korrektur von 2024 braucht
([Entscheid V-4.1 (Test zur Korrektur von 2024)](V-4-die-korrektur-von-2024.md#v-4-1)).

Dass eine Beilage auf `newsd.admin.ch` vom BSV oder vom EDI stammt, ist eine Annahme, die das Modell so begründet: Die
Medienmitteilung steht auf `admin.ch`, der Seite des Bundes, und nennt ihren Herausgeber; sie verlinkt die Beilage; und
das Titelblatt der Beilage nennt das Amt. Wer diese drei Angaben kennt, kann die Herkunft prüfen. Darum verlangt das
Modell sie in einem festen Satz und lässt nur BSV und EDI als Herausgeber zu, deren Geschäfte die AHV betreffen. Ob die
Angaben stimmen, kann die Maschine nicht sehen; das prüft, wer die Quelle einträgt oder prüft, auf der Seite der
Medienmitteilung und auf dem Titelblatt der Beilage.

**Quellen:**

- `bsv_fp_2024_vernehmlassung` (Erläuternder Bericht des EDI mit den Tabellen des BSV im Anhang, 22.5.2024),
  Fundstelle: Feld `retrieval` (Beilage des EDI zur Medienmitteilung des Bundesrates vom 22.05.2024).
- `bsv_fp_2024_korrektur` (Tabellen des BSV vom 16.9.2024), Fundstelle: Feld `retrieval` (Beilage des BSV zur
  Medienmitteilung des BSV vom 16.09.2024).
- `edi_untersuchung_finanzperspektiven_2025` (EDI), Fundstelle: Feld `retrieval` (Beilage des EDI zur
  Medienmitteilung des EDI vom 21.02.2025).

**Verworfene Alternativen:**

- `newsd.admin.ch` für alle Herausgeber der Liste zulassen: Jede Beilage irgendeines Amtes könnte als amtlich für
  einen beliebigen Herausgeber eingetragen werden.
- `newsd.admin.ch` gar nicht zulassen: Die zwei Fassungen von 2024 könnten nicht als amtliche Referenz dienen.
- Nur das Archiv des BSV auf `bsv.admin.ch` verwenden: Es führt die Fassung vom 22.5.2024 nicht.
- Die Angaben zur Medienmitteilung frei im Feld `retrieval`: Ein Datum oder eine Adresse an anderer Stelle des Feldes
  gälte dann als Angabe der Medienmitteilung.

**Wirkung:** keine auf die Kernzahlen. Die Regel lässt die zwei Fassungen von 2024 als Referenzwerte zu
(`validation/reference/bsv_finanzperspektiven_2024.csv`).

**Im Modell:** `ATTACHMENT_SERVER`, `ATTACHMENT_PUBLISHERS` und `Source._missing_for_attachment` in
`src/ahv_model/sources.py`; Kopf von `data/sources.yaml`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_sources.py` (`test_attachment_on_newsd_is_accepted_for_the_bsv_with_its_press_release`,
`test_attachment_on_newsd_names_its_press_release`, `test_attachment_on_newsd_comes_from_the_bsv_or_the_edi`,
`test_repository_attachments_on_newsd_are_of_the_bsv_or_the_edi`). `uv run ahv check` nennt jede fehlende Angabe
einzeln.

**Festgelegt von:** der KI (Claude).

<a id="q-1-4"></a>

## Q-1.4 Arten von Quellen

**Frage:** Welche Arten von Quellen kennt das Verzeichnis, und was muss jede angeben?

**Entscheid:** `data/sources.yaml` kennt Datensatz, Publikation, Gesetz und Entscheid, je mit Pflichtfeldern, und ein
Entscheid ist eine Quelle mit einer eigenen ID je Kürzel.

1. Datensatz (`dataset`, Excel, CSV, PX): Adresse, Datei, SHA-256-Prüfsumme, Abrufdatum, Lizenz.
2. Publikation (`publication`, Bericht oder Webseite): Adresse, Abrufdatum, Lizenz; Datei mit Prüfsumme, sobald sie
   einen amtlichen Wert trägt.
3. Gesetz (`law`): Adresse, Artikel (Feld `table`), Stand (Feld `retrieved`), Lizenz.
4. Entscheid (`decision`): ID nach dem Muster `entscheid_c_2_1` für Entscheid C-2.1, Titel «Entscheid C-2.1: <Titel>»,
   Datei = die Seite des Überthemas in `docs/entscheidungen/`.
5. Beispiel-Einträge (`example: true`) haben ihre Adresse auf `example.org`; echte Quellen nie, und kein Parameter darf
   ein Beispiel zitieren.

**Begründung:** Jede Art von Quelle braucht andere Angaben, damit man sie wiederfindet und prüfen kann. Ein Datensatz
wird heruntergeladen und weiterverarbeitet; ohne Datei und Prüfsumme liesse sich nicht zeigen, aus welcher Fassung ein
Wert stammt. Ein Bericht trägt oft nur Text oder Zusammenhänge; trägt er einen amtlichen Wert, braucht er ebenfalls
seine Datei mit Prüfsumme. Ein Gesetz wird über Artikel und Stand zitiert.

Annahmen und Kalibrierungen haben keine amtliche Quelle; ihre Quelle ist der Entscheid, der sie begründet. Damit ein
Parameter genau auf diesen Entscheid zeigt und nicht auf eine ganze Seite, hat jeder Entscheid eine eigene ID. Titel und
Datei folgen aus dem Katalog, sodass die Maschine prüfen kann, dass das Kürzel auf dieser Seite mit Anker und Titel
existiert. Ebenso prüft sie, dass jedes Kürzel, das Parameter, Szenariodateien und Toleranzen nennen, im Katalog
steht. So zeigt kein Verweis ins Leere.

**Quellen:** keine amtliche Quelle; Grundlage ist das Schema des Quellenverzeichnisses (Kopf von `data/sources.yaml`).

**Verworfene Alternativen:**

- Prüfsumme auch für Webseiten: HTML-Seiten ändern sich oft technisch, ohne dass sich ihr Inhalt ändert.
- Eine Quelle je Seite des Katalogs statt je Entscheid: Der Verweis zeigte nur auf ein Überthema, und die Maschine
  könnte nicht prüfen, ob der gemeinte Entscheid existiert.
- Eine Art «Platzhalter» für vorläufige Werte: Im Modell steht kein erfundener Wert; jeder Wert hat eine echte Quelle.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** Klasse `Source`, `SourceKind` und `check_decision_sources` in `src/ahv_model/sources.py`;
`load_catalog`, `source_id`, `code_of_source_id` und `unknown_codes` in `src/ahv_model/decisions.py`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_sources.py` (`test_incomplete_dataset_is_rejected`, `test_law_needs_article`,
`test_decision_file_lies_in_the_decision_folder`, `test_example_entries_keep_working`);
`tests/test_decision_catalog.py` (`test_decision_sources_match_the_catalog`,
`test_codes_in_parameter_files_stand_in_the_catalog`).

**Festgelegt von:** der KI (Claude).

<a id="q-1-5"></a>

## Q-1.5 Originaldateien und Prüfsummen

**Frage:** Wie bleibt jeder Wert an seiner Originaldatei nachprüfbar?

**Entscheid:** Jede Originaldatei hat eine SHA-256-Prüfsumme im Verzeichnis, weitergebbare Dateien liegen in
`data/raw/<id>/`, andere nur lokal in `data/raw-local/<id>/` mit Ladeanleitung, und `ahv check` prüft jede Datei.

1. Eine Datei ohne Erlaubnis zur Weitergabe trägt `redistributable: false` und im Feld `retrieval`, wie man sie holt.
2. Ist ein Original grösser als 50 MB, kommt es mit Prüfsumme nach `data/raw-local/`, und nur der nötige Auszug kommt
   mit seiner Herkunft ins Repo.
3. Von Fassungen, die nicht weitergegeben werden dürfen, stehen nur die verglichenen Werte mit Fundstelle im Repo
   (`validation/reference/`).
4. Rohdateien ändert nie jemand von Hand; `uv run ahv update-data --apply` holt sie und stellt eine lokal veränderte
   Datei wieder her.
5. Gesetze kommen als PDF der jeweiligen Fassung vom Dateispeicher `fedlex.data.admin.ch`.
6. Eine Quelle ohne feste Fassung (gleiche Adresse, laufend neuer Inhalt) wird auf einen Stand begrenzt und mit diesem
   Stand festgehalten, sobald sich ein Wert auf sie stützt.

**Begründung:** Ämter ersetzen Dateien oft unter derselben Adresse, etwa mit einem neuen Datenjahr oder einer
Berichtigung. Ohne Prüfsumme wüsste niemand, ob die Datei, die heute unter der Adresse liegt, noch jene ist, aus der ein
Wert stammt. Die SHA-256-Prüfsumme hält die Fassung fest: Stimmt sie, ist die Datei Byte für Byte dieselbe.

Manche Quellen haben keine feste Fassung. Die Grenzgängerstatistik des BFS ist eine Abfrage der Datenplattform: Die
Adresse bleibt, der Inhalt ändert sich mit jedem Quartal und jeder Revision, und `uv run ahv update-data` meldet das
jedes Mal als Änderung. Für einen Vergleich genügt das. Stützt sich ein Wert auf eine solche Quelle, braucht er aber
einen Stand, der sich nicht mehr ändert; darum wird die Abfrage dann auf diesen Stand begrenzt und der Stand
festgehalten. Heute stützt sich kein Wert des Modells auf die Grenzgängerstatistik.

Weitergeben darf das Projekt nur Dateien, deren Bedingungen es erlauben
([Entscheid Q-1.6 (Nutzungsbedingungen)](Q-1-quellen.md#q-1-6)). Die übrigen liegen nur lokal; die Prüfsumme steht
trotzdem im Verzeichnis, und wer die Datei nach Anleitung holt, kann prüfen, dass es dieselbe ist. Git und pre-commit
verändern Rohdateien nicht, auch nicht ihre Zeilenenden, sonst stimmte die Prüfsumme nicht mehr. Die Grenze von 50 MB
hält das Repo handlich. Bei Gesetzen eignen sich die Seiten unter `www.fedlex.admin.ch` nicht als Beleg, weil sie auf
jede Adresse mit Erfolg antworten; das PDF einer Fassung hat dagegen einen festen Pfad.

**Quellen:**

- `bfs_szenarien_2025_altersklassen` (BFS), Fundstelle: Felder `file` und `sha256` (Datei in `data/raw/`).
- `bsv_fp_2026_geltende_ordnung` (BSV), Fundstelle: Felder `file`, `sha256`, `redistributable` und `retrieval` (Datei
  nur lokal).
- `bfs_grenzgaengerstatistik` (BFS, Grenzgängerstatistik), Fundstelle: Feld `notes` («Keine feste Fassung»).

**Verworfene Alternativen:**

- Nur die Adresse ohne Prüfsumme: Ein Amt könnte die Datei still ersetzen, und der Wert wäre nicht mehr nachprüfbar.
- Alle Dateien ins Repo, auch ohne Erlaubnis: widerspricht den Nutzungsbedingungen der Quellen.
- Seiten von `www.fedlex.admin.ch` als Beleg für Gesetze: antworten auf jede Adresse mit Erfolg.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `check_files`, `sha256_of_file` und `Source._check_file_location` in `src/ahv_model/sources.py`;
`src/ahv_model/data_update.py` (Befehl `uv run ahv update-data`); `.gitattributes` (Rohdateien ohne Umwandlung),
`.pre-commit-config.yaml` (Rohdateien ausgenommen), `.gitignore` (`data/raw-local/`).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_sources.py` (`test_check_files_finds_missing_changed_and_stray_files`,
`test_file_without_redistribution_lies_only_locally`, `test_no_original_in_the_repository_is_larger_than_50_mb`,
`test_repository_files_match_the_register`); `tests/test_data_update.py`
(`test_dry_run_writes_nothing_and_apply_updates_files_and_register`: eine geänderte Datei wird übernommen, eine lokal
veränderte wiederhergestellt).

**Festgelegt von:** der KI (Claude).

<a id="q-1-6"></a>

## Q-1.6 Nutzungsbedingungen

**Frage:** Welche Originaldateien darf das Repo weitergeben, und was gilt, wenn die Bedingungen einer Quelle die
Weitergabe nicht erlauben oder unklar sind?

**Entscheid:** Ins Repo kommt eine Originaldatei nur, wenn ihre Quelle die Weitergabe ausdrücklich erlaubt, beim BFS
nach der Angabe je Datei, und sonst bleibt sie lokal mit Prüfsumme und Ladeanleitung.

1. BFS: Massgebend ist die Nutzungsbedingung, die das BFS je Datei angibt. «Freie Nutzung. Quellenangabe ist Pflicht»
   erlaubt die Weitergabe; eine Bedingung wie «OPEN-BY-ASK», ein leeres Feld oder ein engeres Impressum nicht.
2. BSV und EFV: Die Bedingungen des Bundes verlangen für jede Reproduktion eine schriftliche Zustimmung. compenswiss
   nennt keine Regel zur Weiterverwendung. Ihre Dateien bleiben lokal.
3. Fedlex: Erlasse sind urheberrechtlich nicht geschützt; die Kopien tragen den Hinweis, dass sie keine amtliche
   Veröffentlichung sind.
4. Die Quellenangabe steht so, wie die Quelle sie verlangt (`data/raw/README.md`, Feld `license`).
5. Vor jeder Veröffentlichung liest ein Mensch die Bedingungen jeder Quelle neu.

**Begründung:** Das Repo ist öffentlich. Eine Datei, die einmal in seiner Geschichte steht, lässt sich nicht mehr sicher
entfernen. Darum gilt: im Zweifel nicht ins Repo. Die Nachprüfbarkeit leidet darunter nicht, weil Adresse, Prüfsumme
und Ladeanleitung im Verzeichnis stehen ([Entscheid Q-1.5 (Originaldateien und Prüfsummen)](Q-1-quellen.md#q-1-5)).

Beim BFS zählt die Angabe je Datei, nicht eine allgemeine Regel. Zwar dürfen statistische Daten des Bundes seit dem
15.7.2026 mit Quellenangabe frei genutzt und weiterverbreitet werden. Das BFS führt aber im Katalog zu jeder Datei eine
eigene Nutzungsbedingung, und diese weicht teils ab: Die Grenzgängerstatistik trägt «OPEN-BY-ASK» (kommerzielle Nutzung
nur mit Bewilligung), Tabellen des BSV im Katalog des BFS tragen gar keine Angabe, und eine Publikation des BFS erlaubt
die Wiedergabe nur für nicht kommerzielle Zwecke. Die Angabe je Datei ist die genaueste und die einzige, die zur
Fassung passt, die das Modell verwendet.

**Quellen:**

- `bfs_szenarien_2025_altersklassen` (BFS), Fundstelle: Feld `license` (Nutzungsbedingung «OPEN-BY» des Datensatzes;
  Medienmitteilung des Bundesrates vom 5.6.2026 zur freien Nutzung ab dem 15.7.2026).
- `bfs_grenzgaengerstatistik` (BFS), Fundstelle: Feld `license` («OPEN-BY-ASK», Asset 37006682).
- `bfs_ahv_t08_1_rentenhoehe_maenner` (BFS, Daten des BSV), Fundstelle: Feld `license` (keine Nutzungsbedingung beim
  Asset).
- `bfs_szenarien_2025_publikation` (BFS), Fundstelle: Feld `license` (Impressum: nur nicht kommerzielle Zwecke).
- `bsv_fp_2026_geltende_ordnung` (BSV), Fundstelle: Feld `license` (schriftliche Zustimmung nach
  https://www.admin.ch/de/rechtliches).
- `ahvg_2026` (Fedlex), Fundstelle: Feld `license` (Art. 5 Abs. 1 Bst. a URG; Hinweis nach Art. 49 Abs. 1 der
  Publikationsverordnung).

**Verworfene Alternativen:**

- Im Zweifel ins Repo: Eine Datei lässt sich nach der Veröffentlichung nicht mehr sicher aus der Geschichte entfernen.
- Die allgemeine Regel für statistische Daten des Bundes auf alle Dateien des BFS anwenden: Einzelne Dateien tragen eine
  engere oder keine Bedingung.

**Wirkung:** keine auf die Kernzahlen. Wer das Modell rechnen will, holt die lokalen Dateien mit
`uv run ahv update-data --apply`; die Werte, mit denen das Modell verglichen wird, stehen mit Fundstelle in
`validation/reference/`.

**Im Modell:** Felder `license`, `redistributable` und `retrieval` jeder Quelle in `data/sources.yaml`; `Source` in
`src/ahv_model/sources.py`; `data/raw/README.md` (Quellenangaben); Kapitel «Datenquellen», Abschnitt
«Nutzungsbedingungen», des Methodenberichts.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `uv run ahv check` verlangt `license` bei jedem Datensatz, jeder Publikation und jedem Gesetz und
`retrieval` bei `redistributable: false` (`tests/test_sources.py`, `test_file_without_redistribution_lies_only_locally`,
`test_blank_fields_odd_addresses_and_missing_retrieval_are_rejected`) und meldet jede Datei aus `data/raw-local/`, die
Git führt (`check_files` in `src/ahv_model/sources.py`). Die Bedingungen selbst liest ein Mensch vor der
Veröffentlichung.

**Festgelegt von:** der KI (Claude).

<a id="q-1-7"></a>

## Q-1.7 Fundstelle je Wert

**Frage:** Wie findet man einen Wert in seiner Quelle wieder?

**Entscheid:** Jeder Quellenverweis nennt mit `at`, wo der Wert in der Quelle steht, und mit `for`, für welche Werte
(Basis, Tief, Hoch) die Fundstelle gilt.

1. `at` enthält eine Zahl oder ein Wort wie Tabelle, Blatt, Seite, Zeile, Zelle, Art. oder Abschnitt; leere oder
   unsichtbare Angaben werden abgewiesen.
2. Ohne `for` gilt ein Verweis nur für den Basiswert; jeder Wert eines Parameters braucht einen Verweis.
3. Referenzwerte und Tabellen nennen Quelle und Fundstelle in jeder Zeile.
4. Die Maschine prüft die Form; ob die Zahl dort steht, schlägt jede Prüfung eines Pull Requests in Stichproben nach.

**Begründung:** Eine Quelle allein genügt nicht: Eine Excel-Datei des BSV oder ein Datenwürfel des BFS enthält Tausende
Zahlen auf vielen Blättern. Wer einen Wert prüfen will, braucht die genaue Stelle, etwa «Blatt «Referenzszenario»,
Zelle B12». Weil Tief und Hoch oft an anderer Stelle stehen als die Basis, sagt `for`, für welche Werte eine Fundstelle
gilt; so kann kein Szenariowert unbelegt bleiben. Die Maschine kann nicht lesen, ob die Zahl wirklich dort steht, aber
sie kann verhindern, dass eine Fundstelle fehlt oder so ungenau ist, dass niemand sie findet. Den Rest prüft ein Mensch
oder ein prüfendes Modell in Stichproben.

**Quellen:** keine amtliche Quelle; Grundlage ist das Schema der Parameter (`src/ahv_model/parameters.py`, Klasse
`SourceRef`). Beispiel einer Fundstelle: `bsv_fp_2026_finanzierung_13`, Zeile in
`validation/reference/bsv_finanzperspektiven_2026.csv` mit `at` «Blatt «Finanzierung 13 rente», Zelle B12».

**Verworfene Alternativen:**

- Fundstelle nur im Eintrag der Quelle (Feld `table`): Bei einer Datei mit vielen Blättern fände niemand den einzelnen
  Wert.
- Ein Verweis für den ganzen Parameter: Tief und Hoch könnten unbelegt bleiben.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `SourceRef` (Felder `id`, `at`, `for`), `clean_location`, `LOCATION_WORDS` in
`src/ahv_model/parameters.py`; Spalten `source_id` und `at` in `validation/reference/` und `data/processed/`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_parameters.py` (`test_source_reference_needs_a_location`, `test_location_must_be_usable`,
`test_every_value_needs_its_own_location`); Zeilen ohne Fundstelle weisen `tests/test_reference.py`
(`test_invalid_field_is_reported_with_file_line_and_column`) und `tests/test_tables.py`
(`test_file_with_a_row_without_location_is_rejected`) ab.

**Festgelegt von:** der KI (Claude).

<a id="q-1-8"></a>

## Q-1.8 Vergleichszahlen aus dem Ausland und der Forschung

**Frage:** Wie sind Zahlen anderer Länder, Organisationen und der Forschung belegt, die eine Annahme oder eine
Bandbreite begründen?

**Entscheid:** Sie haben eine Quellen-ID mit Fundstelle in `data/sources.yaml` wie jede andere Zahl, tragen aber nie
einen amtlichen Wert des Modells.

1. Ihre Herausgeber stehen nicht in `official_publishers`; ein Parameter, der sich auf sie stützt, ist eine Annahme mit
   Entscheid.
2. Das gilt auch für ein Gutachten im Auftrag eines Amtes, das nicht das Amt selbst auf seiner Domain veröffentlicht:
   Herausgeber ist, wer das Gutachten verfasst hat. Veröffentlicht das Amt einen Bericht selbst, wie das EDI die
   Administrativuntersuchung zu den Finanzperspektiven 2024, ist das Amt Herausgeber
   ([Entscheid Q-1.2 (Amtliche Herausgeber und ihre Adressen)](Q-1-quellen.md#q-1-2)).

**Begründung:** Für die Zeit nach den amtlichen Horizonten und für Bandbreiten gibt es keine Schweizer Zahl. Dort helfen
Vergleiche: Wie stark steigt die Lebenserwartung der Schweiz bei der UNO oder bei Eurostat, welche Bandbreiten nutzen die
Statistikämter und Rentenbehörden anderer Länder, was zeigt die Forschung zur Sterblichkeit der Ältesten? Solche Zahlen
begründen zum Beispiel den Bereich des Reglers der Lebenserwartung nach 2055
([Entscheid A-3.5 (Bereich der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-5)).

Damit sie genauso nachprüfbar sind wie die amtlichen Daten, stehen sie mit ID und Fundstelle im Verzeichnis, nicht nur
als Link im Text; `uv run ahv check` sieht dann jeden Verweis. Weil ihre Herausgeber nicht auf der Liste der amtlichen
Herausgeber stehen, kann ein Wert, der sich auf sie stützt, nie als amtlich erscheinen
([Entscheid Q-1.2 (Amtliche Herausgeber und ihre Adressen)](Q-1-quellen.md#q-1-2)).

**Quellen:**

- `un_wpp_2024_lebenserwartung_intervalle` (UNO, World Population Prospects 2024, probabilistische Projektion der
  Lebenserwartung), Fundstelle: Feld `table` (Dateien der Intervalle).
- `eurostat_europop_2025_lebenserwartung_varianten` (Eurostat, EUROPOP2025), Fundstelle: Feld `table` (Datensatz
  proj_25nalexp, Schweiz).
- `ons_npp_2024_variants` (ONS, Varianten der Bevölkerungsprojektion 2024), Fundstelle: Feld `table` (Tabelle 1).
- `bss_expertise_atlas_2026` (Gutachten im Auftrag des BSV), Fundstelle: Feld `table` (S. iv, S. 1–8).

**Verworfene Alternativen:**

- Vergleichszahlen nur als Link im Text: Die Maschine sähe den Verweis nicht, und ein toter Link fiele niemandem auf.
- Vergleichszahlen als amtliche Werte führen: Sie beschreiben die Schweiz nicht amtlich.

**Wirkung:** Vergleichszahlen wirken nur über Bandbreiten und Vergleichsläufe. Ein Beispiel: Steigt die
Lebenserwartung nach 2075 um 0,1 Jahre pro Jahr wie bei UNO und Eurostat, liegt der Fonds 2130 bei −1’401’247 statt
−483’611 Mio. Franken ([Kernzahlen der Läufe](kernzahlen.md#lebenserwartung_uno_eurostat), Datei
`parameters/scenarios/lebenserwartung_uno_eurostat.yaml`).

**Im Modell:** Einträge der Art `publication` in `data/sources.yaml`; `SourceRegistry.is_official` und
`carries_official_value` (`src/ahv_model/sources.py`, `src/ahv_model/parameters.py`).

**Regler:** nein, keine Grösse des Modells. Die Bereiche, die solche Zahlen begründen, sind Reglerbereiche der
jeweiligen Parameter.

**Geprüft:** `tests/test_parameters.py` (`test_official_parameter_needs_an_official_source`,
`test_official_values_need_official_locations`); `uv run ahv check` prüft ID und Fundstelle jedes Verweises.

**Festgelegt von:** der KI (Claude).

<a id="q-1-9"></a>

## Q-1.9 Jährliche Aktualisierung der Daten

**Frage:** Wie kommen neue amtliche Daten und ein neues Basisjahr ins Modell?

**Entscheid:** Einmal im Jahr wird das Modell auf das neue Basisjahr und die neuen amtlichen Daten nachgeführt, als
Pull Request mit neuer Version und Eintrag in `CHANGELOG.md`.

1. `uv run ahv update-data` holt alle Quellen neu und meldet, was sich geändert hat; mit `--apply` legt es die Dateien
   ab und führt Prüfsumme und Abrufdatum nach.
2. Die Skripte in `scripts/` schreiben Referenzwerte und Tabellen neu; mit `--check` zeigen sie, ob etwas veraltet ist.
3. Basisjahr und letztes Jahr stehen im Kopf von `parameters/base.yaml` (`years`); die Startwerte (`*_start`) und die
   amtlichen Pfade bekommen die neuen Werte mit Fundstelle.
4. Regeln, die am Basisjahr hängen, prüfen sich selbst oder brechen mit einer Meldung ab; das Modell rechnet nie still
   falsch.
5. Ein Datenjahrgang ist eine Nebenversion; ändert sich ein Entscheid, steht darin «gilt ab Version …».

**Begründung:** Die Daten der AHV erneuern sich jedes Jahr: Das BSV veröffentlicht neue Finanzperspektiven und eine
neue AHV-Statistik, das BFS neue Bestände und Bewegungen der Bevölkerung, der Bundesrat passt die Renten an. Ein Modell
mit veraltetem Basisjahr verliert den Bezug zu den amtlichen Projektionen, an denen es sich misst. Die Aktualisierung
soll darum regelmässig, vollständig und prüfbar sein: Ein Befehl holt alles, der Pull Request zeigt jede geänderte
Datei und Prüfsumme, und die CI zeigt, wie sich die Ergebnisse verschieben
([Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](G-4-pruefung-und-freigabe.md#g-4-5)).

Manche Regeln hängen am Basisjahr. Ein Beispiel ist der Altersfaktor, um den sich die Durchschnittsrente eines
Jahrgangs von einem Jahr aufs nächste ändert
([Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)): Er stammt aus Paaren
aufeinanderfolgender Dezember, zwischen denen die Renten nicht angepasst wurden; mit einem anderen Basisjahr ändern
sich die passenden Paare. Das Modell sucht sie an der Reihe der Minimalrente und bricht mit einer Meldung ab, wenn nicht
genug Paare passen. So kann eine Aktualisierung nicht unbemerkt eine falsche Regel weiterführen.

**Quellen:** keine amtliche Quelle für die Regel selbst; die aktualisierten Werte tragen ihre Quellen. Grundlage ist
der Grundsatz des Projekts, dass eine Version aus Code, Datenstand und Annahmen besteht und ein Befehl die neuen
Jahresdaten holt, sowie die Versionierung nach SemVer
([Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).

**Verworfene Alternativen:**

- Aktualisieren nur bei Bedarf: Niemand wüsste, auf welchem Datenstand die Zahlen sind.
- Automatisch aktualisieren ohne Pull Request: Eine geänderte Datei eines Amtes könnte die Ergebnisse ohne Prüfung
  verschieben.
- Regeln am Basisjahr fest einstellen: Sie würden beim nächsten Basisjahr still falsch.

**Wirkung:** in Worten: Startwerte und amtliche Pfade verschieben sich, die Projektion beginnt ein Jahr später; jede
Verschiebung steht im Pull Request und in `CHANGELOG.md`.

**Im Modell:** `years` in `parameters/base.yaml`; Startwerte `*_start`; `src/ahv_model/data_update.py`
(`check_all`, `apply_updates`); `ageing_pairs` in `src/ahv_model/benefits/pension_level.py` und Parameter
`ageing_factor_pairs`; Skripte `scripts/reference_*.py` und `scripts/processed_*.py`.

**Regler:** nein, das Basisjahr ist kein Regler.

**Geprüft:** `tests/test_data_update.py` (Befehl `update-data`: `test_report_classifies_every_source`,
`test_dry_run_writes_nothing_and_apply_updates_files_and_register`); `tests/test_ageing_pairs.py` (Paare der
Altersfaktoren für andere Basisjahre: `test_the_base_case_would_choose_the_right_pairs_for_the_base_year_2026`,
`test_every_odd_base_year_takes_the_four_years_before_it`; Abbruch bei zu wenigen Paaren:
`test_too_few_pairs_stop_the_model_with_a_message`).

**Festgelegt von:** der KI (Claude).


<a id="q-1-10"></a>

## Q-1.10 Kalender der Quellen

**Frage:** Wann erscheinen neue Fassungen der Quellen, und woher weiss man es?

**Entscheid:** Jede Quelle trägt einen Rhythmus und einen nächsten erwarteten Termin, aber nur, wenn das Amt ihn
angekündigt hat; ohne Beleg gilt «jährlich, Termin offen».

1. Das Feld `calendar` einer Quelle in `data/sources.yaml` hat `rhythm` (jährlich, alle zwei Jahre oder alle fünf Jahre),
   `next` (`JJJJ-MM` oder `JJJJ-MM-TT`, darf fehlen) sowie `evidence` und `evidence_url`.
2. Jeder andere Rhythmus als «jährlich» und jeder Termin braucht den Beleg: einen Satz aus der Ankündigung des Amts und
   die Adresse, unter der er steht. Ein Beleg ohne Angabe ist ebenso ein Fehler.
3. Fehlt das Feld, gilt «jährlich, Termin offen». Das ist eine Lücke im Wissen und keine Aussage des Amts.
4. Ein Termin liegt nicht vor dem Abrufdatum der Quelle. Entscheide und Beispiele haben keinen Kalender.
5. `uv run ahv calendar` zeigt den Kalender, `uv run ahv calendar --due` die Quellen, deren Termin im laufenden Monat oder
   früher liegt. Ein Rhythmus oder Termin wird nur nachgeführt, wenn das Amt ihn neu belegt.

**Begründung:** Die jährliche Aktualisierung ([Entscheid Q-1.9 (Jährliche Aktualisierung der
Daten)](Q-1-quellen.md#q-1-9)) braucht einen Zeitplan, sonst weiss niemand, wann sich ein Blick lohnt. Die Ämter
veröffentlichen nach eigenem Takt: das BSV die Finanzperspektiven jeden Sommer, das BFS die Bevölkerungsszenarien etwa alle
fünf Jahre, der Bundesrat die Rentenanpassung in der Regel alle zwei Jahre. Ein erfundener Termin wäre schlimmer als
keiner: Er liesse die Zeit ablaufen, ohne dass jemand nachsieht, und gäbe der Planung eine Sicherheit, die es nicht gibt.
Darum steht jede Angabe mit dem Satz des Amts, den man selbst nachlesen kann, und was nicht belegt ist, heisst offen.

Drei Quellengruppen tragen heute einen belegten Kalender: die Finanzperspektiven des BSV (jährlich, nächste Ausgabe Juli
2027), die Bevölkerungsszenarien des BFS (alle fünf Jahre, ohne genannten Termin) und die Rentenanpassung (alle zwei Jahre,
nächste Anpassung in der Regel auf den 1.1.2029, das Datum des Beschlusses ist nicht angekündigt). Alle anderen Quellen
stehen auf «jährlich, Termin offen», bis ein Amt einen Termin nennt.

**Quellen:**

- BSV, Seite «Finanzielle Lage und Perspektiven der Alters- und Hinterlassenenversicherung AHV», Agenda: «Juli 2027:
  Publikation «Finanzperspektiven der AHV 2027»» (`https://www.bsv.admin.ch/de/finanzen-ahv`).
- BFS, Seite «Bevölkerungsszenarien»: «Das BFS berechnet alle 5 Jahre Bevölkerungsszenarien»
  (`https://www.bfs.admin.ch/bfs/de/home/statistiken/bevoelkerung/erhebungen/szenarien.html`).
- `ahvg_2026` (Fedlex, AHVG), Art. 33ter Abs. 1: Der Bundesrat passt die ordentlichen Renten in der Regel alle zwei Jahre
  auf Beginn des Kalenderjahres an; `rentenanpassung_2027` (Verordnung vom 2.10.2026, ab 1.1.2027).

**Verworfene Alternativen:**

- Ein Termin ohne Beleg, geschätzt aus dem bisherigen Takt: ein Gerücht im Verzeichnis, das wie eine Auskunft aussieht.
- Der Kalender als eigene Datei neben dem Verzeichnis: Er liefe von den Quellen weg und wäre nicht mehr bei jeder Quelle
  sichtbar.
- Das Feld für jede Quelle von Hand ausfüllen: rund 200 gleiche Zeilen «jährlich, Termin offen» verdeckten die wenigen belegten
  Angaben.

**Wirkung:** keine auf die Kernzahlen; der Kalender ändert keinen Wert und keine Rechnung.

**Im Modell:** `calendar` in `data/sources.yaml` (Klassen `Calendar` und `Rhythm` in `src/ahv_model/sources.py`);
`src/ahv_model/source_calendar.py` (`calendar_lines`, `due_sources`, `calendar_counts`); Befehl `ahv calendar`; `ahv check` meldet,
wie viele Quellen einen belegten Kalender haben.

**Regler:** nein, ein Zeitplan und keine Grösse des Modells.

**Geprüft:** `tests/test_source_calendar.py` (Beleg für jede Angabe, Form des Termins, Termin nicht vor dem Abruf, fällige
Quellen, belegte Termine im Verzeichnis); `uv run ahv check` prüft das Schema bei jedem Lauf.

**Festgelegt von:** der KI (Claude).

<a id="q-1-11"></a>

## Q-1.11 Quellen-Wächter

**Frage:** Wie merkt das Projekt, dass ein Amt eine Datei neu veröffentlicht hat, ohne dass jemand daran denkt?

**Entscheid:** Ein geplanter Lauf prüft einmal im Monat die Quellen und meldet Änderungen in einem Issue; er ändert nie eine
Datei und nie ein Ergebnis.

1. Der Workflow «Quellen-Wächter» läuft am 3. jedes Monats und lässt sich von Hand starten. Er führt
   `uv run ahv update-data` ohne `--apply` aus.
2. Hat sich bei mindestens einer Quelle die Prüfsumme gegenüber dem Verzeichnis geändert (Status «geändert»), öffnet er das
   Issue «Neue Daten: …» oder ergänzt das offene. Es nennt die Quellen und die laut Kalender fälligen. Nennt das offene Issue
   dieselben Quellen schon, schreibt er nichts mehr.
3. Quellen ohne Erlaubnis zur Weitergabe liegen nicht im Repo; ihr Status «neu» heisst nur, dass die Datei hier fehlt, und
   löst nichts aus.
4. Das Token des Workflows darf das Repo lesen und Issues schreiben, sonst nichts. Der Lauf bricht ab, wenn danach eine
   Datei verändert wäre. Er speichert nichts, öffnet keinen Pull Request und rechnet nichts neu.
5. Eine geänderte Quelle wird von Hand nachgeführt, als Pull Request nach der
   [Anleitung «Daten aktualisieren»](../aktualisieren.md).

**Begründung:** Eine jährliche Aktualisierung ([Entscheid Q-1.9 (Jährliche Aktualisierung der
Daten)](Q-1-quellen.md#q-1-9)) scheitert meist daran, dass niemand merkt, dass es Zeit ist. Ein monatlicher Lauf ist dicht
genug für Ämter, die einmal im Jahr veröffentlichen, und belastet ihre Server kaum. Der Entscheid Q-1.9 verwirft das
automatische Aktualisieren ohne Pull Request, weil eine geänderte Datei die Ergebnisse ohne Prüfung verschieben könnte. Der
Wächter bleibt darum beim Beobachten: Er sagt, dass etwas abweicht, und überlässt alles Weitere der Prüfung und der Freigabe
durch Menschen ([Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1)). Dass das Token nicht
schreiben darf, ist die Absicherung: Auch ein Fehler im Workflow könnte keine Datei des Repos ändern.

Eine geänderte Prüfsumme ist kein Beweis für neue Zahlen: Ein Amt kann eine Datei neu erzeugen oder ein Dokument in
anderer Fassung ablegen. Das Issue sagt darum nur «weicht ab»; ob es neue Daten sind, zeigt der Vergleich von Hand.

**Quellen:** keine amtliche Quelle; Grundlage ist der Befehl `ahv update-data`
([Entscheid Q-1.9 (Jährliche Aktualisierung der Daten)](Q-1-quellen.md#q-1-9)).

**Verworfene Alternativen:**

- Der Wächter holt die Daten selbst und öffnet einen Pull Request: Er brauchte Schreibrechte, und der Pull Request
  verleitete zum Zusammenführen ohne Prüfung.
- Wöchentlich oder täglich prüfen: mehr Last bei den Ämtern, ohne dass früher aktualisiert würde.
- Nur ein Kalender ohne Lauf: Eine Neuveröffentlichung ausserhalb des Termins bliebe unbemerkt.
- Ein Issue je Quelle: Eine Jahresaktualisierung brächte Dutzende Issues; eines je Lauf genügt.

**Wirkung:** keine auf die Kernzahlen; der Wächter ändert keine Datei und kein Ergebnis.

**Im Modell:** `.github/workflows/quellen-waechter.yml`; `ahv update-data` und `ahv calendar --due`.

**Regler:** nein, ein Verfahren und keine Grösse des Modells.

**Geprüft:** `tests/test_ci.py` (`test_the_source_watcher_runs_monthly_and_by_hand_and_changes_nothing`: Zeitplan, kein
`--apply`, kein Commit, kein Push; `test_the_token_of_the_ci_only_reads`: nur der Wächter darf Issues schreiben, keiner
Inhalte).

**Festgelegt von:** der KI (Claude).

<a id="q-1-12"></a>

## Q-1.12 Anleitung für den Jahreslauf

**Frage:** Wo steht, wie das Modell auf einen neuen Datenjahrgang nachgeführt wird, und was ist bei einem neuen Jahrgang der
BFS-Szenarien neu zu prüfen?

**Entscheid:** Die Anleitung `docs/aktualisieren.md` beschreibt den Jahreslauf Schritt für Schritt und nennt, welche
Entscheide bei neuen Finanzperspektiven und bei neuen Bevölkerungsszenarien neu zu prüfen sind.

1. Der Jahreslauf geht von den Daten über Referenzwerte, Basisjahr und Entscheide zur neuen Nebenversion, mit
   Pull Request, Prüfung durch ein anderes Modell und Freigabe durch einen Menschen.
2. Ein neuer Jahrgang der BFS-Szenarien ist ebenfalls eine Nebenversion. Die Anleitung listet die Entscheide, die dann neu zu
   lesen sind, weil sie am Jahrgang hängen (Horizonte, Startbestand, Stützjahre, Fortsetzung nach dem Horizont,
   Abgleich, Erwerbsquoten, Grenzgänger, Prüfung an der Vergangenheit).
3. Die Anleitung ist zugleich der Bauauftrag für eine KI-Sitzung. Ihre Regeln gehen nicht über die Entscheide hinaus: kein
   Wert ohne Quelle, nichts nach dem Ergebnis eines Vergleichs angepasst, kein Schreiben auf `main`.
4. Die Datenstände und Versionen im CHANGELOG sind getrennt nach Daten, Mechanik und Resultaten
   ([Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).

**Begründung:** Die Regeln der Aktualisierung stehen in [Entscheid Q-1.9 (Jährliche Aktualisierung der
Daten)](Q-1-quellen.md#q-1-9), aber wer sie ausführen soll, braucht die Reihenfolge, die Befehle und die Prüfpunkte an
einem Ort. Ohne sie beginnt jede Aktualisierung bei null, und Entscheide, die am Jahrgang hängen, werden übersehen: Ein
neuer Jahrgang der Bevölkerungsszenarien verschiebt den amtlichen Horizont, den Startbestand und damit den Beginn aller
eigenen Annahmen. Die Liste der Entscheide macht das sichtbar, bevor jemand zu rechnen beginnt.

**Quellen:** keine amtliche Quelle; Grundlage sind die Entscheide Q-1.9, G-1.8 und G-4.1.

**Verworfene Alternativen:**

- Die Schritte nur im Entscheid Q-1.9 belassen: Er sagt, was gilt, nicht, wie man es tut.
- Die Liste der neu zu prüfenden Entscheide dem Zeitpunkt überlassen: Wer sie dann sucht, übersieht einen.
- Ein Skript, das den Jahreslauf selbst ausführt: Mehrere Schritte brauchen ein Urteil (Fundstelle, Rechtsstand, Verschiebung).

**Wirkung:** keine auf die Kernzahlen; es ist eine Anleitung.

**Im Modell:** `docs/aktualisieren.md`; Befehle `ahv update-data`, `ahv calendar`, `ahv check`; Skripte in `scripts/`.

**Regler:** nein, ein Verfahren.

**Geprüft:** `uv run python scripts/pruefe_links.py` prüft jeden Verweis der Anleitung auf Datei und Anker;
`tests/test_decision_catalog.py` prüft die Form des Entscheids.

**Festgelegt von:** der KI (Claude).
