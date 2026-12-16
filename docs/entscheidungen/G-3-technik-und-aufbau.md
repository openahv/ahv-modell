# G-3 Technik und Aufbau

Teil von [G Grundlagen und Arbeitsweise](README.md#g-grundlagen-und-arbeitsweise). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide beschreiben, wie
das Modell technisch gebaut ist: ein einziger Rechenkern, getrennte Schichten für Daten, Annahmen, Formeln und
Darstellung, die Werkzeuge, die Rechenzeit, die Ausgabe von Zwischengrössen, der Weg der Zahlen auf die Webseite und
warum OpenAHV einen eigenen Rechenweg hat, statt den Code des BSV zu übernehmen.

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

<a id="g-3-7"></a>

## G-3.7 Eigener Rechenweg statt Code des BSV

**Frage:** Das Bundesamt für Sozialversicherungen (BSV) hat Methodenbeschrieb und Code seines Basismodells der
AHV-Ausgaben veröffentlicht. Warum rechnet OpenAHV mit einem eigenen Rechenweg, statt diesen Code zu übernehmen?

**Entscheid:** OpenAHV rechnet mit einem eigenen, offenen Rechenweg und übernimmt vom BSV nur öffentlich beschriebene
Rechenregeln, je mit Entscheid und Fundstelle; den Code des BSV liest es zum Vergleich, führt ihn aber nicht aus.

1. Übernommen sind Regeln, die der Methodenbeschrieb des BSV begründet (erste Tabelle unten); jede steht mit ihrer
   Fundstelle in ihrem Entscheid.
2. Bewusst anders gerechnet ist, was OpenAHV erklären, an der Vergangenheit prüfen oder über 2040 hinaus rechnen muss
   (zweite Tabelle unten).
3. Die Zeiträume der Trends stehen vorab fest und werden nicht an der Vergangenheit optimiert, damit die Vergangenheit
   für die Prüfung frei bleibt
   ([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).
4. Die Finanzperspektiven des BSV sind Prüfmassstab, nicht Vorlage
   ([Entscheid D-4.3 (Basisfall mit den veröffentlichten Annahmen)](D-4-abgleich-mit-dem-bsv.md#d-4-3)).
5. Der Code des BSV liegt nicht im Repo und wird nicht weitergegeben; Texte zitieren daraus nur Skript, Zeile und
   Zweck.

**Begründung:** Die Frage stellt sich jeder, der OpenAHV prüft: Warum ein eigenes Modell, wenn das BSV seinen Code
veröffentlicht? Die Antwort hat vier Teile: was der Code abdeckt, was er nicht abdeckt, unter welchen Bedingungen er
steht und was ein eigener Rechenweg für die Prüfung leistet. Dazu kommt, was OpenAHV vom BSV übernommen hat und wo es
bewusst anders rechnet.

*Was das BSV veröffentlicht.* Auf seiner Seite zu den Finanzen der AHV, im Abschnitt «Modellbeschreibung und technische
Dokumentation (Stand 2025)», veröffentlicht das BSV zwei Dateien: den Methodenbeschrieb zum Basismodell der
AHV-Ausgaben (PDF, datiert 30.9.2025) und den Code des Berechnungsprogramms (ZIP mit Skripten in der Programmiersprache
R und den Eingabedaten). Das BSV hat das Basismodell 2024 entwickelt, nach dem Grundsatz «simpel, robust und offen»:
Daten und Code sind öffentlich, und der Code ist ausführlich kommentiert, damit ein breites Publikum die Ergebnisse
mit angemessenem Aufwand nachvollziehen kann (Methodenbeschrieb, S. 2). Das ist eine wertvolle Grundlage für jedes
unabhängige Modell, und OpenAHV nutzt sie.

*Was der Code rechnet und was nicht.* Der Code projiziert die Ausgaben der Finanzperspektiven 2025, vom Basisjahr 2024
bis 2040 (`scripts/model/1_initialize_parameters.R`, Zeile 40). Einnahmen, Anlageergebnis und Fonds rechnet er nicht.
Drei Teile kommen als fertige Zahlenreihen aus Rechnungen, deren Code nicht im Paket liegt:

- die Witwen- und Witwerrenten aus einem ergänzenden Modell des BSV (Eingabe in `1_initialize_parameters.R`,
  Zeilen 19–21, eingesetzt in `5_reference_projection.R`, Zeilen 105–115); die Methode beschreibt der Anhang des
  Methodenbeschriebs (S. 21 und 26–28);
- die Mehrkosten von AHV 21 ohne die Erhöhung des Referenzalters, aus einem internen Modell nach Jahrgängen
  (`1_initialize_parameters.R`, Zeilen 32–35, aufgeschlagen in `5_reference_projection.R`, Zeilen 148–155;
  Methodenbeschrieb, S. 9 und 20–21);
- die künftige Minimalrente: Sie ist eine Eingabe, abgeleitet aus den Prognosen von Löhnen und Preisen
  (`2_prepare_inputs.R`, Zeilen 103–109; Methodenbeschrieb, S. 4); den Mischindex der Rentenanpassung rechnet der Code
  nicht.

Wer den Code übernähme, hätte diese drei Teile als feste Zahlen. Ein Regler auf Löhne, Preise oder Referenzalter
könnte sie nicht bewegen, und nach 2040 gäbe es sie nicht. OpenAHV rechnet Ausgaben, Einnahmen und Fonds bis 2130, und
jede Annahme mit einem Regler soll alle Teile bewegen, die von ihr abhängen
([Entscheid Q-2.10 (Regler und Reglerbereiche)](Q-2-parameter.md#q-2-10)).

*Unter welchen Bedingungen der Code steht.* Das Paket enthält keinen Lizenzhinweis. Damit gelten die Bedingungen des
Bundes: Wer Inhalte von den Webseiten der Bundesbehörden kopiert und weitergibt, braucht vorher deren schriftliche
Zustimmung (admin.ch, Seite «Rechtliches»; [Entscheid Q-1.6 (Nutzungsbedingungen)](Q-1-quellen.md#q-1-6)).
OpenAHV steht unter offenen Lizenzen, damit alle den ganzen Code weitergeben und verändern dürfen
([Entscheid G-1.2 (Lizenzen)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-2)); Code des BSV dürfte darin nicht
stehen. Das Quellenverzeichnis führt das ZIP darum nur als Verweis, ohne Datei. Es enthält neben Skripten und Daten
auch Arbeitsdateien des Editors, die nicht zur Dokumentation gehören.

*Was ein eigener Rechenweg für die Prüfung leistet.* Ein eigener Rechenweg kann Fehler einer amtlichen Projektion
finden; übernommener Code übernimmt sie. Der Fehler der Finanzperspektiven von 2024 lag in zwei Formeln des damaligen
Berechnungsprogramms des BSV; das Basismodell ist eines der zwei Modelle, die das BSV danach zwischen Ende Juni und
Ende August 2024 entwickelt hat (Hintergrunddokument vom 16.9.2024, S. 1). Ob OpenAHV dieser Fehler passiert wäre,
prüft ein eigener Test ([Entscheid V-4.1 (Test zum Fehler von 2024)](V-4-der-fehler-von-2024.md#v-4-1)). Auch
sorgfältig gebaute Modelle haben kleine Fehler, und gefunden werden sie von einem zweiten Blick: Die externe
Expertise zum Gesamtmodell ATLAS, mit dem das BSV die Finanzperspektiven 2026 rechnet, fand im Code der Beitragsseite
das Referenzalter der Frauen als Stufe von 64 auf 65 statt in den Schritten von AHV 21; das BSV nennt die Wirkung
klein und übernimmt die Korrektur (Expertise, S. 19). OpenAHV soll ein solcher zweiter Blick sein: ein Modell, das
sich am BSV misst ([D-4 Abgleich mit dem BSV](D-4-abgleich-mit-dem-bsv.md)), ohne von dessen Code abzustammen.

*Was OpenAHV vom BSV übernommen hat.* Wo der Methodenbeschrieb eine Regel begründet und nichts dagegen spricht, rechnet
OpenAHV wie das BSV:

| Regel | Entscheid | Fundstelle im Methodenbeschrieb |
|---|---|---|
| Bezugsquoten nach Alter bleiben auf dem Stand des letzten beobachteten Jahres und wandern mit dem Referenzalter | [Entscheid C-1.2 (Bezugsquoten nach Alter)](C-1-rentenalter-und-rentenbezug.md#c-1-2) | S. 10–11, Gleichung (2.1); S. 20–21 |
| Trend der Neurente in ersten Differenzen, damit er am letzten Wert ansetzt | [Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5), [Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6) | S. 13, Gleichung (2.3) |
| Renten eines Jahres als Rentensumme im Dezember mal zwölf | [Entscheid C-5.1 (Renten eines Jahres: Dezember mal zwölf)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-1) | S. 4 |
| 13. Altersrente ohne die Renten derer, die im Lauf des Jahres sterben | [Entscheid C-5.3 (13. Altersrente)](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3) | S. 20 |
| Witwerrenten nach dem Urteil des EGMR: Zugang ab 2023, der den Todesfällen folgt | [Entscheid C-2.3 (Witwerrenten nach dem Urteil des EGMR)](C-2-hinterlassenen-und-kinderrenten.md#c-2-3) | S. 21 und 26–28 |

*Wo OpenAHV bewusst anders rechnet.*

| Frage | OpenAHV | Basismodell des BSV |
|---|---|---|
| Höhe der Renten | Durchschnittsrente je Jahrgang in Minimalrenten ([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1)) | Durchschnittsrente aller Renten eines Typs (Geschlecht, Wohnsitz, Rentenart), als Trend fortgeschrieben (S. 13) |
| Ausgaben neben den Renten | Hilflosenentschädigung und übrige Ausgaben als eigene Posten ([Entscheid C-7.1 (Hilflosenentschädigung)](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1), [Entscheid C-7.2 (Übrige Ausgaben)](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-2)) | ein Faktor auf die Rentensumme, geschätzt als «Zuwachs der Ausgaben = Faktor mal Zuwachs der Rentensumme» (S. 5–7, Gleichung (1.2)) |
| Zeiträume der Trends | vorab festgelegt und begründet ([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5), [Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6)) | per Kreuzvalidierung an der Vergangenheit gewählt (S. 13–20) |
| Bevölkerung | eigene Fortschreibung nach Alter und Geschlecht mit den Annahmen des BFS ([A-1 Fortschreibung der Bevölkerung](A-1-fortschreibung-der-bevoelkerung.md)) | Szenarien des BFS, an den beobachteten Rentenbestand angepasst (S. 9–11, Gleichung (2.1)) |
| Umfang | Ausgaben, Einnahmen und Fonds bis 2130, jede Annahme mit Regler | Ausgaben bis 2040 |

*Die Kreuzvalidierung des BSV.* Das Basismodell schreibt vier Grössen mit einem linearen Trend der letzten Jahre fort:
die Zahl der Renten im Ausland, die Durchschnittsrenten im Ausland und in der Schweiz (in Minimalrenten) und den
Faktor, der aus der Rentensumme die Gesamtausgaben macht; geschätzt wird jeweils in ersten Differenzen
(Methodenbeschrieb, S. 5 und 13, Gleichungen (1.2), (2.2) und (2.3)). Offen ist je nur, wie viele Jahre ein Trend
zurückschaut; der Methodenbeschrieb nennt diese Zahlen «Trendpunkte» (S. 13, Gleichung (2.4)). Zugelassen sind je
vier bis sechs Jahre (`1_initialize_parameters.R`, Zeile 74), zusammen 81 Kombinationen (`4_cross-validation.R`,
Zeilen 24–26; Methodenbeschrieb, S. 19). Für jede Kombination rechnet das Modell von früheren Startjahren aus zehn
Jahre voraus (`1_initialize_parameters.R`, Zeile 79), in einem Fenster, das Jahr für Jahr weiterrückt
(`4_cross-validation.R`, Zeilen 43–132), und vergleicht die Gesamtausgaben mit dem Ist. Der Fehler ist die absolute
Abweichung, abgezinst mit der Teuerung plus 2 Prozentpunkte, damit frühe Fehler schwerer wiegen (Zeilen 137–154;
Methodenbeschrieb, S. 18–19, Gleichungen (2.7) und (2.8)). Gewählt wird die Kombination mit dem kleinsten mittleren
Fehler (Zeilen 165–179; Gleichungen (2.9) bis (2.11)). Die Probe beginnt 2005: Laut Kommentar im Skript und
Methodenbeschrieb sind die Ausgaben davor wegen der Erhöhung des Referenzalters der Frauen mit der 10. AHV-Revision
für die Prüfung ungeeignet; das Skript bestimmt das Jahr mit einem Test auf einen Strukturbruch (Zeilen 5–15;
Methodenbeschrieb, S. 19, Fussnote 8). Im veröffentlichten Paket ist der Schritt ausgeschaltet, um Rechenzeit zu
sparen (`1_initialize_parameters.R`, Zeile 69; `0_run_basismodell.R`, Zeilen 31–38); die Projektion liest die
gespeicherte Wahl eines früheren Laufs (`5_reference_projection.R`, Zeilen 5–14).

Kreuzvalidierung ist eine verbreitete, anerkannte Methode der Statistik. Gibt es keine klare Theorie dafür, wie weit
ein Trend zurückschauen soll, entscheidet sie nachvollziehbar und ohne Willkür, was in der Vergangenheit nachweislich
am besten funktioniert hätte; der Methodenbeschrieb begründet das ausdrücklich (S. 14). Der Unterschied zu OpenAHV
liegt im Zweck. Wer eine Wahl an der Vergangenheit optimiert, kann dieselbe Vergangenheit nicht mehr als unabhängigen
Test nutzen. Zur Fassung von 2024 schreibt das BSV selbst, die Zahl der Datenpunkte sei so gewählt worden, dass die
Projektionen der Vergangenheit so nah wie möglich an den beobachteten Daten liegen; die projizierten Ausgaben 2010 bis
2023 lagen im Mittel etwa 0,5 Prozent neben dem Ist (Hintergrunddokument vom 16.9.2024, S. 1). Diese Zahl zeigt, wie
gut die gewählte Kombination die Probe trifft. Ein unabhängiger Test ist sie nicht, weil sie das beste Ergebnis unter
den geprüften Wahlen ist, gemessen an derselben Probe. Der Methodenbeschrieb nennt beide Zwecke, die Trendpunkte
festzulegen und die Qualität des Modells zu messen (S. 14); mit denselben Daten lassen sich nicht beide unabhängig
erfüllen.

OpenAHV braucht genau diesen unabhängigen Test: die Rückrechnung 2015 bis 2025
([V-2 Rückrechnung 2015 bis 2025](V-2-rueckrechnung-2015-bis-2025.md)), die Prognose mit dem damaligen Wissen
([V-3 Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md)) und den Test zum Fehler von 2024
([Entscheid V-4.1 (Test zum Fehler von 2024)](V-4-der-fehler-von-2024.md#v-4-1)). Darum legt es die Zeiträume vorher
fest und begründet sie mit Logik und Daten, nicht mit dem besseren Treffer: fünf Jahre für die Neurente, eine
Ausgleichsgerade seit 2015 für die Renten im Ausland
([Entscheid C-3.5 (Neurente bis 2040)](C-3-hoehe-der-altersrenten.md#c-3-5),
[Entscheid C-3.6 (Wie Trends gerechnet werden)](C-3-hoehe-der-altersrenten.md#c-3-6)). Kurz: Das BSV nutzt die
Vergangenheit zum Einstellen, OpenAHV zum Prüfen. Beides ist legitim. Der Weg von OpenAHV ist strenger für die
Glaubwürdigkeit der Prüfung; der Weg des BSV trifft vielleicht etwas genauer.

*Renten je Jahrgang statt Durchschnitt aller Renten.* Das BSV verlängert den Trend der Durchschnittsrente aller Renten
eines Typs (Methodenbeschrieb, S. 3 und 13; `5_reference_projection.R`, Zeilen 43–57). Das ist einfach und robust: Es
braucht eine Zahl je Typ und Jahr, und kleine Änderungen der Daten ändern das Ergebnis wenig (S. 2). Verschiebungen in
der Zusammensetzung stecken dann aber unsichtbar im Trend, zum Beispiel wenn neue Rentnerinnen und Rentner kürzere
Beitragszeiten haben oder wenn die Jahrgänge der Babyboomer älter werden und ihr Gewicht im Bestand wächst. Der Trend
zeigt, dass sich der Durchschnitt ändert, aber nicht, warum.

OpenAHV führt die Durchschnittsrente je Jahrgang
([Entscheid C-3.1 (Renten je Jahrgang in Minimalrenten)](C-3-hoehe-der-altersrenten.md#c-3-1) bis
[Entscheid C-3.8 (Altersfaktor des Bestands)](C-3-hoehe-der-altersrenten.md#c-3-8)). Ein Jahrgang tritt mit seiner
Neurente ein; danach ändert sich seine Rente nur noch mit dem Altersfaktor. Der Durchschnitt des Bestands ergibt sich
aus der Mischung der Jahrgänge. So sieht man, warum er sich ändert: weil neue Jahrgänge andere Renten mitbringen, weil
sich die Altersstruktur verschiebt oder weil das Referenzalter steigt. Das ist besser erklärbar, und bei einem
Zeitraum bis 2130 ist es auch sinnvoller: Bis dann wechselt der ganze Bestand, und ein Trend des Durchschnitts aus
wenigen Jahren hätte dafür keine Begründung.

Bis 2040 liegen die Ergebnisse nahe beieinander: Mit dem Startbestand des BFS-Szenarios liegen die Ausgaben von
OpenAHV in allen 15 Jahren innerhalb ±1 Prozent der Finanzperspektiven des BSV, am weitesten 2032 mit −0,95 Prozent
([Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1), Feld «Wirkung»).
Dieser Vergleich gilt den Finanzperspektiven 2026, die das BSV mit dem Gesamtmodell ATLAS gerechnet hat, nicht dem
Basismodell von 2025. Der Gewinn der Bauweise je Jahrgang liegt bis 2040 darum weniger in anderen Zahlen als darin,
dass man das Ergebnis erklären und prüfen kann.

**Quellen:**

- `bsv_basismodell_2025_methodenbeschrieb` (BSV, Methodenbeschrieb zum Basismodell der AHV-Ausgaben), Fundstelle:
  S. 2 (Grundsatz «simpel, robust und offen»), S. 3–7 (Gleichungen (1.1) und (1.2): Gesamtausgaben als Faktor mal
  Rentensumme, Dezember mal zwölf), S. 9–11 (Daten, Bezugsquoten, Gleichung (2.1)), S. 13–14 (Gleichungen (2.2) bis
  (2.4), Trendpunkte, Begründung der Kreuzvalidierung), S. 18–20 (Gleichungen (2.6) bis (2.11), vier bis sechs
  Trendpunkte, 81 Kombinationen, Beginn 2005 in Fussnote 8), S. 20–21 (13. Altersrente, AHV 21, Witwerrenten),
  S. 26–28 (Anhang Witwerrenten).
- `bsv_basismodell_2025_code` (BSV, Code des Berechnungsprogramms zum Basismodell der AHV-Ausgaben), Fundstellen im
  Ordner `basismodell_092025/scripts/model/`: `1_initialize_parameters.R`, Zeilen 19–23 und 32–35 (Eingaben
  Witwenrenten, Minimalrente, AHV 21), Zeile 40 (Zeitraum 2024–2040), Zeilen 66–79 (Kreuzvalidierung: Schalter, vier
  bis sechs Jahre, Fehlermass, zehn Jahre); `2_prepare_inputs.R`, Zeilen 103–109 (Minimalrente als Eingabe);
  `4_cross-validation.R`, Zeilen 5–15 (Beginn der Probe), 24–26 (Kombinationen), 43–132 (Fenster), 137–154 (Fehler,
  abgezinst), 165–183 (Wahl und Speicherung); `5_reference_projection.R`, Zeilen 5–14 (gespeicherte Wahl), 43–57
  (Durchschnittsrente in der Schweiz), 105–115 (Witwenrenten), 126–146 (Faktor auf die Rentensumme), 148–155 (AHV 21).
- `bsv_hintergrund_interne_modelle_2024` (BSV, Hintergrunddokument «Interne Modelle zur Projektion der Ausgaben der
  AHV», 16.9.2024), Fundstelle: S. 1 (zwei Formeln im Berechnungsprogramm; Basismodell aus öffentlichen Informationen;
  Zahl der Datenpunkte so gewählt, dass die Projektionen der Vergangenheit möglichst nah an den Beobachtungen liegen;
  Ausgaben 2010–2023 im Mittel etwa 0,5 Prozent daneben), S. 2 (Zahl der Datenpunkte nach diesem Verfahren reduziert).
- `bss_expertise_atlas_2026` (BSS, externe Expertise des revidierten AHV-Gesamtmodells für das BSV), Fundstelle:
  S. 19 (Skript `mod_beitragssumme`: Referenzalter der Frauen als Stufe; Rückmeldung des BSV).
- `bsv_fp_2026_veraenderungsanalyse` (BSV, AHV-Finanzperspektiven: 2026 gegenüber 2025), Fundstelle: S. 2 (Wechsel
  vom Basismodell zum Gesamtmodell ATLAS).

**Verworfene Alternativen:**

- Den Code des BSV übernehmen und erweitern: keine Erlaubnis zur Weitergabe, nur Ausgaben bis 2040, drei Teile als
  fertige Reihen ohne Code, und jeder Fehler des Codes wäre auch einer von OpenAHV.
- Den Code des BSV als Eingabe laufen lassen und nur Einnahmen und Fonds selbst rechnen: Das Paket darf nicht
  weitergegeben werden, die fertigen Reihen liessen sich mit keinem Regler bewegen, und nach 2040 gäbe es keine
  Ausgaben.
- Ganz ohne Bezug zum BSV bauen: Man verlöre öffentlich begründete Rechenregeln und den Abgleich mit den
  Finanzperspektiven ([D-4 Abgleich mit dem BSV](D-4-abgleich-mit-dem-bsv.md)).
- Die Zeiträume der Trends wie das BSV per Kreuzvalidierung wählen: Die Vergangenheit stünde dann nicht mehr als
  unabhängiger Test zur Verfügung
  ([Entscheid V-1.3 (Die Vergangenheit prüft, sie eicht nicht)](V-1-grundsaetze.md#v-1-3)).

**Wirkung:** keine auf die Kernzahlen; der Entscheid legt die Bauweise fest, nicht einen Wert. Wie nahe die Ausgaben
bis 2040 an den Finanzperspektiven 2026 liegen, zeigt
[Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1) (gerechnet von
`uv run ahv build-docs`). Einen Vergleich mit den Ausgaben des Basismodells von 2025 rechnet kein Lauf im Repo; er
wäre ein anderer Jahrgang der Finanzperspektiven und kein Prüfmassstab.

**Im Modell:** der ganze Rechenweg, `run` in `src/ahv_model/model.py`
([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)); die übernommenen Regeln stehen mit Parametern
und Funktionen in ihren Entscheiden (erste Tabelle). In `data/sources.yaml` die Quellen
`bsv_basismodell_2025_methodenbeschrieb`, `bsv_basismodell_2025_code` (nur Verweis, ohne Datei) und
`bsv_hintergrund_interne_modelle_2024` (ohne Kopie im Repo).

**Regler:** nein, ein Grundsatz der Bauweise.

**Geprüft:** Die Fundstellen im Code sind an der Fassung mit der Prüfsumme in `data/sources.yaml` gelesen, die
Stellen im Methodenbeschrieb und im Hintergrunddokument an den Originaldateien. `uv run ahv check` prüft, dass in
`data/raw/` keine Datei ohne Quelle liegt; das ZIP des BSV hat keinen Eintrag `file`. Die Ausgaben gegen die
Finanzperspektiven prüft `tests/test_benefits_model.py` (`test_expenditure_against_the_bsv`), die Prüfung an der
Vergangenheit `tests/test_hindcast.py` und `tests/test_hindcast_report.py`.

**Festgelegt von:** dem Projekt OpenAHV.
