---
title: Häufige Fragen
description: Kurze Antworten auf die Fragen, die Laien zu OpenAHV stellen: Wann ist der Fonds leer, wie wurde das Modell gebaut, wie wurde es geprüft, wo ist der Code.
script: seite
begriffe: ja
abschnitte: zu
---

@ohne # Häufige Fragen
@mit # Fragen

@ohne <p class="vorspann">Kurze Antworten auf die Fragen, die man zuerst stellt. Jede Antwort führt mit einem Klick zu den Einzelheiten. Weitere Fragen beantwortet die Suche. Nur eine beantwortet diese Seite nicht, nämlich wie hoch Ihre eigene Rente wird. Das sagt Ihnen Ihre Ausgleichskasse.</p>
@mit <p class="vorspann">Fragen Sie in eigenen Worten, gern auch nach einem bestimmten Jahr. Darunter stehen Antworten auf die Fragen, die man zuerst stellt. Wie hoch Ihre eigene Rente wird, sagt Ihnen Ihre Ausgleichskasse.</p>
@mit <div id="q-page"></div>

## Wann ist der Fonds der AHV leer?

Nach der Rechnung von OpenAHV sinkt der Fonds [[m fund_below_one_expenditure_first base]] unter die Ausgaben eines Jahres. [[m fund_used_up_first base]] ist sein Geld aufgebraucht (Bevölkerung nach dem Referenzszenario des BFS). Mit «BFS tief» ist es [[m fund_used_up_first low]] so weit, mit «BFS hoch» [[m fund_used_up_first high]].

**Die Renten verschwinden damit nicht.** Die laufenden Einnahmen decken auch in diesem Jahr [[a gedeckt base]] der Ausgaben. Es fehlt der Rest, und der Fonds kann ihn nicht mehr zahlen.

**Warum andere ein späteres Jahr nennen können:** Der Fonds hat der Invalidenversicherung (IV) [[a darlehen base 2040]] geliehen. Damit kann die AHV keine Renten zahlen. Die IV zahlt es erst zurück, wenn sie selbst genug Geld hat (Art. 22 Ausgleichsfondsgesetz), und das BSV rechnet bis 2040 in keinem Szenario damit. Zählt man das Darlehen trotzdem mit, wie die Spalte «Kapital» des BSV und die Linie in der Grafik, fällt der Fonds erst [[m fund_negative_first base]] unter null ([[d D-2.1]]).

**Schon vorher ist nichts mehr angelegt.** Ein Teil des Geldes steckt im laufenden Betrieb, vor allem in Beiträgen, die noch nicht eingegangen sind. Ende 2025 waren es 5,3 Milliarden Franken (compenswiss, Geschäftsbericht 2025, S. 32). Auch damit lassen sich keine Renten zahlen (Bundesrat, BBl 2024 2747, S. 9). Ohne dieses Geld müsste sich die AHV schon ab [[m fund_debt_interest_first base]] Geld leihen, um alle Renten zu zahlen, mit «BFS tief» ab [[m fund_debt_interest_first low]]. Von da an rechnet das Modell Schuldzins.

Das ist eine Rechnung, keine Vorhersage: Sie zeigt, wohin das heutige Gesetz ohne Reform führt. [Zur Grafik auf der Startseite](index.html)

## Wie wahrscheinlich ist es, dass der Fonds leer wird?

Niemand kennt die künftigen Geburten, Löhne oder Renditen. Darum rechnet das Modell jedes Szenario 1000-mal und lässt sie jedes Mal anders ausfallen, so stark schwankend wie in den gemessenen Jahren; dazu kommt, wie weit frühere Prognosen bei Ausgaben und Beiträgen daneben lagen (Monte-Carlo-Simulation). Bis 2050 ist das Geld im Fonds mit der Referenz in [[w zehntel bis 2050 base]] von 10 Läufen aufgebraucht, mit «BFS tief» in [[w zehntel bis 2050 low]] und mit «BFS hoch» in [[w zehntel bis 2050 high]] von 10. Mit der Referenz ist es in 1 von 10 Läufen schon [[w leer 10 base]] so weit. In [[w zehntel nie base]] von 10 Läufen reicht das Geld bis [[j last_year]]. Das Darlehen an die Invalidenversicherung zählt dabei nicht als Geld.

