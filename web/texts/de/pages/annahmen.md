---
title: Womit das Modell rechnet
description: Alle Annahmen des Grundzustands von OpenAHV mit Verlauf bis 2130, das Gesetz, mit dem gerechnet wird, jeder Parameter mit Quelle und der Vergleich mit den Annahmen des BSV.
script: annahmen
begriffe: ja
---

# Womit das Modell rechnet

<p class="vorspann">Alle Werte des Grundzustands, ohne persönliche Einstellung: [[n parameters]] Parameter und [[n tables]] Tabellen, jeder mit Quelle und Entscheid.</p>

<div id="blatt-kopf" class="blatt-kopf"></div>

<details class="mehr">
<summary>Woher die Daten stammen und was die Arten bedeuten</summary>

**Alle Daten des Modells stammen aus öffentlichen Quellen offizieller Herausgeber; internationale Quellen und Fachliteratur dienen nur zum Vergleich und für Bandbreiten.** Sie kommen vom Bund und seinen Anstalten: BFS, BSV, Eidgenössische Finanzverwaltung (EFV), EDI, compenswiss und Fedlex. Die übrigen Quellen sind im Quellenverzeichnis als «keine amtliche Schweizer Quelle» bezeichnet. Die Quellen sind abgerufen bis <span id="annahmen-stand">[[s sources_until]]</span>.

Jeder Wert hat eine Art ([[d Q-2.1]]): **gemessen** (Startwerte aus der Statistik), **amtlich** (Gesetz, Verordnung oder amtliche Veröffentlichung, mit Fundstelle), **eigene Annahme** (es gibt keine amtliche Zahl; die KI, mit der das Modell gebaut ist, hat den Wert nach Forschung und Fachpraxis festgelegt, siehe [[d Q-2.9]]) und **technisch** (Kalibrierung, feste Prüfwerte). Eine amtliche Reihe gilt bis zu ihrem Horizont ([[h inflation]] beim BSV, [[h total_fertility_rate]] beim BFS); danach rechnet das Modell mit einer eigenen Annahme weiter ([[d Q-2.7]], [[d Q-2.6]], [[d L-1.5]]).

<!--herkunft-->

</details>

<h2 class="blatt-teil" id="teil-1">1 Die wichtigsten Annahmen</h2>

<p class="klein">Gemessen bis [[j base_year]] (Punkte), danach der Weg des Modells im Referenzszenario. Blau unterlegt gilt die amtliche Annahme, orange die eigene Fortsetzung des Modells. Ein Klick auf den Namen öffnet die Karte im Rechner.</p>

<p class="klein">Löhne und Preise bis [[h inflation]] sind jene, mit denen das BSV seine Finanzperspektiven vom 2. Juli 2026 gerechnet hat. Der Bund passt solche Prognosen mehrmals im Jahr an. Im Dezember 2026 erwartete er tiefere Löhne, aber mehr Stellen. Das Modell bleibt beim Stand des BSV, damit sich die zwei Rechnungen vergleichen lassen.</p>

<p class="klein">Bei der Lebenserwartung steht für [[j last_year]] hier das Ergebnis des Modells. Weiter unten bei allen Parametern steht ein etwas höherer Wert. Beides stimmt: Ab 2076 sinkt die Sterblichkeit mit festen Raten, und der Wert dort dient nur noch zum Vergleich ([[d A-3.6]]).</p>

<div id="blatt-wichtig"></div>

<h2 class="blatt-teil" id="teil-2">2 Das Gesetz, mit dem gerechnet wird</h2>

<p class="klein">Das geltende Recht in Zahlen. Das sind keine Annahmen: Wer einen Wert ändert, rechnet eine Reform ([[d Q-2.13]]).</p>

<div id="blatt-gesetz"></div>

<h3 id="gutschriften">Wie die Erziehungs- und Betreuungsgutschriften drin sind</h3>

Wer Kinder unter 16 Jahren erzieht oder Angehörige mit Hilflosenentschädigung betreut, dem schreibt die AHV für jedes Jahr ein fiktives Einkommen gut: das Dreifache der Minimalrente. Es erhöht das Einkommen, nach dem die Rente berechnet wird. Bei Ehepaaren wird es geteilt. Rund drei von vier Neurenten haben solche Gutschriften. Nach dem BSV und dem Bundesrat erhöhen sie die Altersrente im Mittel um **50 bis 100 Franken im Monat** (Bericht an die Kommission des Nationalrates, 2025). Das Modell rechnet mit der Mitte, 75 Franken: Das sind [[p credit_effect_new_pension base 2025 3]] Minimalrenten oder **rund 3 Prozent der Neurente**. Für eine einzelne Person ist es sehr verschieden: Eine Alleinerziehende mit 16 Jahren Gutschrift kann gegen 350 Franken mehr erhalten, bei den meisten Ehepaaren wirkt die Gutschrift wegen der Plafonierung kaum.

