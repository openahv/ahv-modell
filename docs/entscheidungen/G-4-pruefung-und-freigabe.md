# G-4 Prüfung und Freigabe

Teil von [G Grundlagen und Arbeitsweise](README.md#g-grundlagen-und-arbeitsweise). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). OpenAHV ist mit der KI Claude
gebaut. Diese Entscheide regeln, wie jede Änderung geprüft und freigegeben wird, welches KI-Modell baut und welches
prüft, wie Zahlen in Texte kommen, wo das «Warum» jeder Regel steht und womit der Endstand geprüft ist.

<a id="g-4-1"></a>

## G-4.1 Freigabe durch Menschen

**Frage:** Was braucht eine Änderung, bevor sie in den Hauptzweig kommt?

**Entscheid:** Jeder Pull Request braucht grüne Tests, die Prüfung durch ein anderes KI-Modell als beim Bau und die
Freigabe durch einen Menschen, und zusammenführen dürfen nur Menschen, die KI nie.

1. Die Freigabe steht als Kommentar «Geprüft: <GitHub-Konto>». Freigeben und zusammenführen darf jeder Mensch des Projekts,
   auch wer den Auftrag gab.
2. Der Pull Request nennt «Auftrag: <GitHub-Konto>» (wer den Auftrag gab) und «Modell: <Claude-Modell>» (welches Modell
   gebaut hat).
3. Ein Pull Request nennt jede Änderung an `.claude/` ausdrücklich.

**Begründung:** Das Vier-Augen-Prinzip ist der Kern der Qualitätssicherung: Keine Änderung kommt ohne grüne Tests und
ohne die Freigabe eines Menschen in den Hauptzweig. Die fachliche Prüfung macht ein anderes KI-Modell als jenes, das
gebaut hat ([Entscheid G-4.2 (Wahl der KI-Modelle für Bau und Prüfung)](G-4-pruefung-und-freigabe.md#g-4-2)); der
Mensch trägt die Verantwortung für die Freigabe und sieht Prüfbericht und Verschiebung der Ergebnisse
([Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)](G-4-pruefung-und-freigabe.md#g-4-5)). Dass nur
Menschen zusammenführen, verhindert, dass eine KI-Sitzung (ein Arbeitsgang, in dem die KI im Repo Dateien ändert und
Befehle ausführt) ihre eigene Arbeit in den Hauptzweig bringt; der Schutz des
Hauptzweigs setzt das technisch durch ([Entscheid G-5.1 (Schutz des Hauptzweigs)](G-5-schutz-des-hauptzweigs.md#g-5-1)).

Die Angaben «Auftrag» und «Modell» machen die Entstehung jeder Änderung nachvollziehbar: Wer liest, sieht, wer sie
wollte und womit sie gebaut wurde. Änderungen an `.claude/` werden ausdrücklich genannt, weil sie den Schutz selbst
betreffen ([Entscheid G-5.3 (Grenzen des Schutzes)](G-5-schutz-des-hauptzweigs.md#g-5-3)).

**Quellen:** keine amtliche Quelle; Grundlage ist der Grundsatz des Projekts, dass keine Änderung ohne grüne Tests
und ohne die Freigabe eines Menschen in den Hauptzweig kommt (Vier-Augen-Prinzip).

**Verworfene Alternativen:**

- Immer gibt eine zweite, bestimmte Person frei: blockiert die Arbeit, wenn sie fehlt, und bringt wenig, weil die
  fachliche Prüfung schon ein anderes Modell macht.
- Freigabe allein durch die Prüfung eines KI-Modells: Niemand trüge die Verantwortung.
- Nur auf Disziplin vertrauen, ohne technische Sperre: Versehen in KI-Sitzungen blieben möglich.

**Wirkung:** keine auf die Kernzahlen. Jede Änderung an Zahlen ist geprüft und von einem Menschen freigegeben.

**Im Modell:** `.github/workflows/ci.yml` (Teilaufgaben der CI, «Jobs» genannt: «Lint, Typen, Tests», «Vergleich mit
main», «Doku-Build»),
`CONTRIBUTING.md` (Ablauf), `CLAUDE.md` (Regeln für KI-Sitzungen).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die CI läuft bei jedem Pull Request; die Hooks des Hauptzweigs blockieren das Zusammenführen durch eine
KI-Sitzung (`tests/test_guard_hook.py`).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-2"></a>

## G-4.2 Wahl der KI-Modelle für Bau und Prüfung

**Frage:** Welches Claude-Modell baut welchen Teil, und welches prüft?

**Entscheid:** Gebaut wird je nach Aufgabe mit Fable, Opus oder Sonnet, und geprüft wird immer mit einem anderen Modell
als beim Bau, wobei Fable nach Vorgabe des Projekts nie prüft.

1. Sonnet baut Routine: Gerüst, Konfiguration, Tests nach Vorgabe, Grafiken, Folien, Formatierung, Übersetzung.
2. Opus baut Architektur, Parameterschema und Regeln.
3. Fable baut die Mechanik der Module und die Kalibrierung, sucht die amtlichen Zahlen und gleicht mit BSV und BFS ab.
   In Sitzungen mit Fable geht Routine an Hilfsagenten mit Sonnet.
4. Pull Requests prüft Sonnet mit Aufwand «max» und Ultracode (mehrere Prüfer mit getrennten Prüfpunkten, ein
   Skeptiker, der jeden gemeldeten Fehler nachprüft) oder Opus, wenn Opus nicht gebaut hat.
5. Opus prüft die Routinearbeit von Sonnet.

**Begründung:** Fable, Opus und Sonnet sind Modelle der KI Claude von Anthropic, die sich in Stärke und Kosten
unterscheiden. Fable ist das stärkste und teuerste der drei, Sonnet das günstigste, Opus liegt dazwischen. Der Aufwand
«max» ist die höchste Stufe der Einstellung, wie gründlich ein Modell eine Aufgabe durchdenkt, bevor es antwortet.
Hilfsagenten sind weitere Instanzen eines Modells, denen eine Sitzung abgegrenzte Teilaufgaben übergibt.

Fehler in Zahlen und Mechanik landen in jeder Grafik und werden öffentlich vertreten. Dort lohnt sich Fable, das
stärkste Modell, auch wenn es mehr kostet. Bei Routine wie Formatierung oder Folien bringt es keinen Gewinn, und
Sonnet genügt.

Für die Prüfung gilt: Ein zweites Modell findet andere Fehler als das Modell, das gebaut hat. Prüft dasselbe Modell,
übersieht es leicht dieselben Fehler, die es beim Bau gemacht hat, weil es gleich denkt. Darum prüft nie das Modell,
das gebaut hat. Dass Fable nie prüft, ist eine Vorgabe des Projekts: Fable soll bauen, nicht prüfen. Sie hat eine
nützliche Folge: Was Fable baut, prüft immer ein Modell, das daran nicht selbst gebaut hat. Sonnet mit Ultracode setzt mehrere Prüfer mit getrennten Prüfpunkten ein und lässt einen Skeptiker jeden gemeldeten Fehler
nachprüfen; so werden auch Fehlalarme ausgesiebt.

**Quellen:** keine amtliche Quelle; Grundlage ist die Wahl der KI-Modelle des Projekts. Dass ein anderes Modell prüft als
baut, steht auch in `CLAUDE.md` (Abschnitt «Regeln»).

**Verworfene Alternativen:**

- Alles mit Fable: zu teuer und bei Routine ohne Gewinn.
- Alles mit Sonnet oder Opus: zu riskant bei Zahlen, die öffentlich vertreten werden.
- Opus prüft alles: Bei Bauten von Opus prüfte dasselbe Modell, das gebaut hat.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. Grundregel in `CLAUDE.md` (Abschnitt «Regeln»); die Angaben im Pull Request regelt
[Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1); je
Bauschritt sagt eine Zeile unter `docs/entstehung/`, welches Modell gebaut und welches geprüft hat.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** kein Test. Der Mensch, der freigibt, achtet darauf, dass ein anderes Modell geprüft hat als gebaut
([Entscheid G-4.1 (Freigabe durch Menschen)](G-4-pruefung-und-freigabe.md#g-4-1)). Bis Version 1.0 wich der Bau in zwei Punkten von der
Aufteilung ab: Erwerb und Beiträge, Finanzen, Langfrist und die Prüfung an der Vergangenheit hat Opus gebaut und Sonnet geprüft. Routinearbeit
von Sonnet prüfte in vier Bauschritten Sonnet selbst, Opus sah danach den Endstand durch ([So ist OpenAHV entstanden](../entstehung/README.md)).
In der Schlussprüfung vom Dezember 2026 hat Opus 5.6 geprüft und die Korrekturen auch gebaut, je in getrennten Sitzungen. Sonnet 5.6 hat
danach die zehn wichtigsten Regeln geprüft, nicht den übrigen Code, die Rückrechnung und die Webseite (Punkt G2 im Register
[Geprüft und bewusst so belassen](gepruefte-punkte.md)).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-3"></a>

## G-4.3 Bauaufträge

**Frage:** Wie entsteht ein Baustein des Modells?

**Entscheid:** Jeder Baustein entsteht nach einem schriftlichen Auftrag in einer eigenen Sitzung, und der Auftrag steht
so im Repo, dass sich der Baustein heute nachbauen lässt.

1. Ein Auftrag, ein Modul, eine Sitzung; nie ein Auftrag für alles.
2. Routine geht an Hilfsagenten.
3. Jede Seite unter `docs/entstehung/` enthält den «Bauauftrag für diesen Block»: Ziel, Eingaben und Quellen, Regeln,
   Entscheide, Prüfung und Abschluss.

**Begründung:** Ein Auftrag, der nur ein Modul umfasst, bleibt prüfbar: Die Sitzung kann ihn vollständig erfüllen, und
die Prüfung sieht genau, was verlangt war. Ein Auftrag für das ganze Modell wäre zu gross, um ihn sorgfältig zu bauen
oder zu prüfen, und ein Fehler in einem frühen Teil zöge sich unbemerkt durch alle späteren. Das Modell entsteht darum
Modul für Modul, und jedes Modul wird geprüft, bevor das nächste darauf aufbaut.

Der Auftrag gehört ins Repo, weil er zeigt, wie das Modell entstanden ist. Wer einen Baustein prüft oder neu bauen
will, sieht, mit welchen Quellen, Regeln und Prüfungen er gebaut wurde. Der Bauauftrag beschreibt den direkten Weg zum
Endstand; so ist er eine Anleitung, mit der man den Block heute nachbauen könnte.

**Quellen:** keine amtliche Quelle; Grundlage ist der Grundsatz des Projekts, das Modell Modul für Modul zu bauen.

**Verworfene Alternativen:**

- Ein einziger Auftrag für das ganze Modell: zu gross für eine sorgfältige Prüfung, und Fehler pflanzten sich fort.
- Aufträge nicht ins Repo: Niemand sähe, wie ein Baustein entstanden ist und wie man ihn nachbaut.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** Seiten unter `docs/entstehung/`, je eine pro Bauschritt
([Entscheid G-1.5 (Inhalt und Geschichte des öffentlichen Repos)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-5)).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die Prüfung jedes Bauschritts vergleicht das Ergebnis mit seinem Auftrag; die Entstehungsseiten müssen mit
Quellen und Entscheiden übereinstimmen.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-4"></a>

## G-4.4 Gegenprüfung beim Bau

**Frage:** Wie werden Formeln schon beim Bau gegengeprüft, und wann setzt der Bau mehrere unabhängige Agenten ein?

**Entscheid:** Ein oder zwei unabhängige Hilfsagenten rechnen die Formeln beim Bau nach, und Ultracode läuft nur dort,
wo amtliche Zahlen gesucht und abgeglichen werden, und für den Stresstest der Langfristprojektion.

1. Ultracode heisst: Mehrere unabhängige Agenten bearbeiten eine Frage aus verschiedenen Blickwinkeln und versuchen,
   die Ergebnisse und Regeln der anderen zu widerlegen.
2. Ultracode beim Bau: Quellen und Referenzwerte; Finanzen und Abgleich mit dem BSV; Stresstest der Projektion bis
   2130.
3. In den übrigen Modulen genügt die Gegenprüfung der Formeln durch ein oder zwei Hilfsagenten.

**Begründung:** Ein Fehler, den der Bau selbst findet, kostet weniger als einer, den erst die Prüfung findet. Darum
rechnen beim Bau unabhängige Hilfsagenten die Formeln nach. Das genügt für die Mechanik der Module, weil dort jede
Formel im Methodenbericht steht und mit handgerechneten Beispielen getestet wird.

Anders ist es bei der Suche nach amtlichen Zahlen und beim Abgleich mit dem BSV: Dort kann eine Zahl aus der falschen
Tabelle, dem falschen Jahr oder der falschen Preisbasis stammen, und ein einzelner Agent bemerkt das leicht nicht.
Mehrere Agenten, die einander widerlegen, finden solche Fehler zuverlässiger. Für die Projektion bis 2130 sucht ein
Stresstest gezielt nach Annahmen und Reglerwerten, die zu unsinnigen Ergebnissen führen. Überall sonst wären die
Kosten von Ultracode nicht gerechtfertigt.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Ultracode für alle Arbeiten: Routine wie Formatierung oder Übersetzung braucht keine Gegenprüfung durch viele
  Agenten.
- Ultracode in jedem Modul: zu teuer; für Formeln genügt die Gegenprüfung durch ein oder zwei Hilfsagenten.
- Keine Gegenprüfung beim Bau: Fehler fielen erst in der Prüfung auf, später und teurer.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. `.claude/settings.json` begrenzt Workflows (Abläufe, in denen
mehrere Agenten zusammenarbeiten) auf mittlere Grösse
(`workflowSizeGuideline: medium`); die Entstehungsseiten nennen je Bauschritt, womit gebaut
und geprüft wurde.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die Prüfung jedes Pull Requests durch ein anderes Modell
([Entscheid G-4.2 (Wahl der KI-Modelle für Bau und Prüfung)](G-4-pruefung-und-freigabe.md#g-4-2)).

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-5"></a>

## G-4.5 Verschiebung der Ergebnisse in jedem Pull Request

**Frage:** Wie sieht man, wie stark eine Änderung die Ergebnisse verschiebt?

**Entscheid:** Ein Job der CI (eine ihrer Teilaufgaben) rechnet den Pull Request und den Hauptzweig und schreibt die
Schlüsselgrössen beider Stände mit der Differenz in die Zusammenfassung des Laufs, nur mit Leserecht, ohne Kommentar
und ohne Schwelle.

1. Schlüsselgrössen: Bevölkerung total und ab 65, Beiträge, Ausgaben, Einnahmen ohne Kapitalertrag, Umlageergebnis,
   Fonds und Fonds in Prozent der Ausgaben, je für Basis, Tief und Hoch in den Jahren 2030, 2035, 2040, 2070, 2100
   und 2130.
2. Eine Änderung, die Zahlen verschieben soll, nennt im Pull Request die Kernzahlen vorher und nachher.
3. Eine Änderung, die Zahlen nicht verschieben soll, zeigt, dass alle Szenarien bitgleich bleiben.
4. Werte, die nur auf einer Seite stehen, zählt die Zusammenfassung eigens und nennt ihre Grösse zuoberst.

**Begründung:** Wer eine Änderung freigibt, muss wissen, was sie an den Ergebnissen ändert. Eine Formel kann richtig
aussehen und trotzdem den Fonds 2070 um Milliarden verschieben. Der Vergleich mit dem Hauptzweig zeigt das bei jedem
Pull Request, ohne dass jemand von Hand rechnet. Er schreibt nur in die Zusammenfassung des Laufs, mit einem Token
(dem Zugangsschlüssel der CI), das nur liest; so braucht die CI keine Schreibrechte im Repo. Eine Schwelle gibt es
nicht, weil eine gewollte Änderung einer Annahme die Zahlen stark verschieben darf; ob eine Verschiebung richtig ist,
entscheidet die Prüfung, nicht eine feste Grenze. Die Prüfschwellen gegen BFS und BSV sind eine andere Frage
([Entscheid V-1.1 (Prüfschwellen vorab festgelegt)](V-1-grundsaetze.md#v-1-1)).

**Quellen:** keine amtliche Quelle; Grundlage ist die Regel des Projekts, dass jeder Pull Request zeigt, wie sich
die wichtigsten Resultate gegenüber dem Hauptzweig verschieben.

**Verworfene Alternativen:**

- Abbruch ab einer Schwelle: blockierte gewollte Änderungen.
- Gespeicherte Ergebnisse des Hauptzweigs im Repo: veralten.
- Kommentar eines Bots im Pull Request: braucht Schreibrechte.

**Wirkung:** keine auf die Kernzahlen; sie macht jede Verschiebung sichtbar.

**Im Modell:** Job «Vergleich mit main» in `.github/workflows/ci.yml`; `scripts/key_results.py` (Schlüsselgrössen
eines Stands), `src/ahv_model/compare.py` mit dem Befehl `uv run ahv compare`; `scripts/vergleich_mit_main.py`
(bitgleicher Vergleich aller Szenarien).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Der Job läuft in der CI bei jedem Pull Request. `tests/test_bsv_note.py`
(`test_compare_adds_the_note_for_years_after_the_comparison`) ruft `uv run ahv compare` mit zwei gleichen Ständen auf
und prüft nur, dass der Befehl läuft und den Hinweis zu Jahren nach dem Abgleich mit dem BSV genau dann ausgibt, wenn
solche Jahre vorkommen. `tests/test_cli.py` prüft die Differenzen und die Tabelle
(`test_compare_names_the_values_of_one_side_first_and_then_those_that_moved`) und die Meldungen bei einer fehlenden Datei, bei
fehlenden Spalten und bei Werten, die keine Zahlen sind (`test_compare_reports_…`). Den bitgleichen Vergleich
(Teilregel 3) rechnet `scripts/vergleich_mit_main.py` von Hand gegen einen Checkout des Hauptzweigs.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-6"></a>

## G-4.6 Jede Zahl aus einem Lauf

**Frage:** Woher stammen die Zahlen in Entscheiden, Methodenbericht und anderen Texten?

**Entscheid:** Jede Zahl kommt aus einem Lauf, der im Repo nachvollziehbar ist, ein Test bindet Text und Lauf
aneinander, und wo es keinen Lauf gibt, steht die Wirkung in Worten.

1. Der Methodenbericht liest seine Zahlen aus Variablen, die `uv run ahv build-docs` rechnet.
2. Die Entscheide nennen ihre Zahlen mit einem Verweis auf die Seite [Kernzahlen der Läufe](kernzahlen.md), die
   `scripts/kernzahlen_entscheide.py` schreibt, oder auf eine Grösse, die der Methodenbericht aus einem Lauf zeigt.
3. Eine Zahl, die kein Lauf rechnen kann, steht mit einem Test, der sie gegen einen Lauf prüft.
4. Methodenbericht, Folien und Grafiken versprechen nichts für später.
5. Steht neben einer eingesetzten Zahl ein Wort wie «darunter» oder «am meisten», hält eine Datei fest, was die Zahl
   dafür erfüllen muss. Stimmt es nicht mehr, bricht der Bau des Berichts ab.

**Begründung:** Eine abgetippte Zahl veraltet bei der nächsten Änderung einer Annahme, und niemand merkt es. In einem
Modell, das jedes Jahr neue Daten bekommt und dessen Annahmen jeder per Regler ändern kann, wäre das bald bei vielen
Zahlen der Fall. Darum kommt jede Zahl aus einer Variablen: Der Bau des Berichts rechnet sie neu, und ein Skript
schreibt die Seite der Kernzahlen neu; ein Test vergleicht sie mit einem neuen Lauf. Wo eine Zahl im Text
stehen muss, die kein Parameter steuert (etwa eine Wirkung, für die ein Teil des Modells abgeschaltet wird), hält ein
Test sie fest. Eine eingesetzte Zahl allein genügt aber nicht: Wechselt sie das Vorzeichen, sagt der Satz daneben das
Gegenteil. So geschah es im Dezember 2026 an mehr als zehn Stellen, seither prüft der Bau auch das Wort. Gibt es keinen
Lauf, beschreibt der Text die Richtung und die betroffenen Grössen in Worten, statt eine
geschätzte Zahl zu nennen. Versprechen wie «folgt später» veralten ebenso und stehen darum nicht im Bericht; offene
Punkte stehen auf der Seite «Grenzen und offene Punkte».

**Quellen:** keine amtliche Quelle; Grundlage ist die Regel des Projekts, dass Zahlen im Text direkt aus dem
Modell kommen.

**Verworfene Alternativen:**

- Zahlen von Hand in Texte schreiben: veralten bei jeder Änderung.
- Geschätzte Zahlen, wo es keinen Lauf gibt: wären nicht nachprüfbar.

**Wirkung:** keine auf die Kernzahlen; sie hält jede zitierte Zahl aktuell.

**Im Modell:** `src/ahv_model/docs_build.py` (Befehl `uv run ahv build-docs`, Datei `docs/_variables.yml`),
`src/ahv_model/docs_claims.py` mit `docs/methodenbericht/zahl_und_wort.yaml` (Punkt 5),
`scripts/kernzahlen_entscheide.py` (mit `--check`), Seite `docs/entscheidungen/kernzahlen.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_kernzahlen.py` (die Seite der Kernzahlen stimmt mit einem neuen Lauf überein),
`tests/test_report_numbers_by_hand.py` (Zahlen, die kein Parameter steuert), `tests/test_validation_numbers.py` und
`tests/test_benefits_docs.py` (Variablen des Berichts), `tests/test_docs_claims.py` (Wort und Zahl). Punkt 3 ist noch nicht überall
erfüllt: Für einen Teil der Nebenrechnungen gibt es weder Test noch Skript, der Text nennt sie dort als eigene Rechnung.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-7"></a>

## G-4.7 Das «Warum» im Repo

**Frage:** Wie bleibt nachvollziehbar, warum etwas im Modell so ist, wie es ist?

**Entscheid:** Das Repo zeigt nur den Endstand, aber zu allem steht, warum es so ist, für Menschen und für KI: im
Entscheidkatalog, im Register der geprüften Punkte, in den Docstrings, auf den Entstehungsseiten und in `CLAUDE.md`.

1. Entscheidkatalog (`docs/entscheidungen/`): ein Entscheid pro Frage mit festem Kürzel und Anker und zehn Feldern;
   jede Begründung stützt sich auf Quellen, Rechnung und Logik.
2. Register «Geprüft und bewusst so belassen» (`docs/entscheidungen/gepruefte-punkte.md`): jeder geprüfte Einwand,
   der bewusst nicht geändert wurde, in einer Zeile mit Grund und Verweis auf seinen Entscheid.
3. Docstrings (die Beschreibung am Anfang jeder Funktion im Code): Jede Funktion nennt Zweck, Gleichung im
   Methodenbericht, Einheiten, Gesetzesartikel und das Kürzel ihres Entscheids; Kommentare erklären nur das nicht
   offensichtliche «Warum».
4. Entstehungsseiten (`docs/entstehung/`): je Bauschritt Ziel, Quellen, Entscheide und womit der Endstand geprüft
   wurde, mit Ergebnis.
5. Wissenskarte in `CLAUDE.md`: wo das «Warum» steht und welche Regeln gelten
   ([Entscheid G-5.2 (Was nur Menschen ändern)](G-5-schutz-des-hauptzweigs.md#g-5-2)).

**Begründung:** Wer das Modell später prüft oder verbessert, soll nicht von vorn beginnen. Ein Modell ohne Begründungen
lässt nur zwei Wege offen: alles glauben oder alles neu herleiten. Der Katalog beantwortet je Frage, was gilt, warum,
mit welchen Quellen und Alternativen und mit welcher Wirkung; geordnet nach Modellteilen statt nach der Reihenfolge der
Arbeit. Das Register verhindert, dass bekannte und bewusst entschiedene Punkte immer wieder als neue Einwände gemeldet
werden. Docstrings mit Kürzel führen vom Code direkt zum Entscheid, die Entstehungsseiten vom Bauschritt zu Quellen
und Prüfung. Die Wissenskarte gibt jeder KI-Sitzung denselben Einstieg wie einem Menschen. So steht das Wissen im Repo
und nicht in der Geschichte der Commits.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Das «Warum» aus Commits und Pull Requests lesen lassen: verstreut, nach Arbeitsschritten statt nach Fragen geordnet,
  für Aussenstehende kaum zu finden.
- Begründungen nur im Methodenbericht: Er beschreibt die Formeln; die Wahl zwischen Alternativen und die geprüften
  Einwände hätten dort keinen festen Ort.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `docs/entscheidungen/` (Seiten je Überthema, Index `README.md`, Register `gepruefte-punkte.md`);
`src/ahv_model/decisions.py` liest den Katalog. Dazu die Seiten unter `docs/entstehung/` und die Wissenskarte in
`CLAUDE.md`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_decision_catalog.py` prüft die Form jeder Seite (zehn Felder in fester Reihenfolge, Anker,
Kürzel, Verweise) und dass jede Zeile des Registers einen Entscheid nennt; `uv run ahv check` weist Kürzel ab, die
nicht im Katalog stehen.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-4-8"></a>

## G-4.8 Qualitätssicherung am Endstand

**Frage:** Womit ist der Endstand geprüft, und wo steht das?

**Entscheid:** Eine Seite «Qualitätssicherung» nennt jede Prüfung am Endstand mit ihrem Ergebnis und sagt klar:
«bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus».

1. Tests: Formeln mit handgerechneten Beispielen, Leistungstest, Tests der Daten und Texte (`uv run pytest`).
2. Prüfungen in jedem Lauf: Fondsfortschreibung, Bevölkerungsbilanz, keine negativen Bestände.
3. `uv run ahv check`: Quellen, Prüfsummen, Parameter, Szenariodateien, Toleranzen, Referenzwerte.
4. Abgleich mit dem BFS bis 2055 und mit dem BSV bis 2040 mit vorab festgelegten Prüfschwellen, auch wo das Modell
   eine Schwelle verfehlt.
5. Rückrechnung 2016 bis 2025 und Prüfung an der Vergangenheit, mit den verfehlten Zielen in Zahlen.
6. Nachrechnung des Stichjahres 2030 von Hand, ohne Code; eine Vorlage für Fachleute folgt als offener Punkt.
7. Prüfung durch andere KI-Modelle als beim Bau und mit `/code-review` (ein Befehl von Claude Code, der den Code auf
   Fehler durchsieht), dazu die Schlusskontrolle des öffentlichen Repos: gleiche Dateien und Ergebnisse wie der
   geprüfte Endstand, jeder Commit läuft für sich
   ([Entscheid G-1.5 (Inhalt und Geschichte des öffentlichen Repos)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-5)).

**Begründung:** Wer ein Modell nutzt, muss wissen, wie gut es geprüft ist und wo es seine Ziele verfehlt. Die Seite
fasst das an einem Ort zusammen, mit dem Ergebnis jeder Prüfung und dem Verweis auf den Entscheid dazu: die Abgleiche
mit BFS und BSV ([Entscheid A-4.1 (Prüfschwellen gegen die Bevölkerungsszenarien)](A-4-abgleich-mit-dem-bfs.md#a-4-1),
[Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)](D-4-abgleich-mit-dem-bsv.md#d-4-1)), die Abnahme mit
ausgewiesener Abweichung ([Entscheid D-4.6 (Abnahme mit ausgewiesener Abweichung)](D-4-abgleich-mit-dem-bsv.md#d-4-6)),
die Rückrechnung ([Entscheid V-2.1 (Rückrechnung mit Ist-Eingaben)](V-2-rueckrechnung-2015-bis-2025.md#v-2-1)) und die
Prüfung mit dem damaligen Wissen ([Entscheid V-3.12 (Urteile zu den Schwellen b1 bis b3)](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12)).
Verfehlte Ziele stehen genauso offen da wie erreichte.

Der Hinweis zur Prüfung durch Fachleute ist nötig, weil alle Prüfungen am Endstand von KI-Modellen, Tests und
Nachrechnungen stammen. Die Prüfung durch Fachleute ist die letzte Stufe der Validierung (Kapitel «Validierung»,
Stufe 6). Sie ist ab Version 1.0 möglich, am veröffentlichten Repo
([Entscheid G-1.6 (Zeitpunkt der Veröffentlichung)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6)), und steht aus. Die
Nachrechnung eines Stichjahres ohne Code ist dafür ein Einstieg: Sie braucht nur Methodenbericht, Parameter und Daten
([Entscheid G-3.5 (Zwischengrössen für die Nachrechnung)](G-3-technik-und-aufbau.md#g-3-5)).

**Quellen:** keine amtliche Quelle; Grundlage sind die sechs Stufen der Validierung (Kapitel «Validierung» des
Methodenberichts).

**Verworfene Alternativen:**

- Nur die erreichten Prüfungen nennen: Leser hielten das Modell für besser geprüft, als es ist.
- Die Prüfungen nur im Methodenbericht verteilt beschreiben: Niemand fände den Stand der Prüfung an einem Ort.

**Wirkung:** keine auf die Kernzahlen; die Seite zeigt, wie belastbar sie sind.

**Im Modell:** Seite [«Qualitätssicherung»](../qualitaetssicherung.md); Kapitel «Validierung» und
«Unklarheiten und Streitpunkte» des
Methodenberichts; Prüfungen im Lauf: `check_population` (`src/ahv_model/demography/projection.py`), `check_accounts`
(`src/ahv_model/finance/fund.py`).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** Die Zahlen der Seite kommen aus Läufen
([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](G-4-pruefung-und-freigabe.md#g-4-6)); die CI führt Tests,
`uv run ahv check` und den Bau des Methodenberichts bei jedem Pull Request aus.

**Festgelegt von:** dem Projekt OpenAHV.
