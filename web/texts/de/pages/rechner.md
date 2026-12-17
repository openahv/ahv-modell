---
title: Selbst rechnen
description: Verschieben Sie die Annahmen des Modells OpenAHV. Das Ergebnis rechnet das Modell selbst, in Ihrem Browser.
script: rechner
---

# Selbst rechnen

<p class="vorspann">Verschieben Sie eine Annahme und sehen Sie, was sich an den Finanzen der AHV ändert. Das Ergebnis rechnet das Modell selbst, in Ihrem Browser; die Seite hat keine eigenen Formeln.</p>

<div id="rechner"><p>Der Rechner wird geladen …</p></div>

## Beispiele zum Ausprobieren

Ein Klick stellt die Regler des Beispiels; danach lässt sich jeder Wert weiter verändern.

<!--beispiele-->

## So liest man den Rechner

- **Jeder Regler ist ein Parameter des Modells.** Bezeichnung, Bereich, Quelle und Entscheid kommen aus der Parameterdatei des Modells; die Seite erfindet keinen Regler und keinen Bereich ([[d Q-2.10]]). Von den [[n parameters]] Parametern haben [[n sliders]] einen Regler. Keinen Regler hat, was das Recht des Basisjahres [[j base_year]] beschreibt oder ein fester Prüfwert der Rechnung ist. Nicht jeder Regler ändert das Ergebnis: [[n sliders_without_effect]] Regler ändern, allein verstellt, keine Zahl dieser Seite, weil sie nur zusammen mit einem anderen Wert wirken oder auf eine Zwischengrösse, die die Seite nicht zeigt. Sie sind an ihrer Zeile bezeichnet.
- **Ein Regler setzt einen festen Wert.** Folgt ein Wert im Szenario einem Zeitpfad, ersetzt der Regler den Pfad ab [[j first_projection_year]] durch Ihren Wert; das Basisjahr [[j base_year]] bleibt, weil es beobachtet ist. Der Wert gilt also sofort und nicht schrittweise.
- **Amtliche Reihen enden an ihrem Horizont.** Die Annahmen des BSV reichen bis [[h inflation]], die Szenarien des BFS bis [[h total_fertility_rate]]. Danach gilt je Reihe ein eigener Regler («… nach [[h inflation]]», «… nach [[h total_fertility_rate]]»): eine eigene Annahme des Projekts, mit der das Modell weiterrechnet. Wer einen Wert über den Horizont hinaus ändern will, stellt beide Regler ([[d Q-2.6]]). Die Box «Womit das Modell weiterrechnet» unter der Grafik nennt die wichtigsten dieser Annahmen und führt zu ihren Reglern.
- **Grau ist das Szenario, blau Ihre Einstellung.** Das Ergebnis ist Ihre Berechnung, nicht amtlich. Die Liste über den Kennzahlen zeigt jeden Wert, der vom Szenario abweicht.
- **Passen Werte nicht zusammen oder geben sie kein mögliches Ergebnis, bricht das Modell ab** und nennt das Problem und, wo möglich, die betroffenen Parameter, statt ein Ergebnis zu zeigen, das gültig aussieht und es nicht ist ([[d Q-2.11]]).

<!--herkunft-->

## Was der Rechner nicht kann

- Er rechnet keine persönliche Rente. Das Modell arbeitet mit Durchschnittsrenten je Jahrgang und Geschlecht ([[d C-3.2]]).
- Er kennt keine Rückwirkungen: Höhere Beiträge oder ein höheres Referenzalter ändern im Modell weder die Löhne noch die Zuwanderung ([[d L-1.4]]).
- Die Regler unter «Gesetz» wirken ab einem Startjahr, sofort oder mit Übergang; ohne Angabe sofort ab [[j first_projection_year]]. Die Regler der Bevölkerung und der Wirtschaft setzen Stützpunkte, der Weg dahin ist gleitend. Rückwirkungen einer Reform auf andere Grössen rechnet das Modell nicht.
- Je weiter ein Regler von den Szenarien des BFS wegführt, desto weniger ist das Ergebnis geprüft ([[d A-1.2]]).

## Technik in zwei Sätzen

Mit «Rechner starten» lädt Ihr Browser die Python-Laufzeit Pyodide und den unveränderten Code des Modells von dieser Webseite, prüft Parameter, Quellen und Tabellen und rechnet zur Kontrolle den Basisfall nach. Jede Änderung löst danach einen ganzen Lauf von [[j base_year]] bis [[j last_year]] auf Ihrem Gerät aus; es werden keine Eingaben gesendet oder gespeichert. [Mehr dazu](ueber.html#technik)
