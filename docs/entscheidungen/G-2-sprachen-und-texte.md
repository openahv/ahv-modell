# G-2 Sprachen und Texte

Teil von [G Grundlagen und Arbeitsweise](README.md#g-grundlagen-und-arbeitsweise). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Diese Entscheide legen fest, in
welcher Sprache Code, Dokumentation und Oberfläche entstehen, wie die Texte übersetzbar bleiben und wie man von einem
Begriff im Code zum amtlichen Begriff findet.

<a id="g-2-1"></a>

## G-2.1 Sprachen

**Frage:** In welcher Sprache entstehen Code, Dokumentation, Methodenbericht und Webseite?

**Entscheid:** Code und Bezeichner sind englisch, Dokumentation und Oberfläche deutsch (Schweiz, immer «ss»), der
Methodenbericht hat eine englische Kurzfassung, Französisch folgt später und Italienisch bei Bedarf.

1. Die Webseite erscheint bei ihrer Veröffentlichung auf Deutsch.
2. Die Oberfläche ist von Anfang an übersetzbar
   ([Entscheid G-2.2 (Textkatalog und Übersetzung)](G-2-sprachen-und-texte.md#g-2-2)).

**Begründung:** Das Publikum des Projekts ist die Schweizer Öffentlichkeit. Die meisten Debatten zur AHV-Finanzierung
laufen auf Deutsch und Französisch, und die amtlichen Begriffe der AHV stehen in diesen Sprachen im Gesetz. Darum sind
Dokumentation, Methodenbericht und Oberfläche deutsch, in der Schweizer Schreibweise, also immer mit «ss».

Code und Bezeichner sind dagegen englisch. Das ist die übliche Sprache von Forschungscode: Fachleute an Instituten im
In- und Ausland lesen ihn so am leichtesten, und Bibliotheken und Werkzeuge sind englisch benannt. Eine englische
Kurzfassung des Methodenberichts öffnet das Modell auch für Fachleute ohne Deutsch. Eine französische Fassung braucht
eine eigene Prüfung durch eine Person mit der Zielsprache; sie folgt, wenn die deutsche Fassung geprüft ist. Eine
italienische Fassung kommt, wenn es dafür Bedarf gibt.

**Quellen:** keine amtliche Quelle; Grundlage ist der Projektentscheid.

**Verworfene Alternativen:**

- Alles auf Englisch: Das Publikum ist die Schweizer Öffentlichkeit, und die amtlichen Begriffe der AHV sind deutsch,
  französisch und italienisch.
- Alles auf Deutsch, auch der Code: deutsche Bezeichner mischen sich mit englischen Bibliotheken, und Fachleute im
  Ausland lesen den Code schwerer.
- Alle Landessprachen schon zur ersten Version: Der Aufwand fiele an, bevor die Fachleute den Inhalt geprüft haben.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** kein Parameter. Textkatalog `src/ahv_model/texts/de.yaml`, englische Kurzfassung
`docs/methodenbericht/summary.qmd`, deutsche Bezeichnungen im Feld `label` von `parameters/base.yaml`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_texts.py` stellt sicher, dass die Module der Darstellung keinen deutschen Text im Code tragen;
er steht im Katalog.

**Festgelegt von:** dem Projekt OpenAHV.

<a id="g-2-2"></a>

## G-2.2 Textkatalog und Übersetzung

**Frage:** Wie bleiben alle Texte, die eine Leserin oder ein Leser sieht, übersetzbar?

**Entscheid:** Alle Texte der Darstellung stehen in einem Katalog je Sprache (`src/ahv_model/texts/de.yaml`), der Code
nennt nur Schlüssel, und ein fehlender Schlüssel ist ein Fehler.

1. Der Katalog enthält Titel, Achsen, Legenden, Hinweise der Grafiken und Folien, die Ausgaben der Befehle und die
   erzeugten Tabellen des Methodenberichts.
2. Die Bezeichnungen der Parameter bleiben im Feld `label` von `parameters/base.yaml`.
3. Eine weitere Sprache ist eine weitere Datei mit denselben Schlüsseln.
4. Übersetzt die KI (Claude), prüft eine Person, deren Sprache es ist.
5. Die Webseite hat nach derselben Regel einen eigenen Katalog je Sprache (`web/texts/de/ui.yaml`) und ihre
   Seitentexte als Dateien daneben (`web/texts/de/pages/`); eine weitere Sprache ist dort ein weiterer Ordner.

**Begründung:** Ein Text, der im Code steht, lässt sich nur übersetzen, wenn man den Code ändert, und niemand findet
alle Stellen sicher. Ein Katalog mit einem Schlüssel je Text trennt die Darstellung von der Sprache: Die Grafik fragt
nach `note_after_bsv`, der Katalog liefert den Wortlaut in der gewählten Sprache. Platzhalter wie `{year}` setzt der
Code ein, damit Zahlen nie im Text abgetippt werden.

Ein fehlender Schlüssel bricht mit einer Meldung ab, statt einen leeren oder falschen Text zu zeigen. Die Bezeichnungen
der Parameter stehen dagegen beim Parameter, weil sie zum Parameter gehören: Wer einen Parameter liest, sieht dort
Bezeichnung, Einheit, Quelle und Begründung zusammen. Eine Übersetzung durch die KI ist schnell und einheitlich; die
Prüfung durch eine Person mit der Zielsprache stellt sicher, dass die Fachbegriffe den amtlichen Begriffen dieser
Sprache entsprechen.

Die Webseite führt ihre Texte im eigenen Ordner. So bleibt sie in sich geschlossen, und der Katalog des Modells trägt
keine Texte, die nur die Oberfläche der Seite braucht. Die Regel ist dieselbe: Skripte und Seitengerüst nennen nur
Schlüssel, und ein fehlender Schlüssel bricht ab. Zahlen und Titel von Entscheiden stehen in den Seitentexten als
Zeichen wie `[[q fund_ratio base 2040]]`, die der Bau der Seite aus dem Export des Modells füllt
([Entscheid G-3.6 (Webseite)](G-3-technik-und-aufbau.md#g-3-6)); wer übersetzt, tippt darum keine Zahl ab. Die festen
Hinweise des Modells, etwa jener zu Ergebnissen nach 2040, übernimmt die Seite im Wortlaut aus dem Katalog des
Modells.

**Quellen:** keine amtliche Quelle; Grundlage ist der Entscheid zu den Sprachen
([Entscheid G-2.1 (Sprachen)](G-2-sprachen-und-texte.md#g-2-1)).

**Verworfene Alternativen:**

- gettext-Kataloge: brauchen ein eigenes Werkzeug und einen Schritt zum Übersetzen der Kataloge; eine einfache
  YAML-Datei ist auch ohne Programmierkenntnisse lesbar.
- Alle Texte in `parameters/base.yaml`: vermischt Darstellung und Annahmen.
- Texte im Code lassen und erst für die Webseite übersetzbar machen: Dann müsste jede Grafik später noch einmal
  angefasst werden.

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `src/ahv_model/texts/__init__.py` (Funktionen `text` und `catalogue`, Sprache `LANGUAGE`, Fehler
`TextError`); Katalog `src/ahv_model/texts/de.yaml`. Webseite: Katalog `web/texts/de/ui.yaml`, Seitentexte
`web/texts/de/pages/`, Sprache im Feld `language` von `web/site.yaml`.

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** `tests/test_texts.py`: Jeder Schlüssel des Katalogs wird gebraucht, jeder gebrauchte Schlüssel steht im
Katalog, und die Module der Darstellung (`charts.py`, `slides.py`, `cli.py`, `scenarios.py`, `finance_comparison.py`
und die Module `docs_*.py`) tragen keinen deutschen Text im Code. `tests/test_web_site.py` prüft dasselbe für den
Katalog der Webseite und dass in keiner gebauten Seite ein Zeichen ungefüllt bleibt.

**Festgelegt von:** der KI (Claude).

<a id="g-2-3"></a>

## G-2.3 Glossar

**Frage:** Wie findet man zu einem Bezeichner im Code den amtlichen deutschen Begriff?

**Entscheid:** Ein Glossar im Methodenbericht ordnet jedem Fachbegriff im Code den amtlichen deutschen Begriff zu,
erklärt die Kennzahlen und wächst mit dem Code.

1. Jeder neue Fachbegriff im Code bekommt seine Zeile im Glossar.
2. Die Symbole der Gleichungen stehen in einem eigenen Abschnitt des Glossars.

**Begründung:** Der Code ist englisch ([Entscheid G-2.1 (Sprachen)](G-2-sprachen-und-texte.md#g-2-1)), die AHV und
ihre Statistik sprechen deutsch. Wer im Code `pay_as_you_go_result` liest, soll ohne Raten finden, dass das
«Umlageergebnis» der Betriebsrechnung gemeint ist, und wer im Methodenbericht «Fonds in Prozent der Ausgaben» liest,
soll die Grösse im Code finden. Das Glossar ist die Brücke in beide Richtungen. Es erklärt auch die Kennzahlen, weil
diese oft ähnlich klingen und doch Verschiedenes messen (zum Beispiel Fonds mit und ohne Schuld der IV). Damit es
stimmt, wächst es mit dem Code und nicht im Nachhinein.

**Quellen:** keine amtliche Quelle; die amtlichen Begriffe stammen aus den Quellen, die das Modell verwendet, etwa der
Betriebsrechnung der AHV (`bsv_svs_2026_ahv_finanzen`) und dem AHVG (`ahvg_2026`).

**Verworfene Alternativen:**

- Kein Glossar, nur sprechende englische Namen: Die Übersetzung amtlicher Begriffe ist oft nicht eindeutig.
- Deutsche Bezeichner im Code: siehe [Entscheid G-2.1 (Sprachen)](G-2-sprachen-und-texte.md#g-2-1).

**Wirkung:** keine auf die Kernzahlen.

**Im Modell:** `docs/methodenbericht/glossar.qmd` (Tabelle der Begriffe und Abschnitt «Symbole»).

**Regler:** nein, keine Grösse des Modells.

**Geprüft:** kein Test vergleicht das Glossar mit dem Code; jede Prüfung eines Pull Requests, der neue Begriffe
einführt, prüft den Eintrag mit.

**Festgelegt von:** der KI (Claude).
