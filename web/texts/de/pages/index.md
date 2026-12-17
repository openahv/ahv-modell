---
title: Wie steht es um die Finanzen der AHV?
description: OpenAHV rechnet die Finanzen der AHV von 2025 bis 2130 nach dem heutigen Gesetz. Jede Zahl zeigt ihre Quelle und ihren Entscheid und lässt sich nachrechnen.
script: start
begriffe: ja
---

<div class="auftakt">
<div class="auftakt-text">

# Wie steht es um die Finanzen der AHV?

<p class="vorspann">Bleibt das Gesetz, wie es heute ist, sinkt die Reserve der AHV nach der Rechnung von OpenAHV [[m fund_below_one_expenditure_first base]] unter die Ausgaben eines Jahres. Rechnet das Modell mit der Bevölkerung nach dem Referenzszenario des Bundesamts für Statistik (BFS), ist sie [[m fund_negative_first base]] aufgebraucht und bleibt bis [[m fund_negative_last base]] unter null; mit dem Szenario «BFS tief» ist sie es ab [[m fund_negative_first low]], mit «BFS hoch» [[m fund_negative_first high]].</p>

Die AHV zahlt die Renten vor allem aus den Einnahmen desselben Jahres; der AHV-Fonds ist ihre Reserve. Das ist eine Rechnung, keine Vorhersage: Sie zeigt, wohin das heutige Gesetz ohne jede Reform führt.

<details class="mehr">
<summary>Wie rechnet das Modell?</summary>

Die AHV zahlt die Renten vor allem aus den Einnahmen desselben Jahres. Der AHV-Fonds ist ihre Reserve. OpenAHV rechnet Jahr für Jahr von [[j base_year]] bis [[j last_year]], wie sich Einnahmen, Ausgaben und Fonds entwickeln, wenn das heutige Gesetz unverändert gilt. Das ist eine Rechnung, keine Vorhersage: Sie zeigt, wohin die geltende Ordnung ohne jede Reform führt. BFS und BSV liefern dafür Annahmen: Bis [[h inflation]] übernimmt das Modell jene zu Bevölkerung und Wirtschaft direkt von beiden, bis [[h total_fertility_rate]] noch jene zur Bevölkerung vom BFS; danach rechnet es mit eigenen Annahmen weiter. Die Zahlen selbst rechnet OpenAHV, kein Amt hat sie veröffentlicht.

</details>

</div>
<div class="auftakt-grafik">
<h2 class="nur-vorlesen">Der Fonds der AHV in einer Grafik</h2>
<div data-abbildung="fonds"></div>
<!--herkunft-->
</div>
<div class="hinweis wichtig auftakt-hinweis">
<h2>Was Sie über diese Zahlen wissen müssen</h2>
<p><strong>Alle Daten des Modells stammen aus öffentlichen Quellen offizieller Herausgeber; internationale Quellen und Fachliteratur dienen nur zum Vergleich und für Bandbreiten.</strong> Die Daten kommen vom Bund und seinen Anstalten (BFS, BSV, EFV, EDI, Fedlex, compenswiss). Die übrigen Quellen sind im Verzeichnis als «keine amtliche Schweizer Quelle» bezeichnet. <a href="annahmen.html#quellen">Alle [[n sources]] Quellen</a></p>
<p><strong>Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.</strong> Das Modell ist mit der KI Claude gebaut und von anderen KI-Modellen, mit Tests und mit Nachrechnungen geprüft. <a href="grenzen.html#pruefung">Was geprüft ist und was nicht</a></p>
<p><strong>Keine amtliche Rechnung.</strong> Die amtlichen Finanzperspektiven der AHV veröffentlicht das Bundesamt für Sozialversicherungen (BSV), bis [[j last_year_of_bsv_comparison]]. OpenAHV weicht davon ab und weist die Abweichung offen aus. <a href="grenzen.html#bsv">Abweichung vom BSV</a></p>
</div>
</div>

## Die wichtigsten Zahlen

Alle Zahlen ab [[j first_projection_year]] rechnet OpenAHV. «BFS tief» und «BFS hoch» nennen das Bevölkerungsszenario des BFS, mit dessen Annahmen das Modell rechnet; ohne Zusatz gilt das Referenzszenario. Jede unterstrichene Zahl lässt sich anklicken: Sie zeigt dann ihre Quelle, die Entscheide dahinter und wie man sie nachrechnet.

