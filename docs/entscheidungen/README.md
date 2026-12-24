# Entscheide

Hier steht, warum OpenAHV so rechnet, wie es rechnet. Jeder Entscheid beantwortet genau eine Frage: mit dem Entscheid
selbst, einer Begründung für Aussenstehende, Quellen mit Fundstelle, verworfenen Alternativen, der Wirkung auf die
Kernzahlen, dem Ort im Modell, dem Regler, der Prüfung und der Angabe, wer ihn festgelegt hat. Die Entscheide sind nach
Modellteil und Überthema geordnet, eine Seite je Überthema.

## So ist der Katalog aufgebaut

- **Kürzel.** Buchstabe des Modellteils, Nummer des Überthemas, Nummer des Entscheids: «C-2.1» ist der erste
  Entscheid im Überthema 2 (Hinterlassenen- und Kinderrenten) des Modellteils C (Leistungen). Modellteile: G Grundlagen
  und Arbeitsweise, Q Quellen und Daten, A Demografie, B Erwerb und Beiträge, C Leistungen, D Finanzen, L Langfrist und
  Szenarien, V Prüfung an der Vergangenheit. Kürzel bleiben fest; ein neuer Entscheid bekommt die nächste freie Nummer
  seines Überthemas.
- **Anker.** Jeder Entscheid hat einen festen Anker aus seinem Kürzel, z. B.
  [`C-2-hinterlassenen-und-kinderrenten.md#c-2-1`](C-2-hinterlassenen-und-kinderrenten.md#c-2-1). So verweisen Code,
  Parameter, Methodenbericht und Webseite stabil auf einen Entscheid.
- **Verweise.** Im Text «[Entscheid C-2.1 (Treiber der Witwenrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-1)»,
  im Code das Kürzel im Docstring. Parameter zitieren einen Entscheid als Quelle `entscheid_c_2_1` in
  `data/sources.yaml`; `uv run ahv check` prüft, dass jedes Kürzel in Quellen, Parametern, Szenariodateien und
  Toleranzen in diesem Katalog steht.
- **Festgelegt von.** «der KI (Claude)» heisst: Die KI, mit der das Modell gebaut ist, hat den Entscheid nach Forschung
  und Fachpraxis getroffen und begründet ihn im Entscheid selbst; was einen Regler oder eine Szenariodatei hat, lässt sich
  ersetzen. «dem Projekt OpenAHV» heisst: Menschen im Projekt haben entschieden, etwa über Name, Lizenz, Herausgeber,
  Veröffentlichung und Prüfablauf. Werte aus Gesetz, Verordnung oder amtlicher Quelle tragen im Parameter ihre Quelle
  ([Entscheid Q-2.9 (Herkunft und Markierung der Annahmen)](Q-2-parameter.md#q-2-9)).
- **Zahlen.** Jede Zahl im Feld «Wirkung» stammt aus einem Lauf, der im Repo nachvollziehbar ist, meist aus den
  [Kernzahlen der Läufe](kernzahlen.md); gibt es keinen solchen Lauf, steht die Wirkung in Worten
  ([Entscheid G-4.6 (Jede Zahl aus einem Lauf)](G-4-pruefung-und-freigabe.md#g-4-6)).
- **Ändern.** Ab Version 1.0 kommt jede Änderung als Pull Request mit Prüfung. Ändert sich ein Entscheid, steht darin
  «gilt ab Version …» und was vorher galt, dazu ein Eintrag in `CHANGELOG.md`
  ([Entscheid G-1.8 (Weiterentwicklung ab Version 1.0)](G-1-offenheit-name-und-veroeffentlichung.md#g-1-8)). Neue
  Entscheide beginnen mit der [Vorlage](vorlage.md).
- **Bekannte Punkte.** Was Prüfungen gemeldet haben und bewusst so belassen ist, steht im Register
  [Geprüft und bewusst so belassen](gepruefte-punkte.md), je mit Grund und Verweis auf den Entscheid.

Die Grundsätze des Projekts stehen in den Entscheiden der Gruppe
[G Grundlagen und Arbeitsweise](#g-grundlagen-und-arbeitsweise).

<a id="begriffe"></a>

## Begriffe und Abkürzungen

**Ämter und Stellen**

- **AHV:** Alters- und Hinterlassenenversicherung, die erste Säule der Altersvorsorge in der Schweiz. **IV:**
  Invalidenversicherung.
- **BSV:** Bundesamt für Sozialversicherungen; rechnet die amtlichen Finanzperspektiven der AHV und führt die
  AHV-Statistik.
- **BFS:** Bundesamt für Statistik; publiziert Bevölkerung, Bevölkerungsszenarien, Erwerbstätigkeit und Löhne.
- **EDI:** Eidgenössisches Departement des Innern; BSV und BFS gehören zu ihm.
- **EFV:** Eidgenössische Finanzverwaltung (im Eidgenössischen Finanzdepartement EFD); publiziert unter anderem
  langfristige Perspektiven der öffentlichen Finanzen.
- **ZAS:** Zentrale Ausgleichsstelle der AHV. **compenswiss:** Anstalt des Bundes, die das Geld des AHV-Fonds verwaltet
  und anlegt.
- **ESTV:** Eidgenössische Steuerverwaltung. **SEM:** Staatssekretariat für Migration. **SECO:** Staatssekretariat für
  Wirtschaft. **UNO:** Vereinte Nationen (Bevölkerungsprojektionen zum Vergleich).
- **EGMR:** Europäischer Gerichtshof für Menschenrechte in Strassburg.
- **AHVG, AHVV:** Bundesgesetz und Verordnung über die AHV. **MWST, MWSTG:** Mehrwertsteuer und
  Mehrwertsteuergesetz. **BV:** Bundesverfassung. **EO:** Erwerbsersatzordnung. **STAF:** Bundesgesetz über die
  Steuerreform und die AHV-Finanzierung (2019).

**Daten und Statistik**

- **STATPOP:** Statistik der Bevölkerung und der Haushalte des BFS (Bestand am Jahresende). **SAKE:**
  Schweizerische Arbeitskräfteerhebung des BFS (Erwerbsquoten).
- **Würfel:** Datentabelle des BFS mit mehreren Dimensionen (z. B. Alter × Geschlecht × Jahr), abrufbar über die
  Datenplattform; die Fundstelle nennt die Nummer des Würfels und die gewählten Werte.
- **Referenzszenario, «tief», «hoch»:** die drei Bevölkerungsszenarien des BFS; im Modell Basis, Tief und Hoch.
- **LIK:** Landesindex der Konsumentenpreise des BFS (Teuerung). **BIP:** Bruttoinlandprodukt.

**Begriffe des Modells**

- **Rentensumme:** alle Renten einer Art in einem Jahr, in Millionen Franken. **Minimalrente:** kleinste volle
  Altersrente; das Modell misst Rentenhöhen in Minimalrenten.
- **Mischindex:** Mass, mit dem die Renten steigen: das Mittel aus der Entwicklung der Löhne und der Preise, je zur
  Hälfte. **Vorbezug:** Bezug der Altersrente vor dem Referenzalter, dafür ist sie lebenslang tiefer.
- **Schuldzins:** Zins, den das Modell rechnet, wenn im Fonds kein Geld mehr angelegt ist und die AHV sich Geld leihen
  müsste.
- **Monte-Carlo-Simulation:** Das Modell rechnet viele Male, und jedes Mal fallen Geburten, Löhne oder Renditen zufällig
  anders aus. So zeigt sich, wie weit die Ergebnisse auseinanderliegen können.
- **Treiber:** Grösse, mit der ein Posten fortgeschrieben wird (z. B. die Zahl der Todesfälle für die Witwenrenten).
- **Parameter:** ein Wert, den das Modell liest, mit Quelle, Einheit und Begründung (`parameters/base.yaml`).
  **Zeitpfad:** Werte eines Parameters für einzelne Stützjahre, dazwischen linear.
- **Regler:** der Bereich, in dem sich ein Parameter auf der Webseite oder in einer Szenariodatei ändern lässt.
- **Lauf:** eine vollständige Rechnung des Modells von 2025 bis 2130 mit einem Satz von Parametern.
  **Szenariodatei** oder **Parametersatz:** Datei in `parameters/scenarios/`, die nur die Abweichungen von Basis, Tief
  oder Hoch enthält.
- **Horizont:** letztes Jahr, für das eine amtliche Quelle Werte nennt (BFS 2055, BSV 2040); danach gelten eigene
  Annahmen.
- **Kalibrierungsfaktor:** fester Faktor, der das Modell im Startjahr an die Betriebsrechnung anpasst.

**Begriffe der Arbeitsweise**

- **Repo:** das Verzeichnis mit allen Dateien des Modells und ihrer Geschichte. **Commit:** eine gespeicherte Änderung
  mit Datum und Beschreibung. **Tag:** fester Name für einen Commit, etwa eine Version.
- **Pull Request:** ein Änderungsvorschlag, der geprüft wird, bevor er übernommen wird. **Hauptzweig:** die
  freigegebene Fassung des Modells (`main`). **Fork:** eine Kopie des Repos, an der andere weiterarbeiten.
- **CI:** automatische Prüfung bei jeder Änderung (Tests, Typen, Abgleich). **Hook:** kleines Programm, das vor einem
  Befehl prüft, ob er erlaubt ist.
- **KI-Sitzung:** ein Arbeitsgang, in dem ein KI-Modell im Repo liest, rechnet und Dateien ändert; die Regeln dafür
  stehen in `CLAUDE.md` und in Gruppe G.
- **KI-Modell (Claude):** das Sprachmodell, mit dem das Modell gebaut und geprüft ist; Varianten sind in
  [Entscheid G-4.2 (Wahl der KI-Modelle für Bau und Prüfung)](G-4-pruefung-und-freigabe.md#g-4-2) erklärt.

## Übersicht

<a id="g-grundlagen-und-arbeitsweise"></a>

## G Grundlagen und Arbeitsweise

### G-1 [Offenheit, Name und Veröffentlichung](G-1-offenheit-name-und-veroeffentlichung.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [G-1.1](G-1-offenheit-name-und-veroeffentlichung.md#g-1-1) | Name und Namensschutz | Unter welchem Namen erscheint das Modell, und wer darf diesen Namen tragen? | Projekt OpenAHV |
| [G-1.2](G-1-offenheit-name-und-veroeffentlichung.md#g-1-2) | Lizenzen | Wer darf Code, Texte und Daten von OpenAHV verwenden, und unter welchen Bedingungen? | Projekt OpenAHV |
| [G-1.3](G-1-offenheit-name-und-veroeffentlichung.md#g-1-3) | Herausgeber | Wer gibt das Modell heraus, und wie ist die Herausgeberin erreichbar? | Projekt OpenAHV |
| [G-1.4](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4) | Vertrauliches und Personendaten | Was gehört nie ins öffentliche Repo, und wie sprechen die Texte über Personen? | Projekt OpenAHV |
| [G-1.5](G-1-offenheit-name-und-veroeffentlichung.md#g-1-5) | Inhalt und Geschichte des öffentlichen Repos | Was zeigt das öffentliche Repo, und wie ist seine Geschichte aufgebaut? | Projekt OpenAHV |
| [G-1.6](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6) | Zeitpunkt der Veröffentlichung | Wann wird das Repo öffentlich, und in welchem Zustand? | Projekt OpenAHV |
| [G-1.7](G-1-offenheit-name-und-veroeffentlichung.md#g-1-7) | Zitierbarkeit | Wie lässt sich das Modell und eine bestimmte Fassung davon zitieren? | Projekt OpenAHV |
| [G-1.8](G-1-offenheit-name-und-veroeffentlichung.md#g-1-8) | Weiterentwicklung ab Version 1.0 | Wie wird das Modell nach der ersten Veröffentlichung geändert, und wer darf beitragen? | Projekt OpenAHV |

### G-2 [Sprachen und Texte](G-2-sprachen-und-texte.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [G-2.1](G-2-sprachen-und-texte.md#g-2-1) | Sprachen | In welcher Sprache entstehen Code, Dokumentation, Methodenbericht und Webseite? | Projekt OpenAHV |
| [G-2.2](G-2-sprachen-und-texte.md#g-2-2) | Textkatalog und Übersetzung | Wie bleiben alle Texte, die eine Leserin oder ein Leser sieht, übersetzbar? | KI (Claude) |
| [G-2.3](G-2-sprachen-und-texte.md#g-2-3) | Glossar | Wie findet man zu einem Bezeichner im Code den amtlichen deutschen Begriff? | KI (Claude) |

### G-3 [Technik und Aufbau](G-3-technik-und-aufbau.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [G-3.1](G-3-technik-und-aufbau.md#g-3-1) | Ein Rechenkern | Wie zeigen Grafiken, Bericht, Tests und Webseite sicher dieselben Zahlen? | KI (Claude) |
| [G-3.2](G-3-technik-und-aufbau.md#g-3-2) | Vier getrennte Schichten | Wie sind Daten, Annahmen, Formeln und Darstellung voneinander getrennt? | KI (Claude) |
| [G-3.3](G-3-technik-und-aufbau.md#g-3-3) | Werkzeuge | Mit welchen Werkzeugen ist das Modell gebaut? | KI (Claude) |
| [G-3.4](G-3-technik-und-aufbau.md#g-3-4) | Rechenzeit | Wie schnell muss ein Lauf des Modells sein? | KI (Claude) |
| [G-3.5](G-3-technik-und-aufbau.md#g-3-5) | Zwischengrössen für die Nachrechnung | Wie lässt sich ein Stichjahr ohne Code nachrechnen? | KI (Claude) |
| [G-3.6](G-3-technik-und-aufbau.md#g-3-6) | Webseite | Wie kommen die Zahlen des Modells auf die Webseite? | KI (Claude) |
| [G-3.7](G-3-technik-und-aufbau.md#g-3-7) | Eigener Rechenweg statt Code des BSV | Das Bundesamt für Sozialversicherungen (BSV) hat Methodenbeschrieb und Code seines Basismodells der AHV-Ausgaben veröffentlicht. Warum rechnet OpenAHV mit einem eigenen Rechenweg, statt diesen Code zu übernehmen? | Projekt OpenAHV |

### G-4 [Prüfung und Freigabe](G-4-pruefung-und-freigabe.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [G-4.1](G-4-pruefung-und-freigabe.md#g-4-1) | Freigabe durch Menschen | Was braucht eine Änderung, bevor sie in den Hauptzweig kommt? | Projekt OpenAHV |
| [G-4.2](G-4-pruefung-und-freigabe.md#g-4-2) | Wahl der KI-Modelle für Bau und Prüfung | Welches Claude-Modell baut welchen Teil, und welches prüft? | Projekt OpenAHV |
| [G-4.3](G-4-pruefung-und-freigabe.md#g-4-3) | Bauaufträge | Wie entsteht ein Baustein des Modells? | Projekt OpenAHV |
| [G-4.4](G-4-pruefung-und-freigabe.md#g-4-4) | Gegenprüfung beim Bau | Wie werden Formeln schon beim Bau gegengeprüft, und wann setzt der Bau mehrere unabhängige Agenten ein? | Projekt OpenAHV |
| [G-4.5](G-4-pruefung-und-freigabe.md#g-4-5) | Verschiebung der Ergebnisse in jedem Pull Request | Wie sieht man, wie stark eine Änderung die Ergebnisse verschiebt? | Projekt OpenAHV |
| [G-4.6](G-4-pruefung-und-freigabe.md#g-4-6) | Jede Zahl aus einem Lauf | Woher stammen die Zahlen in Entscheiden, Methodenbericht und anderen Texten? | Projekt OpenAHV |
| [G-4.7](G-4-pruefung-und-freigabe.md#g-4-7) | Das «Warum» im Repo | Wie bleibt nachvollziehbar, warum etwas im Modell so ist, wie es ist? | Projekt OpenAHV |
| [G-4.8](G-4-pruefung-und-freigabe.md#g-4-8) | Qualitätssicherung am Endstand | Womit ist der Endstand geprüft, und wo steht das? | Projekt OpenAHV |

### G-5 [Schutz des Hauptzweigs](G-5-schutz-des-hauptzweigs.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1) | Schutz des Hauptzweigs | Wie wird verhindert, dass eine KI direkt in den Hauptzweig schreibt oder eine Änderung selbst zusammenführt? | Projekt OpenAHV |
| [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2) | Was nur Menschen ändern | Welche Dateien darf eine KI nicht selbst ändern, und wie kommt eine nötige Änderung trotzdem zustande? | Projekt OpenAHV |
| [G-5.3](G-5-schutz-des-hauptzweigs.md#g-5-3) | Grenzen des Schutzes | Was kann der Schutz des Hauptzweigs nicht verhindern? | KI (Claude) |

<a id="q-quellen-und-daten"></a>

## Q Quellen und Daten

### Q-1 [Quellen](Q-1-quellen.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [Q-1.1](Q-1-quellen.md#q-1-1) | Amtliche Quellen als Grundlage | Woher stammen die Daten des Modells, und was gilt, wenn eine amtliche Zahl und eine eigene Schätzung auseinandergehen? | KI (Claude) |
| [Q-1.2](Q-1-quellen.md#q-1-2) | Amtliche Herausgeber und ihre Adressen | Welche Herausgeber gelten als amtlich, und woran erkennt das Modell eine amtliche Quelle? | KI (Claude) |
| [Q-1.3](Q-1-quellen.md#q-1-3) | Beilagen auf newsd.admin.ch | Wann gilt eine Datei auf dem gemeinsamen Beilagenserver der Bundesverwaltung als amtliche Quelle? | KI (Claude) |
| [Q-1.4](Q-1-quellen.md#q-1-4) | Arten von Quellen | Welche Arten von Quellen kennt das Verzeichnis, und was muss jede angeben? | KI (Claude) |
| [Q-1.5](Q-1-quellen.md#q-1-5) | Originaldateien und Prüfsummen | Wie bleibt jeder Wert an seiner Originaldatei nachprüfbar? | KI (Claude) |
| [Q-1.6](Q-1-quellen.md#q-1-6) | Nutzungsbedingungen | Welche Originaldateien darf das Repo weitergeben, und was gilt, wenn die Bedingungen einer Quelle die Weitergabe nicht erlauben oder unklar sind? | KI (Claude) |
| [Q-1.7](Q-1-quellen.md#q-1-7) | Fundstelle je Wert | Wie findet man einen Wert in seiner Quelle wieder? | KI (Claude) |
| [Q-1.8](Q-1-quellen.md#q-1-8) | Vergleichszahlen aus dem Ausland und der Forschung | Wie sind Zahlen anderer Länder, Organisationen und der Forschung belegt, die eine Annahme oder eine Bandbreite begründen? | KI (Claude) |
| [Q-1.9](Q-1-quellen.md#q-1-9) | Jährliche Aktualisierung der Daten | Wie kommen neue amtliche Daten und ein neues Basisjahr ins Modell? | KI (Claude) |
| [Q-1.10](Q-1-quellen.md#q-1-10) | Kalender der Quellen | Wann erscheinen neue Fassungen der Quellen, und woher weiss man es? | KI (Claude) |
| [Q-1.11](Q-1-quellen.md#q-1-11) | Quellen-Wächter | Wie merkt das Projekt, dass ein Amt eine Datei neu veröffentlicht hat, ohne dass jemand daran denkt? | KI (Claude) |
| [Q-1.12](Q-1-quellen.md#q-1-12) | Anleitung für den Jahreslauf | Wo steht, wie das Modell auf einen neuen Datenjahrgang nachgeführt wird, und was ist bei einem neuen Jahrgang der BFS-Szenarien neu zu prüfen? | KI (Claude) |

### Q-2 [Parameter](Q-2-parameter.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [Q-2.1](Q-2-parameter.md#q-2-1) | Arten von Parametern | Welche Arten von Parametern gibt es, und was muss jede Art belegen? | KI (Claude) |
| [Q-2.2](Q-2-parameter.md#q-2-2) | Schreibweise der Werte und Einheiten | Wie sind Werte, Einheiten und Jahre in den Parameterdateien geschrieben? | KI (Claude) |
| [Q-2.3](Q-2-parameter.md#q-2-3) | Verlauf zwischen und ausserhalb der Stützjahre | Welchen Wert hat ein Parameter mit Zeitpfad in den Jahren zwischen, vor und nach seinen Stützjahren? | KI (Claude) |
| [Q-2.4](Q-2-parameter.md#q-2-4) | Szenariowerte im Parameter | Wo stehen die Werte eines Parameters für die Szenarien Tief und Hoch? | KI (Claude) |
| [Q-2.5](Q-2-parameter.md#q-2-5) | Szenariodateien | Was darf ein zusätzlicher Parametersatz neben Tief, Basis und Hoch ändern? | KI (Claude) |
| [Q-2.6](Q-2-parameter.md#q-2-6) | Amtlicher Horizont und Fortsetzung | Wie geht eine amtliche Reihe nach dem letzten Jahr weiter, für das die Quelle einen Wert nennt? | KI (Claude) |
| [Q-2.7](Q-2-parameter.md#q-2-7) | Horizonte der amtlichen Quellen | Bis zu welchem Jahr gelten Werte des Bundesamts für Statistik (BFS) und des Bundesamts für Sozialversicherungen (BSV) als amtlich? | KI (Claude) |
| [Q-2.8](Q-2-parameter.md#q-2-8) | Altersprofile als Tabellen | Wie liegen Werte nach Alter und Geschlecht im Repo? | KI (Claude) |
| [Q-2.9](Q-2-parameter.md#q-2-9) | Herkunft und Markierung der Annahmen | Woran erkennt man bei jeder Annahme, wer sie festgelegt hat und wo die Begründung steht? | KI (Claude) |
| [Q-2.10](Q-2-parameter.md#q-2-10) | Regler und Reglerbereiche | Welche Parameter haben einen Regler, und wie weit reicht er? | KI (Claude) |
| [Q-2.11](Q-2-parameter.md#q-2-11) | Unstimmige Eingaben brechen den Lauf ab | Was geschieht, wenn Parameter, Regler oder Szenariodateien nicht zusammenpassen? | KI (Claude) |
| [Q-2.12](Q-2-parameter.md#q-2-12) | Stützpunkte für Entwicklungen | Wie verändert ein Regler der Webseite eine Entwicklung wie die Lebenserwartung, die Geburtenziffer oder die Wanderung, ohne dass der Pfad springt oder knickt? | KI (Claude) |
| [Q-2.13](Q-2-parameter.md#q-2-13) | Reformen mit Startjahr und Übergang | Wie stellt man auf der Webseite und in einer Szenariodatei eine Reform eines Gesetzes ein, etwa ein höheres Referenzalter? | KI (Claude) |
| [Q-2.14](Q-2-parameter.md#q-2-14) | Tempo und Trend der Entwicklungen | Wie schnell ändert sich eine Entwicklung zwischen ihren Stützpunkten, und wie schnell hat sie sich in der Vergangenheit geändert? | KI (Claude) |

### Q-3 [Referenzwerte](Q-3-referenzwerte.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [Q-3.1](Q-3-referenzwerte.md#q-3-1) | Referenzwerte und Preisbasis | In welcher Form liegen die Vergleichszahlen des Bundesamts für Sozialversicherungen (BSV) und des Bundesamts für Statistik (BFS) im Repo, und in welcher Preisbasis wird verglichen? | KI (Claude) |

<a id="a-demografie"></a>

## A Demografie

### A-1 [Fortschreibung der Bevölkerung](A-1-fortschreibung-der-bevoelkerung.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [A-1.1](A-1-fortschreibung-der-bevoelkerung.md#a-1-1) | Stichtag, Alter und Startbestand | Zu welchem Stichtag zählt das Modell die Bevölkerung, wie zählt es das Alter, und mit welchem Bestand beginnt die Projektion? | KI (Claude) |
| [A-1.2](A-1-fortschreibung-der-bevoelkerung.md#a-1-2) | Ohne Staatsangehörigkeit | Rechnet das Modell die Bevölkerung getrennt nach Staatsangehörigkeit, wie das Bundesamt für Statistik (BFS)? | KI (Claude) |
| [A-1.3](A-1-fortschreibung-der-bevoelkerung.md#a-1-3) | Altersgrenze der Rechnung: einzeln bis 109, offene Klasse 110+ | Bis zu welchem Alter rechnet das Modell jedes Alter einzeln, und was geschieht mit den Ältesten? | KI (Claude) |
| [A-1.4](A-1-fortschreibung-der-bevoelkerung.md#a-1-4) | Aufteilung der Klasse «99 und mehr» im Startbestand | Der beobachtete Bestand nennt die Ältesten nur als eine Klasse «99 Jahre und mehr». Wie verteilt das Modell sie auf die Alter 99 bis 110+? | KI (Claude) |
| [A-1.5](A-1-fortschreibung-der-bevoelkerung.md#a-1-5) | Wanderung brutto statt netto | Rechnet das Modell mit der Nettowanderung oder mit Ein- und Auswanderungen getrennt? | KI (Claude) |
| [A-1.6](A-1-fortschreibung-der-bevoelkerung.md#a-1-6) | Wanderung und Geburten im Lauf des Jahres | Wie lange zählen Zu- und Wegziehende und Neugeborene im Jahr ihres Ereignisses? | KI (Claude) |
| [A-1.7](A-1-fortschreibung-der-bevoelkerung.md#a-1-7) | Geschlechterverhältnis bei Geburt | Wie teilt das Modell die Geburten auf Knaben und Mädchen auf? | KI (Claude) |
| [A-1.8](A-1-fortschreibung-der-bevoelkerung.md#a-1-8) | Restlebenserwartung als Periodenwert | Welche Lebenserwartung weist das Modell aus, und wie rechnet es sie? | KI (Claude) |
| [A-1.9](A-1-fortschreibung-der-bevoelkerung.md#a-1-9) | Obergrenze der Auswanderung | Was rechnet das Modell, wenn eine eigene Einstellung die Bevölkerung so stark schrumpfen lässt, dass die feste Zahl der Auswanderungen nicht mehr zu ihr passt? | KI (Claude) |

### A-2 [Altersprofile und Steuerung](A-2-altersprofile-und-steuerung.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [A-2.1](A-2-altersprofile-und-steuerung.md#a-2-1) | Tabellen je Szenario mit drei Stützjahren | Aus welchen Szenarien und Jahren kommen die Profile nach Alter für Geburten, Wanderung und Sterblichkeit? | KI (Claude) |
| [A-2.2](A-2-altersprofile-und-steuerung.md#a-2-2) | Regler skalieren die Profile | Wie wirken die Regler der Demografie auf die Tabellen nach Alter? | KI (Claude) |
| [A-2.3](A-2-altersprofile-und-steuerung.md#a-2-3) | Lebenserwartung bei Geburt steuert die Sterblichkeit | Welche Lebenserwartung bestimmt die Sterbetafel eines Jahres: jene bei Geburt oder jene mit 65 Jahren? | KI (Claude) |
| [A-2.4](A-2-altersprofile-und-steuerung.md#a-2-4) | Sterblichkeit der offenen Klasse 110+ | Mit welcher Sterbewahrscheinlichkeit stirbt die offene Klasse 110+? | KI (Claude) |

### A-3 [Nach dem amtlichen Horizont](A-3-nach-dem-amtlichen-horizont.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [A-3.1](A-3-nach-dem-amtlichen-horizont.md#a-3-1) | Geburten, Wanderung und Geschlechterverhältnis nach 2055 | Welche Geburtenziffer, wie viele Ein- und Auswanderungen und welches Geschlechterverhältnis bei Geburt gelten nach 2055? | KI (Claude) |
| [A-3.2](A-3-nach-dem-amtlichen-horizont.md#a-3-2) | Altersprofile nach 2055 | Welche Profile nach Alter gelten nach 2055 für Geburten, Wanderung und Sterblichkeit? | KI (Claude) |
| [A-3.3](A-3-nach-dem-amtlichen-horizont.md#a-3-3) | Lebenserwartung 2056 bis 2075 | Welcher Pfad der Lebenserwartung bei Geburt gilt nach 2055, und wozu dient er? | KI (Claude) |
| [A-3.4](A-3-nach-dem-amtlichen-horizont.md#a-3-4) | Verschiebung der Lebenserwartung nach 2055 | Wie lässt sich die Lebenserwartung nach 2055 ändern, ohne Sprung 2056 und ohne dass die Änderung nach 2075 zum Trend wird? | KI (Claude) |
| [A-3.5](A-3-nach-dem-amtlichen-horizont.md#a-3-5) | Bereich der Lebenserwartung nach 2055 | Welche Werte darf der Regler der Verschiebung annehmen, und welche Werte darf ein Pfad der Lebenserwartung nach 2055 in einer Szenariodatei haben? | KI (Claude) |
| [A-3.6](A-3-nach-dem-amtlichen-horizont.md#a-3-6) | Sterblichkeit nach 2075: feste Rückgangsraten | Wie entwickelt sich die Sterblichkeit nach 2075, wenn der Pfad der Lebenserwartung nicht mehr steuert? | KI (Claude) |
| [A-3.7](A-3-nach-dem-amtlichen-horizont.md#a-3-7) | Sterblichkeit der Hochaltrigen | Wie stark sinkt die Sterblichkeit im höchsten Alter, und wie tief darf sie fallen? | KI (Claude) |
| [A-3.8](A-3-nach-dem-amtlichen-horizont.md#a-3-8) | Wächter der Lebenserwartung nach 2075 | Was geschieht, wenn die gerechnete Lebenserwartung nach 2075 weit vom Pfad abweicht? | KI (Claude) |
| [A-3.9](A-3-nach-dem-amtlichen-horizont.md#a-3-9) | Lebenserwartung mit Stützpunkten | Wie erreicht die Sterblichkeit eine Lebenserwartung, die eine Person mit Stützpunkten 2055 und 2130 einstellt, auch nach 2075, wenn der Pfad die Sterblichkeit nicht mehr steuert? | KI (Claude) |

### A-4 [Abgleich mit dem BFS](A-4-abgleich-mit-dem-bfs.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [A-4.1](A-4-abgleich-mit-dem-bfs.md#a-4-1) | Prüfschwellen gegen die Bevölkerungsszenarien | Wie genau muss das Modell die Bevölkerungsszenarien des Bundesamts für Statistik (BFS) treffen, in welchen Szenarien und Jahren? | KI (Claude) |
| [A-4.2](A-4-abgleich-mit-dem-bfs.md#a-4-2) | Startbestand für den Abgleich mit dem BFS | Mit welchem Bestand startet der Vergleich mit den Szenarien des Bundesamts für Statistik (BFS)? | KI (Claude) |

<a id="b-erwerb-und-beitraege"></a>

## B Erwerb und Beiträge

### B-1 [Löhne](B-1-loehne.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [B-1.1](B-1-loehne.md#b-1-1) | Reales Lohnwachstum als Eingabe | Welche Lohngrösse ist Eingabe des Modells: das nominale oder das reale Lohnwachstum? | KI (Claude) |
| [B-1.2](B-1-loehne.md#b-1-2) | Strukturfaktor je Geschlecht bis 2040 | Wie kommt die Veränderung der Lohnstruktur bis 2040 in die AHV-pflichtigen Einkommen? | KI (Claude) |
| [B-1.3](B-1-loehne.md#b-1-3) | Teuerung und Reallohn nach 2040 | Welche Teuerung und welches reale Lohnwachstum gelten nach 2040, dem Ende der Annahmen des Bundesamts für Sozialversicherungen (BSV)? | KI (Claude) |
| [B-1.4](B-1-loehne.md#b-1-4) | Strukturfaktor nach 2040 | Wie entwickelt sich der Strukturfaktor nach 2040? | KI (Claude) |

### B-2 [Erwerbstätige](B-2-erwerbstaetige.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [B-2.1](B-2-erwerbstaetige.md#b-2-1) | Erwerbsquoten aus den Szenarien des BFS | Woher kommen die Erwerbsquoten nach Alter und Geschlecht, und wie genau gibt das Modell die Erwerbsbevölkerung des Bundesamts für Statistik (BFS) wieder? | KI (Claude) |
| [B-2.2](B-2-erwerbstaetige.md#b-2-2) | Erwerbsquoten bei höherem Referenzalter | Wie ändern sich die Erwerbsquoten, wenn das Referenzalter über jenem des geltenden Rechts liegt? | KI (Claude) |
| [B-2.3](B-2-erwerbstaetige.md#b-2-3) | Erstes beitragspflichtiges Alter | Ab welchem Alter zählen Erwerbstätige für die Beiträge? | KI (Claude) |

### B-3 [Grenzgänger und Kurzaufenthalter](B-3-grenzgaenger-und-kurzaufenthalter.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [B-3.1](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-1) | Grenzgängerinnen und Grenzgänger | Wie kommen Grenzgängerinnen und Grenzgänger in die Beitragsbasis, und wie entwickelt sich ihre Zahl? | KI (Claude) |
| [B-3.2](B-3-grenzgaenger-und-kurzaufenthalter.md#b-3-2) | Kurzaufenthalter | Wie zählen erwerbstätige Kurzaufenthalter, für die es kein Szenario gibt? | KI (Claude) |

### B-4 [Beiträge](B-4-beitraege.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [B-4.1](B-4-beitraege.md#b-4-1) | Beiträge aus den AHV-pflichtigen Einkommen | Wie rechnet das Modell die Beiträge der Versicherten und der Arbeitgebenden? | KI (Claude) |
| [B-4.2](B-4-beitraege.md#b-4-2) | Freibetrag nach dem Referenzalter | Wie berücksichtigt das Modell, dass erwerbstätige Rentnerinnen und Rentner nur auf einem Teil ihres Einkommens Beiträge zahlen? | KI (Claude) |
| [B-4.3](B-4-beitraege.md#b-4-3) | Kalibrierungsfaktor der Beiträge | Wie trifft das Modell die gebuchten Beiträge im Startjahr? | KI (Claude) |
| [B-4.4](B-4-beitraege.md#b-4-4) | Ohne Einkommensverteilung | Rechnet das Modell mit einer Verteilung der AHV-pflichtigen Einkommen, etwa nach Perzentilen? | KI (Claude) |
| [B-4.5](B-4-beitraege.md#b-4-5) | Einkommen unter dem Freibetrag nach dem Referenzalter | Wie rechnet das Modell mit Personen, die nach dem Referenzalter weniger als den Freibetrag verdienen? | KI (Claude) |

<a id="c-leistungen"></a>

## C Leistungen

### C-1 [Rentenalter und Rentenbezug](C-1-rentenalter-und-rentenbezug.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-1.1](C-1-rentenalter-und-rentenbezug.md#c-1-1) | Referenzalter je Jahrgang, einmal für alle Module | Wie bestimmt das Modell das Referenzalter einer Person, und rechnen alle Teile des Modells mit demselben Wert? | KI (Claude) |
| [C-1.2](C-1-rentenalter-und-rentenbezug.md#c-1-2) | Bezugsquoten nach Alter | Welcher Anteil der Bevölkerung bezieht in welchem Alter eine Altersrente in der Schweiz? | KI (Claude) |
| [C-1.3](C-1-rentenalter-und-rentenbezug.md#c-1-3) | Basisjahr beobachtet, Regler ab 2026 | Verändern Regler des Referenzalters das Basisjahr 2025? | KI (Claude) |
| [C-1.4](C-1-rentenalter-und-rentenbezug.md#c-1-4) | Wirkung eines höheren Referenzalters und Weitergabe an das Verhalten | Wie gross ist die Wirkung eines höheren Referenzalters auf die AHV, woraus besteht sie, und stimmt sie mit den Zahlen des Bundesrates überein? | KI (Claude) |
| [C-1.5](C-1-rentenalter-und-rentenbezug.md#c-1-5) | Wirkung eines tieferen Referenzalters | Was kostet es, wenn das Referenzalter sinkt, zum Beispiel auf 64 Jahre? | KI (Claude) |
| [C-1.6](C-1-rentenalter-und-rentenbezug.md#c-1-6) | Witwen in der Rentenstatistik und erleichterter Vorbezug | Wie viele Frauen beziehen vor und im Jahr des Referenzalters eine Altersrente, wenn die Statistik nach Alter auch Witwen zählt und die Jahrgänge 1961 bis 1969 leichter vorbeziehen können? | KI (Claude) |
| [C-1.7](C-1-rentenalter-und-rentenbezug.md#c-1-7) | Kürzung beim Vorbezug nach bezogenen Jahren | Um wie viel sinken die Renten eines Jahrgangs, wenn sich das Referenzalter oder der Kürzungssatz beim Vorbezug ändert? | KI (Claude) |

### C-2 [Hinterlassenen- und Kinderrenten](C-2-hinterlassenen-und-kinderrenten.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-2.1](C-2-hinterlassenen-und-kinderrenten.md#c-2-1) | Treiber der Witwenrenten | Womit wachsen die Witwenrenten in der Schweiz? | KI (Claude) |
| [C-2.2](C-2-hinterlassenen-und-kinderrenten.md#c-2-2) | Treiber der Witwerrenten | Womit wachsen die Witwerrenten in der Schweiz? | KI (Claude) |
| [C-2.3](C-2-hinterlassenen-und-kinderrenten.md#c-2-3) | Witwerrenten nach dem Urteil des EGMR | Wie bildet das Modell die zusätzlichen Witwerrenten ab, die seit dem Urteil des Europäischen Gerichtshofs für Menschenrechte (EGMR) vom 11.10.2022 entstehen? | KI (Claude) |
| [C-2.4](C-2-hinterlassenen-und-kinderrenten.md#c-2-4) | Hinterlassenenrenten im Ausland | Womit wachsen die Witwen- und Witwerrenten an Personen mit Wohnsitz im Ausland? | KI (Claude) |
| [C-2.5](C-2-hinterlassenen-und-kinderrenten.md#c-2-5) | Treiber der Waisenrenten | Womit wachsen die Waisenrenten? | KI (Claude) |
| [C-2.6](C-2-hinterlassenen-und-kinderrenten.md#c-2-6) | Treiber der Kinderrenten | Womit wachsen die Kinderrenten zu den Altersrenten? | KI (Claude) |
| [C-2.7](C-2-hinterlassenen-und-kinderrenten.md#c-2-7) | Zusatzrenten für Ehepartner | Was geschieht mit den Zusatzrenten für Ehepartner? | KI (Claude) |
| [C-2.8](C-2-hinterlassenen-und-kinderrenten.md#c-2-8) | Todesfälle im Treiber | Wie misst das Modell die Todesfälle, an denen die Treiber der Hinterlassenenrenten hängen? | KI (Claude) |
| [C-2.9](C-2-hinterlassenen-und-kinderrenten.md#c-2-9) | Drift der Hinterlassenen- und Kinderrenten | Was gilt, wenn die Rückrechnung zeigt, dass ein Posten der Hinterlassenen- oder Kinderrenten von seinem Treiber abweicht? | KI (Claude) |
| [C-2.10](C-2-hinterlassenen-und-kinderrenten.md#c-2-10) | Kinderrenten nach dem Alter von Eltern und Kindern | Wie viele Kinder von Altersrentnerinnen und Altersrentnern haben künftig Anspruch auf eine Kinderrente, auch bei einem anderen Referenzalter? | KI (Claude) |

### C-3 [Höhe der Altersrenten](C-3-hoehe-der-altersrenten.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-3.1](C-3-hoehe-der-altersrenten.md#c-3-1) | Renten je Jahrgang in Minimalrenten | In welcher Grösse führt das Modell die Höhe der Altersrenten, und wie entwickelt sich eine laufende Rente? | KI (Claude) |
| [C-3.2](C-3-hoehe-der-altersrenten.md#c-3-2) | Ohne Rentenformel je Person | Rechnet das Modell die Renten nach Nationalität oder mit der Rentenformel für einzelne Personen? | KI (Claude) |
| [C-3.3](C-3-hoehe-der-altersrenten.md#c-3-3) | Verteilung der Altersrenten auf Rentenskalen | Wie verteilen sich die Altersrenten eines Jahres auf Voll- und Teilrenten und auf Minimal- und Maximalrenten? | KI (Claude) |
| [C-3.4](C-3-hoehe-der-altersrenten.md#c-3-4) | Erziehungs- und Betreuungsgutschriften | Wie berücksichtigt das Modell die Erziehungs- und Betreuungsgutschriften? | KI (Claude) |
| [C-3.5](C-3-hoehe-der-altersrenten.md#c-3-5) | Neurente bis 2040 | Wie entwickelt sich die Höhe der Neurenten bis 2040? | KI (Claude) |
| [C-3.6](C-3-hoehe-der-altersrenten.md#c-3-6) | Wie Trends gerechnet werden | Wie rechnet das Modell lineare Trends aus der AHV-Statistik? | KI (Claude) |
| [C-3.7](C-3-hoehe-der-altersrenten.md#c-3-7) | Neurente nach 2040 und Strukturfaktor | Folgt die Neurente nach 2040 den höheren relativen Einkommen, die der Strukturfaktor beschreibt? | KI (Claude) |
| [C-3.8](C-3-hoehe-der-altersrenten.md#c-3-8) | Altersfaktor des Bestands | Wie ändert sich die Durchschnittsrente eines Jahrgangs von einem Jahr aufs nächste? | KI (Claude) |
| [C-3.9](C-3-hoehe-der-altersrenten.md#c-3-9) | Beitragsjahre für eine volle Rente | Wie bildet das Modell einen Hebel ab, der die Beitragsjahre für eine volle Rente von 44 auf 45 setzt? | KI (Claude) |
| [C-3.10](C-3-hoehe-der-altersrenten.md#c-3-10) | Gutschriften folgen der Geburtenziffer | Ändern sich die Erziehungsgutschriften der künftigen Neurenten, wenn die Geburtenziffer vom Szenario abweicht? | KI (Claude) |
| [C-3.11](C-3-hoehe-der-altersrenten.md#c-3-11) | Höchstbetrag der Renten eines Ehepaars | Wie rechnet das Modell einen höheren Höchstbetrag der beiden Renten eines Ehepaares (Plafonierung, Art. 35 AHVG), obwohl es keine Ehepaare kennt? | KI (Claude) |
| [C-3.12](C-3-hoehe-der-altersrenten.md#c-3-12) | Spätere Kürzung der Ehemänner | Ab wann senkt die Rente der Frau die Rente des Ehemanns, wenn Frauen ihre Rente später beziehen? | KI (Claude) |
| [C-3.13](C-3-hoehe-der-altersrenten.md#c-3-13) | Plafond der Ehepaare zusammen mit Gutschriften und Referenzalter | Was ändert ein höherer Plafond für Ehepaare an der Wirkung der Gutschriften und an der späteren Kürzung der Ehemänner? | KI (Claude) |

### C-4 [Rentenanpassung](C-4-rentenanpassung.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-4.1](C-4-rentenanpassung.md#c-4-1) | Zeitpunkt und Auslöser der Anpassung | Wann passt das Modell die Renten an Löhne und Preise an? | KI (Claude) |
| [C-4.2](C-4-rentenanpassung.md#c-4-2) | Rentenindex | Wie ist der Rentenindex aufgebaut, mit dem das Modell die Renten nach der letzten Verordnung anpasst? | KI (Claude) |
| [C-4.3](C-4-rentenanpassung.md#c-4-3) | Stand des Mischindexes seit der letzten Verordnung | Ab welchem Stand von Lohn- und Preisindex misst das Modell die Anpassungen nach der letzten Verordnung? | KI (Claude) |
| [C-4.4](C-4-rentenanpassung.md#c-4-4) | Verzögerung des Rentenindexes | Welche Stände von Lohn- und Preisindex gelten für die Anpassung eines Jahres? | KI (Claude) |
| [C-4.5](C-4-rentenanpassung.md#c-4-5) | Rundung der Minimalrente | Wie rundet das Modell die angepasste Minimalrente? | KI (Claude) |
| [C-4.6](C-4-rentenanpassung.md#c-4-6) | Wachstum der Ausgaben und Wirkung des Mischindexes | Was enthalten die 100 Prozent des Fonds in Prozent der Ausgaben, und wie gross ist die Wirkung, wenn die Löhne im Mischindex weniger zählen? | KI (Claude) |

### C-5 [Rentensumme, 13. Altersrente und Rentenzuschlag](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-5.1](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-1) | Renten eines Jahres aus den Beständen im Dezember | Wie wird aus dem Rentenbestand im Dezember die Rentensumme eines ganzen Jahres? | KI (Claude) |
| [C-5.2](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2) | Kalibrierungsfaktor der Renten | Wie trifft das Modell die gebuchten ordentlichen Renten im Startjahr? | KI (Claude) |
| [C-5.3](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3) | 13. Altersrente | Wie rechnet das Modell die 13. Altersrente? | KI (Claude) |
| [C-5.4](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-4) | Anspruch auf den Rentenzuschlag: Vorbezug und Jahrgänge | Welche Frauen erhalten den Rentenzuschlag der Übergangsgeneration, und welchem Jahr ordnet das Modell jeden Jahrgang zu? | KI (Claude) |
| [C-5.5](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-5) | Rentenzuschlag: Bemessung und Anpassung | Wie behandelt das Modell den Rentenzuschlag der Übergangsgeneration bei Anpassung, Bemessung und Zahlung? | KI (Claude) |
| [C-5.6](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-6) | Mittlerer Grundzuschlag | Wie hoch ist der Grundzuschlag des Rentenzuschlags im Mittel? | KI (Claude) |
| [C-5.7](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-7) | Kürzung des Rentenzuschlags bei unvollständiger Beitragsdauer | Wie kürzt das Modell den Rentenzuschlag bei unvollständiger Beitragsdauer? | KI (Claude) |
| [C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8) | Jahresbeträge aus zwei Jahresenden | Mit welchem Bestand rechnet das Modell Beträge, die über ein ganzes Jahr fliessen? | KI (Claude) |

### C-6 [Renten im Ausland](C-6-renten-im-ausland.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-6.1](C-6-renten-im-ausland.md#c-6-1) | Verhältnis zu den Renten in der Schweiz | Wie entwickeln sich die Altersrenten im Ausland bis 2040 und danach? | KI (Claude) |
| [C-6.2](C-6-renten-im-ausland.md#c-6-2) | Zuschlag für Grenzgänger ab 2041 | Wie wirken die Grenzgängerinnen und Grenzgänger, die heute Beiträge zahlen, auf die Renten im Ausland? | KI (Claude) |
| [C-6.3](C-6-renten-im-ausland.md#c-6-3) | Abstand zwischen Grenzarbeit und Rente | Wie viele Jahre liegen im Mittel zwischen einem Beitrag und der Rente, die daraus im Ausland gezahlt wird ($L$)? | KI (Claude) |
| [C-6.4](C-6-renten-im-ausland.md#c-6-4) | Reihe der Grenzgänger ab 1991 | Ab welchem Jahr reicht die beobachtete Reihe der Grenzgänger, und was gilt, wenn eine Einstellung davor greift? | KI (Claude) |
| [C-6.5](C-6-renten-im-ausland.md#c-6-5) | Ansprüche der Ausgewanderten | Was geschieht mit den Renten im Ausland, wenn eine eigene Einstellung die Aus- oder Einwanderung ändert? | KI (Claude) |
| [C-6.6](C-6-renten-im-ausland.md#c-6-6) | Beitragsjahre der zusätzlich Gewanderten | Um wie viel ändern sich die Renten, wenn mehr oder weniger Personen ein- oder auswandern als im Szenario? | KI (Claude) |

### C-7 [Hilflosenentschädigung und übrige Ausgaben](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [C-7.1](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-1) | Hilflosenentschädigung | Wie entwickelt sich die Hilflosenentschädigung der AHV? | KI (Claude) |
| [C-7.2](C-7-hilflosenentschaedigung-und-uebrige-ausgaben.md#c-7-2) | Übrige Ausgaben | Wie entwickeln sich die übrigen Ausgaben der AHV? | KI (Claude) |

<a id="d-finanzen"></a>

## D Finanzen

### D-1 [Einnahmen](D-1-einnahmen.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-1.1](D-1-einnahmen.md#d-1-1) | Bundesbeitrag | Wie hoch ist der Beitrag des Bundes an die AHV, und woran hängt er? | KI (Claude) |
| [D-1.2](D-1-einnahmen.md#d-1-2) | Mehrwertsteuer bis 2040 | Wie rechnet das Modell den Ertrag der Mehrwertsteuer für die AHV bis 2040 und in der Rückrechnung 2016–2025? | KI (Claude) |
| [D-1.3](D-1-einnahmen.md#d-1-3) | Mehrwertsteuer im ersten Jahr einer Änderung | Wie schnell erreicht eine Änderung der Mehrwertsteuersätze die Einnahmen der AHV? | KI (Claude) |
| [D-1.4](D-1-einnahmen.md#d-1-4) | Mehrwertsteuer nach 2035 | Rechnet das Modell nach 2035 weiter mit der Mehrwertsteuer für die AHV, obwohl die Befugnis des Bundes, sie zu erheben, in der Verfassung bis Ende 2035 befristet ist? | KI (Claude) |
| [D-1.5](D-1-einnahmen.md#d-1-5) | Mehrwertsteuer nach 2040 | Wie wächst der Ertrag der Mehrwertsteuer nach 2040, wenn es keine amtliche Annahme mehr gibt? | KI (Claude) |
| [D-1.6](D-1-einnahmen.md#d-1-6) | Übrige Einnahmen | Wie entwickeln sich die Spielbankenabgabe, die Einnahmen aus Regress und die übrigen Erträge? | KI (Claude) |

### D-2 [Fonds und Anlageergebnis](D-2-fonds-und-anlageergebnis.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-2.1](D-2-fonds-und-anlageergebnis.md#d-2-1) | Fonds und Schuld der IV | Was zählt im Modell als Fonds der AHV, und wo steht die Schuld der Invalidenversicherung (IV)? | KI (Claude) |
| [D-2.2](D-2-fonds-und-anlageergebnis.md#d-2-2) | Schuld der IV | Wie entwickelt sich die Schuld der Invalidenversicherung (IV) gegenüber der AHV in der Projektion? | KI (Claude) |
| [D-2.3](D-2-fonds-und-anlageergebnis.md#d-2-3) | Anlageergebnis | Wie rechnet das Modell das Anlageergebnis des Fonds? | KI (Claude) |
| [D-2.4](D-2-fonds-und-anlageergebnis.md#d-2-4) | Reale Rendite nach 2040 | Welche reale Rendite erzielt der Fonds nach 2040, wenn das Bundesamt für Sozialversicherungen (BSV) keine Annahme mehr nennt? | KI (Claude) |
| [D-2.5](D-2-fonds-und-anlageergebnis.md#d-2-5) | Negativer Fonds | Was rechnet das Modell, wenn der Fonds negativ wird? | KI (Claude) |
| [D-2.6](D-2-fonds-und-anlageergebnis.md#d-2-6) | Zins der IV, gebundenes Geld und Kosten des Fonds | Welcher Teil des Kapitals bringt eine Rendite, welchen Zins zahlt die IV auf ihrer Schuld, und was kostet die Verwaltung des Fonds? | KI (Claude) |

### D-3 [Kennzahlen](D-3-kennzahlen.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-3.1](D-3-kennzahlen.md#d-3-1) | Kennzahlen | Welche Kennzahlen weist das Modell neben den Beträgen aus, und wie sind sie definiert? | KI (Claude) |
| [D-3.2](D-3-kennzahlen.md#d-3-2) | Finanzierungsbedarf und Wert eines Punktes | Was heisst ein zusätzlicher Mehrwertsteuer-Punkt oder ein zusätzliches Lohnprozent, und wie rechnet die Webseite daraus den Finanzierungsbedarf? | KI (Claude) |

<!--plattform-->
Mit eingeschalteter Plattform für Fachleute (Schalter `plattform` in `web/site.yaml`, Vorgabe `aus`) kommen dazu:

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-3.3](D-3-kennzahlen.md#d-3-3) | Wer zahlt? | Wie zeigt die Plattform für Fachleute, wer bei einem Vorschlag wie viel mehr zahlt? | KI (Claude) |
| [D-3.4](D-3-kennzahlen.md#d-3-4) | Mittlere Rente im Monat | Welche Rente nennt die Plattform für Fachleute, wenn sie zeigt, was ein Vorschlag für Pensionierte ändert? | KI (Claude) |

<!--/plattform-->

### D-4 [Abgleich mit dem BSV](D-4-abgleich-mit-dem-bsv.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-4.1](D-4-abgleich-mit-dem-bsv.md#d-4-1) | Prüfschwellen gegen die Finanzperspektiven | Wie genau muss das Modell die Finanzperspektiven des Bundesamts für Sozialversicherungen (BSV) treffen? | KI (Claude) |
| [D-4.2](D-4-abgleich-mit-dem-bsv.md#d-4-2) | Startbestand für den Abgleich mit dem BSV | Mit welcher Bevölkerung startet das Modell, wenn es mit dem Bundesamt für Sozialversicherungen (BSV) verglichen wird? | KI (Claude) |
| [D-4.3](D-4-abgleich-mit-dem-bsv.md#d-4-3) | Basisfall mit den veröffentlichten Annahmen | Darf der Basisfall an die Ergebnisse des Bundesamts für Sozialversicherungen (BSV) angepasst werden, damit er die Prüfschwellen hält? | KI (Claude) |
| [D-4.4](D-4-abgleich-mit-dem-bsv.md#d-4-4) | Überleitung je Jahr | Wie wird eine Abweichung des Modells von den Finanzperspektiven des Bundesamts für Sozialversicherungen (BSV) erklärt? | KI (Claude) |
| [D-4.5](D-4-abgleich-mit-dem-bsv.md#d-4-5) | BSV-Nachbau | Liegt eine Abweichung von den Finanzperspektiven des Bundesamts für Sozialversicherungen (BSV) in der Rundung seiner veröffentlichten Annahmen oder in der Mechanik des Modells? | KI (Claude) |
| [D-4.6](D-4-abgleich-mit-dem-bsv.md#d-4-6) | Abnahme mit ausgewiesener Abweichung | Was gilt, wenn das Modell den Abgleich mit dem Bundesamt für Sozialversicherungen (BSV) verfehlt und keine Prüfung einen Fehler der Mechanik findet? | KI (Claude) |
| [D-4.7](D-4-abgleich-mit-dem-bsv.md#d-4-7) | Hinweis bei Ergebnissen nach 2040 | Wie kennzeichnet das Modell Ergebnisse nach 2040, dem letzten Jahr des Abgleichs mit dem Bundesamt für Sozialversicherungen (BSV)? | KI (Claude) |

### D-5 [Kapital pro Geburt](D-5-kapital-pro-geburt.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-5.1](D-5-kapital-pro-geburt.md#d-5-1) | Hebel und Auslegung | Was heisst «Kapital pro Geburt», und mit welchen Vorgaben rechnet das Modell, wenn jemand den Hebel einschaltet? | KI (Claude) |
| [D-5.2](D-5-kapital-pro-geburt.md#d-5-2) | Finanzierung und Anlage | Wer zahlt das Kapital, und welche Rendite erzielt es? | KI (Claude) |
| [D-5.3](D-5-kapital-pro-geburt.md#d-5-3) | Rentenumwandlung und Kollektiv | Wie und ab wann wird aus dem Kapital eine lebenslange Rente, und was geschieht mit dem Kapital von Verstorbenen und Ausgewanderten? | KI (Claude) |
| [D-5.4](D-5-kapital-pro-geburt.md#d-5-4) | Ersatz der AHV-Rente | Wie wirkt die Rente des Fonds auf die Ausgaben der AHV und auf den Bundesbeitrag? | KI (Claude) |

### D-6 [Ergänzungsleistungen und Solidaritätsfonds](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [D-6.1](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-1) | Grundlage der Ergänzungsleistungen zur AHV | Welche amtlichen Zahlen tragen die Rechnung der Ergänzungsleistungen zur AHV, und was zählt dazu? | KI (Claude) |
| [D-6.2](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-2) | Fortschreibung der Ergänzungsleistungen | Wie schreibt das Modell die Zahl der EL-Fälle und die mittlere EL je Fall fort? | KI (Claude) |
| [D-6.3](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-3) | Aufteilung auf Bund und Kantone | Wie teilt das Modell die EL zur AHV auf Bund und Kantone auf? | KI (Claude) |
| [D-6.4](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-4) | Solidaritätsfonds für Ergänzungsleistungen | Wie rechnet das Modell einen Fonds, der pro Geburt gespeist wird und später Ergänzungsleistungen zur AHV zahlt? | KI (Claude) |

<a id="l-langfrist-und-szenarien"></a>

## L Langfrist und Szenarien

### L-1 [Szenarien und Rechtsstand](L-1-szenarien-und-rechtsstand.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [L-1.1](L-1-szenarien-und-rechtsstand.md#l-1-1) | Drei Szenarien des BFS | Was bedeuten die Szenarien Tief, Basis und Hoch? | KI (Claude) |
| [L-1.2](L-1-szenarien-und-rechtsstand.md#l-1-2) | Geltende Ordnung als Rechtsstand | Mit welchem Recht rechnet der Basisfall? | KI (Claude) |
| [L-1.3](L-1-szenarien-und-rechtsstand.md#l-1-3) | Beschlüsse nach dem Stichtag des Rechts | Was geschieht mit Beschlüssen, die nach dem 2.7.2026 gefasst werden? | KI (Claude) |
| [L-1.4](L-1-szenarien-und-rechtsstand.md#l-1-4) | Geltende Ordnung ohne Reformen | Enthalten die Ergebnisse Reformen oder Reaktionen der Politik? | KI (Claude) |
| [L-1.5](L-1-szenarien-und-rechtsstand.md#l-1-5) | Annahmen nach den amtlichen Horizonten | Was gilt grundsätzlich nach dem letzten Jahr, für das eine amtliche Quelle einen Wert nennt? | KI (Claude) |

### L-2 [Alternative Parametersätze](L-2-alternative-parametersaetze.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [L-2.1](L-2-alternative-parametersaetze.md#l-2-1) | Wirkung der Parametersätze und Tabelle «Alle Annahmen» | Wie wird die Wirkung eines alternativen Parametersatzes gezeigt, und wo sieht man alle Annahmen mit ihren Alternativen? | KI (Claude) |
| [L-2.2](L-2-alternative-parametersaetze.md#l-2-2) | Geburtenrate alternativ | Was, wenn die Geburtenziffer in jedem Szenario auf einem festen Wert unter dem Pfad des Bundesamts für Statistik (BFS) bleibt, und wie bleibt dabei die Rangfolge der Szenarien erhalten? | KI (Claude) |
| [L-2.3](L-2-alternative-parametersaetze.md#l-2-3) | Erholung der Geburtenziffer | Was, wenn sich die Geburtenziffer langfristig erholt? | KI (Claude) |
| [L-2.4](L-2-alternative-parametersaetze.md#l-2-4) | Vergleichsläufe zur Lebenserwartung | Wie stark hängt das Ergebnis an der Regel für die Lebenserwartung nach dem amtlichen Horizont? | KI (Claude) |

### L-3 [Sensitivität und Unsicherheit](L-3-sensitivitaet-und-unsicherheit.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [L-3.1](L-3-sensitivitaet-und-unsicherheit.md#l-3-1) | Bandbreiten der Sensitivität | Welche Annahmen variiert die Sensitivität, in welchen Bandbreiten und ab wann? | KI (Claude) |
| [L-3.2](L-3-sensitivitaet-und-unsicherheit.md#l-3-2) | Grösste Hebel | Welche Annahmen wirken am stärksten auf das langfristige Ergebnis, und wie wird das festgestellt? | KI (Claude) |
| [L-3.3](L-3-sensitivitaet-und-unsicherheit.md#l-3-3) | Zerlegung des Umlageergebnisses | Woraus entsteht die Veränderung des Umlageergebnisses von 2040 bis 2130? | KI (Claude) |
| [L-3.4](L-3-sensitivitaet-und-unsicherheit.md#l-3-4) | Unklarheiten und Streitpunkte | Wo stehen alle Annahmen, offenen Punkte, Streitpunkte und Grenzen des Modells an einer Stelle? | KI (Claude) |
| [L-3.5](L-3-sensitivitaet-und-unsicherheit.md#l-3-5) | Wirkung je Einstellung und Zusammenwirken | Wie zeigt die Webseite, was jede Einstellung für sich bewirkt, wenn jemand mehrere Regler verstellt? | KI (Claude) |
| [L-3.6](L-3-sensitivitaet-und-unsicherheit.md#l-3-6) | Unsichere Annahmen mit einem zweiten Wert | Wie zeigt das Modell grosse Annahmen, für die es einen zweiten belegten Wert gibt? | KI (Claude) |

### L-4 [Stochastische Projektion](L-4-stochastische-projektion.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [L-4.1](L-4-stochastische-projektion.md#l-4-1) | Wahrscheinlichkeiten unter den Annahmen des Modells | Wie kann OpenAHV sagen, wie wahrscheinlich ein Ergebnis ist, obwohl das BFS und das BSV nur Szenarien ohne Wahrscheinlichkeiten veröffentlichen? | KI (Claude) |
| [L-4.2](L-4-stochastische-projektion.md#l-4-2) | Zufallsgrössen und Prozesse | Welche Annahmen schwanken in der Simulation, und nach welchem Gesetz? | KI (Claude) |
| [L-4.3](L-4-stochastische-projektion.md#l-4-3) | Schätzung aus den Messreihen | Wie gross, wie beharrlich und wie verbunden sind die Schwankungen, und aus welchen Jahren wird das geschätzt? | KI (Claude) |
| [L-4.4](L-4-stochastische-projektion.md#l-4-4) | Zahl der Läufe, Startwert und gespeichertes Ergebnis | Wie viele Läufe rechnet die Simulation, wie bleibt sie nachrechenbar, und was wird gespeichert? | KI (Claude) |
| [L-4.5](L-4-stochastische-projektion.md#l-4-5) | Prüfung des Fächers | Woran wird geprüft, ob der Fächer zu eng oder zu weit ist, und wie stark hängt er an der Methode? | KI (Claude) |
| [L-4.6](L-4-stochastische-projektion.md#l-4-6) | Darstellung auf der Webseite | Wie zeigt die Webseite den Fächer und die Wahrscheinlichkeiten? | KI (Claude) |

<a id="v-pruefung-an-der-vergangenheit"></a>

## V Prüfung an der Vergangenheit

### V-1 [Grundsätze](V-1-grundsaetze.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [V-1.1](V-1-grundsaetze.md#v-1-1) | Prüfschwellen vorab festgelegt | Wann werden Prüfschwellen festgelegt, und wie dürfen sie sich ändern? | KI (Claude) |
| [V-1.2](V-1-grundsaetze.md#v-1-2) | Folge einer Überschreitung | Was folgt, wenn das Modell eine Prüfschwelle überschreitet? | KI (Claude) |
| [V-1.3](V-1-grundsaetze.md#v-1-3) | Die Vergangenheit prüft, sie eicht nicht | Darf das Modell an die Ist-Zahlen der Vergangenheit oder an eine fremde Prognose angepasst werden? | KI (Claude) |
| [V-1.4](V-1-grundsaetze.md#v-1-4) | Kalibrierungsfaktoren und Startwerte | Welche Kalibrierungsfaktoren sind erlaubt, und wie werden sie bestimmt? | KI (Claude) |
| [V-1.5](V-1-grundsaetze.md#v-1-5) | Frühestes Startjahr der Prüfung an der Vergangenheit | Ab welchem Jahr kann das Modell an der Vergangenheit geprüft werden, und warum beginnt die Prüfung 2015? | KI (Claude) |
| [V-1.6](V-1-grundsaetze.md#v-1-6) | Archiv der Prognosen | Wie lässt sich später prüfen, wie gut eine frühere Version des Modells die Zukunft getroffen hat? | KI (Claude) |

### V-2 [Rückrechnung 2015 bis 2025](V-2-rueckrechnung-2015-bis-2025.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [V-2.1](V-2-rueckrechnung-2015-bis-2025.md#v-2-1) | Rückrechnung mit Ist-Eingaben | Wie rechnet das Modell die Jahre 2015 bis 2025 nach? | KI (Claude) |
| [V-2.2](V-2-rueckrechnung-2015-bis-2025.md#v-2-2) | Einmalige Beträge im Startwert | Gehören einmalige Beträge der Rechnung in den Startwert eines Basisjahres? | KI (Claude) |
| [V-2.3](V-2-rueckrechnung-2015-bis-2025.md#v-2-3) | Prüfschwelle der Rückrechnung und Rechnungslegung | Wie genau muss die Rückrechnung die Betriebsrechnungen treffen, und mit welcher Rechnungslegung wird verglichen? | KI (Claude) |
| [V-2.4](V-2-rueckrechnung-2015-bis-2025.md#v-2-4) | Beobachteter Strukturfaktor als Diagnose | Was geschieht, wenn die Beiträge der Rückrechnung die Rechnung verfehlen? | KI (Claude) |
| [V-2.5](V-2-rueckrechnung-2015-bis-2025.md#v-2-5) | Rollierende Rückrechnung | Wie gross ist der Fehler der Mechanik je Prognosehorizont, wenn die Eingaben bekannt sind? | KI (Claude) |

### V-3 [Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1) | Startjahre und Fassungen des BSV | Ab welchen Jahren rechnet das Modell mit dem damaligen Wissen, und mit welcher Prognose des Bundesamts für Sozialversicherungen (BSV) wird verglichen? | KI (Claude) |
| [V-3.2](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2) | Stichtag des Wissens | Welches Datum gilt in der Prognose mit dem damaligen Wissen als Stand des Wissens? | KI (Claude) |
| [V-3.3](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-3) | Rechtsstände und Urteil des EGMR | Mit welchem Recht rechnet die Prognose mit dem damaligen Wissen? | KI (Claude) |
| [V-3.4](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4) | Bevölkerung und Erwerb mit dem damaligen Wissen | Woher kommen Bevölkerung, Erwerbsquoten, Lebenserwartung und Grenzgänger in der Prognose mit dem damaligen Wissen? | KI (Claude) |
| [V-3.5](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-5) | Minimalrente nach den bekannten Verordnungen | Welche Minimalrente gilt in der Prognose mit dem damaligen Wissen? | KI (Claude) |
| [V-3.6](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-6) | Aus Verordnungen abgeleitete Regeln | Bringen die Verzögerung des Rentenindexes und die Rundung der Minimalrente Wissen von später in die Prognose mit dem damaligen Wissen? | KI (Claude) |
| [V-3.7](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-7) | Trends nur mit Daten bis zum Startjahr | Mit welchen Daten werden die Trends der Neurenten und der Renten im Ausland in der Prognose mit dem damaligen Wissen geschätzt? | KI (Claude) |
| [V-3.8](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-8) | Mehrwertsteuer in der Prognose | Wie wächst die Mehrwertsteuer in der Prognose mit dem damaligen Wissen? | KI (Claude) |
| [V-3.9](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-9) | Strukturfaktor der Fassung | Welcher Strukturfaktor gilt in der Prognose mit dem damaligen Wissen? | KI (Claude) |
| [V-3.10](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-10) | Rendite und Fonds in der Prognose | Welche Rendite gilt in der Prognose mit dem damaligen Wissen, und wie wird der Fehler des Fonds beurteilt? | KI (Claude) |
| [V-3.11](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-11) | Lesart der Schwellen | Wie werden die Schwellen b1 bis b3 der Prüfung an der Vergangenheit gelesen? | KI (Claude) |
| [V-3.12](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12) | Urteile zu den Schwellen b1 bis b3 | Welcher Lauf entscheidet über das Urteil zu einer Schwelle der Prüfung an der Vergangenheit? | KI (Claude) |
| [V-3.13](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-13) | Zerlegung des Fehlers | Wie wird der Fehler einer Prognose mit dem damaligen Wissen erklärt? | KI (Claude) |

### V-4 [Die Korrektur von 2024](V-4-die-korrektur-von-2024.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [V-4.1](V-4-die-korrektur-von-2024.md#v-4-1) | Test zur Korrektur von 2024 | Hätte das Modell die Ausgaben 2024 auch so hoch projiziert wie die Finanzperspektiven vom 22.5.2024? | KI (Claude) |

### V-5 [Bandbreite früherer Prognosen](V-5-bandbreite-frueherer-prognosen.md)

| Kürzel | Titel | Frage | Festgelegt von |
|---|---|---|---|
| [V-5.1](V-5-bandbreite-frueherer-prognosen.md#v-5-1) | Bandbreite früherer Prognosen | Wie zeigt OpenAHV, wie unsicher eine Prognose ist, ohne Wahrscheinlichkeiten zu erfinden? | KI (Claude) |
