# G-3 Technik und Aufbau

Teil von [G Grundlagen und Arbeitsweise](README.md#g-grundlagen-und-arbeitsweise). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide beschreiben, wie
das Modell technisch gebaut ist: ein einziger Rechenkern, getrennte Schichten für Daten, Annahmen, Formeln und
Darstellung, die Werkzeuge, die Rechenzeit, die Ausgabe von Zwischengrössen und der Weg der Zahlen auf die Webseite.

<a id="g-3-1"></a>

## G-3.1 Ein Rechenkern

**Frage:** Wie zeigen Grafiken, Bericht, Tests und Webseite sicher dieselben Zahlen?

**Entscheid:** Alle rufen dieselbe Funktion `run(parameter) → resultate` auf, keine Formel steht zweimal im Code, und
es gibt keine Optionen auf Vorrat.

1. `run()` rechnet die Module A bis D (Demografie, Erwerb und Beiträge, Leistungen, Finanzen) in einem Lauf.
2. Grössen, die mehrere Darstellungen brauchen (etwa Kennzahlen), rechnet der Kern an einer Stelle.

**Begründung:** Wenn eine Grafik ihre Zahlen selbst rechnet und der Bericht seine eigenen, weichen sie früher oder
später voneinander ab, etwa nach einer Änderung an einer Formel, die nur an einer Stelle nachgeführt wurde. Ein
einziger Rechenkern schliesst das aus: Jede Zahl, die irgendwo erscheint, kommt aus demselben Lauf mit denselben
Parametern. Das macht auch die Prüfung einfacher, denn wer den Kern geprüft hat, hat alle Zahlen geprüft.

«Keine Optionen auf Vorrat» heisst: Der Kern enthält nur Schalter, die eine Szenariodatei, ein Regler oder eine
Auswertung wirklich nutzt. Jede ungenutzte Variante wäre Code ohne Test und ohne Begründung. Kennzahlen wie der Fonds
in Prozent der Ausgaben stehen an einer Stelle des Kerns
([Entscheid D-3.1 (Kennzahlen)](D-3-kennzahlen.md#d-3-1)), damit Bericht, Grafik und Webseite dieselbe Definition
verwenden.

**Quellen:** keine amtliche Quelle; Grundlage ist der Grundsatz des Projekts, dass alle Darstellungen denselben
Rechenkern aufrufen.

**Verworfene Alternativen:**

- Rechnen durch ein KI-Werkzeug statt im Code: nicht reproduzierbar und nicht prüfbar.
- Eigene Rechnungen für Grafiken, Bericht und Webseite: Die Zahlen liefen auseinander.

**Wirkung:** Jede Zahl in Bericht, Folien, Grafiken und auf der Seite [Kernzahlen der Läufe](kernzahlen.md) stammt aus
`run()`. Abweichungen zwischen Darstellungen sind damit ausgeschlossen.

**Im Modell:** `src/ahv_model/model.py`: Funktion `run` und Klasse `Results`; `load_inputs` löst die Parameter eines
Szenarios auf. `uv run ahv build-docs` rechnet die Zahlen des Methodenberichts mit `run()`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die Tests rufen `run()` auf, unter anderem `tests/test_demography_model.py`,
`tests/test_benefits_model.py` und `tests/test_finance.py`; `tests/test_kernzahlen.py` rechnet die Seite der
Kernzahlen neu.

**Festgelegt von:** der KI (Claude).

<a id="g-3-2"></a>

## G-3.2 Vier getrennte Schichten

**Frage:** Wie sind Daten, Annahmen, Formeln und Darstellung voneinander getrennt?

**Entscheid:** Daten, Annahmen, Mechanik und Darstellung bleiben getrennte Schichten, und jede hat ihren Ort und ihre
Regel, wer sie ändert.

1. Daten (`data/`): was Bund und Ämter publizieren, unverändert; nur Skripte und `uv run ahv update-data` ändern sie.
2. Annahmen (`parameters/`): jeder Wert mit Quelle und Begründung.
3. Mechanik (`src/ahv_model/`): Formeln mit Tests. Der Rechencode der Module A bis E (Demografie, Erwerb und Beiträge,
   Leistungen, Finanzen, Reformmodule) enthält keine empirischen oder gesetzlichen Zahlen.
4. Darstellung (`charts/`, `docs/`, Folien, Webseite): liest nur Resultate und enthält keine Formeln.

**Begründung:** Die Trennung macht jede Schicht für sich prüfbar. Wer eine Annahme bezweifelt, ändert eine Zeile in
einer Parameterdatei oder legt eine Szenariodatei an, ohne den Code anzufassen. Wer eine Formel prüft, findet im Code
keine versteckten Zahlen, die das Ergebnis lenken. Wer eine Rohdatei prüft, kann sich darauf verlassen, dass sie Byte
für Byte der Datei des Amtes entspricht, weil ihre Prüfsumme im Quellenverzeichnis steht
([Entscheid Q-1.5 (Originaldateien und Prüfsummen)](Q-1-quellen.md#q-1-5)). Und wer eine Grafik ansieht, weiss, dass
sie nichts rechnet, was der Kern nicht schon gerechnet hat
([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)). Im Rechencode der Module A bis E stehen nur
mathematische Konstanten und Umrechnungen; jeder gesetzliche Wert ist ein Parameter mit seiner Gesetzesquelle
([Entscheid Q-2.1 (Arten von Parametern)](Q-2-parameter.md#q-2-1)). Auch die Alternativen der Ausgaben für den
Abgleich mit dem BSV stehen nicht im Code, sondern als Szenariodateien `parameters/scenarios/ausgaben_*.yaml` mit
Quellen und Entscheid; `src/ahv_model/validation.py` liest sie. Nur die Zeile «Ohne Kalibrierungsfaktor» setzt den
Faktor im Code auf 1, weil 1 «kein Faktor» heisst und keine Szenariodatei einen Kalibrierungsfaktor ändern darf
([Entscheid V-1.4 (Kalibrierungsfaktoren und Startwerte)](V-1-grundsaetze.md#v-1-4)).

**Quellen:** keine amtliche Quelle; Grundlage sind die Grundsätze des Projekts: vier getrennte Schichten und keine
Zahl ohne Herkunft.

**Verworfene Alternativen:**

- Zahlen im Rechencode: versteckt, nicht per Regler änderbar und nicht mit einer Quelle belegt.
- Darstellung mit eigenen Formeln: siehe [Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1).

**Wirkung:** keine auf die Kernzahlen. Sie macht jede Zahl einer Schicht zuordenbar.

**Im Modell:** Ordner `data/raw/`, `data/processed/`, `parameters/`, `src/ahv_model/`, `charts/`, `docs/`; Schema der
Parameter in `src/ahv_model/parameters.py`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_parameters.py` (`test_module_code_contains_no_empirical_or_legal_numbers`: Im Code der
Module A bis E stehen nur die Zahlen 0, 1, 2, 12 und 100, also Hälften, Monate und Prozent); `uv run ahv check`
prüft die Prüfsummen der Rohdateien und dass in `data/raw/` keine Datei ohne Quelle liegt.

**Festgelegt von:** der KI (Claude).

<a id="g-3-3"></a>

## G-3.3 Werkzeuge

**Frage:** Mit welchen Werkzeugen ist das Modell gebaut?

**Entscheid:** Python 3.12 mit numpy und pandas, Parameter in YAML geprüft mit pydantic, uv mit Lockfile und
Devcontainer, pytest mit hypothesis, ruff, pyright und pre-commit, Plotly, python-pptx, Quarto und GitHub Actions.

1. Rechenkern: Python 3.12, numpy, pandas.
2. Parameter: YAML-Dateien, geprüft mit pydantic.
3. Umgebung: uv mit Lockfile (`uv.lock`, die Liste der genauen Versionen aller Pakete) und Devcontainer (eine fertig
   eingerichtete Arbeitsumgebung).
4. Qualität: pytest mit hypothesis, ruff, pyright, pre-commit.
5. Grafiken: Plotly; Folien: python-pptx; Berichte: Quarto; Automatik: GitHub Actions.
6. Actions der CI: Jede Action in `.github/workflows/` ist an die Prüfsumme ihres Commits gebunden
   (`owner/action@<Commit> # vX.Y.Z`); der Kommentar nennt die Version. Ein neuer Stand kommt als Pull Request.
7. Quarto in der CI: ein festes Paket von der Release-Seite, vor der Installation gegen seine SHA-256 geprüft; stimmt
   die Prüfsumme nicht, bricht der Lauf ab.

**Begründung:** Python mit numpy und pandas ist die Standardsprache der empirischen Forschung; Fachleute an Instituten
und in der Verwaltung lesen und prüfen sie am ehesten. YAML-Dateien sind ohne Programmierkenntnisse lesbar, und
pydantic prüft sie maschinell, sodass ein Tippfehler in einer Parameterdatei den Lauf stoppt, statt still falsch zu
rechnen. uv mit Lockfile und Devcontainer sorgt dafür, dass alle mit denselben Versionen rechnen, auf jedem Rechner und
in jeder Cloud-Umgebung. pytest mit hypothesis prüft Formeln mit handgerechneten Beispielen und mit vielen
Zufallsfällen; ruff und pyright halten Stil und Typen einheitlich. Plotly liefert die Grafiken für Bericht und
Vortrag. Quarto baut den Methodenbericht so, dass die Zahlen im Text direkt aus dem Modell kommen und nichts abgetippt
wird. GitHub Actions führt bei jedem Pull Request alle Prüfungen aus. Alle Werkzeuge sind Open Source und gratis.

Die CI lädt bei jedem Lauf fremden Code: die Actions und Quarto. Ein Versionsname wie `v7` lässt sich auf einen
anderen Commit verschieben, ohne dass es im Repo auffällt; eine Commit-Prüfsumme nicht. Gebunden an Commit und
Prüfsumme läuft in der CI genau der Code, der beim Pull Request zu sehen war, und jeder neue Stand ist eine sichtbare
Änderung an `.github/workflows/` ([Entscheid G-5.1 (Schutz des Hauptzweigs)](G-5-schutz-des-hauptzweigs.md#g-5-1)).

**Quellen:** keine amtliche Quelle; Grundlage ist die Wahl der Werkzeuge des Projekts. Vorbild sind offene
Politikmodelle der *Policy Simulation Library* und Replikationspakete nach dem Standard ökonomischer
Fachzeitschriften.

**Verworfene Alternativen:**

- Rechenkern in TypeScript: schnell im Browser, aber Fachleute an Instituten prüfen ihn seltener.
- Zwei unabhängig gebaute Modelle zum Vergleich: doppelter Aufwand. Stattdessen lässt sich ein Stichjahr ohne Code
  nachrechnen ([Entscheid G-3.5 (Zwischengrössen für die Nachrechnung)](G-3-technik-und-aufbau.md#g-3-5)).
- Actions über ihren Versionsnamen (`@v7`): Der Name lässt sich verschieben, ohne dass es im Repo auffällt.
- Quarto über die Action `quarto-dev/quarto-actions/setup`: Sie lädt das Paket ohne Prüfung der Prüfsumme.
- Ein Dienst, der neue Stände selbst als Pull Request vorschlägt: Er öffnete selbst Pull Requests; neue Stände kommen
  wie jede Änderung von Hand.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `pyproject.toml` (Abhängigkeiten, Einstellungen von ruff, pyright und pytest), `uv.lock`,
`.devcontainer/`, `.pre-commit-config.yaml`, `.github/workflows/ci.yml` (Actions mit Commit, `QUARTO_SHA256`),
`docs/_quarto.yml`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die CI führt ruff, pyright, `uv run ahv check`, pytest und den Bau des Methodenberichts bei jedem Pull
Request aus (`.github/workflows/ci.yml`). `tests/test_ci.py` prüft, dass jede Action an einen Commit mit
Versionskommentar gebunden ist, Quarto eine SHA-256 hat und der Token der CI nur lesen darf (Teilregeln 6 und 7).

**Festgelegt von:** der KI (Claude).

<a id="g-3-4"></a>

## G-3.4 Rechenzeit

**Frage:** Wie schnell muss ein Lauf des Modells sein?

**Entscheid:** Ein vollständiger Lauf von 2025 bis 2130 dauert unter 100 ms, und ein Test prüft das.

**Begründung:** Die Rechenzeit entscheidet, was man mit dem Modell tun kann. Ein Regler auf der Webseite soll das
Ergebnis sofort zeigen, ohne Wartezeit. Die Sensitivität und die Tabelle «Alle Annahmen» rechnen viele Läufe
nacheinander; mit unter 100 ms pro Lauf dauern tausend Läufe höchstens rund zwei Minuten (Handrechnung:
1’000 × 0,1 s = 100 s). So braucht es keine teure Rechenleistung, und
jede Person kann alle Auswertungen auf dem eigenen Rechner wiederholen. Die Grenze zwingt auch zu einer einfachen,
vektorisierten Bauweise: Das Modell rechnet ganze Jahrgänge und Alter auf einmal, statt einzelne Personen zu simulieren
([Entscheid C-3.2 (Ohne Rentenformel je Person)](C-3-hoehe-der-altersrenten.md#c-3-2)).

**Quellen:** keine amtliche Quelle; Grundlage ist das Leistungsziel des Projekts: ein Lauf unter 100 ms.

**Verworfene Alternativen:**

- Kein Ziel für die Rechenzeit: Langsame Teile fielen erst auf, wenn Webseite oder Sensitivität sie brauchen, und ein
  Umbau wäre dann teuer.
- Vorgerechnete Ergebnisse statt eines schnellen Kerns: Die Regler wären auf ein Raster festgelegter Werte beschränkt.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `run` in `src/ahv_model/model.py`; die Module rechnen mit Feldern von numpy über Jahr, Geschlecht und
Alter.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_demography_model.py` (`test_full_run_takes_less_than_100_ms`: bester von fünf Läufen des
Basisfalls unter 0,1 Sekunden; Marke `performance`).

**Festgelegt von:** der KI (Claude).

<a id="g-3-5"></a>

## G-3.5 Zwischengrössen für die Nachrechnung

**Frage:** Wie lässt sich ein Stichjahr ohne Code nachrechnen?

**Entscheid:** `run()` gibt neben den Endresultaten alle Zwischengrössen aus, damit ein Stichjahr mit Methodenbericht,
Parametern und Daten in einer Tabellenkalkulation nachgerechnet werden kann.

1. Die Jahrestabelle (`Results.yearly`) enthält die zusammengefassten Grössen aller Module, die Module A bis C
   zusätzlich ihre Werte nach Jahr, Geschlecht und Alter.
2. `uv run ahv run --csv <Datei>` schreibt die Jahrestabelle eines Szenarios in eine Datei.

**Begründung:** Eine unabhängige Nachrechnung ist die stärkste Prüfung eines Modells, das keine zweite, unabhängig
gebaute Fassung hat. Sie gelingt aber nur, wenn man nicht nur das Endergebnis vergleichen kann, sondern jeden
Zwischenschritt: Weicht die Nachrechnung beim Fonds ab, soll man sehen, ob es an den Beiträgen, an den Renten oder am
Anlageergebnis liegt. Darum gibt `run()` jede Zwischengrösse aus, die eine Gleichung des Methodenberichts erzeugt. Wer
nachrechnet, braucht nur Methodenbericht, Parameter und Daten, keinen Blick in den Code; so findet die Nachrechnung
auch Fehler, die im Code und in seiner Beschreibung gleich falsch wären. Diese Prüfung ist eine eigene Stufe der
Validierung (Kapitel «Validierung», Stufe 5).

**Quellen:** keine amtliche Quelle; Grundlage sind der Grundsatz des Projekts, dass sich ein Stichjahr von Hand
nachrechnen lässt, und Stufe 5 der Validierung (Kapitel «Validierung»).

**Verworfene Alternativen:**

- Nur Endresultate ausgeben: Eine Abweichung in der Nachrechnung liesse sich keinem Schritt zuordnen.
- Zwei unabhängig gebaute Modelle: doppelter Aufwand, siehe
  [Entscheid G-3.3 (Werkzeuge)](G-3-technik-und-aufbau.md#g-3-3).

**Wirkung:** keine auf die Kernzahlen. Sie macht jede Kernzahl Schritt für Schritt nachprüfbar.

**Im Modell:** Klasse `Results` in `src/ahv_model/model.py` (Felder `yearly`, `demography`, `labour`, `benefits`);
Befehl `uv run ahv run --csv` (`src/ahv_model/cli.py`).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_demography_model.py` (`test_run_gives_every_intermediate_quantity`). Die Nachrechnung eines
Stichjahres ohne Code steht mit ihrem Ergebnis auf der Seite «Qualitätssicherung», die mit der Veröffentlichung
dazukommt ([Entscheid G-4.8 (Qualitätssicherung am Endstand)](G-4-pruefung-und-freigabe.md#g-4-8)).

**Festgelegt von:** der KI (Claude).
