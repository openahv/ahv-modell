---
title: Wie steht es um die Finanzen der AHV?
description: OpenAHV rechnet die Finanzen der AHV von 2025 bis 2130 nach dem heutigen Gesetz. Jede Zahl zeigt ihre Quelle und ihren Entscheid und lässt sich nachrechnen.
script: start
begriffe: ja
---

<div class="auftakt">
<div class="auftakt-text">

# Wie steht es um die Finanzen der AHV?

@ohne <p class="vorspann">Ohne Reform ist das Geld im AHV-Fonds [[m fund_used_up_first base]] aufgebraucht. Schon ab [[m fund_debt_interest_first base]] ist nichts mehr angelegt, und die AHV müsste sich Geld leihen, um alle Renten zu zahlen. Ist die Bevölkerung kleiner als erwartet («BFS tief»), ist das Geld schon [[m fund_used_up_first low]] aufgebraucht. Ist sie grösser («BFS hoch»), [[m fund_used_up_first high]]. Die Renten verschwinden damit nicht: Auch wenn der Fonds [[m fund_used_up_first base]] aufgebraucht ist, decken die laufenden Einnahmen [[a gedeckt base]] der Ausgaben. Wie der Rest bezahlt würde, sagt das heutige Gesetz nicht. Darüber müsste die Politik vorher entscheiden. Das ist eine Rechnung, keine Vorhersage.</p>
@mit <p class="vorspann">Ohne Reform ist das Geld im AHV-Fonds [[m fund_used_up_first base]] aufgebraucht. Die Renten verschwinden damit nicht. Auch dann decken die laufenden Einnahmen [[a gedeckt base]] der Ausgaben. Wie der Rest bezahlt würde, sagt das heutige Gesetz nicht. Darüber müsste die Politik vorher entscheiden. Das ist eine Rechnung, keine Vorhersage.</p>

@ohne <ul class="kennzahlen">
@ohne <li><p class="kachel-titel">Weniger im Fonds, als die AHV in einem Jahr ausgibt, ab</p><p class="kachel-wert">[[m fund_below_one_expenditure_first base]]</p></li>
@ohne <li><p class="kachel-titel">Geld im AHV-Fonds aufgebraucht ab</p><p class="kachel-wert">[[m fund_used_up_first base]]</p></li>
@ohne <li><p class="kachel-titel">Im Fonds Ende 2040, in % der Ausgaben eines Jahres</p><p class="kachel-wert">[[q fund_ratio base 2040]]</p><p class="kachel-zusatz">ohne das Darlehen an die IV [[a ohne_darlehen base 2040]]</p></li>
@ohne </ul>
@mit <ul class="kennzahlen">
@mit <li><p class="kachel-titel">Ende [[j base_year]] reichte das Geld im Fonds für</p><p class="kachel-wert">[[q fund_ratio base 2025 monate]] Monate</p></li>
@mit <li><p class="kachel-titel">Ende 2040 reicht es noch für</p><p class="kachel-wert">[[q fund_ratio base 2040 monate]] Monate</p><p class="kachel-zusatz">[[q fund_ratio base 2040]] der Ausgaben eines Jahres, ohne das Darlehen an die IV [[a ohne_darlehen base 2040]]</p></li>
@mit <li><p class="kachel-titel">Aufgebraucht ab</p><p class="kachel-wert">[[m fund_used_up_first base]]</p><p class="kachel-zusatz">Ist die Bevölkerung kleiner als erwartet, schon [[m fund_used_up_first low]]. Ist sie grösser, [[m fund_used_up_first high]].</p></li>
@mit </ul>

@ohne <ul class="wege">
@ohne <li class="weg"><a class="weg-titel" href="fragen.html">Ich will es wissen</a><p>Antworten auf die häufigsten Fragen, kurz und mit Quelle.</p></li>
@ohne <li class="weg"><a class="weg-titel" href="rechner.html">Ich will selbst rechnen</a><p>Annahme ändern und sofort sehen, was sich ändert.</p></li>
@ohne <li class="weg"><a class="weg-titel" href="grenzen.html">Ich will prüfen</a>
@ohne @offen <p><a href="methode/index.html">Methode</a> · <a href="grenzen.html#pruefung">Grenzen und Prüfung</a> · <a href="[[u repo_url]]" rel="noopener">Code auf GitHub</a></p></li>
@ohne @zu <p><a href="methode/index.html">Methode</a> · <a href="grenzen.html#pruefung">Grenzen und Prüfung</a></p></li>
@ohne </ul>
@mit <ul class="wege">
@mit <li class="weg"><a class="weg-titel" href="fragen.html">Ich will es wissen</a><p>Antworten auf die häufigsten Fragen, kurz und mit Quelle.</p></li>
@mit <li class="weg"><a class="weg-titel" href="rechner.html">Ich will selbst rechnen</a><p>Annahme ändern und sofort sehen, was sich ändert.</p></li>
@mit <li class="weg"><a class="weg-titel" href="/vorschlaege">Was schlagen Fachleute vor?</a><p>Alle gleich gerechnet und gleich dargestellt.</p></li> <!--ab 3--> <!--wenn vorschlaege-->
@mit <li class="weg"><a class="weg-titel" href="/grafiken">Ich brauche eine Grafik</a><p>Zahlen zur AHV, zum Lesen und Weitergeben.</p></li> <!--wenn grafiken-->
@mit <li class="weg"><a class="weg-titel" href="/quellen">Ich will prüfen</a><p>Quellen, Methode, Entscheide und der offene Code.</p></li>
@mit </ul>

