---
title: Selbst rechnen
description: Verschieben Sie die Annahmen des Modells OpenAHV. Das Ergebnis rechnet das Modell selbst, in Ihrem Browser.
script: rechner
begriffe: ja
---

<div class="rechner-kopf">

# Selbst rechnen

<p class="vorspann">Was wäre, wenn …? Klicken Sie auf ein Beispiel oder ändern Sie selbst einen Wert. Sie sehen sofort, wie viel Geld im AHV-Fonds bleibt.</p>

<!--fragen-->

</div>

<div id="rechner"><p data-laedt id="unsicher">Der Rechner wird geladen …</p></div>

<details class="abschnitt">
<summary><h2>Beispiele zum Ausprobieren</h2></summary>

Ein Klick stellt die Karten des Beispiels; danach lässt sich jeder Wert weiter verändern.

<!--beispiele-->

</details>

<details class="abschnitt">
<summary><h2>So liest man den Rechner</h2></summary>

- **Jede Karte ist ein Parameter des Modells.** Bezeichnung, Bereich, Quelle und Entscheid kommen aus der Parameterdatei des Modells ([[d Q-2.10]]). Von den [[n parameters]] Parametern haben [[n sliders]] einen Regler. Nicht jeder ändert das Ergebnis: [[n sliders_without_effect]] Regler ändern, allein verstellt, keine Zahl dieser Seite.
- **Bei einer Entwicklung machen Sie Ihre eigene Prognose.** Das Diagramm zeigt, was gemessen wurde und womit BFS oder BSV rechnen. Ihre Linie geht durch die Punkte, die Sie setzen, so viele Sie wollen, in jedem Jahr bis [[j last_year]]. Zwischen den Punkten ist der Weg gleitend ([[d Q-2.12]]).
- **Bei einem Gesetz stellen Sie eine Reform ein, Stufe für Stufe.** Jede Stufe hat ein Startjahr, einen Wert und einen Übergang ([[d Q-2.13]]).
- **Unsichere Annahmen lassen sich umstellen.** Zu manchen Annahmen gibt es mehr als einen Wert mit Beleg. Der Abschnitt [Unsichere Annahmen](#unsicher) zeigt alle Werte, sagt, warum das unsicher ist und wer es klären könnte, und rechnet auf Wunsch mit einem anderen, auch zusammen mit einer Reform ([[d L-3.6]]).
- **Varianten speichern und vorstellen.** Speichern Sie eine Einstellung unter einem Namen. Sie bleibt in Ihrem Browser, auch wenn Sie die Seite schliessen. Mehrere Varianten stehen nebeneinander in der Grafik, und die Seite [Vorstellen](vorstellen.html) macht daraus eine Geschichte mit Grafiken ([[d G-3.6]]).
- **Amtliche Reihen enden an ihrem Horizont.** Die Annahmen des BSV reichen bis [[h inflation]], die Szenarien des BFS bis [[h total_fertility_rate]]. Danach rechnet das Modell mit eigenen Annahmen weiter ([[d Q-2.6]]).
- **Grau ist die Ausgangslage, blau Ihre Einstellung.** Das Ergebnis ist Ihre Berechnung, nicht amtlich.
- **Passen Werte nicht zusammen, bricht das Modell ab.** Die letzte gültige Grafik bleibt stehen, und die Karte springt auf den letzten gültigen Wert zurück ([[d Q-2.11]]).

</details>

<details class="abschnitt">
<summary><h2>Woher die Zahlen stammen</h2></summary>

<!--herkunft-->

</details>

<details class="abschnitt">
<summary><h2>Was der Rechner nicht kann</h2></summary>

- Er rechnet keine persönliche Rente. Das Modell arbeitet mit Durchschnittsrenten je Jahrgang und Geschlecht ([[d C-3.2]]).
- Er kennt keine Rückwirkungen: Höhere Beiträge oder ein höheres Referenzalter ändern im Modell weder die Löhne noch die Zuwanderung. Das BSV hat 2026 schätzen lassen, wie stark solche Rückwirkungen sind. Rechnet man sie mit, hilft ein höherer Lohnbeitrag dem Fonds bis 2040 rund 3 Prozent weniger und ein höheres Referenzalter rund 1 Prozent weniger. Bei der Mehrwertsteuer ändert sich fast nichts ([[d L-1.4]]).
- Die Regler unter «Gesetz» wirken ab einem Startjahr, sofort oder mit Übergang; vorgeschlagen ist sofort ab [[j reform_start]]. Die Regler der Bevölkerung und der Wirtschaft setzen Punkte, der Weg dazwischen ist gleitend. Rückwirkungen einer Reform auf andere Grössen rechnet das Modell nicht.
- Je weiter ein Regler von den Szenarien des BFS wegführt, desto weniger ist das Ergebnis geprüft ([[d A-1.2]]).

</details>
