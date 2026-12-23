# V-4 Die Korrektur von 2024

Teil von [V Prüfung an der Vergangenheit](README.md#v-pruefung-an-der-vergangenheit). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Die Finanzperspektiven des BSV vom
22.5.2024 lagen auf lange Sicht zu hoch; die berichtigte Fassung vom 16.9.2024 lag deutlich tiefer. Test c fragt,
ob das Modell mit dem Wissen von Mitte 2024 die Ausgaben auch so hoch projiziert hätte. Er baut auf der Prognose mit dem
damaligen Wissen auf ([V-3 Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md)).

<a id="v-4-1"></a>

## V-4.1 Test zur Korrektur von 2024

**Frage:** Hätte das Modell die Ausgaben 2024 auch so hoch projiziert wie die Finanzperspektiven vom 22.5.2024?

**Entscheid:** Test c rechnet ab dem Basisjahr 2023 mit dem Wissen vom 22.5.2024 bis 2040, vergleicht die Ausgaben mit
beiden Fassungen von 2024 und prüft die Mechanik am Code (c1), das Ergebnis (c2) und die Erkennbarkeit in der
Rückrechnung (c3).

1. Die 13. Altersrente rechnet der Hauptlauf wie das BSV pauschal mit 8,33 Prozent ab 2026; die Mechanik des Modells
   läuft als Variante.
2. Lohn und Teuerung gelten 2029–2040 wie 2028, im letzten Jahr der Fassung; eine Variante nimmt Lohnindex und
   Teuerung der Fassung vom 16.9.2024.
3. Eine Variante rechnet mit den Trends des Basisfalls.
4. Der Test ist nicht blind; das steht beim Ergebnis.

**Begründung:** Die Finanzperspektiven vom 22.5.2024 lagen für mehr als zehn Jahre voraus zu hoch. Einen Rechenfehler fand die
Administrativuntersuchung nicht. Das Programm enthielt keine falschen Rechenoperationen, der beigezogene Sachverständige hielt die Formeln an sich
nicht für fehlerhaft, und bis zehn Jahre voraus war die Abweichung vernachlässigbar klein (Rz. 4 bis 6 und 10). Welche Projektion der Wirklichkeit am
nächsten kommt, steht laut dem Bericht noch nicht fest (Rz. 172).

Das Programm des BSV hatte seit
2019 zwei Formeln, welche die Ausgaben auf lange Sicht zu stark hoben: Eine Formel für die Erstrenten hob die Neurenten
mit der Zahl der Jahre nach dem letzten Registerjahr, nach einem Jahr um rund 1 Prozent, nach zehn Jahren um rund 6,5
Prozent. Sie koppelte die Renten zu stark an das Wachstum der Einkommen (Rz. 160 und 163). Eine Formel für die Totalrenten liess die Ausgaben um ungefähr 0,85 Prozent pro Jahr
zusätzlich wachsen, ohne wirtschaftlichen oder demografischen Grund (Rz. 166–168). Ihre Parameter waren so gewählt, dass die Projektionen zu früheren passten (Rz. 140).
Die Fassung vom 22.5.2024 lag 2040 um 7,48 Prozent über der berichtigten vom 16.9.2024 (Rz. 272). Test c prüft, ob das
Modell eine solche Drift hat.

c1 prüft am Code, dass kein Faktor die Ausgaben über die Zeit hebt und die Neurenten im Verhältnis zur Minimalrente nicht
ohne Grund aus Gesetz oder Daten steigen. c2 verlangt, dass die Ausgaben 2040 näher an der berichtigten Fassung (76’900
Mio. Franken, Preise 2023) liegen als an der früheren (82’650 Mio. Franken) und das reale Wachstum 2033–2040 näher an
1,6 als an 2,1 Prozent pro Jahr. c3 fragt, ob die Rückrechnung bis 2023 eine Abweichung bei den Neurenten gezeigt
hätte.

Die 13. Altersrente rechnet der Hauptlauf pauschal wie das BSV, damit c2 die Mechanik misst und nicht eine andere
Behandlung der 13. Altersrente ([Entscheid C-5.3 (13. Altersrente)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3)).
Die Fassung vom 22.5.2024 nennt Lohn und Teuerung nur bis 2028; danach gilt der letzte Wert weiter, wie bei jedem
Pfad nach seinem letzten Stützjahr ([Entscheid Q-2.3 (Verlauf zwischen und ausserhalb der Stützjahre)](Q-2-parameter.md#q-2-3)).
Der Test ist nicht blind: Die zwei Formeln, die berichtigten Zahlen und das Ist bis 2025 sind bekannt, und das Modell
entstand danach. Auch die berichtigte Fassung ist nur eine Prognose. Ein «bestanden» sagt darum wenig, ein «nicht
bestanden» wäre ein starker Hinweis auf einen Fehler.

**Quellen:**

- `edi_untersuchung_finanzperspektiven_2025` (EDI, Bericht über die Administrativuntersuchung), Rz. 4 bis 6 und 10 (kein Rechenfehler), 140,
  160, 163, 166–168, 172 und 272.
- `bsv_fp_2024_vernehmlassung` (BSV, Finanzperspektiven vom 22.5.2024, Anhang des Erläuternden Berichts), Tabelle 2
  (Ausgaben mit der 13. Altersrente ab 2026, ohne Finanzierung) und PDF-Seite 31 (Annahmen vom 22.3.2024: Lohnindex und
  Preis 2024 bis 2028).
- `bsv_fp_2024_korrektur` (BSV, Tabellen Finanzperspektiven vom 16.9.2024): Ausgaben 2024–2040; PDF-Seite 2 (gedruckt
  1/6), Exogene Indikatoren, Hinweis 2: Strukturfaktor.
- `bfs_szenarien_2020_einzelalter` (BFS, Szenarien 2020 nach Einzelalter), Referenzszenario A-00-2020: Bevölkerung.

**Verworfene Alternativen:**

- Die 13. Altersrente im Hauptlauf nach der Mechanik des Modells: c2 mässe dann auch eine andere Behandlung der
  13. Altersrente; das BSV rechnete pauschal.
- Lohnindex von 1,9 Prozent ab 2029 im Hauptlauf: stammt aus der Fassung vom 16.9.2024, also nach dem Stichtag.
- Die Trends des Basisfalls im Hauptlauf: Wissen von später
  ([Entscheid V-3.7 (Trends nur mit Daten bis zum Startjahr)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-7)).

**Wirkung:** c2 ist erfüllt: Die Ausgaben 2040 liegen bei 74’784 Mio. Franken (Preise 2023), das reale Wachstum
2033–2040 bei 1,43 Prozent pro Jahr; die Fassungen lagen bei 82’650 Mio. Franken und 2,11 Prozent (22.5.2024) und
76’900 Mio. Franken und 1,59 Prozent (16.9.2024). Die Varianten liegen ebenfalls näher an der berichtigten Fassung:
13. Altersrente nach der Mechanik des Modells 74’702 Mio. Franken, Lohnindex und Teuerung der Fassung vom 16.9.2024
76’527 Mio. Franken (1,67 Prozent), Trends des Basisfalls 74’309 Mio. Franken. Mit allen Hebeln wachsen die Ausgaben je
Altersrente, gemessen in Minimalrenten, 2030–2040 um 0,15 Prozent pro Jahr, ohne Trends, Altersfaktoren, Witwerrenten nach dem Urteil und
Zuschläge um −0,03 Prozent; eine Drift wie die 0,85 Prozent des BSV hat das Modell nicht. In der Rückrechnung liegt die
mittlere Altersrente der 65-Jährigen im Jahr 2023 bei den Männern −0,20 bis +0,13 Prozent, bei den Frauen −0,84 bis −0,20 Prozent
neben der Statistik, ohne Anstieg über den Horizont (Kapitel «Validierung», Abschnitt «Test c»; gerechnet von
`uv run ahv build-docs` und `scripts/vergangenheit_nebenrechnungen.py`).

**Im Modell:** Prüfplan `validation/vergangenheit.yaml`, Abschnitt `test_c`; Szenariodatei
`parameters/scenarios/vergangenheit_2023.yaml`. Code `src/ahv_model/hindcast.py`, Funktionen `run_test_c`,
`plan_run_of_test_c`, `with_wages_of`, `expenditure_with_flat_thirteenth`, `real_growth` und `new_pension_levels`.
Kapitel «Validierung», Abschnitt «Test c: Hätten wir die Ausgaben 2024 auch zu hoch projiziert?».

**Regler:** nein, ein Test mit festem Plan.

**Geprüft:** `tests/test_hindcast.py` (`test_start_year_of_test_c_runs_to_2040_with_the_law_of_2024`,
`test_flat_thirteenth_pension_adds_back_those_who_die_before_december`); `tests/test_hindcast_report.py`
(`test_test_c_shows_every_year_and_the_growth`).

**Festgelegt von:** der KI (Claude).
