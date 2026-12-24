---
title: Grenzen und Prüfung
description: Was das Modell OpenAHV nicht kann, wo es Prüfziele verfehlt, welche Annahmen am stärksten wirken und wie es geprüft ist.
script: seite
begriffe: ja
abschnitte: zu
---

# Grenzen und Prüfung

<p class="vorspann">Ein Modell ist nur so gut wie seine Annahmen und seine Prüfung. Diese Seite sagt in einfachen Worten, wie OpenAHV geprüft ist, wo es seine Ziele verfehlt und was es nicht kann.</p>

<h2 id="pruefung">Stand der Prüfung</h2>

<div class="hinweis wichtig">
<p><strong>Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.</strong> OpenAHV ist mit der KI Claude gebaut. Alle Prüfungen am heutigen Stand stammen von KI-Modellen, von Tests und von Nachrechnungen. Fachleute für die AHV, für Demografie oder für Finanzperspektiven haben das Modell noch nicht geprüft.</p>
</div>

Was am heutigen Stand geprüft ist ([[d G-4.8]]):

- **Tests.** Jede Formel hat Tests mit Beispielen, die von Hand gerechnet sind. Jeder Lauf prüft zudem seine Buchhaltung: Der Fonds verändert sich genau um Einnahmen minus Ausgaben plus Anlageergebnis, die Bevölkerung um Geburten, Todesfälle und Wanderung, und kein Bestand wird negativ.
- **Quellen.** Jeder amtliche Wert nennt seine Quelle mit Fundstelle, jede Annahme ihren Entscheid, und jede Originaldatei ist mit einer Prüfsumme gesichert ([[d Q-1.5]], [[d Q-1.7]]).
- **Abgleich mit dem BFS.** Die Bevölkerung des Modells wird mit den drei Szenarien des BFS bis [[h total_fertility_rate]] verglichen, mit vorab festgelegten Schwellen ([[d A-4.1]]).
- **Abgleich mit dem BSV.** Einnahmen, Ausgaben, Umlageergebnis und Fonds werden mit den Finanzperspektiven des BSV bis [[j last_year_of_bsv_comparison]] verglichen ([[d D-4.1]]). Beim Fonds verfehlt das Modell die Schwelle in den späteren Jahren; siehe unten.
- **Rückrechnung.** Das Modell rechnet die Jahre 2016 bis [[j base_year]] mit den beobachteten Eingaben nach und vergleicht mit den Betriebsrechnungen der AHV ([[d V-2.1]]). Die Abbildung des Umlageergebnisses zeigt die Rückrechnung neben den beobachteten Werten: <a href="index.html#von=[[j first_observed_year]]&amp;bis=[[j base_year]]&amp;rueck=1&amp;bild=umlage">Rückrechnung und beobachtete Werte, [[j first_observed_year]] bis [[j base_year]]</a>.
- **Prüfung an der Vergangenheit.** Das Modell rechnet Prognosen so, als wäre es früher gebaut worden, nur mit dem damaligen Wissen, und vergleicht sie mit dem, was eingetreten ist ([[d V-3.1]]).
- **Wie weit zurück.** Welche amtlichen Daten das Modell braucht und seit wann es sie gibt, steht auf der Seite [Daten und seit wann es sie gibt](daten.html). Die Prüfung beginnt 2015; die Rückrechnung ginge auch früher ([[d V-1.5]]).
- **Nachrechnung ohne Code.** Eine KI hat die ganze Rechnung ein zweites Mal geschrieben, nur nach dem Methodenbericht. Die erste Fassung stand, bevor sie den Code las. Beide Rechnungen geben in jedem Jahr bis [[j last_year]] bis auf Rundung dieselben Zahlen, in allen drei Szenarien und bei vielen Einstellungen der Regler. Der Vergleich läuft bei jeder Änderung als Test. Er zeigt, dass der Code rechnet, was der Bericht sagt, nicht ob der Bericht das Richtige sagt. Zuvor wurde schon das Stichjahr 2030 von Hand nachgerechnet. Eine Vorlage, mit der Fachleute ein Stichjahr selbst nachrechnen können, folgt ([[d G-3.5]]).
- **Prüfung durch andere KI-Modelle.** Geprüft wird mit einem anderen KI-Modell als dem, das gebaut hat ([[d G-4.2]]). Im Dezember 2026 hat die KI, die zuletzt gebaut hat, das ganze Modell noch einmal Gebiet um Gebiet nachgerechnet und Fehler behoben. Ein anderes KI-Modell hat danach die zehn wichtigsten Änderungen mit eigenen Rechnungen und am Gesetz geprüft. In der Rechnung ohne Reform fand es keinen Fehler, bei einem anderen Rentenalter mehrere. Sie sind behoben, und es hat die Korrekturen nachgerechnet. Nicht jede Zeile Code und nicht die Gestaltung wurde dabei geprüft.

