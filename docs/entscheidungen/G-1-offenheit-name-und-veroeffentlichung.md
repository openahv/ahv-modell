# G-1 Offenheit, Name und Veröffentlichung

Teil von [G Grundlagen und Arbeitsweise](README.md#g-grundlagen-und-arbeitsweise). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide regeln, unter
welchem Namen und welcher Lizenz OpenAHV erscheint, wer es herausgibt, was das öffentliche Repo enthält, wann es
öffentlich wird und wie es danach weiterentwickelt wird. Sie betreffen keine Zahl des Modells, aber jede Person, die
das Modell nutzt, zitiert, prüft oder verändert.

<a id="g-1-1"></a>

## G-1.1 Name und Namensschutz

**Frage:** Unter welchem Namen erscheint das Modell, und wer darf diesen Namen tragen?

**Entscheid:** Das Modell heisst OpenAHV (französisch OpenAVS), und veränderte Fassungen dürfen nicht unter diesem
Namen auftreten.

1. Der Name gilt für die Organisation auf GitHub, das Repo, die Zitierweise und die Webseite.
2. Der Namensschutz steht im README im Abschnitt «Name».

**Begründung:** Der Name sagt in einem Wort, worum es geht: ein offenes Modell der AHV. Er nennt keine Partei, keine
Firma und keine Jahreszahl und veraltet darum nicht, wenn sich der Projektionshorizont verschiebt. Er funktioniert
gleich gut als Name einer Organisation, einer Domain und in einem Literaturverzeichnis. Die französische Form
OpenAVS steht für die Fassung in der Romandie bereit.

Der Namensschutz wirkt neben der Lizenz des Codes ([Entscheid G-1.2 (Lizenzen)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-2)).
Die Lizenz verlangt, dass eine veränderte Fassung ihren Code offenlegt; sie verhindert aber nicht, dass jemand
Ergebnisse einer veränderten Fassung als «Ergebnisse von OpenAHV» zeigt. Wer eine Zahl unter dem Namen OpenAHV liest,
soll sich darauf verlassen können, dass sie aus der veröffentlichten Fassung stammt, deren Annahmen und Entscheide im
Repo begründet sind. Veränderte Fassungen sind ausdrücklich erlaubt, nur eben unter einem anderen Namen.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid. Der Wortlaut steht im README (Abschnitt
«Name»).

**Verworfene Alternativen:**

- «offene-ahv»: beschreibend, aber weniger einprägsam und als Name einer Organisation verwechselbar.
- «ahv2130»: veraltet, sobald sich der Horizont der Projektion verschiebt.
- Kein Namensschutz: Eine still veränderte Fassung könnte unter demselben Namen andere Zahlen zeigen.

**Wirkung:** keine auf die Kernzahlen. Der Name macht Zitate und Verweise eindeutig.

**Im Modell:** kein Parameter. Der Name steht in `README.md`, `CITATION.cff` (Titel) und `pyproject.toml`
(Beschreibung des Pakets).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** kein Test. Die Prüfliste zur Veröffentlichung
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4)
verlangt eine vollständige `CITATION.cff` und ein README für Aussenstehende; den Namensschutz nennt das README im
Abschnitt «Name».

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-2"></a>

## G-1.2 Lizenzen

**Frage:** Wer darf Code, Texte und Daten von OpenAHV verwenden, und unter welchen Bedingungen?

**Entscheid:** Der Code steht unter der AGPL-3.0-or-later, Dokumentation, Grafiken und aufbereitete Daten unter
CC BY 4.0, und Rohdaten behalten die Bedingungen ihrer Quelle.

1. `LICENSE` enthält die Lizenz des Codes, `LICENSE-docs` die Lizenz für `docs/`, die Grafiken, `data/processed/`, `parameters/` und
   `web/texts/`. Was wozu gehört, steht im ersten Absatz von `LICENSE-docs` und im README.