</div>
<div class="auftakt-grafik">
<h2 class="nur-vorlesen">Der Fonds der AHV in einer Grafik</h2>
<div data-abbildung="fonds"></div>
</div>
<div class="hinweis wichtig auftakt-hinweis">
<h2>Was Sie über diese Zahlen wissen müssen</h2>
<p><strong>Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.</strong> <a href="grenzen.html#pruefung">Was geprüft ist</a></p>
<p><strong>Keine amtliche Rechnung.</strong> Das BSV rechnet die amtlichen Finanzperspektiven; OpenAHV weicht davon ab und zeigt es offen. <a href="grenzen.html#bsv">Abweichung vom BSV</a></p>
<p><strong>Alle Daten stammen aus öffentlichen Quellen offizieller Herausgeber.</strong> <a href="annahmen.html#quellen">Alle [[n sources]] Quellen</a></p>
</div>
</div>

@mit <section id="p-cards" aria-labelledby="p-cards-title" hidden><h2 id="p-cards-title">Drei Vorschläge von Fachleuten</h2><p>Bei jedem Besuch neu ausgelost. <button type="button" class="p-link" id="p-cards-again">Neu auslosen</button> · <a href="/vorschlaege">Alle Vorschläge</a></p><div id="p-cards-place"></div></section> <!--ab 3--> <!--wenn vorschlaege-->

<details class="mehr">
<summary>Woher die Zahlen stammen</summary>

<!--herkunft-->

</details>

## Die wichtigsten Zahlen

Alle Zahlen ab [[j first_projection_year]] rechnet OpenAHV. «BFS tief» und «BFS hoch» nennen das Bevölkerungsszenario des BFS, mit dessen Annahmen das Modell rechnet; ohne Zusatz gilt das Referenzszenario. Jede unterstrichene Zahl lässt sich anklicken: Sie zeigt dann ihre Quelle, die Entscheide dahinter und wie man sie nachrechnet.