Was fehlt: die Prüfung durch Fachleute. Das Modell ist dafür gebaut, dass sie möglich ist: Jede Zahl führt zu ihrer Quelle, jede Annahme zu ihrem Entscheid, und jede Rechnung lässt sich wiederholen.
@offen <a href="[[u contact_url]]" rel="noopener">Hinweise und Einwände über GitHub</a> sind willkommen.
@zu Hinweise und Einwände über GitHub, sobald das Repo öffentlich ist, sind willkommen.

<h2 id="bsv">Abweichung vom BSV</h2>

Die amtlichen Finanzperspektiven der AHV rechnet das Bundesamt für Sozialversicherungen (BSV), bis [[j last_year_of_bsv_comparison]]. OpenAHV baut diese Rechnung mit den veröffentlichten Annahmen nach. Einnahmen, Ausgaben und Umlageergebnis liegen in jedem Jahr innerhalb der vorab festgelegten Schwelle. Die Beiträge allein verfehlen ihre Schwelle nur im letzten Jahr. Beim Fonds summieren sich die kleinen Unterschiede über die Jahre: Ab [[v fund]] liegt er ausserhalb der Schwelle ([[d D-4.1]]).

In einfachen Worten: OpenAHV rechnet für [[j last_year_of_bsv_comparison]] einen höheren Fonds als das BSV. Die Lücke entsteht nicht in einem einzelnen Jahr: Kleine Unterschiede bei Beiträgen und Ausgaben kommen Jahr für Jahr dazu, und auf dem Unterschied läuft der Zins.

Der Abstand kann an der Rundung liegen. Das BSV veröffentlicht seine Annahmen auf 0,1 Prozentpunkte gerundet. Liegen vier davon um je 0,02 Prozentpunkte tiefer, hält das Modell alle Schwellen, auch jene für den Fonds ([[d D-4.5]]): die Teuerung, das Lohnwachstum über der Teuerung und die zwei Strukturfaktoren für Männer und Frauen (sie sagen, wie viel schneller die Einkommen je Vollzeitstelle wachsen als der Lohnindex). Bewiesen ist das nicht, denn die ungerundeten Annahmen sind nicht veröffentlicht.

Beide Linien sehen Sie nebeneinander in der Abbildung des Fonds: <a href="index.html#von=[[j base_year]]&amp;bis=[[j last_year_of_bsv_comparison]]&amp;bsv=1&amp;bild=fonds">Fonds des Modells und Finanzperspektiven des BSV, [[j base_year]] bis [[j last_year_of_bsv_comparison]]</a>. Dort ist der Abstand etwas kleiner als im Hinweis unten: Die Grafik rechnet mit der gezählten Bevölkerung von Ende [[j base_year]], der Hinweis mit derselben Startbevölkerung wie das BSV ([[d D-4.2]]).

Der Hinweis des Modells dazu im Wortlaut, mit der Lücke und ihren Ursachen aus dem Lauf:

> [[x note_after_bsv_long]]

Das Modell gilt trotzdem als abgenommen, mit offen ausgewiesener Abweichung: Die Schwellen bleiben, wie sie vorab festgelegt wurden, und der Basisfall wird nicht an die Ergebnisse des BSV angepasst ([[d D-4.6]], [[d D-4.3]]). «Abgenommen» heisst hier nur: vom Projekt zur Prüfung freigegeben. Üblich ist zusätzlich eine Prüfung durch Fachleute, die das Modell nicht gebaut haben. Sie steht aus. Darum trägt jede Auswertung mit Werten nach [[j last_year_of_bsv_comparison]] einen festen Hinweis ([[d D-4.7]]). Für die Jahre bis [[j last_year_of_bsv_comparison]] sind die Zahlen des BSV die amtlichen.

