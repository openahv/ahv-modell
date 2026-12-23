# Daten aktualisieren: der Jahreslauf

Diese Anleitung führt Schritt für Schritt durch die jährliche Aktualisierung des Modells: neue Daten der Ämter, neues
Basisjahr, neue Nebenversion. Sie gilt für Menschen und als Bauauftrag für eine KI-Sitzung (Abschnitt «Als Bauauftrag»).
Die Regeln dahinter stehen im Entscheidkatalog: [Entscheid Q-1.9 (Jährliche Aktualisierung der
Daten)](entscheidungen/Q-1-quellen.md#q-1-9), [Entscheid Q-1.10 (Kalender der
Quellen)](entscheidungen/Q-1-quellen.md#q-1-10), [Entscheid Q-1.11 (Quellen-Wächter)](entscheidungen/Q-1-quellen.md#q-1-11)
und [Entscheid Q-1.12 (Anleitung für den Jahreslauf)](entscheidungen/Q-1-quellen.md#q-1-12).

## Wann aktualisieren

Zwei Zeichen zeigen, dass es Zeit ist:

- **Das Issue «Neue Daten: …».** Der Quellen-Wächter prüft am 3. jedes Monats, ob ein Amt eine Datei neu veröffentlicht
  hat, und öffnet dann das Issue oder ergänzt das offene. Er ändert nichts; er sagt nur, welche Quellen abweichen.
- **Der Kalender der Quellen.** `uv run ahv calendar --due` nennt die Quellen, deren erwarteter Termin im laufenden Monat
  oder früher liegt. `uv run ahv calendar` zeigt den ganzen Kalender mit dem Beleg des Amts. Quellen ohne Beleg stehen
  auf «jährlich, Termin offen».

Aktualisiert wird, wenn die Hauptquellen eines Jahrgangs da sind (Finanzperspektiven des BSV, Bevölkerung und AHV-Statistik).
Man wartet nicht auf jede Datei; eine später erscheinende Quelle ist eine eigene, kleine Nebenversion.

## Die Schritte

Jeder Schritt sagt, was zu tun ist und woran man sieht, dass er gelungen ist. Gearbeitet wird auf einem eigenen Zweig,
nie auf `main`.

1. **Vorbereiten.** `git pull`, neuen Zweig anlegen, `uv sync`. Das Issue «Neue Daten» und `uv run ahv calendar --due` lesen
   und die Liste der Quellen notieren, die neu sind. Gelungen, wenn `uv run ahv check` und `uv run pytest` vorher grün sind.
2. **Daten holen.** `uv run ahv update-data` zeigt als Probelauf, was sich geändert hat; mit `--apply` legt es die neuen
   Dateien ab und führt Prüfsumme und Abrufdatum in `data/sources.yaml` nach. `--only <ID> …` holt nur einzelne Quellen.
   Quellen ohne Erlaubnis zur Weitergabe landen in `data/raw-local/` und nicht im Repo
   ([Entscheid Q-1.6](entscheidungen/Q-1-quellen.md#q-1-6)). Rohdaten nie von Hand ändern.
   Gelungen, wenn `git diff` nur die erwarteten Dateien und Prüfsummen zeigt.
3. **Neue Quellen eintragen.** Ist eine Datei neu (anderer Jahrgang, andere Adresse), kommt sie mit Titel, Adresse,
   Abrufdatum, Prüfsumme und Nutzungsbedingungen in `data/sources.yaml`; nie eine Adresse erfinden. Beim Kalender den Rhythmus
   und den nächsten Termin nachführen, aber nur mit Beleg aus der Ankündigung des Amts.
4. **Referenzwerte und Tabellen neu schreiben.** Jedes Skript `scripts/reference_*.py` und `scripts/processed_*.py` neu
   laufen lassen. Mit `--check` zeigt jedes, ob seine Datei veraltet ist. Gelungen, wenn alle Skripte mit `--check` Exit-Code 0 geben.
5. **Basisjahr und Startwerte nachführen.** In `parameters/base.yaml`: `years`, die Startwerte (`*_start`) und die
   amtlichen Pfade mit der Fundstelle (Quelle und Stelle) des neuen Werts. Regeln, die am Basisjahr hängen, prüfen sich
   selbst oder brechen mit einer Meldung ab (zum Beispiel die Paare für den Altersfaktor,
   [Entscheid C-3.8](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-8)); eine Meldung ist kein Fehler im Lauf, sondern die
   Frage, ob die Regel noch passt. Gelungen, wenn `uv run ahv check` grün ist.
6. **Entscheide prüfen.** Je nach Quelle sind Entscheide neu zu lesen (Listen unten). Ändert sich ein Entscheid, steht darin
   «gilt ab Version …» und was vorher galt ([Entscheid G-1.8](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8));
   eine neue Frage bekommt einen neuen Entscheid nach `docs/entscheidungen/vorlage.md`.
7. **Neu rechnen, Verschiebung ansehen.** `uv run python scripts/kernzahlen_entscheide.py` schreibt die Kernzahlen der
   Entscheide neu; `uv run ahv vergangenheit` zeigt die Prüfung an der Vergangenheit mit dem neuen Ist-Jahr.
   Mit `uv run python scripts/vergleich_mit_main.py <Ordner von main>` sieht man, was sich gegenüber `main` verschiebt.
   Nichts wird nach dem Ergebnis eines Vergleichs angepasst ([Entscheid V-1.3](entscheidungen/V-1-grundsaetze.md#v-1-3)).
8. **Neue Version.** Die Nebenversion in `pyproject.toml`, `src/ahv_model/__init__.py` und `CITATION.cff` um eins erhöhen (zum
   Beispiel 1.0 auf 1.1; ein neuer Datenjahrgang ist eine Nebenversion,
   [Entscheid G-1.8](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).
   Dann `uv run python scripts/prognosen.py`: Es legt die Prognose der neuen Version unter `validation/prognosen/` ab und
   schreibt `validation/prognosen/treffsicherheit.csv` neu, die Tabelle, wie genau frühere Prognosen lagen, mit dem neuen Ist-Jahr
   ([Entscheid V-1.6](entscheidungen/V-1-grundsaetze.md#v-1-6)). Die Datei der alten Version bleibt unverändert.
9. **Berichte und Katalog.** `uv run ahv build-docs` schreibt die erzeugten Teile des Methodenberichts neu;
   `uv run quarto render docs` baut ihn. Zahlen in `docs/qualitaetssicherung.md` (Anzahl Quellen und Entscheide)
   nachführen, Index `docs/entscheidungen/README.md` ergänzen.
10. **CHANGELOG.** In `CHANGELOG.md` einen Abschnitt für die neue Version mit Datum und Datenstand, getrennt nach
    **Daten** (Quellen und Parameterwerte), **Mechanik** (Formeln und Code) und **Resultate** (Auswirkungen, mit den Kernzahlen
    vorher und nachher, zum Beispiel Fonds 2040).
11. **Alles prüfen.** `uv run ruff check .`, `uv run ruff format --check .`, `uv run pyright`, `uv run ahv check`,
    `uv run pytest` und `uv run python scripts/pruefe_links.py` (Verweise in den Texten). Alles muss grün sein.
12. **Pull Request.** Zweig pushen und Pull Request öffnen, nie auf `main` schreiben. Die CI zeigt die Verschiebung der
    Kernzahlen ([Entscheid G-4.5](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-5)). Der Text nennt die Version, die neuen
    Quellen und die Verschiebung in Worten.
13. **Prüfung und Freigabe.** Ein anderes Modell als beim Bau prüft den Pull Request; zusammengeführt wird nur von einem
    Menschen ([Entscheid G-4.1](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-1)).
14. **Nach dem Zusammenführen.** Das Issue «Neue Daten» schliessen (der Wächter öffnet ein neues, wenn wieder etwas
    abweicht). Die Webseite wird aus dem Repo gebaut (`web/`); prüfen, dass sie den neuen Datenstand und die neue Version zeigt.
    Die Version taggen; sie bekommt eine DOI und einen Datenstand im Zitat ([Entscheid G-1.7](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-7)).

## Neue Finanzperspektiven des BSV

Das BSV veröffentlicht jedes Jahr im Sommer neue Finanzperspektiven; das Datum steht im Kalender. Sie sind der amtliche
Vergleichswert und tragen die geltende Ordnung. Neu zu lesen sind:

| Entscheid | Frage dabei |
|---|---|
| [L-1.2](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-2), [L-1.3](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-3), [L-1.4](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-4) | Welches Recht gilt am Stichtag? Gibt es Beschlüsse seither? |
| [D-4.1](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1), [D-4.2](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-2), [D-4.3](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-3) | Gelten die Schwellen, die Jahre des Abgleichs und der Startbestand noch? |
| [D-4.4](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-4), [D-4.5](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-5), [D-4.6](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6), [D-4.7](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7) | Überleitung, Nachbau und Hinweise nach dem Horizont des BSV neu rechnen |
| [Q-3.1](entscheidungen/Q-3-referenzwerte.md#q-3-1) | Preisbasis der neuen Referenzwerte |
| [Q-2.6](entscheidungen/Q-2-parameter.md#q-2-6), [L-1.5](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5) | Wo endet der amtliche Horizont, wo beginnt die eigene Annahme? |

Die Schwellen ändern nur ein neuer Entscheid und `validation/tolerances.yaml`; sie werden nie nach dem Ergebnis angepasst
([Entscheid V-1.1](entscheidungen/V-1-grundsaetze.md#v-1-1)).

## Neuer Jahrgang der BFS-Szenarien

Das BFS rechnet etwa alle fünf Jahre neue Bevölkerungsszenarien (bisher 2015, 2020 und 2025). Ein neuer Jahrgang ist ebenfalls
eine Nebenversion, aber der grösste Eingriff des Jahreslaufs: Er ändert Startbestand, Horizont und Annahmen zugleich.
Der Ablauf ist der oben, mit diesen Ergänzungen:

- **Quellen.** Die Würfel und die Publikation des neuen Jahrgangs als neue Quellen eintragen
  (`bfs_szenarien_<Jahr>_…`, wie bei `bfs_szenarien_2025_…`); die alten Quellen bleiben, sie belegen die Prüfung an der
  Vergangenheit. Auch die Szenarien der Erwerbsbevölkerung und der Grenzgänger des BFS gehören dazu.
- **Skripte.** `reference_bfs_szenarien.py`, `processed_demografie.py`, `processed_erwerb.py` und
  `processed_grenzgaenger.py` auf den neuen Jahrgang umstellen. Jedes liest die Würfel des Jahrgangs und schreibt nur
  nach `data/processed/` und `validation/reference/`.
- **Parameter.** Die Horizonte in `parameters/base.yaml` (heute 2055 für das BFS) verschieben sich; die Tabellen der drei
  Szenarien Tief, Referenz und Hoch bekommen die neuen Werte.

Diese Entscheide sind **neu zu prüfen**, weil sie am Jahrgang hängen:

| Entscheid | Warum |
|---|---|
| [L-1.1 Drei Szenarien des BFS](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-1) | Heissen Tief, Referenz und Hoch noch gleich, und wie sind sie definiert? |
| [L-1.5 Annahmen nach den amtlichen Horizonten](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5), [Q-2.6 Amtlicher Horizont und Fortsetzung](entscheidungen/Q-2-parameter.md#q-2-6) | Der amtliche Horizont rückt; jede Fortsetzung beginnt später |
| [A-1.1 Stichtag, Alter und Startbestand](entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-1) | Neuer Startbestand und neues Basisjahr |
| [A-2.1 Tabellen je Szenario mit drei Stützjahren](entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-1), [A-2.3 Lebenserwartung bei Geburt steuert die Sterblichkeit](entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-3) | Stützjahre und Lebenserwartung des neuen Jahrgangs |
| [A-3.1 bis A-3.8 (nach dem amtlichen Horizont)](entscheidungen/A-3-nach-dem-amtlichen-horizont.md) | Die Jahre nach 2055 verschieben sich: Beginn, Altersprofile, Lebenserwartung, Hochaltrige, Wächter |
| [A-4.1 Prüfschwellen](entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-1), [A-4.2 Startbestand für den Abgleich](entscheidungen/A-4-abgleich-mit-dem-bfs.md#a-4-2) | Der Abgleich läuft gegen den neuen Jahrgang; Schwellen nur per neuem Entscheid |
| [B-2.1 Erwerbsquoten aus den Szenarien des BFS](entscheidungen/B-2-erwerbstaetige.md#b-2-1), [B-2.2](entscheidungen/B-2-erwerbstaetige.md#b-2-2) | Neue Erwerbsquoten und Referenzalter |
| [B-3.1 Grenzgängerinnen und Grenzgänger](entscheidungen/B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1) | Eigene Szenarien des BFS zu den Grenzgängern |
| [V-3.4 Bevölkerung und Erwerb mit dem damaligen Wissen](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4) | Der alte Jahrgang wird zum «damaligen Wissen» der Prüfung |
| [Q-3.1 Referenzwerte und Preisbasis](entscheidungen/Q-3-referenzwerte.md#q-3-1) | Neue Referenzdatei des BFS |

Wirkt der neue Jahrgang auf die Ausgaben und Einnahmen, steht das im CHANGELOG unter **Resultate**, mit den Kernzahlen vorher
und nachher. Der Basisfall ändert sich dann ausdrücklich; die Version wird zur Nebenversion mit neuer Datei im Archiv der
Prognosen.

## Als Bauauftrag

Für eine KI-Sitzung genügt dieser Auftrag; sie liest zuerst `CLAUDE.md` und diese Seite:

> Führe das Modell auf den neuen Datenjahrgang nach. Auslöser: das offene Issue «Neue Daten» und `uv run ahv calendar --due`.
> Arbeite auf einem eigenen Zweig nach den Schritten 1 bis 12 der Anleitung «Daten aktualisieren». Nenne vor dem Start, welche
> Quellen neu sind und welche Entscheide du neu prüfen musst. Ändere keinen Wert ohne Quelle mit Fundstelle, passe nichts an das
> Ergebnis eines Vergleichs an, schreibe nie auf `main` und führe nichts zusammen. Am Ende: alle Prüfungen grün, Pull Request
> offen, im Text die Verschiebung der Kernzahlen in Worten. Fehlt eine amtliche Zahl, frage nach.

## Was nie geschieht

- Eine Aktualisierung ohne Pull Request. Auch der Quellen-Wächter ändert keine Datei und keinen Wert.
- Ein Wert, der nach dem Ergebnis eines Vergleichs gewählt ist ([Entscheid V-1.3](entscheidungen/V-1-grundsaetze.md#v-1-3)).
- Eine Änderung der Datei einer früheren Version im Archiv der Prognosen, ausser bei einem Patch, der einen Fehler behebt
  (dann im CHANGELOG genannt).