<ul class="kacheln">
<li class="kachel"><p class="kachel-titel">Fonds kleiner als die Ausgaben eines Jahres ab</p><p class="kachel-wert">[[m fund_below_one_expenditure_first base]]</p><p class="kachel-zusatz">BFS tief: [[m fund_below_one_expenditure_first low]] · BFS hoch: [[m fund_below_one_expenditure_first high]]</p></li>
<li class="kachel"><p class="kachel-titel">Geld im AHV-Fonds aufgebraucht ab</p><p class="kachel-wert">[[m fund_used_up_first base]]</p><p class="kachel-zusatz">BFS tief: ab [[m fund_used_up_first low]] · BFS hoch: [[m fund_used_up_first high]]. Nichts mehr angelegt ist schon ab [[m fund_debt_interest_first base]]. Dann stecken nur noch Beiträge im Fonds, die nicht eingegangen sind, und ein Darlehen von [[a darlehen base 2040]] an die Invalidenversicherung (IV). Mit beidem kann die AHV keine Renten zahlen. Die Grafik zählt beides mit, wie das BSV. Darum fällt ihre Linie erst [[m fund_negative_first base]] unter null.</p></li>
<li class="kachel"><p class="kachel-titel">Fonds 2040, in Prozent der Ausgaben eines Jahres</p><p class="kachel-wert">[[q fund_ratio base 2040]]</p><p class="kachel-zusatz">Ohne das Darlehen an die IV: [[a ohne_darlehen base 2040]] · BFS tief: [[q fund_ratio low 2040]] · BFS hoch: [[q fund_ratio high 2040]] · [[j base_year]]: [[q fund_ratio base 2025]]</p></li>
<li class="kachel"><p class="kachel-titel">Einnahmen minus Ausgaben 2040 (Umlageergebnis), in Prozent der Ausgaben</p><p class="kachel-wert">[[q pay_as_you_go_share base 2040]]</p><p class="kachel-zusatz">BFS tief: [[q pay_as_you_go_share low 2040]] · BFS hoch: [[q pay_as_you_go_share high 2040]] · in Franken zu Preisen von 2025: [[q pay_as_you_go_result_2025_prices base 2040]]</p></li>
<li class="kachel"><p class="kachel-titel">Was 2040 nötig wäre, damit die Einnahmen für die Ausgaben reichen</p><p class="kachel-wert">[[q required_contribution_points base 2040]]</p><p class="kachel-zusatz">zusätzliche Lohnbeiträge (Arbeitnehmende und Arbeitgebende zusammen), oder [[q required_vat_points base 2040]] zusätzliche Mehrwertsteuer, oder [[q financing_gap_expenditure_cut_2025_prices base 2040]] tiefere Ausgaben (Preise von 2025). Eines davon genügt. Die Ausgaben müssten um mehr sinken als die Lücke von [[q financing_gap_2025_prices base 2040]]: Der Bund zahlt [[p federal_contribution_rate base 2040 1%]] der Ausgaben, und sein Beitrag sinkt mit.</p></li>
<li class="kachel"><p class="kachel-titel">Personen ab 65 je 100 Personen von 20 bis 64 Jahren</p><p class="kachel-wert">[[q old_age_dependency_ratio base 2025]] → [[q old_age_dependency_ratio base 2040]]</p><p class="kachel-zusatz">[[j base_year]] und 2040, BFS Referenz · 2070: [[q old_age_dependency_ratio base 2070]] · Erwerbstätige je Altersrente: [[q workers_per_pensioner base 2025]] ([[j base_year]]), [[q workers_per_pensioner base 2040]] (2040)</p></li>
</ul>

## Was wäre, wenn …?

Fertige Rechnungen des Modells zu häufigen Fragen. Jede lässt sich im [Rechner](rechner.html) öffnen und weiter verändern.

<!--beispiele-->

## Einnahmen und Ausgaben

Das **Umlageergebnis** ist die Differenz zwischen den Einnahmen ohne Kapitalertrag und den Ausgaben eines Jahres. Ist es negativ, zahlt die AHV mehr aus, als sie aus Beiträgen, Bundesbeitrag und Mehrwertsteuer einnimmt; die Differenz kommt aus dem Fonds. Im Referenzszenario ist das ab [[m pay_as_you_go_negative_first base]] der Fall.

<div data-abbildung="umlage"></div>

Die Ausgaben wachsen, weil mehr Menschen das Rentenalter erreichen und länger leben, und weil die Renten mit Löhnen und Preisen steigen. Die Einnahmen folgen vor allem der Lohnsumme: [[j base_year]] stammen [[q contributions base 2025]] aus Beiträgen der Versicherten und der Arbeitgebenden, [[q federal_contribution base 2025]] vom Bund und [[q vat_revenue base 2025]] aus der Mehrwertsteuer.

<div data-abbildung="fluesse"></div>

## Der Fonds in Franken

Ende [[j base_year]] beträgt der AHV-Fonds [[q fund base 2025]]. Darin enthalten ist eine Forderung gegenüber der Invalidenversicherung (IV) von [[p iv_debt_to_ahv base 2025 0]] Millionen Franken; ohne sie sind es [[q fund_excl_iv_debt base 2025]]. Im Referenzszenario sinkt der Fonds bis 2040 auf [[q fund_2025_prices base 2040]] zu Preisen von 2025.

<div data-abbildung="franken"></div>

## Wie sicher ist das?

Niemand weiss, wie viele Kinder geboren werden, wie stark die Zuwanderung ist und wie lange die Menschen leben. Das BFS beschreibt darum drei Bevölkerungsszenarien: «tief», Referenz und «hoch». Die Namen beschreiben die Grösse der Bevölkerung, nicht die Lage der AHV, und keines ist eine Vorhersage. Die Seite zeigt darum immer alle drei. [Mehr zu den Szenarien](szenarien.html)

<details class="mehr" open>
<summary>Drei Dinge zum Merken</summary>