<ul class="kacheln">
<li class="kachel"><p class="kachel-titel">Fonds kleiner als die Ausgaben eines Jahres ab</p><p class="kachel-wert">[[m fund_below_one_expenditure_first base]]</p><p class="kachel-zusatz">BFS tief: [[m fund_below_one_expenditure_first low]] · BFS hoch: [[m fund_below_one_expenditure_first high]]</p></li>
<li class="kachel"><p class="kachel-titel">Fonds aufgebraucht (unter null), erstes bis letztes Jahr</p><p class="kachel-wert">[[m fund_negative_first base]] bis [[m fund_negative_last base]]</p><p class="kachel-zusatz">BFS tief: ab [[m fund_negative_first low]] · BFS hoch: [[m fund_negative_first high]]</p></li>
<li class="kachel"><p class="kachel-titel">Fonds 2040, in Prozent der Ausgaben eines Jahres</p><p class="kachel-wert">[[q fund_ratio base 2040]]</p><p class="kachel-zusatz">BFS tief: [[q fund_ratio low 2040]] · BFS hoch: [[q fund_ratio high 2040]] · [[j base_year]]: [[q fund_ratio base 2025]]</p></li>
<li class="kachel"><p class="kachel-titel">Umlageergebnis 2040, in Prozent der Ausgaben</p><p class="kachel-wert">[[q pay_as_you_go_share base 2040]]</p><p class="kachel-zusatz">BFS tief: [[q pay_as_you_go_share low 2040]] · BFS hoch: [[q pay_as_you_go_share high 2040]] · in Franken zu Preisen von 2025: [[q pay_as_you_go_result_2025_prices base 2040]]</p></li>
<li class="kachel"><p class="kachel-titel">Was 2040 nötig wäre, damit das Umlageergebnis null ist</p><p class="kachel-wert">[[q required_contribution_points base 2040]]</p><p class="kachel-zusatz">zusätzliche Lohnbeiträge (Arbeitnehmende und Arbeitgebende zusammen), oder [[q required_vat_points base 2040]] zusätzliche Mehrwertsteuer, oder um den Betrag des Umlageergebnisses tiefere Ausgaben. Jede Möglichkeit genügt allein.</p></li>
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

## Jede Zahl lässt sich nachprüfen

<details class="mehr">
<summary>Wie sich jede Zahl nachprüfen lässt</summary>

- **Woher?** Jede Zahl auf dieser Seite zeigt auf Klick ihre Quelle (Herausgeber, Stand, Fundstelle) und die Entscheide dahinter. Der [Entscheidkatalog](entscheide/index.html) begründet in [[n decisions]] Entscheiden, warum das Modell so rechnet, wie es rechnet.
- **Selbst rechnen.** Im [Rechner](rechner.html) verschieben Sie [[n sliders]] Annahmen. Das Ergebnis rechnet das Modell selbst, in Ihrem Browser; die Seite hat keine eigenen Formeln.
- **Alle Annahmen.** Die Seite [Annahmen und Quellen](annahmen.html) zeigt jeden der [[n parameters]] Parameter mit Wert, Quelle und Begründung: [[n official]] amtliche Werte und [[n assumptions]] Annahmen des Projekts.
- **Zeitraum wählen.** Jede Grafik zeigt den Zeitraum, den Sie wählen, von [[j first_observed_year]] bis [[j last_year]]; die Schnellwahl über der Grafik bietet die wichtigsten an. Die Jahre bis [[j base_year]] sind beobachtet: amtliche Werte der Betriebsrechnung der AHV und der Bevölkerungsstatistik. Die Jahre danach rechnet das Modell. Das farbige Band über jeder Grafik zeigt, woher die Annahmen jedes Jahres stammen, und der Zeiger nennt es für jedes Jahr. Mit «Finanzperspektiven des BSV zeigen» steht die amtliche Rechnung des Bundes daneben, mit «Rückrechnung des Modells zeigen» der Lauf des Modells über die beobachteten Jahre. Zeitraum und Schalter stehen in der Adresse der Seite; so lässt sich eine Ansicht weitergeben.
- **Rohzahlen.** Zu jeder Grafik gibt es die Tabelle und die Zahlen des gewählten Zeitraums als CSV-Datei. Die ganze Jahrestabelle eines Laufs mit allen Zwischengrössen steht unter «Woher?».
  @offen Der Code des Modells ist offen: <a href="[[u repo_url]]" rel="noopener">[[u repo_url]]</a>.
  @zu Der Quellcode wird mit der Veröffentlichung des Repos offengelegt.

</details>