Die Läufe liegen nach Bauart um das gewählte Szenario. Dass es mit der Referenz in gut der Hälfte der Läufe bis 2050 so weit kommt, beweist darum nichts. Was der Zufall zusätzlich zeigt: wie weit es daneben liegen kann. Mit der Erfahrung verglichen ist das nur für die Referenz, denn alle früheren Prognosen nahmen ein mittleres Szenario. Darum stehen hier runde Zahlen.

Diese Zahlen gelten nur unter den Annahmen des Modells. Reformen, Gesetzesänderungen und Krisen, die grösser sind als alles Gemessene, sind nicht darin, und für Reformen gibt es keine Wahrscheinlichkeit. Die wahre Unsicherheit ist darum eher grösser. Den Fächer zeigt der [Rechner](rechner.html) unter «Mehr zu dieser Grafik» mit dem Kästchen «Unsicherheit (Monte-Carlo)». [[d L-4.1]]

## Wie gut waren frühere Prognosen?

Beim Fonds lagen sie meist zu tief. Der helle Schatten um die Linie zeigt die grösste frühere Abweichung von Modell und BSV, gleich weit nach oben und unten. In Wirklichkeit stand der Fonds ab dem vierten Jahr nach jeder Prognose besser da als vorausgesagt. Ein Teil davon kommt von neuen Gesetzen (zum Beispiel STAF, seit 2020), die eine Prognose nicht kennen kann. Zudem wuchsen die Renten nach den Prognosen ab 2015 und 2017 langsamer und die Einnahmen nach jenen ab 2019 und 2021 schneller als gedacht. Das heisst nicht, dass es wieder so kommt.

Für den Fächer sind zehn Prognosen seit 2005 geprüft. Auch mit den Löhnen und Preisen, die wirklich kamen, waren sie alle etwas zu düster. Einmal kamen mehr Erwerbstätige ins Land als gedacht, ein anderes Mal lebten weniger Menschen ab 65 hier. Das meiste davon rechnen die Ämter heute anders. Ob künftige Fehler nach oben oder nach unten gehen, weiss niemand. Der Fächer lässt darum beides gleich gross zu. [[d L-4.3]]

Schatten und Fächer sind zwei verschiedene Dinge: Der Schatten ist Erfahrung und reicht nur bis 2033. Der Fächer ist eine Rechnung mit Zufall und reicht bis [[j last_year]]. [[d V-5.1]]

## Nur Rentenalter 66, und die ganze Kurve steigt? Reicht das?

Die Kurve liegt höher, weil in jedem Jahr weniger Menschen eine Rente beziehen und viele länger Beiträge zahlen. Das bringt von [[b von]] bis [[b jahr]] jedes Jahr rund [[b gewinn_von]] bis [[b gewinn_bis]] Prozent der Ausgaben. Ohne Reform fehlen in diesen Jahren [[b luecke_von]] bis [[b luecke_bis]] Prozent. Am Anfang genügt der Gewinn darum nicht ganz: Der Fonds sinkt noch bis [[b tief_jahr]] auf [[b tief]] einer Jahresausgabe. Erst danach steigt er langsam. Ganz reicht es nicht: Der Fonds bleibt zwar über null, liegt aber bis [[b bis]] unter einer Jahresausgabe, dem Richtwert im Gesetz (Art. 107 Abs. 3 AHVG). Zudem zahlen andere Kassen mehr, vor allem die Invalidenversicherung: netto rund 350 Mio. Franken pro Jahr (BSV, Hintergrunddokument vom 20.5.2026, S. 11). Das rechnet dieses Modell nicht.

**Was unsicher ist:** Wie viele wirklich länger arbeiten, und wie stark die Rente gekürzt wird, wenn jemand früher geht. Mit dem Satz von heute ([[b satz]] pro Jahr, ein Leben lang) steht der Fonds [[b jahr]] bei [[b gesetz]]. Mit einem Satz, bei dem die AHV weder gewinnt noch verliert ([[b satz_neutral]]), sind es [[b neutral]], ohne Kürzung [[b ohne]]. Der Satz von heute rechnet auf lange Sicht eher zu günstig: Er stammt von 1997, und seither leben die Menschen länger.

