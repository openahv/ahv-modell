# Grenzen und offene Punkte

Ein Modell ist nur so gut wie seine Annahmen und seine Prüfung. Diese Seite sagt, was OpenAHV nicht kann, welche
Prüfziele es verfehlt, welche Annahmen am stärksten wirken und was noch offen ist. Jeder Punkt verweist auf den Entscheid,
der ihn regelt. Die Einzelheiten stehen in den Kapiteln
[Grenzen des Modells](methodenbericht/grenzen.qmd#sec-grenzen) und
[Unklarheiten und Streitpunkte](methodenbericht/unklarheiten.qmd#sec-unklarheiten) des Methodenberichts und im Register
[Geprüft und bewusst so belassen](entscheidungen/gepruefte-punkte.md); die Entscheide stehen im
[Entscheidkatalog](entscheidungen/README.md).

> **Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.** Was geprüft ist und mit welchem Ergebnis, steht
> auf der Seite [Qualitätssicherung](qualitaetssicherung.md).

Jede Auswertung mit Werten nach 2040 trägt einen festen Hinweis: Der Abgleich mit dem BSV ist nicht erfüllt, das Modell
ist mit ausgewiesener Abweichung abgenommen
([Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-7)). Das gilt für
jede Zahl nach 2040 auf dieser Seite.

## Was das Modell nicht kann

- **Der Basisfall rechnet keine Reformen und keine Reaktion der Politik.** Er zeigt die geltende Ordnung. Ein Fonds,
  der stark wächst oder tief ins Minus fällt, wäre politisch kaum stabil; die Politik würde vorher handeln. Im Basisfall
  fällt der Fonds 2070 auf −111,8 und 2100 auf −213,8 Prozent einer Jahresausgabe und liegt 2130 bei −98,7 Prozent;
  das zeigt die Grösse der Lücke, keine Prognose der Politik
  ([Entscheid L-1.4](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-4); Zahlen: [Kernzahlen der Läufe](entscheidungen/kernzahlen.md)).
  Das Gesetz sieht keinen negativen Fonds vor (Art. 107 Abs. 3 AHVG); das Modell rechnet ihn als Schuld mit
  real 2 Prozent Zins weiter ([Entscheid D-2.5](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-5)).
- **Hängige Vorlagen und neue Gesetze stecken nicht im Basisfall.** Dazu gehören die Reform der Hinterlassenenrenten
  (Geschäft 24.078), AHV 2030, der Sondersatz für Beherbergung bis Ende 2031 und die Individualbesteuerung. Sie bewegen den
  Fonds in beide Richtungen. Stand und Wirkung stehen im Kapitel
  [Unklarheiten](methodenbericht/unklarheiten.qmd#sec-haengige-vorlagen)
  ([Entscheid L-1.2](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-2)).
- **Es kennt keine Rückwirkungen.** Ändert sich ein Beitragssatz, nimmt das Modell nicht an, dass sich Bruttoinlandprodukt,
  Lohnsumme oder Zuwanderung ändern. Das BSV hat die Rückwirkungen 2026 schätzen lassen. Bei höheren Lohnbeiträgen machen sie 2040 rund
  3 Prozent der Wirkung auf den Fonds aus, beim Referenzalter rund 1 Prozent und bei der Mehrwertsteuer fast nichts
  ([Entscheid L-1.4](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-4)).
- **Es rechnet keine einzelnen Personen.** Es rechnet mit Durchschnittsrenten je Jahrgang und Geschlecht, nicht mit der
  Rentenformel je Person; dafür bräuchte es die Beitragsgeschichte jeder Person, und diese Daten sind nicht öffentlich.
  Die Zuwanderung des Szenarios wirkt darum auf die Zahl der Renten, nicht auf ihre Höhe. Wer mehr oder weniger Wanderung
  einstellt als das Szenario, ändert die Renten um die Beitragsjahre, die dazukommen oder wegfallen
  ([Entscheid C-3.2](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-2),
  [Entscheid C-3.5](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-5),
  [Entscheid C-6.6](entscheidungen/C-6-renten-im-ausland.md#c-6-6)).
- **Es hat keine Einkommensverteilung.** Alle Vollzeitstellen verdienen gleich viel, und Reformen, die nach Einkommen
  unterscheiden, brauchen eigene Daten; eine aktuelle amtliche Verteilung der AHV-Einkommen gibt es nicht
  ([Entscheid B-4.4](entscheidungen/B-4-beitraege.md#b-4-4)). Die Beiträge der Selbstständigen und der Nichterwerbstätigen
  (2025 5,4 Prozent aller Beiträge) haben im Basisfall keinen eigenen Term; ihre tieferen Sätze stecken im Kalibrierungsfaktor. Seit 2013
  stehen sie fast still. Bleiben jene der Selbstständigen bis 2040 in Franken gleich und wachsen jene der Nichterwerbstätigen um 3 Prozent
  pro Jahr, liegt der Fonds 2040 um 7,1 und 2070 um 38,5 Prozentpunkte tiefer
  ([Entscheid L-3.6](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-6), [Entscheid B-4.1](entscheidungen/B-4-beitraege.md#b-4-1),
  [Entscheid B-4.3](entscheidungen/B-4-beitraege.md#b-4-3)).
- **Es trennt die Bevölkerung nicht nach Staatsangehörigkeit,** wie es das BFS tut. Die Abweichung vom BFS liegt bis 2055
  höchstens bei 0,20 Prozent je Altersgruppe; für Regler weit weg von den drei Szenarien des BFS ist sie nicht gemessen
  ([Entscheid A-1.2](entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-2)).
- **Es kennt keine Konjunkturzyklen.** Löhne und Erwerbsquoten folgen den glatten Pfaden der amtlichen Annahmen, und
  Erwerbslose zählen wie Erwerbstätige
  ([Entscheid B-1.1](entscheidungen/B-1-loehne.md#b-1-1),
  [Entscheid B-2.1](entscheidungen/B-2-erwerbstaetige.md#b-2-1)).
- **Es rechnet die Erziehungs- und Betreuungsgutschriften nicht je Person.** Sie sind im Rentenniveau von 2025 enthalten;
  das Modell weist sie als Teil der Neurente aus (rund 3 Prozent nach der Spanne des Bundes von 50 bis 100 Franken im
  Monat) und lässt sie mit der Geburtenziffer und mit dem Regler für ihre Höhe wirken. Die Erwerbstätigkeit der Eltern
  ist nicht verknüpft; der Bund weist die Wirkung weder nach Geschlecht noch als Zeitreihe aus
  ([Entscheid C-3.4](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-4),
  [Entscheid C-3.10](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-10)).
- **Es kennt keine Ehepaare.** Einen höheren Höchstbetrag der Renten eines Ehepaars (Plafonierung) rechnet es über den
  Anteil der plafonierten Ehepaarrenten und die mittlere Kürzung, geeicht an der Schätzung des Bundesrates für 2030. Die
  Anhebung gilt im Mittel über alle Alter. Für eine Erhöhung nur für neue Renten braucht es ein Altersprofil der Ehepaare; es ist nicht
  veröffentlicht. Das Modell wählt es nach der Reihe des BSV vom Dezember 2026 und liegt, gleich gezählt, 2030 bis 2040 im Mittel 4 Prozent daneben. Die Entwicklung der
  Ehepaare nach 2040 ist nicht veröffentlicht, das Modell hält ihren Anteil fest
  ([Entscheid C-3.11](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-11)).
- **Es kennt keine Beitragsjahre je Person.** Bei «45 statt 44 Beitragsjahre» nimmt es an, dass bei 53 Prozent der Rentensumme ein Jugendjahr das
  fehlende Jahr füllt (Vollrenten mal Erwerbsquote mit 18 bis 20 Jahren). Der Fonds 2070 liegt damit bei −88 Prozent, ohne Jugendjahre bei
  −61, ohne Reform bei −112. Eine amtliche Schätzung zum Vergleich gibt es nicht
  ([Entscheid C-3.9](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-9)).
- **Es rechnet die zwei eigenen Töpfe ohne Schwankungen und ohne Reserve.** Kapital pro Geburt und Solidaritätsfonds
  bekommen jedes Jahr dieselbe reale Rendite (Vorgabe 3,66 Prozent, eine Annahme aus der Fachdiskussion). Für die
  Auszahlung bräuchten sie flüssige Mittel, die weniger rentieren, und in einem schlechten Börsenjahr müssten sie mit
  Verlust verkaufen. Ein Prozentpunkt weniger Rendite senkt das Kapital pro Geburt im Jahr 2095 um einen Drittel
  ([Entscheid D-5.2](entscheidungen/D-5-kapital-pro-geburt.md#d-5-2),
  [Empfindlichkeit der zwei Töpfe](hebel-empfindlichkeit.md)). Auswanderung ist nicht abgebildet; die Entlastung der AHV
  ist darum eher zu hoch ([Entscheid D-5.3](entscheidungen/D-5-kapital-pro-geburt.md#d-5-3)). Zahlt das Kapital pro
  Geburt vor dem Referenzalter aus, zählt die Rente bis dahin als zusätzlich, auch bei Personen, die ihre AHV-Rente vorbeziehen.
- **Es schätzt die Ansprüche der Ausgewanderten mit einem Mittelwert.** Wer in der Schweiz gearbeitet hat und auswandert, bekommt später eine
  Teilrente im Ausland. Stellt jemand mehr oder weniger Auswanderung ein, zählen die Beitragsjahre, die in der Schweiz wegfallen oder
  dazukommen, mit einem mittleren Einkommen. Im Ausland ausbezahlt werden 38 Prozent der Jahre, die im Alter der Auswanderung möglich
  wären. Der Wert folgt aus den Renten im Ausland und den Auswanderungen seit 1981 und gilt für alle Alter gleich. Wie lange
  Ausgewanderte in der Schweiz waren, ist nicht veröffentlicht; möglich sind 29 bis 50 Prozent. Auf den Fonds wirkt das kaum
  ([Entscheid C-6.5](entscheidungen/C-6-renten-im-ausland.md#c-6-5), [Entscheid C-6.6](entscheidungen/C-6-renten-im-ausland.md#c-6-6)).
- **Es rechnet in Jahresschritten.** Was über das Jahr fliesst, Renten und Beiträge, folgt dem Mittel aus dem Bestand am 1. Januar und
  jenem im Dezember. Wie stark die Zahl der Vollzeitstellen 2025 wuchs, sagen zwei amtliche Statistiken verschieden. Mit der anderen
  stünde der Fonds 2040 um 4,5 Prozentpunkte einer Jahresausgabe höher
  ([Entscheid C-5.8](entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)).
- **Es hat nach den amtlichen Horizonten eigene Annahmen.** Das BSV rechnet bis 2040, das BFS bis 2055. Danach gelten
  markierte Annahmen des Projekts: Mehrwertsteuer, Spielbankenabgabe und übrige Einnahmen wachsen mit den
  AHV-pflichtigen Einkommen, der Strukturfaktor bleibt konstant, die Mehrwertsteuer gilt als verlängert, und die Schuld
  der IV bleibt nominal fest
  ([Entscheid L-1.5](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-5),
  [Entscheid A-3.1](entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-1),
  [Entscheid B-1.4](entscheidungen/B-1-loehne.md#b-1-4),
  [Entscheid D-1.4](entscheidungen/D-1-einnahmen.md#d-1-4),
  [Entscheid D-1.5](entscheidungen/D-1-einnahmen.md#d-1-5),
  [Entscheid D-2.2](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-2)).
- **Seine Sterblichkeit nach 2075 folgt festen Rückgangsraten.** Die Lebenserwartung der Referenz liegt damit nach 2075
  unter Eurostat, UNO und den Periodensterbetafeln 2023 des BFS; für die AHV ist das eher günstig
  ([Entscheid A-3.6](entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-6),
  [Entscheid L-2.4](entscheidungen/L-2-alternative-parametersaetze.md#l-2-4)).
- **Der Sprung der Geburten von 2025 auf 2026 bleibt sichtbar.** Das Referenzszenario des BFS beginnt mit einer
  Geburtenziffer von 1,40, beobachtet sind 1,28; die Stufe wandert mit den Jahrgängen durch die Altersstruktur und zeigt
  sich als Knick um 2044 bis 2046 und um 2090 und 2091; die Geburten springen 2026 um 9,8 Prozent
  ([Entscheid A-2.1](entscheidungen/A-2-altersprofile-und-steuerung.md#a-2-1),
  [Entscheid L-2.2](entscheidungen/L-2-alternative-parametersaetze.md#l-2-2)).
- **Tief und Hoch sind reine Bevölkerungsszenarien des BFS.** Die Szenarien «tief» und «hoch» des BSV sind anders
  gebaut und kein Ziel des Abgleichs ([Entscheid L-1.1](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-1)).
- **Seine Wahrscheinlichkeiten gelten nur unter den Annahmen des Modells.** Die Sensitivität ändert eine Annahme
  nach der anderen, ohne Wechselwirkungen; ihre Bandbreiten sind keine Konfidenzintervalle
  ([Entscheid L-3.1](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-1)). Die Monte-Carlo-Simulation gibt
  Wahrscheinlichkeiten, aber nur für die Schwankungen, die sie kennt: Reformen, Gesetzesänderungen, Krisen grösser
  als alles Gemessene und Brüche in der Struktur sind nicht darin. Ihre Parameter kommen aus 31 bis 53 gemessenen
  Jahren; die Beharrung der Geburtenziffer kann unterschätzt sein. Nach 2075 wächst der Fächer der Lebenserwartung
  nicht mehr, und die Reste für die Fehler früherer Prognosen bleiben stehen, jener der Renten nach 2033, jener der
  Beiträge nach 2037. Zusammen machen sie 2040 69 Prozent der Breite aus, geschätzt aus zehn Startjahren von 2004 bis 2023,
  die sich überlappen. Am Rest der Beiträge hängt viel an einer einzigen alten Prognose, jener von 2005; ohne sie wäre er
  knapp ein Drittel kleiner. Mehr Beiträge geben in diesem Rest später nicht mehr Renten; weit in der Zukunft ist der Fächer
  darum eher zu breit. Mit unsicheren Schätzwerten wäre der Fächer 2040 rund 20 Prozent breiter
  ([Entscheide L-4.1 bis L-4.6](entscheidungen/L-4-stochastische-projektion.md)).
- **Die Auswanderung folgt der Einwanderung nicht.** Wer nur die Einwanderungen senkt, behält die Zahl der
  Auswanderungen des Szenarios, obwohl viele Zugewanderte nach wenigen Jahren wieder gehen. Erst eine Obergrenze
  (2,5-mal die Ziffern des BFS, eine Annahme ohne Messung) hält extreme Einstellungen in einem möglichen Bereich
  ([Entscheid A-1.9](entscheidungen/A-1-fortschreibung-der-bevoelkerung.md#a-1-9)).
- **Extreme Werte in Szenariodateien brechen den Lauf mit einer Meldung ab,** statt eine falsche Zahl zu zeigen: etwa
  eine grosse Verschiebung der Lebenserwartung
  ([Entscheid Q-2.11](entscheidungen/Q-2-parameter.md#q-2-11),
  [Entscheid A-3.8](entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-8)). Die Regler der Webseite haben dafür
  engere Bereiche und brechen nicht ab ([Entscheid Q-2.10](entscheidungen/Q-2-parameter.md#q-2-10)); geprüft sind
  jeder Regler allein und die Paare Lebenserwartung × Referenzalter und Lebenserwartung × Einwanderung, nicht jede
  Kombination.

## Prüfziele, die das Modell verfehlt

Alle Schwellen standen vor dem Vergleich fest. Das Modell wird nicht nachträglich angepasst; eine Überschreitung
verlangt eine Überleitung, kein Nachjustieren
([Entscheid V-1.1](entscheidungen/V-1-grundsaetze.md#v-1-1),
[Entscheid V-1.2](entscheidungen/V-1-grundsaetze.md#v-1-2),
[Entscheid V-1.3](entscheidungen/V-1-grundsaetze.md#v-1-3)). Die Zahlen mit Quelle stehen auf der Seite
[Qualitätssicherung](qualitaetssicherung.md).

| Ziel | Schwelle oder Regel | Erreicht | Entscheid |
|---|---|---|---|
| Fonds gegenüber dem BSV, 2026 bis 2040 | ±5 % einer Jahresausgabe je Jahr | in 8 von 15 Jahren innerhalb; 2040 liegt er +8,1 % einer Jahresausgabe über dem BSV | [D-4.1](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1), [D-4.6](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6) |
| Beiträge gegenüber dem BSV (Preise von 2025) | ±1 % je Jahr | in 14 von 15 Jahren innerhalb; grösste Abweichung +1,10 % (2040) | [D-4.1](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-1) |
| Rückrechnung 2016 bis 2025: Einnahmen ohne Kapitalertrag | ±1 % je Jahr | in 7 von 10 Jahren innerhalb; 2022 bis 2024 zwischen −1,32 und −1,84 % | [V-2.3](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-3) |
| Prüfung an der Vergangenheit, **b1** (Ausgaben) | bis Horizont 5 ±2 %, bei Horizont 10 ±4 % | 7 von 22 Fehlern ausserhalb; grösster +6,80 % (Start 2015, Jahr 2025) | [V-3.12](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12) |
| Prüfung an der Vergangenheit, **b3** (nicht schlechter als das BSV) | Fehler höchstens 1 Prozentpunkt über dem des BSV | knapp gehalten; beim Horizont 5: Modell 3,49 %, BSV 2,55 %, Grenze 3,55 % | [V-3.12](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12) |
| Kalibrierungsfaktor der Beiträge in der Rückrechnung | ohne Trend und ohne Sprung (mindestens 90 % der Verhältnisse innerhalb ±0,5 Prozentpunkte, Steigung höchstens 0,05 Prozentpunkte je Jahr) | verletzt: Das Verhältnis schwankt zwischen 0,981 und 1,023, Steigung +0,37 Prozentpunkte je Jahr, Stufe +3,1 Prozentpunkte 2021 | [V-1.4](entscheidungen/V-1-grundsaetze.md#v-1-4), [B-4.3](entscheidungen/B-4-beitraege.md#b-4-3) |
| Drift der Hinterlassenen-, Kinder- und Zusatzrenten in der Rückrechnung | Treiber standen vor dem Test fest, nicht nachjustiert | Die Steigungen der Witwen-, Waisen- und Zusatzrenten liegen deutlich über ihrem Fehler, die Kinderrenten driften nur noch wenig. Bei den Witwen kommt die Drift vom Teil im Ausland | [C-2.9](entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-9) |

Bei der Prüfung an der Vergangenheit ist von drei Schwellen eine verfehlt (b1), eine hält nur knapp (b3); b2 und der Test zur
Korrektur von 2024 (c2) sind erfüllt. Die Ausgaben hätte das Modell nach mehreren Jahren meist zu hoch geschätzt, vor allem
weil die damaligen Bevölkerungsszenarien mehr Menschen im Rentenalter erwarteten, als es heute gibt
([Entscheid V-3.4](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-4)). Die Rückrechnung zeigt keine Drift
der Ausgaben ([Entscheid V-2.5](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-5)). Das Urteil zu b3 hängt
an Regeln: Bis Version 1.0 war es verfehlt, und mit Rundung der Minimalrente auf 1 Franken wäre es das noch. Das Urteil zu b1 hält in jeder geprüften Variante
([Entscheid V-3.12](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12); Kapitel
[Unklarheiten](methodenbericht/unklarheiten.qmd#sec-streit-vergangenheit)).

Trotz der Lücke beim BSV gilt das Modell als abgenommen, mit offen ausgewiesener Abweichung: Die Schwellen bleiben, wie
sie vorab festgelegt wurden, und der Basisfall wird nicht an das BSV angepasst
([Entscheid D-4.6](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-6),
[Entscheid D-4.3](entscheidungen/D-4-abgleich-mit-dem-bsv.md#d-4-3)). «Abgenommen» heisst intern angenommen, nicht von
Fachleuten ausserhalb des Projekts geprüft.

## Annahmen, die am stärksten wirken

Eine Annahme nach der anderen nimmt einen tiefen und einen hohen Wert an; die Wirkung auf den Fonds 2130 sammelt alle
Wirkungen über 90 Jahre und unterscheidet die Hebel darum am deutlichsten. Die Rangfolge rechnet der Code aus der
Sensitivität (Kapitel [Unsicherheit](methodenbericht/f-unsicherheit.qmd#sec-sensitivitaet);
[Entscheid L-3.2](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-2),
[Entscheid L-3.1](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-1)). Am stärksten wirken auf den Fonds 2130
(in Prozentpunkten einer Jahresausgabe, mit dem tiefen und dem hohen Wert):

1. der **Strukturfaktor nach 2040**: −1’627,8 und +1’265,7; eine eigene Annahme des Projekts
   ([Entscheid B-1.4](entscheidungen/B-1-loehne.md#b-1-4));
2. die **Lebenserwartung** der Szenarien «tief» und «hoch» des BFS: +1’600,7 und −1’228,1; eine amtliche Komponente
   und keine Annahme des Projekts;
3. die **Einwanderungen** der Szenarien «tief» und «hoch» des BFS: −1’758,0 und +1’043,8; ebenfalls amtlich.

Die drei liegen nahe beieinander. Unter den eigenen Annahmen folgt nach dem Strukturfaktor das **reale Lohnwachstum nach
2040** mit −1’133,2 und +804,2.

Einzelne Vergleichsläufe zeigen, wie viel an einer Annahme hängt (Fonds in Prozent einer Jahresausgabe; Basisfall: 2040
29,8, 2070 −111,8, 2130 −98,7; Quelle: [Kernzahlen der Läufe](entscheidungen/kernzahlen.md)):

| Annahme | Vergleichslauf | Fonds | Entscheid |
|---|---|---|---|
| Strukturfaktor nach 2040 | läuft bis 2070 aus | 2130: −1’238,6 | [B-1.4](entscheidungen/B-1-loehne.md#b-1-4), [L-2.1](entscheidungen/L-2-alternative-parametersaetze.md#l-2-1) |
| Neurente nach 2040 | folgt dem Strukturfaktor nicht | 2130: 213,1 | [C-3.7](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-7), [L-2.1](entscheidungen/L-2-alternative-parametersaetze.md#l-2-1) |
| Lebenserwartung nach 2075 | steigt wie in den Projektionen von UNO und Eurostat | 2130: −264,7 | [L-2.4](entscheidungen/L-2-alternative-parametersaetze.md#l-2-4), [A-3.6](entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-6) |
| Geburtenziffer | bleibt bei 1,28 statt 1,40 | 2070: −140,6; 2130: −447,6 | [L-2.2](entscheidungen/L-2-alternative-parametersaetze.md#l-2-2) |
| Mehrwertsteuer | fällt ab 2036 weg | 2040: −9,4 | [D-1.4](entscheidungen/D-1-einnahmen.md#d-1-4) |
| Schuldzins, sobald kein Geld mehr angelegt ist | minus 1 Prozentpunkt; plus 1 Prozentpunkt | 2130: 39,8; −396,2 | [D-2.5](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-5) |
| Reale Rendite nach 2040 | minus 1 Prozentpunkt; plus 1 Prozentpunkt | 2130: −98,8; −98,5 | [D-2.4](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-4) |

Die Rendite wirkt wenig, weil im Basisfall ab 2043 kein Geld mehr angelegt ist. Danach zählt der Schuldzins, eine eigene Annahme
([Entscheid D-2.5](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-5)). Die beiden Kalibrierungsfaktoren (Renten,
Beiträge) stehen mit ihrer Wirkung auf Umlageergebnis und Fonds im Kapitel
[Unklarheiten und Streitpunkte](methodenbericht/unklarheiten.qmd#sec-alle-annahmen)
([Entscheid C-5.2](entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-2),
[Entscheid B-4.3](entscheidungen/B-4-beitraege.md#b-4-3)).

## Offene Punkte

Das Register [Geprüft und bewusst so belassen](entscheidungen/gepruefte-punkte.md) nennt jeden dieser Punkte mit Grund;
hier stehen die wichtigsten, je mit dem Entscheid, der sie regelt.

### Im Modell

- **Was der Strukturfaktor misst.** Das BSV sagt nicht genau, ob sein Strukturfaktor das Wachstum der Grenzgänger, die
  steigende Erwerbsbeteiligung der Frauen und die stehenden Beiträge der Selbstständigen schon enthält. Grenzgänger und
  Frauen zählt das Modell auch im Erwerbsvolumen. Je nach Lesart läge der Fonds 2040 um 7 bis 9 und 2070 um 39 bis 73 Prozentpunkte tiefer. Es
  sind Erklärungen für dieselbe Lücke, zusammenzählen darf man sie nicht
  ([Entscheid B-1.2](entscheidungen/B-1-loehne.md#b-1-2), Kapitel [Unklarheiten](methodenbericht/unklarheiten.qmd#sec-streit-strukturfaktor)).
- **Neuberechnung der Rente nach dem Referenzalter.** Seit 2024 kann, wer weiterarbeitet, seine Rente einmal neu berechnen
  lassen (Art. 29bis Abs. 3 und 4 AHVG). Das Modell rechnet das nicht, weil sich in der Statistik nichts Messbares zeigt. Kämen
  jedes Jahr 3 Mio. Franken dazu, läge der Fonds 2040 um 0,5 und 2070 um 3,2 Prozentpunkte tiefer
  ([Entscheid C-3.8](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-8)).
- **Hinterlassene im Ausland bei Reglern auf dem Referenzalter.** Für das Ausland kennt das Modell nur die Zahl der
  Altersrenten. Nach Alter stehen sie in einem Auszug des Rentenregisters, dessen Weitergabe nicht geklärt ist, darum nutzt es ihn
  nicht. Der Treiber der Witwen- und Witwerrenten im Ausland folgt darum dem
  Referenzalter der verstorbenen Person und nicht dem der hinterbliebenen. Im Basisfall wirkt das nicht. Mit dem
  Referenzalter der Männer 67 ab 2030 sänken die Witwenrenten 2032 um 133 Mio. Franken (−6,1 Prozent) und 2040 um 138 Mio.
  Franken (−5,5 Prozent), allein über den Teil im Ausland. Ein Treiber über die Bevölkerung ab der Grenze der
  hinterbliebenen Person kommt mit den Reformmodulen
  ([Entscheid C-2.4](entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-4),
  [Entscheid L-1.4](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-4)).
- **Reformmodule.** Zwei sind gebaut, das Kapital pro Geburt und der Solidaritätsfonds. Im Basisfall sind beide aus (Kapitel
  [Reformmodule](methodenbericht/e-reformen.qmd#sec-reformen)). Andere Reformen rechnen die Regler auf Parametern des Rechts.
  Welche Zwischengrössen ein Reformmodul verändern darf, ist nicht festgelegt
  ([Entscheid L-1.4](entscheidungen/L-1-szenarien-und-rechtsstand.md#l-1-4)).
- **Vorbezug und Kürzung bei einem höheren Referenzalter.** Das Mindestalter des Vorbezugs bleibt im Modell bei 63 Jahren, wie
  im Gesetz (Art. 40 Abs. 1 AHVG); das Fenster wird länger, und wer vor dem Referenzalter bezieht, ist ein Leben lang um 6,8 %
  je Jahr gekürzt (Art. 56bis AHVV). Der Satz gilt seit 1997, steht unverändert in der Fassung der Verordnung vom 1.1.2027, und der
  Bundesrat passt ihn vor der Reform AHV 2030 nicht an; die Verordnung nennt keinen Satz für mehr als zwei Jahre (das Modell setzt die
  Gerade fort). Tiefere Sätze bei kleinen Einkommen gibt es nur für die Frauen der Übergangsgeneration (Art. 40c AHVG); der allgemeine
  Abschlag von 40 % (Art. 40a Abs. 3 AHVG) ist nicht umgesetzt und wäre eine Begleitmassnahme, kein fehlender Teil. Die Kürzung ist eher
  eine obere Grenze: Der Fonds 2070 liegt beim Knopf «Rentenalter 66» mit ihr bei 83 %, mit
  dem versicherungstechnisch neutralen Satz (4,0 %) bei 70 %, ohne sie bei 53 %. Der Regler
  `early_withdrawal_minimum_age_shift` rechnet die andere Wahl des Gesetzgebers (das Mindestalter steigt mit dem Referenzalter,
  [Entscheid C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4)).
- **Wie viele bei einem höheren Referenzalter wirklich später gehen.** Mit der Voreinstellung bezieht ein Jahrgang die Rente ein ganzes Jahr später und
  arbeitet ein halbes Jahr länger, wenn das Referenzalter ein Jahr höher liegt. So rechnet das BSV seit Mai 2026, und die Statistik des Vorbezugs passt dazu. Gegen die
  Reihe des BSV für ein Jahr mehr ab 2030 trifft das Modell die Ersparnis und die zusätzlichen Beiträge von 2030 bis 2040 zusammen je auf weniger als 1 %. Im ersten Jahr sind die
  Beiträge 28 % höher, weil das Modell die Erwerbsquoten der Jahrgänge schon vor dem Referenzalter verschiebt
  (bekannte Grenze, [Entscheid C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4)). Beobachtet ist in der Schweiz nur die Erhöhung für die
  Frauen von 62 auf 64 Jahre. Ob Männer und Frauen heute gleich reagieren, weiss niemand. Der Bund nahm 2022 für beides noch zwei Drittel an. Nicht im Modell
  und damit nicht in der Entlastung der AHV: Mehrkosten in IV, Ergänzungsleistungen zur IV, Arbeitslosenversicherung und
  Sozialhilfe (die IV allein zahlt nach dem BSV netto rund 350 Mio. Franken im Jahr mehr), ein Druck auf die Löhne durch das grössere Angebot an
  Arbeit und höhere Neurenten durch mehr Beitragsjahre
  ([Entscheid C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4)).
- **Ergänzungsleistungen bei tieferen Renten.** Die EL folgen im Modell der Zahl der Altersrenten und dem Rentenindex
  ([Entscheid D-6.2](entscheidungen/D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-2)). Senkt ein Hebel die
  Renten, steigen sie nicht; mit einem tieferen Gewicht der Löhne im Mischindex sinken sie sogar (25 statt 50 Prozent:
  2050 um 4 Prozent), weil das Modell die Beträge für den Lebensbedarf mit dem Index anpasst, was das Gesetz erlaubt,
  aber nicht verlangt (Art. 19 ELG). Die Entlastung oder Mehrbelastung von Bund und Kantonen durch eine Rentenreform
  zeigt das Modell darum nicht. Auf den Fonds der AHV hat das keine Wirkung.
- **Neurente nach 2040.** Sie folgt dem Strukturfaktor mit einer festen Elastizität von 0,2329 bis zur Maximalrente. Eine
  Elastizität, die mit dem Anteil an der Maximalrente sinkt, ist vorgeschlagen und nicht gebaut; das Modell ist hier für
  den Fonds eher vorsichtig ([Entscheid C-3.7](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-7)).
- **Schuld der IV nach 2040.** Seit Version 2.0 trägt sie im Modell den Zins, den die IV zahlt (2,1 Prozent). Ob die IV sie je
  zurückzahlt und welcher Zins später gilt, weiss niemand. Zahlte sie bis 2040 alles zurück, läge der Fonds 2070 um 3,7
  Prozentpunkte höher, mit 1 Prozent Zins ab 2027 um 6,1 tiefer
  ([Entscheid D-2.2](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-2),
  [Entscheid D-2.6](entscheidungen/D-2-fonds-und-anlageergebnis.md#d-2-6)).
- **Wirkung je Einstellung: Zusammenwirken nicht verteilt.** Die Webseite zeigt jede Einstellung allein und das
  Zusammenwirken als Rest, verteilt ihn aber nicht auf die Hebel. Beim Fonds und seinem Prozentwert ist der Rest
  gross; eine Verteilung nach Shapley-Werten brauchte $2^n$ Läufe
  ([Entscheid L-3.5](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-5)).
- **Rückkehr zum amtlichen Pfad nach dem Messwert-Start.** Beginnt die Linie beim Messwert (Schalter der Karte), kehrt
  sie bis zum Horizont zum Pfad des Szenarios zurück, bei den Einwanderungen von 204’261 (gemessen) auf 180’000 (Szenario).
  Wie schnell sie zurückkehrt, ist eine Annahme ([Entscheid Q-2.12](entscheidungen/Q-2-parameter.md#q-2-12)).
- **Reallohn und Wirkung des Mischindexes.** Die Wirkung eines anderen Gewichts der Löhne ist proportional zum realen
  Lohnwachstum (0,6 Prozent im Modell, 0,9 Prozent in den Annahmen der Botschaft zur 13. AHV-Rente); sie ist eine
  Annahme des Modells ([Entscheid C-4.6](entscheidungen/C-4-rentenanpassung.md#c-4-6),
  [Entscheid B-1.3](entscheidungen/B-1-loehne.md#b-1-3)).
- **Wächter der Lebenserwartung.** Er prüft nur bei vollem Rückgang der Sterblichkeit; ein Wächter, der nicht vom
  Rückgang abhängt, ist nicht gebaut ([Entscheid A-3.8](entscheidungen/A-3-nach-dem-amtlichen-horizont.md#a-3-8)).
- **Anderes Beitragsalter.** Eine Reform, die Jüngere beitragspflichtig macht oder den Beginn hinausschiebt, braucht ein eigenes
  Modul. Das Modell zählt jede junge Vollzeitstelle mit dem mittleren Einkommen, Junge verdienen aber viel weniger. Mit 15 statt 18
  Jahren ab 2030 stiegen die Beiträge 2040 um 2,0 Prozent, viel zu stark
  ([Entscheid B-2.3](entscheidungen/B-2-erwerbstaetige.md#b-2-3)).
- **Witwerrenten nach dem Urteil des EGMR.** Der Zugang passt nicht zum Bestand vor dem Urteil; ihn mit den Zahlen 2026
  und 2027 zu prüfen, ist offen ([Entscheid C-2.3](entscheidungen/C-2-hinterlassenen-und-kinderrenten.md#c-2-3)).
- **Weitere kleine Vereinfachungen** mit Grössenordnung in den Kapiteln [Grenzen](methodenbericht/grenzen.qmd#sec-grenzen)
  und [Leistungen](methodenbericht/c-leistungen.qmd): Bezugsquoten der Ältesten
  über 100 Prozent ([Entscheid C-1.2](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-2)), die höhere von Hinterlassenen- und
  Altersrente nach Art. 24b AHVG ([Entscheid C-5.3](entscheidungen/C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-3)).

### In der Prüfung

- **Die Prüfung durch Fachleute steht aus.** Sie ist die letzte Stufe der Prüfung und läuft am veröffentlichten Repo
  ([Entscheid G-4.8](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8),
  [Entscheid G-1.6](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-6)). Bauen und Prüfen mit Modellen
  desselben Herstellers ist keine unabhängige Prüfung im strengen Sinn. Die Schlussprüfung vom Dezember 2026 hat zuerst sogar dasselbe
  Modell gemacht, das die Korrekturen gebaut hat. Ein anderes KI-Modell hat danach nur die zehn wichtigsten neuen Regeln geprüft
  ([Entscheid G-4.2](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-2)).
- **Eine Vorlage zur Nachrechnung eines Stichjahres fehlt noch.** Die Nachrechnung von Hand für 2030 ist für Version 1.0
  gemacht, noch nicht mit den Regeln ab Version 2.0; eine Vorlage für Fachleute (mit dem Referenzalter je Jahrgang wie im Modell) folgt als offener Punkt
  ([Entscheid G-3.5](entscheidungen/G-3-technik-und-aufbau.md#g-3-5),
  [Entscheid G-4.8](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-8)).
- **Der Beleg, dass der Prüfplan vor dem ersten Lauf feststand,** ist bisher der Plan selbst
  (`validation/vergangenheit.yaml`); ein unabhängiger Beleg fehlt
  ([Entscheid V-3.12](entscheidungen/V-3-prognose-mit-dem-damaligen-wissen.md#v-3-12),
  [Entscheid V-1.1](entscheidungen/V-1-grundsaetze.md#v-1-1)).
- **Die Prüfung an der Vergangenheit reicht erst bis 2015 zurück,** obwohl die Daten weiter zurückreichen. Die
  Rückrechnung liesse sich ab dem Basisjahr 2011 ohne neue Mechanik ergänzen, ab 2005 mit einem Parameter für einmalige Buchungen
  ins Kapital (Nationalbankgold 2007, Startkapital des IV-Fonds 2011) und einer zweiten Statistik für die Vollzeitstellen. Das wäre
  eine eigene Prüfung mit eigenem Plan
  ([Entscheid V-1.5](entscheidungen/V-1-grundsaetze.md#v-1-5)).
- **Reste der Rückrechnung sind nicht gebaut:** der Rentenzuschlag 2025 (0,01 Prozent der Ausgaben) und der Freibetrag je
  Jahr ([Entscheid V-2.1](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-1)).
- **Einige Zahlen im Bericht stammen aus Nebenrechnungen ohne Skript im Repo.** Sie sind als solche gekennzeichnet und
  ändern kein Ergebnis; Ziel bleibt jede Zahl aus einem nachvollziehbaren Lauf
  ([Entscheid G-4.6](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-6)).
- **Einzelne Originaldateien liegen nicht im Repo,** weil ihre Nutzungsbedingungen die Weitergabe nicht ausdrücklich
  erlauben (unter anderem Finanzperspektiven des BSV). Das Verzeichnis nennt Adresse, Abrufdatum und Prüfsumme;
  `uv run ahv update-data --apply` holt sie ([Entscheid Q-1.6](entscheidungen/Q-1-quellen.md#q-1-6),
  [Entscheid Q-1.5](entscheidungen/Q-1-quellen.md#q-1-5)). Für den Bericht des EDI zur Administrativuntersuchung liegt
  keine Originaldatei mit Prüfsumme vor
  ([Entscheid Q-1.5](entscheidungen/Q-1-quellen.md#q-1-5), [Entscheid V-4.1](entscheidungen/V-4-die-korrektur-von-2024.md#v-4-1)).
- **Der Hook, der den Hauptzweig vor Versehen der KI schützt, lässt sich umgehen.** Er ist eine Leitplanke, kein
  Sicherheitsschutz; zusammenführen dürfen nur Menschen
  ([Entscheid G-5.3](entscheidungen/G-5-schutz-des-hauptzweigs.md#g-5-3),
  [Entscheid G-4.1](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-1)).

### In der Dokumentation

- **Für einzelne Formeln fehlt die Gleichung im Methodenbericht:** im Kapitel Validierung die Steigungen mit ihrem
  Standardfehler (Drift je Rentenposten und Kalibrierungsfaktoren)
  ([Entscheid V-2.5](entscheidungen/V-2-rueckrechnung-2015-bis-2025.md#v-2-5),
  [Entscheid G-4.7](entscheidungen/G-4-pruefung-und-freigabe.md#g-4-7)).
- **Einzelne Zeichen haben im Methodenbericht mehrere Bedeutungen.** Das Glossar nennt die Hauptbedeutung. Die Abschnitte zu
  einzelnen Reglern und Reformen erklären ihre eigenen Zeichen, die nur dort gelten
  ([Entscheid G-2.3](entscheidungen/G-2-sprachen-und-texte.md#g-2-3)).
- **Kleinere Vereinfachungen im Code sind offen,** etwa zwei Formatierungshelfer und die Komplexität der Prüfung an der
  Vergangenheit; kein Ergebnis ist betroffen
  ([Entscheid Q-2.1](entscheidungen/Q-2-parameter.md#q-2-1),
  [Entscheid G-3.2](entscheidungen/G-3-technik-und-aufbau.md#g-3-2)).

### Weiterentwicklung

Version 1.0 ist kein Schlusspunkt. Neue Daten kommen jedes Jahr
([Entscheid Q-1.9](entscheidungen/Q-1-quellen.md#q-1-9)), und weitere Reformen kommen dazu. Jede Änderung kommt als geprüfter Pull Request mit Eintrag in
[`CHANGELOG.md`](../CHANGELOG.md), und Beiträge und Prüfungen von Fachleuten sind ausdrücklich erwünscht
([Entscheid G-1.8](entscheidungen/G-1-offenheit-name-und-veroeffentlichung.md#g-1-8), [Mitarbeit](../CONTRIBUTING.md)).