2. Jede Quelle in `data/sources.yaml` nennt ihre Nutzungsbedingungen im Pflichtfeld `license`.
3. Die aufbereiteten Parameter in `parameters/` stehen unter CC BY 4.0, wie die aufbereiteten Daten.
4. Die Webseite folgt derselben Teilung: Ihr Code (`web/`, `src/ahv_model/web_export.py`) steht unter der
   AGPL-3.0-or-later wie der übrige Code, ihre Texte (`web/texts/`) unter CC BY 4.0 wie die Dokumentation.
5. Offen ist die Lizenz der Referenzwerte und Prognosen in `validation/`. Das Projekt muss sie noch festlegen
   ([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4).

**Begründung:** OpenAHV soll prüfbar bleiben, auch in veränderter Form. Die AGPL verlangt von allen, die eine
veränderte Fassung öffentlich betreiben, dass sie deren Code offenlegen, und zwar auch dann, wenn die Fassung nur als
Webseite läuft und nie als Programm weitergegeben wird. Gerade das ist bei einem Rechenmodell mit Reglern der
wahrscheinlichste Fall. Hochschulen, Verwaltung und Fachleute können den Code trotzdem frei lesen, prüfen, ausführen
und weiterentwickeln. «or-later» erlaubt den Wechsel auf eine spätere Fassung der Lizenz ohne Rückfrage bei allen
Beteiligten.

Texte, Grafiken und aufbereitete Tabellen sollen möglichst breit verwendet werden, etwa in Medien, Vorträgen oder
Studien. CC BY 4.0 erlaubt das mit Namensnennung. Die Parameterdateien gehören dazu: Sie sind aufbereitete Werte mit
Quelle und Begründung, kein Programm, und wer eine Annahme zitiert oder eine Tabelle daraus übernimmt, soll das wie
bei den aufbereiteten Daten dürfen. Die Texte der Webseite sind Dokumentation in anderer Form, ihr Code ist Code:
Wer die Seite verändert betreibt, legt ihren Code offen, wie beim Modell. Rohdaten gehören nicht dem Projekt: Ihre Bedingungen legt der
Herausgeber fest, und das Modell übernimmt sie unverändert ([Entscheid Q-1.6 (Nutzungsbedingungen)](Q-1-quellen.md#q-1-6)).

**Quellen:** keine amtliche Quelle; Grundlage sind die Lizenztexte in `LICENSE` und `LICENSE-docs`. Die Bedingungen
der Rohdaten stehen je Quelle im Feld `license` von `data/sources.yaml`, zum Beispiel `ahvg_2026` (Fedlex, Erlass
des Bundes) oder `bfs_szenarien_2025_altersklassen` (BFS, «Freie Nutzung. Quellenangabe ist Pflicht»).

**Verworfene Alternativen:**

- MIT-Lizenz: erlaubt veränderte Fassungen, deren Code verborgen bleibt. Das widerspricht dem Ziel der Prüfbarkeit.
- GPL ohne Affero-Klausel: Wer eine veränderte Fassung nur als Webseite betreibt, müsste den Code nicht offenlegen.
- Eine einzige Lizenz für alles: Code und Texte brauchen verschiedene Regeln, und Rohdaten kann das Projekt nicht
  selbst lizenzieren.

**Wirkung:** keine auf die Kernzahlen. Die Lizenz bestimmt, wie andere das Modell weiterverwenden dürfen.

**Im Modell:** kein Parameter. Feld `license` in `pyproject.toml` und `CITATION.cff`; Feld `license` jeder Quelle
(Klasse `Source` in `src/ahv_model/sources.py`).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `uv run ahv check` weist eine Quelle der Arten Datensatz, Publikation oder Gesetz ohne Feld `license` ab
(`Source._check_fields_required_by_kind`, Tests in `tests/test_sources.py`). Die Lizenzdateien stehen auf der Prüfliste
zur Veröffentlichung
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-3"></a>

## G-1.3 Herausgeber

**Frage:** Wer gibt das Modell heraus, und wie ist die Herausgeberin erreichbar?

**Entscheid:** Herausgeberin ist die neutrale Organisation OpenAHV auf GitHub, ohne Personennamen und ohne Bindung an
eine Partei oder Firma, und der Kontakt läuft über GitHub.

1. Repo und Webseite gehören der Organisation `openahv`.
2. `CITATION.cff` nennt als Autorin das «OpenAHV-Projektteam».
3. Fragen, Fehler und Beiträge kommen als Issue (öffentliche Meldung auf GitHub) oder Pull Request.

<!--plattform-->
**Mit eingeschalteter Plattform für Fachleute** (Schalter `plattform` in `web/site.yaml`, Vorgabe `aus`) gilt zusätzlich:

4. Fachleute veröffentlichen auf der Webseite eigene Vorschläge unter ihrem eigenen Namen. Ein Vorschlag gehört der
   Person, die ihn schreibt. Überall, wo er erscheint, steht «nicht von OpenAHV». Das Modell und seine Texte nennen
   weiterhin keine Personen.
5. Fragen, Fehler und Einwände nimmt neben GitHub auch die Webseite entgegen, ohne Konto. Was daraus wurde, steht auf einer
   öffentlichen Seite.
6. Impressum und Datenschutz nennen die verantwortliche Stelle mit Namen und Adresse. Ohne diese Angaben lässt sich die
   Plattform nicht einschalten.

<!--/plattform-->
**Begründung:** Ein Modell der AHV-Finanzen wird in politischen Debatten zitiert. Es wirkt nur glaubwürdig, wenn es
nicht als Werkzeug einer Partei, eines Verbands oder einer Firma erscheint. Eine eigene Organisation auf GitHub trennt
das Modell von den Konten einzelner Personen und Firmen und lässt sich übergeben, ohne dass Adressen und Verweise
brechen. Dass keine Personennamen erscheinen, folgt aus demselben Gedanken: Massgebend sind die Quellen, die Rechnung
und die Begründungen im Repo, nicht wer sie geschrieben hat. Der Kontakt über GitHub ist für alle gleich zugänglich,
und jede Frage mit ihrer Antwort bleibt öffentlich nachlesbar.

<!--plattform-->
*Zur Plattform:* Wer ein Konto anlegt, vertraut jemandem Angaben zur eigenen Person an und muss wissen, wem. Das verlangt
auch das Datenschutzgesetz (Art. 19 DSG). Eine Organisation auf GitHub ohne Namen genügt dafür nicht. Neutral bleibt das
Projekt aus einem weiteren Grund: Es lässt alle Fachleute nach denselben Regeln zu, rechnet jeden Vorschlag mit demselben
Modell und empfiehlt keinen. Der Weg über GitHub bleibt offen, er schliesst aber alle aus, die dort kein Konto haben.

<!--/plattform-->
**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Repo unter einer Firma oder einem Privatkonto: nicht neutral, und das Modell hinge an einer einzelnen Person oder
  Firma.
- Kontakt über eine persönliche E-Mail-Adresse: bindet das Modell an eine Person und macht Fragen und Antworten
  unsichtbar.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. `CITATION.cff` (Felder `authors`, `repository-code`), `README.md` (Zitierweise,
Mitarbeit), `CONTRIBUTING.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** kein Test. Die Prüfliste zur Veröffentlichung
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4)
verlangt eine Suche nach Personennamen im ganzen Repo.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-4"></a>

## G-1.4 Vertrauliches und Personendaten

**Frage:** Was gehört nie ins öffentliche Repo, und wie sprechen die Texte über Personen?

**Entscheid:** Protokolle, Dossiers, nicht freigegebene Präsentationen und Reformideen, Personendaten und Zugangsdaten
gehören nie ins Repo, auch nicht in Issues, Kommentare oder Commit-Texte, und Texte nennen Rollen statt Namen.

1. Was im Repo steht, ist so geschrieben, dass es öffentlich stehen darf, vom ersten Commit an.
2. Commits tragen die noreply-Adresse des Projektkontos (eine Adresse von GitHub, die keine Post empfängt), keine
   private E-Mail-Adresse.
3. Ein Reformpaket kommt erst ins Repo, wenn feststeht, dass es veröffentlicht wird.
4. Die Freigabe eines Pull Requests («Geprüft: …», «Auftrag: …») nennt das GitHub-Konto der Person, die dafür
   einsteht; Doku, Code und Commit-Texte nennen Rollen.

**Begründung:** Was einmal in der Geschichte eines öffentlichen Repos steht, lässt sich nicht mehr sicher entfernen:
Kopien, Forks und Archive behalten es. Darum gilt die Regel nicht erst kurz vor der Veröffentlichung, sondern für jede
Datei, jeden Commit-Text und jeden Kommentar. Das schützt Personen, deren Namen oder Adressen sonst sichtbar würden,
und es schützt das Projekt davor, dass Entwürfe als beschlossene Positionen gelesen werden.

Rollen statt Namen machen Texte zudem allgemein verständlich: «Wer den Auftrag gibt» oder «ein Mensch gibt frei» bleibt
richtig, auch wenn andere Personen die Aufgabe übernehmen. Ein Reformpaket, das nicht veröffentlicht werden soll,
lässt sich als eigenes Zusatzpaket bauen, das an der Schnittstelle für Reformmodule andockt
([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Vertrauliches im selben Repo führen und vor der Veröffentlichung entfernen: Die Geschichte behielte es, und ein
  Versehen wäre nicht mehr rückgängig zu machen.
- Namen der Personen in Texten und Commits: für die Prüfung des Modells nicht nötig und ein Risiko für die
  Personen.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. Regel in `CONTRIBUTING.md` und `CLAUDE.md`; Autorin in `CITATION.cff` ist das
Projektteam.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die Prüfliste zur Veröffentlichung
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4)
sucht im ganzen Repo nach vertraulichen Inhalten und Personennamen und listet alle Autor- und Committer-Adressen der
Commits auf. Jede Prüfung eines Pull Requests achtet auf dieselbe Regel.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-5"></a>

## G-1.5 Inhalt und Geschichte des öffentlichen Repos

**Frage:** Was zeigt das öffentliche Repo, und wie ist seine Geschichte aufgebaut?

**Entscheid:** Am Anfang der Geschichte steht der geprüfte Grundstand in neun Commits, acht Bauschritten und der Webseite, mit
echtem Datum und dem Projektkonto mit noreply-Adresse als Autor, und jede spätere Änderung kommt als Pull Request dazu.

1. Die acht Bauschritte: Fundament; Quellen und Referenzwerte; Demografie; Erwerb und Beiträge; Leistungen; Finanzen,
   Abgleich mit dem BSV und Rückrechnung; Langfrist, Szenarien, Sensitivität, Grafiken und Berichte; Prüfung an der
   Vergangenheit und Kapitel «Unklarheiten und Streitpunkte». Der neunte Commit bringt die Webseite; danach folgt
   Version 1.0 als Tag.
2. Jeder Commit enthält die Dateien seines Bauschritts in der Endfassung und läuft für sich (Tests und `ahv check`
   grün).
3. Jeder Stand war vor seinem Commit mehrfach geprüft, mit anderen KI-Modellen, Tests und Nachrechnung. Darum zeigt
   die Geschichte wenige, grosse Schritte statt hunderter kleiner.
4. Unter `docs/entstehung/` erklärt je eine Seite pro Bauschritt Ziel, Quellen, Entscheide und Prüfung.
5. Nach dem Grundstand zeigt die Geschichte jede Änderung einzeln. Was sie ändert, steht in `CHANGELOG.md`.

**Begründung:** Wer das Modell prüft, will sehen, was gebaut wurde, mit welchen Quellen und aus welchen Gründen. Eine
Geschichte entlang der Bauschritte zeigt genau das: Mit jedem Commit kommt ein Modul dazu, und die gemeinsamen Dateien
(etwa die Parameter und der Methodenbericht) wachsen von Commit zu Commit; der Rechenkern `run()` kommt mit dem
Commit, der die Module A bis D verbindet. Zwischenstände, verworfene Wege und
die Arbeit der Prüfungen helfen beim Prüfen des Ergebnisses wenig; das «Warum» jeder Regel steht in den Entscheiden
und im Register der geprüften Punkte ([Entscheid G-4.7 (Das «Warum» im Repo)](G-4-pruefung-und-freigabe.md#g-4-7)).

Die Leitplanke ist: nichts Falsches. Die Commits tragen ihr echtes Datum, nichts ist zurückdatiert, und die Übersicht
sagt offen, dass jeder Commit einen fertigen, vorher geprüften Stand enthält. Autor ist das Projektkonto mit seiner
noreply-Adresse, damit keine private Adresse in der Geschichte steht
([Entscheid G-1.4 (Vertrauliches und Personendaten)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4)).

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Hunderte kleiner Commits mit allen Zwischenständen: Prüfende suchen das Ergebnis und seine Begründung, nicht den Weg
  dorthin; die Begründung steht geordnet in den Entscheiden.
- Ein einziger Commit mit dem Endstand: zeigt nicht, in welchen Schritten das Modell aufgebaut ist und welche Dateien
  zu welchem Modul gehören.
- Commits auf die Zeit des Baus zurückdatieren: wäre eine falsche Angabe.

**Wirkung:** keine auf die Kernzahlen. Der Stand nach dem neunten Commit ist inhaltlich gleich wie der geprüfte
Endstand.

**Im Modell:** kein Parameter. Die ersten neun Commits des Hauptzweigs (acht Bauschritte und die Webseite), der
Tag der Version 1.0, die Seiten unter `docs/entstehung/` und `CHANGELOG.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Verlangt ist ein Vergleich, der zeigt, dass der Stand nach dem neunten Commit dieselben
Dateien und für alle Szenarien dieselben Ergebnisse von `run()` hat wie der geprüfte Endstand. Jeder dieser Commits muss die
Tests und `uv run ahv check` für sich bestehen. Die Autor- und Committer-Adressen stehen auf der Prüfliste zur
Veröffentlichung
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-6"></a>

## G-1.6 Zeitpunkt der Veröffentlichung

**Frage:** Wann wird das Repo öffentlich, und in welchem Zustand?

**Entscheid:** Das Repo wird öffentlich, wenn Version 1.0 geprüft vorliegt und das Projekt die Veröffentlichung
freigibt, mit dem Hinweis «bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus».

1. Bis dahin war das Repo privat. Heute ist es öffentlich, jeder Stand auf GitHub ist sofort sichtbar.
2. Der Hinweis steht auf der Seite «Qualitätssicherung», im README und auf der Webseite.
3. Mit der Veröffentlichung sperrt der Branch-Schutz von GitHub (eine Regel, die GitHub selbst durchsetzt) den
   Hauptzweig ([Entscheid G-5.1 (Schutz des Hauptzweigs)](G-5-schutz-des-hauptzweigs.md#g-5-1)), und Version 1.0
   bekommt eine DOI, eine dauerhafte Kennung zum Zitieren
   ([Entscheid G-1.7 (Zitierbarkeit)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-7)).
4. Zur Veröffentlichung gehört diese Prüfliste. Offen sind daraus noch die Lizenz von `validation/`, die DOI und einzelne Quellen, deren
   Bedingungen niemand geprüft hat:
   - Nutzungsbedingungen jeder Datenquelle geprüft, auch der Einträge mit «Bedingungen nicht geprüft» in
     `data/sources.yaml`, und die Quellenangabe so, wie jeder Herausgeber sie verlangt (BFS, BSV, ESTV, Eurostat,
     UNO und alle übrigen).
   - Lizenzdateien vollständig, auch für `parameters/`, `web/` und `validation/` ([Entscheid G-1.2 (Lizenzen)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-2)).
   - `CITATION.cff` vollständig (Titel, Autorin, Version, Lizenz).
   - README für Aussenstehende, mit den Abschnitten «Name» und «Zitierweise» und einem Hinweis für Beiträge und für
     Sicherheitsmeldungen.
   - Suche im ganzen Repo nach vertraulichen Inhalten und Personennamen.
   - Liste aller Autor- und Committer-Adressen der Commits: nur die noreply-Adresse des Projektkontos.
   - Feste Anker je Kürzel eines Entscheids, damit Webseite und PDF dauerhaft darauf verweisen können.

**Begründung:** Ein unfertiger Stand soll nicht als Ergebnis zitiert werden. Darum wird erst veröffentlicht, wenn alle
Module gebaut, gegen die amtlichen Zahlen abgeglichen und mit anderen KI-Modellen geprüft sind
([Entscheid G-4.8 (Qualitätssicherung am Endstand)](G-4-pruefung-und-freigabe.md#g-4-8)).

Mit der Veröffentlichung auf die Prüfung durch Fachleute zu warten, hätte aber einen Nachteil: Fachleute prüfen am
besten, wenn Code, Daten, Parameter und Methodenbericht offen liegen und jede Person ein Ergebnis selbst nachrechnen
kann. Eine offene Fassung lädt zur Prüfung ein; eine Fassung, die nur einzelnen Personen gezeigt wird, nicht. Der
Hinweis sagt klar, auf welchem Stand die Prüfung ist. So weiss jede Leserin und jeder Leser, dass die Zahlen von
KI-Modellen, Tests und Nachrechnungen geprüft sind, aber noch nicht von Fachleuten.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid, das Repo mit Version 1.0 vor der Prüfung durch
Fachleute zu veröffentlichen, und die Stufen 5 und 6 der Validierung (Kapitel «Validierung»: Nachrechnung eines
Stichjahres vor der Veröffentlichung, Prüfung durch Fachleute ab Version 1.0).

**Verworfene Alternativen:**

- Sofort öffentlich: Ungeprüfte Zwischenstände könnten als Ergebnis zitiert werden, und Reformideen des Projekts wären
  sichtbar, bevor sie freigegeben sind.
- Erst nach der Prüfung durch Fachleute veröffentlichen: Die Prüfung käme langsamer in Gang, weil Fachleute ohne
  offenes Repo nicht selbst nachrechnen können.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. Sichtbarkeit des Repos auf GitHub; der Hinweis steht im
`README.md`, auf der Seite «Qualitätssicherung» und auf der Webseite.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Für die Prüfliste (Teilregel 4) gibt es keinen
Test, ein Mensch arbeitet sie Punkt für Punkt ab. Dass vor jedem Entscheid sein Anker steht und jeder Verweis auf einen Anker auflöst, prüft
`tests/test_decision_catalog.py`.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-7"></a>

## G-1.7 Zitierbarkeit

**Frage:** Wie lässt sich das Modell und eine bestimmte Fassung davon zitieren?

**Entscheid:** `CITATION.cff` liegt im Repo, und ab der ersten veröffentlichten Version bekommt jede Version eine DOI
über Zenodo.

1. Ein Zitat nennt die Version und den Datenstand (zum Beispiel «Daten BSV 07/2026»).
2. Das README zeigt ein Beispiel der Zitierweise.

**Begründung:** Ergebnisse eines Projektionsmodells ändern sich mit jeder neuen Datenlage und jeder Änderung einer
Annahme. Wer eine Zahl zitiert, muss darum sagen können, aus welcher Fassung sie stammt, und andere müssen genau diese
Fassung wiederfinden. `CITATION.cff` ist das übliche Format dafür: GitHub zeigt daraus eine fertige Zitierangabe, und
Literaturverwaltungen lesen es. Eine DOI über Zenodo, ein öffentliches Archiv für Forschungsdaten und Software, bindet
jede veröffentlichte Version an eine feste Kopie und eine dauerhafte Adresse, auch wenn sich das Repo weiterentwickelt.
Die Versionsnummer allein genügt nicht, weil dieselbe Mechanik mit einem neuen Datenjahrgang andere Zahlen gibt; darum
nennt das Zitat auch den Datenstand
([Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)).

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Nur die Adresse des Repos zitieren: Sie zeigt immer den neuesten Stand, nicht die zitierte Fassung.
- Eine DOI nur für Version 1.0: Spätere Fassungen mit neuen Daten wären nicht fest zitierbar.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. `CITATION.cff` (Titel, Autorin, Version, Lizenz), Abschnitt «Zitierweise» im
`README.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** kein Test. Die Prüfliste zur Veröffentlichung
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), Teilregel 4)
verlangt eine vollständige `CITATION.cff`. Eine DOI ist noch nicht angelegt.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-1-8"></a>

## G-1.8 Weiterentwicklung ab Version 1.0

**Frage:** Wie wird das Modell nach der ersten Veröffentlichung geändert, und wer darf beitragen?

**Entscheid:** Jede Änderung kommt als geprüfter Pull Request mit Versionsnummer und Eintrag in `CHANGELOG.md`, und
Beiträge und Prüfungen von Fachleuten sind ausdrücklich erwünscht.

1. Versionen folgen SemVer (Semantische Versionierung): Hauptversion bei geänderter Mechanik, Nebenversion bei neuem
   Modul oder Datenjahrgang, Patch bei einer Fehlerbehebung; dazu immer der Datenstand.
2. `CHANGELOG.md` trennt Mechanik, Daten und Resultate.
3. Ändert sich ein Entscheid, steht darin «gilt ab Version …» und was vorher galt.
4. Kürzel bleiben fest. Ein neuer Entscheid bekommt die nächste freie Nummer seines Überthemas und eine Zeile im
   Index.
5. Fragen und Einwände kommen als Issue, am besten mit Quelle und Fundstelle (`CONTRIBUTING.md`).

**Begründung:** Version 1.0 ist kein Schlusspunkt. Neue Daten kommen jedes Jahr
([Entscheid Q-1.9 (Jährliche Aktualisierung der Daten)](Q-1-quellen.md#q-1-9)), weitere Reformen kommen dazu, und
Fachleute werden Fehler finden. Jede dieser Änderungen soll so sichtbar sein wie der Bau
selbst: als Pull Request mit Prüfung und Freigabe
([Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1)) und mit der Verschiebung der
Kernzahlen ([Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](G-4-pruefung-und-freigabe.md#g-4-5)).

Die Versionsnummer sagt, welche Art von Änderung vorliegt: Wer Ergebnisse vergleicht, sieht sofort, ob nur Daten
nachgeführt wurden oder ob sich die Mechanik geändert hat. Ein geänderter Entscheid behält sein Kürzel und sagt, ab
welcher Version er gilt; so stimmen Zitate älterer Versionen weiterhin mit dem Text überein, der damals galt.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid, Versionen nach SemVer (Semantische
Versionierung) zu führen. Das Format von `CHANGELOG.md` folgt «Keep a Changelog».

**Verworfene Alternativen:**

- Entscheide still überschreiben: Ein Zitat einer älteren Version passte nicht mehr zum Text des Entscheids.
- Den Katalog bei jeder Änderung neu nummerieren: Verweise aus Code, Bericht und Webseite brächen.
- Beiträge nur aus dem Projektteam: Die Prüfung durch Fachleute von aussen ist gerade der nächste Schritt der
  Qualitätssicherung.

**Wirkung:** keine auf die Kernzahlen selbst. Jede künftige Änderung zeigt ihre Wirkung im Pull Request und in
`CHANGELOG.md`.

**Im Modell:** kein Parameter. `CHANGELOG.md`, `CONTRIBUTING.md`, Versionsangabe in `pyproject.toml` und
`CITATION.cff`, Index `docs/entscheidungen/README.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die CI prüft jeden Pull Request (`.github/workflows/ci.yml`); `uv run ahv check` weist Kürzel ab, die
nicht im Katalog stehen (`src/ahv_model/decisions.py`).

**Festgelegt von:** dem Projekt OpenAHV.