Das Beispiel steht auf der [Startseite unter «Was wäre, wenn …?»](index.html#was-wäre-wenn-). Im [Rechner](rechner.html) stellen Sie das Alter, die «Weitergabe» beim Bezug und beim Erwerb und das Mindestalter für den Vorbezug selbst ein. [[d C-1.4]]

## Wer zahlt was: AHV, Ergänzungsleistungen und die zwei Töpfe?

- **AHV:** zahlt die Renten. Ihr Geld kommt aus Lohnbeiträgen, vom Bund und aus der Mehrwertsteuer. Was übrig bleibt oder fehlt, geht in den AHV-Fonds oder kommt aus ihm.
- **Erziehungs- und Betreuungsgutschriften:** sind kein eigener Topf. Sie erhöhen die Rente von Menschen, die Kinder erziehen oder Angehörige betreuen. Die AHV zahlt sie mit der Rente ([[d C-3.4]]).
- **Ergänzungsleistungen (EL):** bekommt, wem die Rente nicht zum Leben reicht. Bund und Kantone zahlen sie aus Steuern (Art. 13 ELG), nicht die AHV.
- **Kapital pro Geburt:** eine Idee zum Ausprobieren, heute kein Gesetz. Ein eigener Topf, getrennt vom AHV-Fonds. Er zahlt jedem Jahrgang ab dem Rentenalter eine Rente, die einen Teil der AHV-Rente ersetzt. Er entlastet darum später die AHV. Die Einlagen zahlt in der Vorgabe die AHV. Ihr Fonds steht darum jahrzehntelang tiefer als ohne den Topf.
- **Solidaritätsfonds:** auch eine Idee zum Ausprobieren. Ein eigener Topf, der allen gehört und später einen Teil der EL zahlt. Er entlastet Bund und Kantone. Die Einlagen zahlt in der Vorgabe die AHV, die selbst nichts spart.

Der <a href="rechner.html#birth_capital_amount=30000&amp;solidarity_fund_amount=5000">Rechner mit beiden Töpfen</a> zeigt unter der Grafik des AHV-Fonds, wie viel Geld in welchem Jahr in jedem Topf liegt ([[d D-5.2]], [[d D-6.4]]).

## Spart die AHV, wenn die Ergänzungsleistungen sinken?

Nein. Die EL stehen nicht in der Rechnung der AHV. Sinken sie, sparen Bund und Kantone. Die Verbindung läuft in die andere Richtung: Die AHV-Rente zählt bei den EL als Einkommen (Art. 9 und 11 ELG). Ist die Rente einer Person tiefer, sind darum ihre EL höher ([[d D-6.3]]). Diese Verbindung rechnet das Modell nicht: Senkt eine Einstellung die Renten, steigen die EL im Rechner nicht.

## Was steckt in den 100 % beim Fonds?

100 % sind alle Ausgaben des jeweiligen Jahres: die Zahl der Renten, die Anpassung der Renten an Preise und Löhne (der Mischindex), die 13. Altersrente und alles Übrige. Wächst die Rente mit den Löhnen, wächst darum auch das, was 100 % bedeutet. Im [Rechner](rechner.html) zeigt «Woher?» bei jedem Wert des Fonds in Prozent, woraus das Wachstum der Ausgaben besteht ([[d C-4.6]]).

## Was bringt ein Mehrwertsteuer-Punkt oder ein Lohnprozent?

Im Jahr 2031 bringt ein Mehrwertsteuer-Punkt der AHV [[g mehrwertsteuer 2031]] und ein Lohnprozent [[g lohnprozent 2031]] (in Preisen von [[j base_year]]). Bis 2040 wachsen die Beträge auf [[g mehrwertsteuer 2040]] und [[g lohnprozent 2040]] pro Jahr.

Der [Rechner](rechner.html) sagt unter «Wie viel fehlt?», wie viele Prozentpunkte es zusätzlich braucht, damit der Fonds ein Ziel erreicht. Ein Mehrwertsteuer-Punkt heisst dabei: Der Normalsatz steigt um 1 Punkt, die tieferen Sätze steigen im gleichen Verhältnis. Ein Lohnprozent ist 1 Prozentpunkt des Beitragssatzes, je zur Hälfte bei Arbeitnehmenden und Arbeitgebenden. Beide Erträge sind mit den Zahlen des Bundesrates zu AHV 2030 verglichen und stimmen auf rund 1 Prozent ([[d D-3.2]]).

## Warum fällt die Linie des Fonds in Stufen?

Die Renten werden in der Regel alle zwei Jahre angepasst, zum Beispiel 2027 und 2029. In diesen Jahren steigen die Ausgaben deutlich stärker als in den Jahren dazwischen. 2026 kommt die 13. Altersrente dazu. Darum fällt der Fonds 2027 und 2029 stärker und 2028 schwächer. Die Finanzperspektiven des BSV zeigen dieselben Stufen. Unter jeder Grafik legt «Mehr zu dieser Grafik» mit dem Kästchen «Finanzperspektiven des BSV zeigen» die Linie des BSV daneben.

## Was heisst es, wenn der Fonds unter null liegt?

Das Geld ist dann schon einige Zeit aufgebraucht, denn die Linie zählt das Darlehen an die Invalidenversicherung mit, wie das BSV. Unter null zeigt sie die Lücke, die seither aufgelaufen ist, samt Zins. Was die AHV sich leihen müsste, ist noch grösser: um dieses Darlehen und um das Geld, das im laufenden Betrieb steckt. Das Gesetz sieht eine solche Lücke nicht vor: Der Fonds soll in der Regel nicht unter die Ausgaben eines Jahres sinken (Art. 107 Abs. 3 AHVG). Die Politik müsste vorher handeln. Der Zins auf der Lücke ist eine eigene Annahme. Wer im [Rechner](rechner.html) die Rendite des Fonds erhöht, ändert nur, was sein Vermögen einbringt; den Schuldzins stellt eine eigene Karte ein ([[d D-2.5]]).

## Wie viel bringt ein anderes Gewicht der Löhne im Mischindex?

Das hängt vom Jahr ab: Die Renten wachsen jedes Jahr etwas langsamer, und der Unterschied summiert sich. Zählen die Löhne ab [[j reform_start]] nur noch 25 statt 50 Prozent, spart die AHV im Mittel der Jahre 2030 bis 2040 [[e mischindex_viertel 2030 2040]] pro Jahr. Im Jahr 2050 sind es [[e mischindex_viertel 2050 2050]] (laufende Preise). Für einen Beginn 2029 kommt eine zweite Rechnung nur mit den veröffentlichten Zahlen des BSV bis 2040 auf dieselbe Grösse wie das Modell. Im [Rechner](rechner.html) zeigt die Karte des Mischindexes ihre Wirkung allein in Milliarden Franken pro Jahr, und unter «Wirkung Ihrer Einstellungen» steht bei mehreren Einstellungen, was jede allein bewirkt und was das Zusammenwirken ausmacht ([[d L-3.5]]). Die Rechnung und der Vergleich mit Zahlen des Bundesrates und einer Expertise für das BSV stehen in [[d C-4.6]].

## Kann ich dem Modell trauen?

Zum Teil, und das Modell sagt offen, wo nicht. **Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus.** Geprüft ist es mit Tests, mit dem Abgleich zu BFS und BSV und mit einem Test an der Vergangenheit. Jede Zahl zeigt auf Klick ihre Quelle. [Was geprüft ist und was nicht](grenzen.html#pruefung)

## Wie wurde das Modell gebaut?

Das Modell rechnet Jahr für Jahr: Bevölkerung, Erwerb und Beiträge, Renten, Fonds. Es folgt dem Recht der Finanzperspektiven des BSV vom 2.7.2026 ([[d L-1.2]]). Gebaut hat es die KI Claude. Jede Änderung braucht bestandene Tests und die Freigabe durch einen Menschen ([[d G-4.1]]). Die wichtigsten Änderungen prüft zudem ein anderes KI-Modell, nicht jede ([[d G-4.2]]). Wo es keine amtliche Zahl gibt, hat die KI eine Annahme festgelegt und im Entscheidkatalog begründet. [Der Methodenbericht](methode/index.html) beschreibt alles Kapitel für Kapitel. [Die Entscheide](entscheide/index.html) begründen jede Wahl.

## Wie rechnet das Modell, Schritt für Schritt?

Jedes Jahr läuft dieselbe Kette: erst die Bevölkerung, dann Erwerb und Löhne, dann die Renten, am Ende Einnahmen, Ausgaben und Fonds. Dann folgt das nächste Jahr. Die Regler im Rechner ändern einzelne Werte in dieser Kette. Das Gesetz bleibt, wie es heute gilt, ausser Sie ändern es im Rechner.

<figure class="fluss-bild">
<svg class="fluss" viewBox="0 0 360 560" role="img" aria-labelledby="fluss-titel fluss-desc">
<title id="fluss-titel">So rechnet das Modell, Schritt für Schritt</title>
<desc id="fluss-desc">Von den Daten über Bevölkerung, Erwerb und Löhne und Renten zu Einnahmen, Ausgaben und Fonds. Grafik von der KI Claude erstellt.</desc>
<a href="annahmen.html#quellen"><g class="quelle"><rect x="20" y="10" width="320" height="84" rx="6"/><text class="t" x="32" y="30">Daten aus öffentlichen Quellen</text><text x="32" y="48">BFS: Bevölkerung, Geburten, Todesfälle</text><text x="32" y="64">BSV: Löhne, Preise, Rendite, Recht</text><text x="32" y="80">AHV-Rechnung, Fonds, Gesetz (Fedlex)</text></g></a>
<path d="M180 94 V110 M174 103 L180 111 L186 103"/>
<a href="methode/a-demografie.html"><g class=""><rect x="20" y="116" width="320" height="68" rx="6"/><text class="t" x="32" y="136">A Bevölkerung</text><text x="32" y="154">Jahr für Jahr nach Alter und Geschlecht:</text><text x="32" y="170">Geburten, Todesfälle, Zu- und Abwanderung.</text></g></a>
<path d="M180 184 V200 M174 193 L180 201 L186 193"/>
<a href="methode/b-erwerb.html"><g class=""><rect x="20" y="204" width="320" height="68" rx="6"/><text class="t" x="32" y="224">B Erwerb und Löhne</text><text x="32" y="242">Wer arbeitet und was er verdient. Daraus die</text><text x="32" y="258">AHV-pflichtigen Löhne und die Beiträge.</text></g></a>
<path d="M180 272 V288 M174 281 L180 289 L186 281"/>
<a href="methode/c-leistungen.html"><g class=""><rect x="20" y="292" width="320" height="68" rx="6"/><text class="t" x="32" y="312">C Renten und Leistungen</text><text x="32" y="330">Wer eine Rente bezieht, wie hoch sie ist und</text><text x="32" y="346">wie sie mit Löhnen und Preisen steigt.</text></g></a>
<path d="M180 360 V376 M174 369 L180 377 L186 369"/>
<a href="methode/d-finanzen.html"><g class=""><rect x="20" y="380" width="320" height="84" rx="6"/><text class="t" x="32" y="400">D Einnahmen, Ausgaben, Fonds</text><text x="32" y="418">Einnahmen (Beiträge, Bund, Mehrwertsteuer)</text><text x="32" y="434">minus Ausgaben = Umlageergebnis.</text><text x="32" y="450">Fonds = Vorjahr + Umlageergebnis + Kapitalertrag</text></g></a>
<path d="M180 464 V480 M174 473 L180 481 L186 473"/>
<a href="index.html#die-wichtigsten-zahlen"><g class="ergebnis"><rect x="20" y="484" width="320" height="52" rx="6"/><text class="t" x="32" y="504">Ergebnis</text><text x="32" y="522">Fonds, Umlageergebnis, nötige Beiträge.</text><text x="32" y="538">Jedes Jahr, jede Zahl mit «Woher?».</text></g></a>
<text class="ki" x="352" y="556" text-anchor="end">KI-generiert von Claude</text>
</svg>
<figcaption>So rechnet das Modell, Schritt für Schritt. Jeder Kasten führt zum Kapitel im Methodenbericht.</figcaption>
</figure>

## Warum nutzt das Modell nicht einfach den Code des BSV?

Das BSV hat Methodenbeschrieb und Code seines Basismodells veröffentlicht. OpenAHV übernimmt daraus begründete Rechenregeln, rechnet aber auf eigenem Weg. Drei Gründe: Der Code des BSV rechnet nur die Ausgaben bis 2040. Einige Teile kommen darin als fertige Zahlenreihen. Das Paket nennt keine Erlaubnis zur Weitergabe. Vor allem prüft ein eigener Rechenweg die amtliche Projektion unabhängig, statt ihre möglichen Fehler zu übernehmen ([[d G-3.7]]).

## Wie wurde das Modell an der Vergangenheit geprüft?

Es gibt zwei Tests.

- **Rückrechnung.** Das Modell rechnet die Jahre 2016 bis [[j base_year]] nach und vergleicht mit den Betriebsrechnungen der AHV ([[d V-2.1]]). <a href="index.html#von=[[j first_observed_year]]&amp;bis=[[j base_year]]&amp;rueck=1&amp;bild=umlage">Rückrechnung und beobachtete Werte als Grafik</a>
- **Prognose mit dem Wissen von damals.** Das Modell rechnet ab 2015, 2017, 2019, 2021 und 2023 so, als wäre es damals gebaut worden. Dann vergleicht es mit dem, was eingetreten ist, und mit dem Fehler des BSV ([[d V-3.1]]). Die Schwellen standen vor dem ersten Lauf fest.

Das Ergebnis, ohne Beschönigung und für jeden Test einzeln:

- **Rückrechnung.** Die Ausgaben halten ihre Schwelle in allen zehn Jahren, die Einnahmen ohne Kapitalertrag in sieben. Für 2022 bis 2024 rechnet das Modell die Einnahmen zu tief: Die Einkommen, auf denen AHV-Beiträge liegen, wuchsen 2021 und 2022 deutlich stärker, als das Modell es rechnet ([[d V-2.3]]).
- **Prognose mit dem Wissen von damals.** Von drei Schwellen hält das Modell zwei. Die Einnahmen ohne Kapitalertrag trifft es innerhalb der Schwelle. Auch die Schwelle für den Vergleich mit dem BSV hält es, bei Prognosen über fünf Jahre aber nur knapp. Bei den Ausgaben hält es die Schwelle nicht ein. Es überschätzt sie mehrheitlich; das BSV tut es mit denselben Annahmen auch.

Kein Test hat die Formeln oder Werte des Basisfalls verändert. [Der ganze Test im Methodenbericht](methode/validierung.html#sec-vergangenheit) · [Wo das Modell Ziele verfehlt](grenzen.html#bsv)

## Woher stammen die Zahlen?

Alle Daten stammen aus öffentlichen Quellen offizieller Herausgeber, vor allem von BFS, BSV und EFV. Jede Zahl auf der Seite ist unterstrichen: Ein Klick zeigt Quelle, Entscheid und Rechenweg. Die Liste aller Quellen steht im [Quellenverzeichnis](annahmen.html#quellen). Welche Daten es seit wann gibt, zeigt die Seite [Daten](daten.html).

## Wo sehe ich den Code?

@offen Der ganze Code, die Parameter, die Daten und alle Entscheide sind öffentlich im Repo <a href="[[u repo_url]]" rel="noopener">[[u repo_url]]</a>. Wer das Repo lädt, rechnet mit `uv run ahv run` dieselben Zahlen nach. Fragen und Einwände nimmt das Projekt über <a href="[[u contact_url]]" rel="noopener">GitHub</a> entgegen.
@zu Der Quellcode wird mit der Veröffentlichung des Repos offengelegt, ebenso die Parameter, die Daten und alle Entscheide. Bis dahin steht alles Wichtige im [Methodenbericht](methode/index.html).

## Ist das eine amtliche Rechnung oder eine Empfehlung?

Nein. OpenAHV ist ein unabhängiges Projekt und keine Stelle der Bundesverwaltung. Die amtlichen Zahlen veröffentlichen BSV und BFS. OpenAHV zeigt, wo es davon abweicht. Es empfiehlt keine Reform und rechnet nicht Ihre eigene Rente. [Mehr über das Projekt](ueber.html)

## Wie rechnet die Seite, ohne Server?

@ohne Der Rechner läuft in Ihrem Browser. Er lädt den unveränderten Python-Code des Modells und rechnet damit selbst. Ihre Eingaben werden nicht gesendet. Gespeicherte Varianten bleiben nur in Ihrem Browser. Die Seite setzt keine Cookies und lädt nichts von fremden Servern. [Technik und Datenschutz](ueber.html#technik)
@mit Der Rechner läuft in Ihrem Browser. Er lädt den unveränderten Python-Code des Modells und rechnet damit selbst. Beim Rechnen wird nichts gesendet. Ohne Konto bleiben gespeicherte Varianten nur in Ihrem Browser, und die Seite setzt keine Cookies. Von fremden Servern lädt sie nie etwas. [Technik und Datenschutz](ueber.html#technik)