## Was das Modell zeigt und was nicht

- **Eine Rechnung, keine Vorhersage.** OpenAHV rechnet Jahr für Jahr von [[j base_year]] bis [[j last_year]], wie sich Einnahmen, Ausgaben und Fonds entwickeln, wenn das heutige Gesetz gilt. Das ist eine Projektion: Sie zeigt, was wäre, wenn die Annahmen stimmen. Je weiter in der Zukunft, desto unsicherer ist jede Zahl.
- **Geltende Ordnung ohne Reformen.** Das Ergebnis zeigt die geltende Ordnung ohne Reformen und ohne Reaktion der Politik. Ein Fonds, der stark wächst oder tief ins Minus fällt, wäre politisch kaum stabil; die Politik würde vorher handeln. Reformen sollen später als eigene, schaltbare Module dazukommen ([[d L-1.4]], [[d L-1.2]]).
- **Keine Rückwirkungen.** Ändert sich zum Beispiel ein Beitragssatz, nimmt das Modell nicht an, dass sich darum auch die Wirtschaft oder die Zuwanderung ändert ([[d L-1.4]]).
- **Durchschnittsrenten statt einzelner Personen.** Das Modell rechnet mit Durchschnittsrenten je Jahrgang und Geschlecht, nicht mit der Rentenformel für einzelne Personen; dafür bräuchte es die Beitragsgeschichte jeder Person, und diese Daten sind nicht öffentlich. Wer die Wanderung verändert, ändert die Renten um die Beitragsjahre, die dazukommen oder wegfallen ([[d C-6.6]]). Dass Zugewanderte im Mittel andere Löhne haben, rechnet das Modell nicht ([[d C-3.2]]).
- **Ab [[h inflation 1]] und [[h total_fertility_rate 1]] mit eigenen Annahmen.** Ab [[h inflation 1]] für die Wirtschaft und ab [[h total_fertility_rate 1]] für Geburten und Wanderung gibt es keine Annahmen der Ämter mehr; das Modell rechnet mit eigenen Annahmen des Projekts weiter. Bei der Sterblichkeit nutzt es bis 2075 noch die Zahlen des BFS ([[d A-3.3]]). Auch vorher sind die Linien Rechnungen von OpenAHV mit den Annahmen der Ämter, keine Zahlen, die BFS oder BSV veröffentlicht haben ([[d L-1.5]]).

<!--herkunft-->

## Wo das Modell Prüfziele verfehlt

- **Fonds und Beiträge gegenüber dem BSV.** Siehe oben ([[d D-4.1]], [[d D-4.6]]).
- **Prüfung an der Vergangenheit.** Von den drei vorab festgelegten Schwellen sind zwei erfüllt und eine verfehlt. Erfüllt ist jene für die Einnahmen, und knapp auch jene für den Vergleich mit den damaligen Prognosen des BSV: Der Fehler des Modells darf im Mittel nur wenig grösser sein als jener des BSV. Verfehlt ist jene für die Ausgaben. Die Schwellen wurden nicht angepasst ([[d V-3.11]], [[d V-3.12]]). Die Ausgaben hätte das Modell nach mehreren Jahren meist zu hoch geschätzt, vor allem weil die damaligen Bevölkerungsszenarien mehr Menschen im Rentenalter erwarteten, als es heute gibt ([[d V-3.4]]).
- **Einnahmen der Rückrechnung.** In der Rückrechnung mit beobachteten Eingaben treffen die Ausgaben die Betriebsrechnungen in jedem Jahr innerhalb der Schwelle. Die Einnahmen ohne Kapitalertrag liegen 2022 bis 2024 darunter, weil das AHV-pflichtige Einkommen 2021 und 2022 deutlich stärker wuchs, als das Modell es rechnet ([[d V-2.3]]).