- **Bis [[h inflation]]** übernimmt die Rechnung die Annahmen zu Bevölkerung und Wirtschaft direkt von BFS und BSV. **Danach rechnet das Modell mit eigenen Annahmen weiter:** zuerst für Löhne, Preise und Rendite, ab [[h total_fertility_rate 1]] auch für die Bevölkerung. Das zeigt, was wäre, wenn es so weiterginge; es ist keine Prognose, und je weiter in der Zukunft, desto unsicherer ist jede Zahl. Auch die Linien vor diesen Jahren sind Rechnungen des Modells, keine Zahlen der Ämter ([Woher die Zahlen stammen](#herkunft)).
- **Das Modell trifft den Fonds des BSV nicht:** [[j last_year_of_bsv_comparison]] liegt er über den amtlichen Finanzperspektiven. Wie gross die Lücke ist und woher sie kommt, steht unter [Grenzen und Prüfung](grenzen.html#bsv).
- **Die Rechnung enthält keine Reformen** und keine Reaktion der Politik. Ein Fonds, der tief ins Minus fällt, wäre politisch kaum stabil; die Politik würde vorher handeln. Der negative Fonds zeigt nur, wie gross die Lücke ohne jede Änderung wäre.

</details>

## Wie wurde das Modell geprüft?

<div class="pruefkarte">

- **Tests und Abgleich.** Jede Formel hat Tests. Bevölkerung, Einnahmen, Ausgaben und Fonds sind mit BFS und BSV verglichen.
- **Vergangenheit.** Hier steht der schwierigere von zwei Tests: Das Modell rechnet ab 2015 so, als wäre es damals gebaut worden, und vergleicht mit dem, was eintrat. Bei den Einnahmen hält es die vorher festgelegte Schwelle. Im Vergleich mit den Prognosen des BSV hält es sie knapp. Bei den Ausgaben verfehlt es sie, und das sagt die Seite offen. Der andere Test rechnet mit den Zahlen nach, die seither bekannt sind: [beide Ergebnisse](fragen.html#wie-wurde-das-modell-an-der-vergangenheit-geprüft).
- **Noch offen.** Eine Prüfung durch Fachleute.

<a class="knopf" href="grenzen.html#pruefung">Stand der Prüfung</a> <a class="knopf knopf-leise" href="methode/validierung.html#sec-vergangenheit">Vergangenheitstest im Detail</a> <a class="knopf knopf-leise" href="fragen.html">Alle Fragen</a>

@offen <a class="knopf knopf-leise knopf-code" href="[[u repo_url]]" rel="noopener">Code ansehen auf GitHub</a>
</div>

## Jede Zahl lässt sich nachprüfen

<details class="mehr">
<summary>Wie sich jede Zahl nachprüfen lässt</summary>

- **Woher?** Jede Zahl auf dieser Seite zeigt auf Klick ihre Quelle (Herausgeber, Stand, Fundstelle) und die Entscheide dahinter. Der [Entscheidkatalog](entscheide/index.html) begründet in [[n decisions]] Entscheiden, warum das Modell so rechnet, wie es rechnet.
- **Selbst rechnen.** Im [Rechner](rechner.html) verschieben Sie [[n sliders]] Annahmen. Das Ergebnis rechnet das Modell selbst, in Ihrem Browser; die Seite hat keine eigenen Formeln.
- **Alle Annahmen.** Die Seite [Annahmen und Quellen](annahmen.html) zeigt jeden der [[n parameters]] Parameter mit Wert, Quelle und Begründung: [[n official]] amtliche Werte und [[n assumptions]] Annahmen des Projekts.
- **Zeitraum wählen.** Jede Grafik zeigt den Zeitraum, den Sie wählen, von [[j first_observed_year]] bis [[j last_year]]; die Schnellwahl über der Grafik bietet die wichtigsten an. Die Jahre bis [[j base_year]] sind beobachtet: amtliche Werte der Betriebsrechnung der AHV und der Bevölkerungsstatistik. Die Jahre danach rechnet das Modell. Das farbige Band über jeder Grafik zeigt, woher die Annahmen jedes Jahres stammen, und der Zeiger nennt es für jedes Jahr. Unter «Mehr zu dieser Grafik» lässt sich die amtliche Rechnung des Bundes daneben legen («Finanzperspektiven des BSV zeigen») und der Lauf des Modells über die beobachteten Jahre («Rückrechnung des Modells zeigen»). Zeitraum und Schalter stehen in der Adresse der Seite; so lässt sich eine Ansicht weitergeben.
- **Rohzahlen.** Zu jeder Grafik gibt es die Tabelle und die Zahlen des gewählten Zeitraums als CSV-Datei. Die ganze Jahrestabelle eines Laufs mit allen Zwischengrössen steht unter «Woher?».
  @offen Der Code des Modells ist offen: <a href="[[u repo_url]]" rel="noopener">[[u repo_url]]</a>.
  @zu Der Quellcode wird mit der Veröffentlichung des Repos offengelegt.

</details>