Im Rentenniveau von [[j base_year]] sind die Gutschriften enthalten, und im Basisfall bleibt ihr Teil gleich. Zwei Dinge verschieben ihn. Weniger Geburten als im Szenario geben Jahrzehnte später weniger Jahre mit Gutschrift und damit etwas tiefere Neurenten: ab etwa 2042, und bei 20 Prozent weniger Geburten um rund 0,4 Prozent. Und der Regler «Höhe der Erziehungs- und Betreuungsgutschriften» in der Gruppe «Gesetz» des Rechners: Halb so hohe Gutschriften senken die Ausgaben langfristig um rund 1,5 Prozent, anderthalbmal so hohe heben sie um ebenso viel. Mit den Rändern der Spanne (50 oder 100 Franken) wären es rund 1 oder 2 Prozent. Nicht verknüpft ist die Erwerbstätigkeit der Eltern. Der Bund nennt die Zahlen nur als Spanne, nicht nach Geschlecht und nicht als Zeitreihe ([[d C-3.4]], [[d C-3.10]]).

<h3 id="plafonierung">Wie der Höchstbetrag der Renten eines Ehepaars drin ist</h3>

Die beiden Altersrenten eines Ehepaars betragen zusammen höchstens 150 Prozent der Maximalrente, 2025 also 3’780 Franken im Monat. Liegt die Summe darüber, werden beide Renten gekürzt (Plafonierung). Das trifft 2025 rund 384’000 von 434’000 Ehepaaren in der Schweiz; im Mittel fehlen jeder dieser Renten rund 300 Franken im Monat (BSV). Die Kürzung steckt im Rentenniveau von [[j base_year]], mit dem das Modell startet. Der Regler «Höchstbetrag der Renten eines Ehepaars» in der Gruppe «Gesetz» des Rechners hebt den Plafond bis 200 Prozent, wo keine Rente mehr gekürzt wird. Was das kostet, nimmt das Modell aus den Zahlen des Bundesrates zur Volksinitiative von 2025: Die Aufhebung ab 2030 kostet im ersten Jahr rund 6 Prozent der Ausgaben, ein Plafond von 170 Prozent knapp zwei Drittel davon. Gilt der höhere Plafond nur für neue Renten (Karte «Höherer Plafond nur für neue Renten» unter «Mehr Regler: alle übrigen»), kostet er 2030 weniger als ein Zehntel davon und erst nach rund 30 Jahren gleich viel. Das Modell kennt keine einzelnen Ehepaare; es hebt die Renten der Männer und Frauen im Mittel an ([[d C-3.11]]).

<h2 class="blatt-teil" id="teil-3">3 Was das Modell daraus rechnet</h2>

<p class="klein">Ausdrücklich keine Annahmen, sondern Ergebnisse des Modells im Referenzszenario. Wie sie entstehen, steht im Methodenbericht (Seite «Methode»).</p>

<div id="blatt-abgeleitet"></div>

<h2 class="blatt-teil" id="teil-4">4 Alle Parameter und Tabellen</h2>

<div id="annahmen-liste"><p data-laedt>Die Annahmen werden geladen …</p></div>

<h3>Tabellen nach Alter und Geschlecht</h3>

Sterblichkeit, Geburten, Wanderung, Erwerbsquoten und die Startbestände liegen als Tabellen im Repo, nicht als einzelne Zahlen ([[d Q-2.8]]). Die Regler der Demografie skalieren sie ([[d A-2.2]]).

<div id="tabellen-liste"></div>

<h2 class="blatt-teil" id="teil-5">5 Vergleich mit den Annahmen des BSV, 2026 bis 2040</h2>

<p class="klein">Je Annahme: gleich übernommen oder die Abweichung mit Grund und Entscheid. Die übrigen Grössen des BSV (Lebenserwartung ab 65, Wanderungssaldo, Bevölkerung ab 65) sind Ergebnisse des Modells, kein Parameter; ihr Abgleich steht im Entscheid [[d D-4.1]].</p>

<div id="blatt-bsv"></div>

<h2 id="quellen">Quellenverzeichnis</h2>

Jede Quelle mit Herausgeber, Adresse, Abrufdatum, Nutzungsbedingungen und, wo eine Originaldatei vorliegt, ihrer Prüfsumme ([[d Q-1.4]], [[d Q-1.5]], [[d Q-1.6]]). Das Verzeichnis im Repo ist die Datei <a href="[[u repo_url]]/blob/main/data/sources.yaml" rel="noopener"><code>data/sources.yaml</code></a>.

<details class="mehr" id="quellen-auf">
<summary>Alle [[n sources]] Quellen anzeigen</summary>

<div id="quellen-liste"></div>

</details>