Die Zahlen dazu stehen in den genannten Entscheiden und im Kapitel <a href="[[u validation_url]]" rel="noopener">«Validierung»</a> des Methodenberichts.

## Annahmen, die am stärksten wirken

- **Annahmen mit einem zweiten Wert.** Zu den grössten unsicheren Annahmen des Modells gibt es einen zweiten Wert mit Beleg. Im Rechner können Sie ihn einschalten und sehen, was sich ändert: [Unsichere Annahmen](rechner.html#unsicher) ([[d L-3.6]]).
- **Einwanderung und Lebenserwartung.** Nach der Sensitivität des heutigen Stands wirkt auf den Fonds 2040 und 2070 die Einwanderung der Szenarien «BFS tief» und «BFS hoch» am stärksten, danach ihre Lebenserwartung. Beide sind amtliche Annahmen, keine des Projekts ([[d L-3.2]]).
- **Lebenserwartung nach 2075.** Auch im Basisfall steigt sie weiter ([[d A-3.6]]), aber langsamer als bei UNO und Eurostat und in älteren Tafeln des BFS. Für die AHV ist die Rechnung darum auf sehr lange Sicht eher günstig. Steigt sie ab 2076 um 0,1 Jahre pro Jahr, etwa so schnell wie bis 2100 bei UNO und Eurostat, liegt der Fonds [[j last_year]] bei [[q fund_ratio lebenserwartung_uno_eurostat 2130]] der Ausgaben eines Jahres statt bei [[q fund_ratio base 2130]] ([[d L-2.4]]).
- **Strukturfaktor nach [[h structural_factor_men]].** Der Strukturfaktor beschreibt, dass die Einkommen je Vollzeitstelle schneller steigen als der Lohnindex. Das BSV nennt ihn bis [[h structural_factor_men]]; danach hält ihn das Modell fest. Auf den Fonds [[j last_year]] wirkt er nach der Sensitivität des heutigen Stands mehr als jede andere Annahme, auch mehr als die Einwanderung: Läuft er bis 2070 aus, liegt der Fonds [[j last_year]] bei [[q fund_ratio strukturfaktor_auslaufen_2070 2130]] statt bei [[q fund_ratio base 2130]] ([[d B-1.4]], [[d L-3.2]]).
- **Annahmen nach den amtlichen Horizonten.** Das BSV veröffentlicht seine Annahmen bis [[h inflation]], das BFS seine Szenarien bis [[h total_fertility_rate]]. Danach bleiben Geburtenziffer, Wanderung, Reallohn, Teuerung und Rendite auf ihrem letzten amtlichen Wert; das sind Annahmen des Projekts, die das Ergebnis über Jahrzehnte prägen. Die Sterblichkeit sinkt weiter ([[d L-1.5]], [[d A-3.6]]). Unter jeder Grafik nennt die Box «Womit das Modell weiterrechnet» diese Werte.
- **Geburten.** Bleibt die Geburtenziffer auf dem Stand von [[j base_year]], statt wie im Referenzszenario zu steigen, liegt der Fonds 2070 bei [[q fund_ratio geburtenrate_alternativ_basis 2070]] statt bei [[q fund_ratio base 2070]] ([[d L-2.2]]). Wer im Rechner für [[h total_fertility_rate]] denselben Wert einstellt, bekommt einen etwas tieferen Fonds. Dort folgt die Linie der Form des BFS und liegt dazwischen knapp unter diesem Wert.

Alle diese Läufe stehen mit ihren Annahmen unter [Szenarien](szenarien.html); eigene Werte setzen Sie im [Rechner](rechner.html).

## Vereinfachungen und offene Punkte

- **Erziehungs- und Betreuungsgutschriften.** Sie sind im Rentenniveau von [[j base_year]] enthalten, mit dem das Modell startet. Das Modell weist sie als Teil der Neurente aus (rund 3 Prozent; der Bund nennt für die Erhöhung der Altersrente eine Spanne von 50 bis 100 Franken im Monat). Sie folgen mit Jahrzehnten Verzögerung der Geburtenziffer und der Höhe der Gutschriften, die Sie im Rechner einstellen. Nicht verknüpft ist die Erwerbstätigkeit der Eltern. Der Bund weist die Wirkung weder nach Geschlecht noch als Zeitreihe aus ([[d C-3.4]], [[d C-3.10]]).
- **Ohne Einkommensverteilung und ohne Staatsangehörigkeit.** Im Modell verdienen alle Vollzeitstellen eines Geschlechts gleich viel, und es rechnet die Bevölkerung nicht nach Staatsangehörigkeit, wie es das BFS tut. Je weiter ein Regler von den drei Szenarien des BFS wegführt, desto grösser ist der Fehler dadurch ([[d B-4.4]], [[d A-1.2]]).
- **Schuld der IV.** Die Invalidenversicherung (IV) schuldet der AHV Geld. Diese Schuld bleibt im Basisfall gleich gross ([[d D-2.2]]). Die IV zahlt darauf Zins, heute [[p iv_debt_interest base 2026 1%]] (Art. 22 Abs. 3 Ausgleichsfondsgesetz). Das Modell nimmt an, dass der Satz so bleibt ([[d D-2.6]]). Sinkt er ab 2027 auf 1 Prozent, liegt der Fonds 2040 bei [[q fund_ratio iv_zins_1_ab_2027 2040]] statt bei [[q fund_ratio base 2040]]. Die Prozentzahlen und die Linie des Fonds zählen sie mit, wie das BSV. Wann das Geld aufgebraucht ist, misst die Seite ohne sie, weil man damit keine Renten zahlen kann ([[d D-2.1]]).
- **Negativer Fonds.** Das Gesetz sieht keinen negativen Fonds vor: Er soll in der Regel nicht unter die Ausgaben eines Jahres sinken (Art. 107 Abs. 3 AHVG). Das Modell rechnet trotzdem weiter und behandelt einen negativen Stand als Schuld, damit die Lücke der geltenden Ordnung sichtbar bleibt. Welcher Zins auf dieser Schuld gilt, ist offen; das Modell nimmt real [[p fund_debt_real_interest base 2050 0%]] wie das BSV in seinem Szenario tief. Er ist eine eigene Annahme mit eigenem Regler: Eine höhere Rendite des Vermögens ändert ihn nicht ([[d D-2.5]]).
- **Tiefster Stand.** Im Referenzszenario fällt der Fonds bis [[a tief_jahr base]] auf [[a tief base]] einer Jahresausgabe und steigt danach wieder. Der Grund: Die Einkommen, auf denen Beiträge bezahlt werden, wachsen schneller als die Renten. Dafür braucht es zwei Dinge. Die laufenden Renten folgen nach Gesetz nur zur Hälfte den Löhnen (Mischindex). Und nach 2040 wachsen diese Einkommen in der Rechnung jedes Jahr [[p structural_factor_men_after_2040 base 2050 1%]] schneller als der Lohnindex, das ist eine eigene Annahme ([[d B-1.4]]). Fehlt eines von beiden, erholt sich der Fonds bis [[j last_year]] nicht. Auch der Zins auf der Schuld wirkt stark: Ist er 1 Prozentpunkt höher, steht der Fonds [[j last_year]] bei [[q fund_ratio alternative_schuldzins_plus_1 2130]] statt bei [[q fund_ratio base 2130]].
- **Flüssiges Geld.** Je weniger Geld im Fonds liegt, desto mehr davon muss sofort greifbar sein, und das bringt weniger Rendite. Das Modell rechnet jedes Jahr mit derselben Rendite, solange Geld angelegt ist ([[d D-2.3]]). Das ist eher etwas zu günstig.
- **Mehrwertsteuer nach 2035.** Die Bundesverfassung befristet die Befugnis des Bundes, die Mehrwertsteuer zu erheben, bis Ende 2035. Das Modell nimmt an, dass sie verlängert wird, wie das BSV in seinen Tabellen. Fällt die Mehrwertsteuer für die AHV ab 2036 weg, liegt der Fonds 2040 bei [[q fund_ratio alternative_ohne_mwst_ab_2036 2040]] statt bei [[q fund_ratio base 2040]] der Ausgaben eines Jahres ([[d D-1.4]]).
- **Hinterlassene im Ausland.** Die Witwen- und Witwerrenten im Ausland folgen der Zahl der Altersrenten im Ausland. Im Basisfall wirkt das nicht; mit einem Regler, der das Referenzalter erhöht, sinken diese Renten, obwohl das Gesetz sie nicht an dieses Alter knüpft ([[d C-2.4]]).
- **Renten der Ausgewanderten.** Wer auswandert, bekommt später meist trotzdem eine AHV-Rente, aber nur für die Jahre mit Beiträgen. Ausnahme: Wer aus einem Staat ohne Abkommen mit der Schweiz stammt, bekommt im Ausland keine Rente und kann seine Beiträge zurückverlangen (Art. 18 Abs. 2 und 3 AHVG). Verstellt jemand die Wanderung, zählt das Modell die Beitragsjahre: Wer mit 35 geht, zahlt hier 30 Jahre nichts mehr ein, und genau diese Jahre fehlen später bei der Rente. Wer mit 35 kommt, bringt 30 Beitragsjahre und keine volle Rente ([[d C-6.5]], [[d C-6.6]]). Die Ausnahme rechnet es dabei nicht.
- **Neue Berechnung nach dem Referenzalter.** Wer nach dem Referenzalter weiterarbeitet, kann seine Rente seit 2024 einmal neu berechnen lassen (Art. 29bis Abs. 3 und 4 AHVG). Das Modell rechnet das nicht, weil die Statistik der Renten bisher keine Wirkung zeigt. Der Fonds liegt dadurch eher etwas zu hoch.
- **Reformen.** Ausgearbeitete Reformen mit Übergangsfristen sind noch nicht im Modell. Die Regler unter «Gesetz» im Rechner ändern einen Wert ab dem Startjahr, das Sie wählen (Vorschlag [[j reform_start]]), und zeigen die Grössenordnung, nicht eine Vorlage.

## Gesetze, die noch nicht in der Rechnung sind

Das Modell rechnet mit dem Recht, mit dem auch das BSV am 2.7.2026 gerechnet hat ([[d L-1.2]]). Nicht darin sind:

- **Individualbesteuerung.** Das Volk hat sie am 8. März 2026 angenommen. Sie gilt spätestens ab 2032. Die Steuerverwaltung erwartet dadurch 10’000 bis 44’000 Vollzeitstellen mehr (Eidgenössisches Finanzdepartement). Das brächte der AHV mehr Beiträge. Die Annahmen des BFS zum Erwerb sind von 2025 und kennen das Gesetz nicht.
- **Hinterlassenenrenten.** Das Parlament berät eine Reform (Geschäft 24.078). Je nach Fassung stünde der Fonds danach höher oder tiefer als ohne sie. Bis dahin gilt für Witwer eine Übergangsregel. Das Modell rechnet mit ihr bis [[j last_year]] ([[d C-2.3]]).
- **Mehrwertsteuer für Hotels.** Das Parlament hat den tieferen Satz für Übernachtungen bis Ende 2031 verlängert. Das Modell rechnet wie das BSV damit, dass er Ende 2027 ausläuft. Der AHV bringt die Verlängerung etwas weniger Geld ([[d L-1.3]]).
- **Ergänzungsleistungen.** Sie stehen nicht in der Rechnung der AHV. Das Modell braucht sie nur für den Solidaritätsfonds, und es rechnet sie 2030 tiefer als das BSV ([[d D-6.2]]). Ab 2028 sollen sie mehr Hilfe zu Hause bezahlen, auch das fehlt.

## Mehr dazu

- Kapitel <a href="[[u limits_url]]" rel="noopener">«Grenzen»</a> und <a href="[[u disputes_url]]" rel="noopener">«Unklarheiten und Streitpunkte»</a> des Methodenberichts im Repo: jede Annahme mit Wert, Alternative und Wirkung, jeder Streitpunkt mit seinem Entscheid ([[d L-3.4]]).
- Register [Geprüft und bewusst so belassen](entscheide/gepruefte-punkte.html): was Prüfungen gemeldet haben und warum es so geblieben ist.
- Der [Entscheidkatalog](entscheide/index.html) mit allen [[n decisions]] Entscheiden.
