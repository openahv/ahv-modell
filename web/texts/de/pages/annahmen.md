---
title: Annahmen und Quellen
description: Jeder Parameter des Modells OpenAHV mit Wert, Quelle, Fundstelle und Entscheid, dazu das ganze Quellenverzeichnis.
script: annahmen
---

# Annahmen und Quellen

<p class="vorspann">Das Modell hat [[n parameters]] Parameter und [[n tables]] Tabellen nach Alter und Geschlecht. Hier steht jeder Wert mit seiner Quelle, seiner Fundstelle und dem Entscheid, der ihn begründet.</p>

**Alle Daten des Modells stammen aus öffentlichen Quellen offizieller Herausgeber; internationale Quellen und Fachliteratur dienen nur zum Vergleich und für Bandbreiten.** Die Daten kommen vom Bund und seinen Anstalten: Bundesamt für Statistik (BFS), Bundesamt für Sozialversicherungen (BSV), Eidgenössische Finanzverwaltung (EFV), Eidgenössisches Departement des Innern (EDI), compenswiss (Ausgleichsfonds AHV/IV/EO) und Fedlex, die Publikationsplattform des Bundesrechts. Die übrigen Quellen sind Ämter anderer Länder, die EU-Kommission, Eurostat, die UNO, ein Bericht im Auftrag des BSV, Fachzeitschriften und Regeln der Fachpraxis: Mit ihnen vergleicht und begründet das Projekt seine Annahmen für die Zeit, zu der es keine amtliche Zahl gibt, und die Bereiche der Vergleichsläufe. Im Quellenverzeichnis unten sind sie als «keine amtliche Schweizer Quelle» bezeichnet. Die Quellen sind abgerufen bis <span id="annahmen-stand">[[s sources_until]]</span>.

Jeder Wert hat eine von drei Arten ([[d Q-2.1]]):

- <span class="art art-official">amtlich</span> [[n official]] Werte aus Gesetz, Verordnung oder einer amtlichen Veröffentlichung. Jeder nennt seine Quelle mit Fundstelle (Tabelle, Seite oder Zelle).
- <span class="art art-assumption">Annahme</span> und <span class="art art-calibration">Kalibrierung</span> [[n assumptions]] Werte, zu denen es keine amtliche Zahl gibt, etwa für die Jahre nach den amtlichen Horizonten. Jeder nennt, wer ihn festgelegt hat, und den Entscheid mit der Begründung ([[d Q-2.9]]). «Festgelegt von der KI (Claude)» heisst: Die KI, mit der das Modell gebaut ist, hat den Wert nach Forschung und Fachpraxis festgelegt; jede Annahme ausser festen Prüfwerten lässt sich im [Rechner](rechner.html) ersetzen.

Eine amtliche Reihe gilt bis zum letzten Jahr, für das ihre Quelle Werte nennt (ihrem «Horizont»): bis [[h inflation]] für die Annahmen des BSV, bis [[h total_fertility_rate]] für die Szenarien des BFS ([[d Q-2.7]], [[d Q-2.6]]). Danach setzt sie eine Annahme des Projekts fort, meist mit dem letzten amtlichen Wert; ab dort rechnet das Modell mit eigenen Annahmen weiter ([[d L-1.5]]). Eine aufgeklappte amtliche Reihe sagt, wann sie endet und welche Annahme sie fortsetzt; diese heisst «… nach [[h inflation]]» oder «… nach [[h total_fertility_rate]]». Tabellen tragen den Vermerk «Amtlich bis …».

<!--herkunft-->

## Parameter

<div id="annahmen-liste"><p>Die Annahmen werden geladen …</p></div>

## Tabellen nach Alter und Geschlecht

Sterblichkeit, Geburten, Wanderung, Erwerbsquoten und die Startbestände liegen als Tabellen im Repo, nicht als einzelne Zahlen ([[d Q-2.8]]). Tabellen haben keinen Regler; die Regler der Demografie skalieren sie ([[d A-2.2]]).

<div id="tabellen-liste"></div>

<h2 id="quellen">Quellenverzeichnis</h2>

Jede Quelle mit Herausgeber, Adresse, Abrufdatum, Nutzungsbedingungen und, wo eine Originaldatei vorliegt, ihrer Prüfsumme ([[d Q-1.4]], [[d Q-1.5]], [[d Q-1.6]]). Das Verzeichnis im Repo ist die Datei <a href="[[u repo_url]]/blob/main/data/sources.yaml" rel="noopener"><code>data/sources.yaml</code></a>.

<div id="quellen-liste"></div>
