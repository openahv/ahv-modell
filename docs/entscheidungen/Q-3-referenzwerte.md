# Q-3 Referenzwerte

Teil von [Q Quellen und Daten](README.md#q-quellen-und-daten). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Das Modell misst sich an den amtlichen Projektionen von
BSV und BFS und an den Ist-Werten der Vergangenheit. Dieser Entscheid regelt, in welcher Form diese Vergleichszahlen
im Repo liegen.

<a id="q-3-1"></a>

## Q-3.1 Referenzwerte und Preisbasis

**Frage:** In welcher Form liegen die Vergleichszahlen des Bundesamts für Sozialversicherungen (BSV) und des Bundesamts
für Statistik (BFS) im Repo, und in welcher Preisbasis wird verglichen?

**Entscheid:** Referenzwerte liegen so im Repo, wie BSV und BFS sie publizieren, für alle drei Szenarien und mit ihrer
Preisbasis, und verglichen wird immer in derselben Preisbasis.

1. Die Finanzperspektiven des BSV liegen zu konstanten Preisen des letzten Rechnungsjahres (2025) und zu laufenden
   Preisen vor (Spalte `price_basis`).
2. Jede Zeile nennt Grösse, Szenario, Jahr, Wert, Einheit, Quelle (`source_id`) und Fundstelle (`at`); die Quelle ist
   amtlich.
3. Skripte in `scripts/` schreiben die Dateien aus den Originaldateien; niemand ändert sie von Hand.
4. Jede Umrechnung in eine andere Preisbasis nennt ihre Quelle.
5. `low` und `high` des BSV sind nicht Tief und Hoch des Modells; verglichen wird beim BSV nur das Referenzszenario.

**Begründung:** Wer einen Vergleich prüfen will, muss die Vergleichszahl in ihrer Quelle wiederfinden. Darum liegen
die Referenzwerte unverändert so im Repo, wie das Amt sie veröffentlicht, je Zeile mit Fundstelle wie «Blatt
«Finanzierung 13 rente», Zelle B12». Das BSV veröffentlicht seine Finanzperspektiven selbst in zwei Preisbasen. Beide
liegen im Repo, damit das Modell in der Basis vergleichen kann, die zur Grösse passt, ohne selbst umzurechnen; jede
eigene Umrechnung wäre eine zusätzliche Fehlerquelle. Wo trotzdem umgerechnet werden muss, etwa um Ist-Werte in die
Preise einer früheren Fassung zu bringen, nennt die Umrechnung ihre Quelle, zum Beispiel den Landesindex der
Konsumentenpreise.

Die Werte liegen für alle drei Szenarien im Repo. Beim BFS sind die Szenarien «tief» und «hoch» zugleich Tief und Hoch
des Modells, und die Prüfschwellen gegen das BFS gelten für alle drei
([Entscheid A-4.1 (Prüfschwellen gegen die Bevölkerungsszenarien)](A-4-abgleich-mit-dem-bfs.md#a-4-1)). Beim BSV
verbinden «tief» und «hoch» dagegen besonders ungünstige und besonders günstige Annahmen, auch zu Wirtschaft und
Durchschnittsrenten. Sie sind anders gebaut als Tief und Hoch des Modells und darum kein Ziel des Abgleichs; ihre
Tabellen liegen ohne Prüfschwelle im Repo, und verglichen wird nur das Referenzszenario
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)). Der Unterschied ist
ein Streitpunkt im Kapitel «Unklarheiten und Streitpunkte».

**Quellen:**

- `bsv_fp_2026_geltende_ordnung` (BSV, Finanzperspektiven zu konstanten Preisen 2025), Fundstelle: Blätter
  «Referenzszenario», «Szenario tief», «Szenario hoch», Zeilen 12–27; Bauweise von «tief» und «hoch» (besonders
  ungünstige und besonders günstige Annahmen) in Zelle A2 der Blätter «Szenario tief» und «Szenario hoch».
- `bsv_fp_2026_geltende_ordnung_nominal` (BSV, Finanzperspektiven zu laufenden Preisen), Fundstelle: dieselben Blätter,
  Zeilen 12–27.
- `bfs_szenarien_2025_altersklassen` (BFS, Bevölkerung nach Altersklasse in allen Szenarien), Fundstelle: Würfel
  px-x-0104000000_101.
- `bfs_lik_indexierungstabellen` (BFS, Landesindex der Konsumentenpreise), Fundstelle: Blatt «Index_y»
  (Jahresdurchschnitte), für Umrechnungen in die Preise einer Fassung.

**Verworfene Alternativen:**

- Alle Referenzwerte auf Preise von 2025 umrechnen: Jede eigene Umrechnung ist eine Fehlerquelle, und das BSV
  publiziert beide Preisbasen selbst.
- Nur das Referenzszenario ablegen: Die Prüfschwellen gegen das BFS gelten für alle drei Szenarien.
- Tief und Hoch des Modells gegen «tief» und «hoch» des BSV prüfen: Die Szenarien sind anders gebaut; eine Abweichung
  sagte nichts über die Mechanik.
- Referenzwerte von Hand abtippen: nicht reproduzierbar; Tippfehler fielen nicht auf.

**Wirkung:** keine auf die Projektion. Die Regel bestimmt, womit das Modell verglichen wird; die Ergebnisse der
Vergleiche stehen im Kapitel «Validierung» des Methodenberichts.

**Im Modell:** Ordner `validation/reference/` (Format in `validation/reference/README.md`); `load_reference`,
`check_reference_dir` und `reference_csv` in `src/ahv_model/reference.py`; Skripte `scripts/reference_*.py`;
Toleranzen in `validation/tolerances.yaml`.

**Regler:** nein, Vergleichsdaten haben keinen Regler.

**Geprüft:** `uv run ahv check` prüft jede Datei in `validation/reference/` (Format, Quelle und Fundstelle jeder Zeile,
eindeutiger Schlüssel); `tests/test_reference.py` (`test_repository_reference_files_are_valid`,
`test_repository_files_are_exactly_what_the_writer_writes`); Werte der Skripte gegen die Originaldateien:
`tests/test_reference_bfs.py` (`test_script_reproduces_the_csv_file_from_the_original`) und
`tests/test_reference_finanzen.py` (`test_bfs_values_come_from_the_right_cells`,
`test_bsv_values_come_from_the_right_cells`).

**Festgelegt von:** der KI (Claude).
