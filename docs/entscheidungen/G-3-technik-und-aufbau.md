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
8. Webseite: statische Dateien, gebaut mit markdown-it-py und latex2mathml; im Browser rechnet der Kern mit Pyodide
   ([Entscheid G-3.6 (Webseite)](G-3-technik-und-aufbau.md#g-3-6)).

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

Die Webseite braucht wenig: Ihr Bau wandelt Texte in Markdown mit markdown-it-py in Seiten und Formeln mit
latex2mathml in MathML um, das Browser ohne weitere Datei anzeigen. Im Browser laufen einfache Skripte ohne
Framework und ohne Bündelung, damit jede Datei der Seite lesbar bleibt. Ihre Grafiken zeichnet die Seite selbst als
SVG und nicht mit Plotly; die Gründe und die Wahl von Pyodide für das Rechnen im Browser stehen bei
[Entscheid G-3.6 (Webseite)](G-3-technik-und-aufbau.md#g-3-6).

**Quellen:** keine amtliche Quelle; Grundlage ist die Wahl der Werkzeuge des Projekts. Vorbild sind offene
Politikmodelle der *Policy Simulation Library* und Replikationspakete nach dem Standard ökonomischer
Fachzeitschriften.

**Verworfene Alternativen:**

- Rechenkern in TypeScript: schnell im Browser, aber Fachleute an Instituten prüfen ihn seltener.
- Zwei unabhängig gebaute Modelle zum Vergleich: doppelter Aufwand. Stattdessen lässt sich ein Stichjahr ohne Code
  nachrechnen ([Entscheid G-3.5 (Zwischengrössen für die Nachrechnung)](G-3-technik-und-aufbau.md#g-3-5)).
- Plotly auch auf der Webseite: dieselbe Bibliothek wie im Bericht, aber eine grosse Datei für wenige Liniengrafiken,
  und Herkunft je Zahl, Bedienung mit der Tastatur und Tabelle je Grafik müsste die Seite trotzdem selbst bauen.
- Actions über ihren Versionsnamen (`@v7`): Der Name lässt sich verschieben, ohne dass es im Repo auffällt.
- Quarto über die Action `quarto-dev/quarto-actions/setup`: Sie lädt das Paket ohne Prüfung der Prüfsumme.
- Ein Dienst, der neue Stände selbst als Pull Request vorschlägt: Er öffnete selbst Pull Requests; neue Stände kommen
  wie jede Änderung von Hand.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `pyproject.toml` (Abhängigkeiten, Einstellungen von ruff, pyright und pytest), `uv.lock`,
`.devcontainer/`, `.pre-commit-config.yaml`, `.github/workflows/ci.yml` (Actions mit Commit, `QUARTO_SHA256`),
`docs/_quarto.yml`; für die Webseite die Gruppe `web` in `pyproject.toml` und
`web/pyodide.json`.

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

<a id="g-3-6"></a>

## G-3.6 Webseite

**Frage:** Wie kommen die Zahlen des Modells auf die Webseite?

**Entscheid:** Die Webseite besteht aus statischen Dateien: Sie liest ihre Zahlen aus einem Export des Modells, zeigt
zu jeder Zahl Quelle und Entscheid und rechnet eigene Einstellungen im Browser mit dem unveränderten Python-Kern.

1. Die Webseite rechnet mit demselben Kern ([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)); sie
   hat keine eigenen Formeln.
2. Der Export ruft `run` für die drei Szenarien und für die Szenariodateien auf und schreibt zu jeder Zahl ihre Quellen
   und die Kürzel ihrer Entscheide.
3. Ihre Regler haben die Bereiche der Parameter
   ([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)).
4. Im Browser läuft der Kern mit Pyodide, einer Fassung von Python für den Browser. Massgebend bleiben die Zahlen aus
   dem Repo; der Rechner prüft bei jedem Start, dass er die veröffentlichten Zahlen des Basisfalls trifft.
5. Die Seite liefert alle ihre Dateien selbst aus: keine Cookies, keine Zählung der Besuche, nichts von fremden Servern.
6. Ihre Grafiken zeichnet die Seite selbst als SVG, und ihre Texte stehen in einem eigenen Katalog je Sprache
   ([Entscheid G-2.2 (Textkatalog und Übersetzung)](G-2-sprachen-und-texte.md#g-2-2)).

**Begründung:** Die Webseite soll jede Annahme per Regler veränderbar machen und dabei nachvollziehbar bleiben. Das
gelingt nur, wenn sie keine eigenen Formeln hat: Jede Zahl, die sie zeigt, muss aus dem geprüften Kern kommen und auf
ihre Quelle und ihren Entscheid verweisen. Die festen Anker der Entscheide machen das möglich
(`docs/entscheidungen/`, zum Beispiel `#c-2-1`). Die Kürzel, die die Seite von Hand nennt, sind an den Titel ihres
Entscheids gebunden (`web/decisions.yaml`): Steht ein Kürzel im Katalog für einen anderen Entscheid, bricht der Bau der
Seite ab, statt dass eine Zahl auf den falschen Entscheid zeigt.

Der Kern läuft im Browser und nicht auf einem Server. Die Seite lädt dazu den Code aus `src/ahv_model/`, die Parameter
und die Tabellen, wie sie im Repo liegen. Dafür sprechen drei Gründe. Die Seite braucht keinen Server, der rechnet: Sie
kostet im Betrieb nichts, und viele Besuche zur selben Zeit bremsen sie nicht. Jede Einstellung bleibt auf dem Gerät
der Person, die rechnet; nichts wird gesendet. Und es rechnet derselbe Code, den die Tests prüfen. Ein Lauf dauert im
Browser 0,12 bis 0,25 Sekunden (Messung), die Regler reagieren also ohne spürbare Wartezeit
([Entscheid G-3.4 (Rechenzeit)](G-3-technik-und-aufbau.md#g-3-4)).

Der Preis sind der Start und die letzte Stelle. Der Rechner lädt einmal rund 23 MB und braucht rund 25 Sekunden bis
zum ersten Ergebnis (Messung); geladen wird erst, wenn jemand den Rechner startet, alle anderen Seiten brauchen das
nicht. Und Pyodide bringt andere Versionen von Python, numpy und pandas mit als das Repo. Die Zahlen im Browser
stimmen darum nicht Bit für Bit mit dem Repo überein: Die grösste gemessene relative Abweichung ist 3,8 · 10⁻¹² (Basis,
Tief und Hoch, alle Spalten und Jahre). Massgebend sind darum die Zahlen aus dem Repo. Der Rechner vergleicht bei jedem
Start die Werte des Basisfalls mit den veröffentlichten und rechnet nur, wenn keiner um mehr als 10⁻⁹ relativ abweicht.

Die Seite zeichnet ihre Grafiken selbst, weil jede Zahl einer Grafik ihre Herkunft zeigen, mit der Tastatur
erreichbar sein und auch als Tabelle stehen soll; eine Bibliothek für Grafiken müsste dafür ebenso angepasst werden
und käme als grosse Datei dazu. Die Stelle, an der die Seite rechnen lässt, ist eine einzige Datei
(`web/static/js/rechenkern.js`); eine Rechen-API liesse sich dort später anschliessen, ohne die Seite umzubauen.

**Quellen:** keine amtliche Quelle; Grundlage ist das Ziel, dass die Regler sofort reagieren. Die Messungen
stehen in `web/README.md` (Abschnitt «Rechnen im Browser»), die Fassung von Pyodide und die Prüfsummen ihrer Dateien
in `web/pyodide.json`.

**Verworfene Alternativen:**

- Eigene Rechnung im Frontend, etwa nachgebaut in TypeScript: Jede Formel stünde zweimal, und die Zahlen könnten vom
  geprüften Kern abweichen.
- Eine Rechen-API (FastAPI in einem Container, Hosting in der Schweiz): Die Zahlen wären Bit für Bit die des Repos, und
  der Rechner startete sofort. Sie braucht aber einen Server, der dauernd läuft, gewartet wird und Anfragen begrenzt,
  und jede Einstellung verliesse das Gerät.
- Vorgerechnete Ergebnisse je Regler: Die Regler wären auf ein Raster beschränkt und liessen sich nicht kombinieren.
- Dateien der Laufzeit oder Schriften von einem fremden Server laden: Jeder Besuch würde dort sichtbar.

**Wirkung:** keine auf die Kernzahlen. Die Seite zeigt die Zahlen des Laufs im Repo; nur eigene Einstellungen rechnet
der Browser, mit der oben genannten Abweichung in der letzten Stelle.

**Im Modell:** `src/ahv_model/web_export.py` (Export `site_data`, Rechnung der Regler `calculate`; beide rufen `run`
in `src/ahv_model/model.py` auf). Die Seite liegt in `web/`: Bau `build.py`, lokaler Server `serve.py`, Texte
`texts/de/`, Auswahl der Regler `sliders.yaml`, Rechnen im Browser `static/js/rechen-worker.js` und
`static/js/rechenkern.js`, Laufzeit `pyodide.json` und `fetch_pyodide.py`. Anleitung: `web/README.md`.

**Regler:** Die Webseite zeigt die Regler der Parameter; die Entscheidung selbst hat keinen.

**Geprüft:** `tests/test_web_export.py`: Die exportierten Zahlen sind für jeden Lauf Bit für Bit die von `run`, die
Regler nehmen genau an, was das Modell annimmt, und jede Zahl nennt Quellen und Entscheide, die es gibt.
`tests/test_web_site.py`: Jeder Verweis und jeder Anker der gebauten Seite führt ans Ziel, keine Datei kommt von einem
fremden Server, die Zahlen in den Texten sind die des Exports, jedes von Hand genannte Kürzel meint den Entscheid mit
diesem Titel, und das Paket für den Browser rechnet allein den Basisfall. Die Rechnung im Browser selbst prüft der
Selbsttest des Rechners bei jedem Start; sie läuft nicht in der CI.

**Festgelegt von:** der KI (Claude).
