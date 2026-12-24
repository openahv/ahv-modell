---
title: Szenarien
description: Die drei Bevölkerungsszenarien des BFS im Modell OpenAHV und die zusätzlichen Parametersätze, je mit Quelle, Entscheid und Ergebnis.
script: szenarien
begriffe: ja
---

# Szenarien

<p class="vorspann">Niemand kennt die Zukunft. Das Modell rechnet darum nie nur einen Lauf: Es zeigt die drei Bevölkerungsszenarien des Bundesamts für Statistik (BFS) und daneben [[n scenario_files]] zusätzliche Parametersätze, die je eine Annahme anders setzen.</p>

## Die drei Szenarien des BFS

Die drei Szenarien des Modells heissen nach dem Bevölkerungsszenario des BFS, das sie einrechnen: «BFS Referenz», «BFS tief» und «BFS hoch» (im Repo Basis, Tief und Hoch; [[d L-1.1]]). Die Namen beschreiben die Grösse der Bevölkerung, nicht die Lage der AHV: «BFS hoch» heisst mehr Geburten, mehr Zuwanderung und eine höhere Lebenserwartung, nicht «günstig für die AHV». Keines der drei ist eine Vorhersage. Das BFS nennt keine Wahrscheinlichkeiten.

<div data-abbildung="fonds"></div>

So weit liegen die Szenarien beim Fonds auseinander: 2040 zwischen [[q fund_ratio low 2040]] und [[q fund_ratio high 2040]] der Ausgaben eines Jahres, 2070 zwischen [[q fund_ratio low 2070]] und [[q fund_ratio high 2070]]. Am stärksten wirkt in diesen Jahren nach der Sensitivität des heutigen Stands die Einwanderung, danach die Lebenserwartung ([[d L-3.2]]).

Auch in jedem einzelnen Szenario kann es anders kommen. Das Modell rechnet darum jedes viele Male mit Zufall. Bis 2050 ist das Geld im Fonds mit der Referenz in [[w zehntel bis 2050 base]] von 10 Läufen aufgebraucht, mit «BFS tief» in [[w zehntel bis 2050 low]] und mit «BFS hoch» in [[w zehntel bis 2050 high]] von 10. Neue Gesetze, Reformen und sehr grosse Krisen sind nicht darin. [Wie das gerechnet ist](fragen.html#wie-wahrscheinlich-ist-es-dass-der-fonds-leer-wird)

<details class="mehr">
<summary>Woher die Zahlen stammen</summary>

<!--herkunft-->

</details>

<details class="mehr">
<summary>Wie die Szenarien gebaut sind und was sie unterscheidet</summary>

Das BFS veröffentlicht seine Szenarien bis [[h total_fertility_rate]], und zwar nur die Bevölkerung, nicht die Finanzen der AHV. Bis dahin übernimmt das Modell diese Annahmen direkt. Die Linien in den Grafiken rechnet OpenAHV, auch vor [[h total_fertility_rate]]; darum heissen sie «Rechnung OpenAHV, Szenario «BFS Referenz»» und am Linienende «OpenAHV: BFS Referenz». Nach [[h total_fertility_rate]] rechnet das Modell mit eigenen Annahmen weiter, je Szenario meist mit dem Wert von [[h total_fertility_rate]] ([[d L-1.5]]). Was genau gilt, zeigt unter jeder Grafik die Box «Womit das Modell weiterrechnet».

Die Wirtschaftsannahmen sind in allen drei Szenarien gleich, ausser dort, wo das BSV je Szenario einen eigenen Wert nennt; das BSV veröffentlicht sie bis [[h inflation]]. Alle drei rechnen mit demselben Recht: jenem, mit dem das BSV seine Finanzperspektiven vom 2.7.2026 gerechnet hat ([[d L-1.2]]). Reformen und Reaktionen der Politik sind nicht enthalten ([[d L-1.4]]).

<div id="szenario-unterschiede"><p data-laedt>Die Tabelle wird geladen …</p></div>

Die Tabelle zeigt jeden Parameter, dessen Wert sich zwischen den Szenarien unterscheidet, mit dem Wert im letzten Jahr seiner Reihe. Ein Klick auf die Bezeichnung zeigt Quelle und Entscheid.

</details>

## Wie gross ist die Finanzierungslücke?

Der Fonds allein zeigt nicht, wie viel fehlt. Die Grafik zeigt den Fehlbetrag je Jahr und rechnet ihn um: in Prozentpunkte beim Lohnbeitrag und bei der Mehrwertsteuer oder in tiefere Ausgaben. Darüber steht, was es braucht, damit der Fonds ein Ziel erreicht.

<div data-abbildung="luecke"></div>

## Zusätzliche Parametersätze

Neben den drei Szenarien liegen im Repo des Modells Dateien, die je eine oder wenige Annahmen anders setzen und sonst einem der drei Szenarien folgen ([[d Q-2.5]]). Sie beantworten Fragen wie «Was, wenn die Geburtenziffer auf dem heutigen Stand bleibt?» oder «Was, wenn die Mehrwertsteuer für die AHV nach 2035 wegfällt?». Jede Abweichung nennt ihre Quelle und ihren Entscheid; welche Wirkung sie hat, rechnet das Modell ([[d L-2.1]]).

Die Parametersätze sind keine Empfehlungen und keine Vorhersagen. Sie zeigen, wie stark das Ergebnis an einer Annahme hängt.

<div id="parametersatz-grafik"></div>

<div id="parametersaetze"><p data-laedt>Die Parametersätze werden geladen …</p></div>

Nicht hier gezeigt sind die Parametersätze der Rückrechnung 2015 bis 2025 und der Prüfung an der Vergangenheit: Sie rechnen andere Jahre und dienen nur der Prüfung des Modells ([[d V-2.1]], [[d V-3.1]]). Eigene Werte für jede Annahme setzen Sie im [Rechner](rechner.html).
