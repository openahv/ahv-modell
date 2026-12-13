# Geprüft und bewusst so belassen

Prüfungen des Modells melden auch Punkte, die nach Abwägung so bleiben, wie sie sind. Dieses Register sammelt sie:
Befunde früherer Prüfungen, die bewusst nicht geändert wurden, je mit dem Grund und mit den Entscheiden, die sie regeln.
Künftige Prüferinnen und Prüfer finden hier, was schon geprüft und begründet ist, und müssen es nicht neu melden; wer
einen Punkt anders beurteilt, setzt bei der Begründung an. Die Entscheide stehen im [Entscheidkatalog](README.md).
Begriffe: [Begriffe und Abkürzungen](README.md#begriffe).

**Lesehilfe.** Jede Begründung beginnt mit der Art des Belassens:

- **Grenze:** eine bekannte Vereinfachung, offen ausgewiesen.
- **Annahme:** bewusst gewählt, mit Alternative.
- **verworfen:** Der Befund trifft nicht zu, oder die Änderung wäre falsch.
- **verschoben:** berechtigt, aber nicht jetzt.

Die Nummern der Punkte (G1, Q1 …) bleiben fest; eine fehlende Nummer ist erledigt. Die dritte Spalte nennt die
Entscheide, die den Punkt regeln, und die betroffenen Parameter.

## G Grundlagen und Arbeitsweise

| Punkt | Warum so belassen | Entscheid |
|---|---|---|
| G1 · Das Modell ist nur von KI-Modellen geprüft; kein Mensch hat den Code gelesen und freigegeben. | **Grenze.** Jeder Bauschritt wurde von einem anderen Claude-Modell geprüft als dem, das ihn gebaut hat, jeder Befund von einem Gegenprüfer nachgerechnet, das Stichjahr 2030 ohne Code in allen Spalten nachgerechnet. Eine Prüfung durch Fachleute steht aus; das steht auf der Seite «Qualitätssicherung», im README und auf der Webseite, und eine Vorlage für Fachleute zum Nachrechnen folgt als offener Punkt. | [G-4.8](G-4-pruefung-und-freigabe.md#g-4-8), [G-1.6](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), [G-4.2](G-4-pruefung-und-freigabe.md#g-4-2), [G-3.5](G-3-technik-und-aufbau.md#g-3-5) |
| G2 · Bauen und Prüfen mit Modellen desselben Herstellers ist keine unabhängige Prüfung. | **Grenze.** Gebaut und geprüft wurde nie mit demselben Modell; geprüft wurde mit mehreren Prüfern und einem Skeptiker, der jede Zahl selbst nachrechnet. Unabhängig im strengen Sinn ist erst die Prüfung durch Fachleute (siehe G1). | [G-4.2](G-4-pruefung-und-freigabe.md#g-4-2), [G-4.8](G-4-pruefung-und-freigabe.md#g-4-8) |
| G3 · Der Schutz des Hauptzweigs (Hook) lässt sich umgehen (Shell-Umwege, Browser, Git-Aliase, Skripte, Löschen über `cd` in den Hook-Ordner). | **Grenze.** Der Hook ist eine Leitplanke gegen Versehen einer KI-Sitzung, kein Sicherheitsschutz; die bekannten Lücken stehen im Entscheid zu den Grenzen des Schutzes. Ab der Veröffentlichung schützt der Branch-Schutz von GitHub; danach wird der Hook vereinfacht. Den Hook ändert nur ein Mensch. | [G-5.3](G-5-schutz-des-hauptzweigs.md#g-5-3), [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1), [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2) |
| G4 · Der Hook blockiert manchmal harmlose Befehle (z. B. `sed`-Muster, `--jq`, Lesen des Hooks mit `awk`). | **Annahme.** Im Zweifel blockieren ist sicherer als durchlassen; alle abgelehnten Befehle liessen sich einfacher schreiben. Änderungen am Hook macht nur ein Mensch. | [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1), [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2) |
| G5 · GitHub-Actions sind per Tag statt per Commit-Prüfsumme gebunden; Quarto wird ohne Prüfsumme geladen. | **verschoben.** Betrifft nur die Werkzeugkette, nicht die Zahlen; vor der Veröffentlichung entscheidet ein Mensch. | [G-3.3](G-3-technik-und-aufbau.md#g-3-3) |
| G6 · Kein CI-Schritt markiert Änderungen an `.claude/` oder `.github/workflows/`. | **verschoben.** Solche Änderungen werden im Pull-Request-Text genannt und von einem Menschen angesehen; ein eigener CI-Schritt ist bewusst offen. | [G-5.3](G-5-schutz-des-hauptzweigs.md#g-5-3), [G-4.1](G-4-pruefung-und-freigabe.md#g-4-1) |
| G7 · Alle Commits tragen die noreply-Adresse des Projektkontos, die dessen Namen enthält. | **Annahme.** Autor ist das Projektkonto, keine private Adresse und kein Personenname; das ist für die Veröffentlichung so gewollt. | [G-1.5](G-1-offenheit-name-und-veroeffentlichung.md#g-1-5), [G-1.4](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4) |
| G8 · Git-Hook `pre-push` auch lokal; Rechte des CI-Tokens; Regel für `main` auf GitHub. | **verschoben.** Einstellungen auf GitHub setzt nur ein Mensch, bei der Veröffentlichung (Branch-Schutz, Token nur lesen). | [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1), [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2), [G-1.6](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6) |
| G12 · Einige Zahlen im Bericht stammen aus Nebenrechnungen ohne Skript im Repo. | **verschoben.** Sie sind als «Nebenrechnung ohne Skript» gekennzeichnet und ändern kein Ergebnis (Vorbezug der Übergangsgeneration, Rentenhöhe im Vorbezug bei Referenzalter 67, verlorene Vorbezüge des Jahrgangs 1962, Spanne 33 bis 36 Jahre für L, Läufe des Stresstests, Rückrechnung der verworfenen Neurenten-Regel). Die Zahlen «ohne Altersfaktor» stehen von Hand im Bericht; ein Test vergleicht sie mit einem Lauf. Beim Zins auf der Schuld der IV steht keine Zahl, sondern «Wirkung nicht beziffert». Offen ist ein Satz zum Übergang der Frauen im Kapitel B (0,5 Jahre gegen 4 Prozentpunkte), der eine Nebenrechnung ohne Skript trägt. Ziel bleibt jede Zahl aus einem nachvollziehbaren Lauf. | [G-4.6](G-4-pruefung-und-freigabe.md#g-4-6) |
| G14 · Kleinere Code-Vereinfachungen sind offen: zwei Formatierungshelfer (`formatting.py`, `yaml_block`), deutsche Texte in Rechenmodulen und in `compare.py` und `data_update.py`, Namen nur für Tests (`SHARE_PARTS`, `RAW_DATA_DIR`), Komplexität der Prüfung an der Vergangenheit. | **verschoben.** Kein Ergebnis betroffen; gehört in den Feinschliff mit Code-Review je Block. Dazu gehört die Prüfung an der Vergangenheit (Schalter `first_run`, Haken `change`, lange Funktionen, wenige Tests). Modul C ist in Teilmodule nach Überthemen aufgeteilt (`src/ahv_model/benefits/`, z. B. `yearly_table.py`, `abroad.py`). Die Alternativen der Ausgaben stehen als Szenariodateien `parameters/scenarios/ausgaben_*.yaml` (nur «Ohne Kalibrierungsfaktor» setzt den Faktor im Code auf 1), und Kapitel D begründet, warum es das Umlageergebnis anders zerlegt als Kapitel F. Der Umbau ändert keine Zahl und ist ein eigener Auftrag. | [Q-2.1](Q-2-parameter.md#q-2-1), [G-3.2](G-3-technik-und-aufbau.md#g-3-2), [G-2.2](G-2-sprachen-und-texte.md#g-2-2) |
| G15 · Im Methodenbericht haben einzelne Zeichen mehrere Bedeutungen (η, E, L, s, σ, G, N, W, R), und die Symboltabelle des Glossars passt für Kapitel C nicht mehr. | **verschoben.** Das Glossar wird neu aufgebaut. Die neuen Zeichen (Bezug des Rentenindexes, Verschiebung der Lebenserwartung nach 2055, Zuschlag auf die Rendite bei negativem Fonds) stehen schon darin. Offen sind die Symboltabelle für Kapitel C, die Zeichen mit mehreren Bedeutungen (in F und D haben N, W, R und G eine andere Bedeutung als im Glossar) und die Spalten von Modul C (Einheit Minimalrenten, «davon» bei den Kinderrenten). | [G-2.3](G-2-sprachen-und-texte.md#g-2-3) |

## Q Quellen und Daten

| Punkt | Warum so belassen | Entscheid |
|---|---|---|
| Q1 · `ahv check` prüft die Fundstelle (`at`) nur formal; «Abschnitt 2» geht durch. | **Grenze.** Ob die Zahl an der Fundstelle steht, lässt sich maschinell kaum prüfen; jede Prüfung schlägt Stichproben von Hand nach (bisher rund 1’700 Zahlen der Quellen und rund 6’000 Zahlen der Demografie ohne Abweichung). | [Q-1.7](Q-1-quellen.md#q-1-7) |
| Q2 · Einige Originaldateien (BSV, compenswiss, EFV, Grenzgängerstatistik) liegen nicht im Repo. | **Annahme.** Ihre Nutzungsbedingungen erlauben die Weitergabe nicht ausdrücklich (`redistributable: false`). Das Verzeichnis nennt Adresse, Abrufdatum und Prüfsumme; `ahv update-data --apply` holt sie, und die Tests dazu laufen dann auch lokal. | [Q-1.6](Q-1-quellen.md#q-1-6), [Q-1.5](Q-1-quellen.md#q-1-5); `data/sources.yaml` |
| Q3 · Drei Würfel des BFS sind je 18 bis 36 MB gross. | **Annahme.** Es sind die Originaldaten von Modul A (Nutzung OPEN-BY, mit Prüfsumme); so lässt sich jede Zahl ohne Abruf nachprüfen. | [Q-1.5](Q-1-quellen.md#q-1-5), [Q-1.6](Q-1-quellen.md#q-1-6) |
| Q6 · Die Nutzungsbedingungen des BFS widersprechen sich (Portalseite gegen Angabe je Datei). | **Annahme.** Massgebend ist die Angabe je Datei («Freie Nutzung, Quellenangabe ist Pflicht»); die ältere Portalseite nennt noch die frühere Regel. | [Q-1.6](Q-1-quellen.md#q-1-6) |
| Q7 · Fedlex-Seiten antworten auf jede Adresse mit Erfolg. | **Grenze.** Ob eine Fassung existiert, belegen nur die Dateien unter `fedlex.data.admin.ch` mit Prüfsumme; darum stehen Erlasse als Datei mit Prüfsumme im Verzeichnis. | [Q-1.5](Q-1-quellen.md#q-1-5), [Q-1.4](Q-1-quellen.md#q-1-4) |
| Q8 · Kleine Unstimmigkeiten beim BSV: Text 2035 «knapp 50 %» gegen Tabelle 51 %; Lebenserwartung der Männer mit 65 «tief» 20,4 gegen Mittel des BFS 20,3. | **Annahme.** Das Modell nimmt die Werte der Tabellen; alle übrigen Identitäten der Tabellen gehen auf. | [Q-3.1](Q-3-referenzwerte.md#q-3-1), [Q-1.1](Q-1-quellen.md#q-1-1) |
| Q13 · Das ZIP mit dem Code des BSV-Basismodells steht nur als Verweis im Verzeichnis. | **Annahme.** Kein Parameter stützt sich darauf, es enthält Dateien, die nicht zur Dokumentation gehören, und es wird weder geladen noch weitergegeben; der Verweis bleibt, weil die Beschreibung der Methodik des BSV den Code zitiert. | [Q-1.4](Q-1-quellen.md#q-1-4), [Q-1.6](Q-1-quellen.md#q-1-6) |
| Q14 · Die Skripte der Referenzwerte sind länger als nötig (142 bis 208 Zeilen). | **verworfen (Kürzen).** Der Rest sind Zuordnungstabellen «Zelle → Grösse» und inhaltliche Prüfungen (Identitäten); weiter kürzen hiesse Prüfungen streichen. | [Q-3.1](Q-3-referenzwerte.md#q-3-1) |
| Q15 · Bekommt ein Würfel eine neue Dimension, bricht ein Referenzskript mit Traceback statt Meldung ab. | **verschoben.** Falsche Zahlen werden nie geschrieben, nur die Meldung ist roh; tief. | [Q-3.1](Q-3-referenzwerte.md#q-3-1), [Q-2.11](Q-2-parameter.md#q-2-11) |
| Q16 · Die Prüfung des Abrufdatums hängt an der Uhr des Rechners (CI in UTC). | **verschoben.** Tief; im Feinschliff prüfen, ob noch offen. | [Q-1.4](Q-1-quellen.md#q-1-4), [Q-1.9](Q-1-quellen.md#q-1-9) |
| Q18 · Die Fassung vom 22.5.2024 hängt an einer Medienmitteilung des Bundesrates; ob die eigene Beilage des BSV die direktere Quelle wäre, ist nicht geprüft. | **Annahme.** Regel: Medienmitteilungen des Bundesrates gelten, wenn die Beilage vom EDI oder BSV stammt; der Anhang des Berichts enthält die Tabellen des BSV. `ahv check` prüft Herausgeber, Datum, Titel und Adresse; dass das Geschäft beim EDI liegt, prüft die Person, die die Quelle einträgt. | [Q-1.3](Q-1-quellen.md#q-1-3), [Q-1.2](Q-1-quellen.md#q-1-2) |
| Q19 · Dass das EDI allgemein amtlicher Herausgeber ist (auch für Startwerte), steht noch nicht in allen Texten. | **verschoben.** Entschieden. Das Kapitel «Datenquellen» und `CLAUDE.md` sind noch nicht nachgeführt; kein Code betroffen. | [Q-1.2](Q-1-quellen.md#q-1-2) |

## A Demografie

| Punkt | Warum so belassen | Entscheid |
|---|---|---|
| A11 · Die Liste der amtlichen Eingaben von Modul A (und B) ist von Hand geführt, ohne Test gegen die gelesenen Schlüssel. | **verschoben.** Tief: Fehlt ein Eintrag, meldet `official_until` ein zu spätes Jahr; Ergebnisse unberührt. | [Q-2.6](Q-2-parameter.md#q-2-6), [Q-2.7](Q-2-parameter.md#q-2-7); `PROJECTION_INPUTS` |

## L Langfrist und Szenarien

| Punkt | Warum so belassen | Entscheid |
|---|---|---|
| L17 · Die Schrittweite der Regler wird in Szenariodateien nicht geprüft (z. B. T = 2040,5). | **verschoben.** Die Prüfung ändert `ahv check` für alle Szenario- und Sensitivitätsdateien und gehört mit den Meldungen bei extremen Reglern und dem Traceback (A10, L11) in einen Auftrag zu Kommandozeile und Prüfungen. | [Q-2.10](Q-2-parameter.md#q-2-10), [Q-2.5](Q-2-parameter.md#q-2-5); `pension_trend_last_year`, `commuter_pension_lag` |
| L18 · In Läufen mit eigenem Basisjahr heissen die Spalten «zu Preisen von 2025», sind aber zu Preisen des Basisjahres. | **verschoben.** Die Prüfungen rechnen richtig um; offen ist der Umbau der Ausgabe von `ahv run` und der Spaltennamen. | [Q-3.1](Q-3-referenzwerte.md#q-3-1) |
