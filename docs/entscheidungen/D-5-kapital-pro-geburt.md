# D-5 Kapital pro Geburt

Teil von [D Finanzen](README.md#d-finanzen). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Der Reformhebel «Kapital pro Geburt» legt für jedes Kind einen Betrag in einen eigenen, angelegten Topf, der später eine lebenslange Rente zahlt und AHV-Rente ersetzt. Der Topf ist vom AHV-Fonds getrennt. Diese Seite regelt, was der Hebel bedeutet, wer ihn bezahlt, wie das Kapital zur Rente wird und wie er auf die Rechnung der AHV wirkt. Im Basisfall ist er aus; die Formeln stehen im Kapitel «Reformmodule» des Methodenberichts.

<a id="d-5-1"></a>

## D-5.1 Hebel und Auslegung

**Frage:** Was heisst «Kapital pro Geburt», und mit welchen Vorgaben rechnet das Modell, wenn jemand den Hebel einschaltet?

**Entscheid:** Für jedes Kind, das ab dem Startjahr in der Schweiz geboren wird, fliesst einmal bei der Geburt ein Betrag in einen eigenen Fonds. Der Hebel ist im Basisfall aus (Betrag 0); beim Einschalten schlägt die Webseite 30’000 Franken ab 2030 vor.

1. Betrag: Franken pro Geburt zu Preisen des Startjahres (Vorgabe beim Einschalten 30’000). Einstellung: mit den Preisen fortgeschrieben (Vorgabe) oder nominal fest.
2. Startjahr: erstes Geburtsjahr mit Einlage, Vorgabe 2030; die Auszahlung beginnt in der Vorgabe für jeden Jahrgang mit seinem Referenzalter, für den Jahrgang 2030 also 2095 (früher oder später: Entscheid D-5.3).
3. Gezählt werden die Lebendgeburten, die Modul A für die Schweiz rechnet (Wohnbevölkerung); Kinder, die später zuwandern, bekommen kein Kapital.
4. Der Hebel ist ein eigener Topf ausserhalb des AHV-Fonds. Er wirkt auf die AHV nur über die ersetzte Rente (Entscheid D-5.4) und, wenn die AHV die Einlagen zahlt (Vorgabe), über die Ausgaben (Entscheid D-5.2). Die Webseite zeigt ihn in einer eigenen Grafik unter dem AHV-Fonds: das Vermögen, geschichtet nach je zehn Geburtsjahren, mit dem Stand im ersten Jahr der Auszahlung.

**Begründung:** Die Idee eines Kapitals für jedes Neugeborene, das bis zum Rentenalter wächst, ist ein Vorschlag aus der Fachdiskussion; das Modell soll zeigen, wie viel er langfristig bewirkt, ohne ihn zu bewerten. Aus «30’000 Franken ab 2030 mit Auszahlung 2095» folgt die Auslegung: einmalige Einlage bei der Geburt, Auszahlung ab dem Referenzalter. Ein Betrag «im Wert von 2030» behält nur mit den Preisen seinen Wert; darum ist die Preisanpassung die Vorgabe, «nominal fest» der Gegenfall. Dass der Hebel im Basisfall aus ist, hält die geltende Ordnung unverändert ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)); ein Test prüft, dass der Basisfall dabei bitgleich bleibt.

**Quellen:**

- `entscheid_l_1_4`: Entscheid L-1.4, die Ergebnisse zeigen die geltende Ordnung.
- `ahvg_2026`: AHVG, Art. 21 Abs. 1 (Referenzalter), Art. 107 Abs. 1 (der AHV-Ausgleichsfonds nimmt die Einnahmen nach Art. 102 auf und trägt die Leistungen; ein Kapital für Neugeborene ist darin nicht vorgesehen, der Hebel braucht also eine Gesetzesänderung).

**Verworfene Alternativen:**

- Einlage jedes Jahr bis zum Rentenalter: verlangt eine zweite Annahme (Höhe je Jahr), die der Hebel nicht hat.
- Einlage auch für zugewanderte Kinder: Das Modell kennt die Kinder, die später kommen, nur als Bestand; die Gesetzesidee knüpft an die Geburt an.
- Betrag als Anteil am Lohn: eine andere Reform.

**Wirkung:** Im Basisfall keine (Hebel aus, Läufe bitgleich zum Stand vor dem Hebel). Mit 30’000 Franken ab 2030 beträgt die Einlage 2030 rund 2,6 Mrd. Franken (85’300 Geburten; zu Preisen von 2025 2,5 Mrd.) (Tabelle in [Empfindlichkeit der Reformhebel](../hebel-empfindlichkeit.md), erzeugt von `scripts/hebel_empfindlichkeit.py`).

**Im Modell:** Parameter `birth_capital_amount`, `birth_capital_start_year`, `birth_capital_price_indexed`; Gleichung `@eq-kap-einzahlung` im Kapitel «Reformmodule»; Funktion `payments_per_birth` in `src/ahv_model/reforms/capital.py`; Zahlen der Grafik in `src/ahv_model/web_pots.py`.

**Regler:** ja: Betrag 0 bis 100’000 Franken in Stufen von 1’000, Startjahr 2026 bis 2060, Preisanpassung 0 oder 1.

**Geprüft:** `tests/test_birth_capital.py` (`test_lever_is_off_in_the_base_case`, `test_payments_per_birth_follow_prices_or_stay_fixed`, `test_the_years_of_birth_add_up_to_the_pot`), `tests/test_web_pots.py`; `ahv check` und Vergleich der Läufe Basis, Tief und Hoch mit dem Stand vor dem Hebel (bitgleich).

**Festgelegt von:** der KI (Claude).

<a id="d-5-2"></a>

## D-5.2 Finanzierung und Anlage

**Frage:** Wer zahlt das Kapital, und welche Rendite erzielt es?

**Entscheid:** Die AHV zahlt die Einlagen, umschaltbar auf Bund oder Bund und Kantone. Der Topf hat eine eigene Rendite ohne Bezug zum AHV-Fonds: 5 Prozent nominal, 1 Prozent Teuerung und 0,3 Prozent Kosten ergeben 3,66 Prozent real, alle drei einstellbar.

1. Rendite: $r = \frac{1 + n}{1 + i} - 1 - k$ mit der nominalen Rendite $n$, der Teuerung $i$ und den Kosten für Verwaltung und Anlage $k$ (Gleichung `@eq-kap-rendite`). Mit den Vorgaben: $1{,}05 / 1{,}01 - 1 - 0{,}003 = 0{,}0366$.
2. Massgebend ist die reale Rendite $r$. Das Modell schreibt sie mit seiner eigenen Teuerung $\pi_t$ fort: nominal $(1 + r)(1 + \pi_t) - 1$. Die Teuerung $i$ dient nur der Umrechnung; sie ändert keinen Preis im Modell.
3. AHV zahlt (Vorgabe): Die Einlagen sind eine Ausgabe der AHV und belasten ihren Fonds. Die Webseite nennt sie als Teil der Ausgaben.
4. Bund zahlt: Die Einlagen stehen ausserhalb der Rechnung der AHV, als eigene Linie.
5. Bund und Kantone zahlen wie bei den Ergänzungsleistungen (EL): Die Einlagen stehen ebenfalls ausserhalb der AHV. Der Bund trägt fünf Achtel des Teils der Existenzsicherung, also 30,5 Prozent, die Kantone 69,5 Prozent ([Entscheid D-6.3](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-3)). Für den AHV-Fonds ist das gleich wie «Bund zahlt».
6. Die Webseite nennt bei jeder Wahl, wer wie viel trägt. Zahlt die AHV, trägt der Bund 20,2 Prozent über den Bundesbeitrag mit (Entscheid D-5.4).
7. Für den Solidaritätsfonds gelten dieselben Vorgaben mit eigenen Reglern ([Entscheid D-6.4](D-6-ergaenzungsleistungen-und-solidaritaetsfonds.md#d-6-4)). Ströme zählen für das halbe Jahr, wie im AHV-Fonds ([Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)).

Gilt ab Version 2.0. Vorher (unveröffentlicht) war die Rendite die des AHV-Fonds (2 Prozent real) plus ein Unterschied, und die Vorgabe war «Bund zahlt».

**Begründung:** Der AHV-Fonds und dieser Topf haben verschiedene Aufgaben. Der AHV-Fonds muss jederzeit genügend Liquidität halten, um Renten zu zahlen (Art. 3 Abs. 5 Ausgleichsfondsgesetz), und das BSV erwartet für ihn 2 Prozent real. Der Topf zahlt in der Vorgabe 65 Jahre lang nichts aus; er kann zu 80 bis 90 Prozent in Aktien angelegt sein und Schwankungen aussitzen. Darum ist die Rendite des AHV-Fonds kein Massstab für ihn.

Die 5 Prozent sind die Annahme einer Rückmeldung aus der Fachdiskussion, kein amtlicher Wert. Zum Vergleich: Schweizer Aktien brachten von 1900 bis 2025 nominal 6,8 und real 4,6 Prozent pro Jahr, Obligationen 3,9 und 1,8 Prozent, bei einer Teuerung von 2,1 Prozent. Eine Mischung aus 85 Prozent Aktien und 15 Prozent Obligationen käme damit auf gut 4 Prozent real vor Kosten. Die 3,96 Prozent real vor Kosten der Vorgabe liegen leicht darunter. Zwei Vorbehalte: Die Vergangenheit eines einzelnen, erfolgreichen Landes ist keine Prognose, und tiefe Zinsen sprechen für tiefere künftige Renditen. Die Kosten von 0,3 Prozent liegen unter dem Mittel der Pensionskassen (rund 0,5 Prozent, 2014 bis 2017); ein Viertel der Kassen lag unter 0,33 bis 0,34 Prozent.

Die reale Rendite ist die massgebende Grösse, weil die Teuerung sonst zweimal vorkäme: im Topf und im Preisindex des Modells. Mit den Vorgaben gibt es keinen Widerspruch, denn das BSV rechnet ab 2030 ebenfalls mit 1 Prozent. Stellt jemand die Teuerung des Modells auf 2 Prozent, steigen Löhne, Renten und Einlagen mit, und die nominale Rendite des Topfs steigt auf 5,7 Prozent; real bleibt sie gleich. Aktien und Immobilien sind Sachwerte, deren Erträge auf lange Sicht mit den Preisen steigen; eine feste nominale Rendite bei höherer Teuerung wäre die schlechtere Annahme.

Die AHV zahlt in der Vorgabe, weil die Einlagen Ausgaben sind und dort sichtbar sein sollen, wo man die Kosten der Reform sucht: in den Ausgaben und im Fonds der AHV. Wer wirklich zahlt, müsste ein Gesetz festlegen; heute lässt Art. 107 Abs. 1 AHVG solche Einlagen aus dem Ausgleichsfonds nicht zu. Jeder Weg beantwortet eine andere Frage: was die Reform die AHV kostet, wenn sie sie selbst trägt, was sie ihr bringt, wenn der Bund zahlt, und wie sich die Last auf Bund und Kantone verteilt, wenn die Einlagen über die EL laufen. Für den dritten Weg gibt es heute keine Rechtsgrundlage: Art. 13 ELG teilt nur die EL selbst auf. Das Modell überträgt dieses Verhältnis auf die Einlagen, weil «über die EL» sonst eine eigene, unbelegte Aufteilung bräuchte.

**Grenzen:** Das Modell rechnet jedes Jahr mit derselben Rendite. In Wirklichkeit schwanken die Kurse stark (schlechtestes Jahr der Schweizer Aktien: −34 Prozent, 2008). Sobald der Topf auszahlt, braucht er jedes Jahr flüssige Mittel. Eine Reserve dafür rentiert weniger, und in einem schlechten Jahr müsste er mit Verlust verkaufen. Beides senkt die Rendite nahe der Auszahlung; wie viel das ausmacht, zeigen die Zeilen mit tieferer Rendite in der Tabelle.

Ob sich die Töpfe für die AHV lohnen, hängt an zwei Annahmen. Erstens an der Rendite: Bis 2130 bringen beide Töpfe der AHV nur dann etwas, wenn sie real mehr als rund 3,5 Prozent erzielen (das Kapital pro Geburt allein mehr als 3,3 Prozent). Je weiter man blickt, desto weniger genügt. Auf sehr lange Sicht ist es etwas mehr als der Zins, den die AHV auf ihre Schuld zahlt. Zweitens an diesem Schuldzins: Zahlt die AHV die Einlagen, macht ihr Fonds dafür Schulden, 2103 rund 655 Mrd. Franken zu Preisen von 2025 (ohne Töpfe höchstens 309 Mrd.). Das Modell nimmt an, dass sie das darf und real 2 Prozent Zins zahlt. Ab rund 2,3 Prozent bringen die Töpfe ihr bis 2130 nichts.

**Quellen:**

- `pictet_2026_langfristige_performance`: Pictet, S. 3, Tabelle 1 (Renditen 1900 bis 2025, geometrisches Mittel; schlechtestes Jahr) und Tabelle 2 (Teuerung).
- `oak_bv_2019_vermoegensverwaltungskosten`: Studie im Auftrag der OAK BV, S. 26, Darstellung 12 (Kosten der Pensionskassen).
- `bsv_fp_2026_exogene_annahmen`: BSV, S. 1, Jahresteuerung (1,0 Prozent ab 2030).
- `bsv_fp_2026_lesehilfe`: BSV, S. 4, Kommentar 11 (2 Prozent real für den AHV-Fonds).
- `ausgleichsfondsgesetz_2019`: Art. 3 Abs. 5 (jederzeit genügend Liquidität).
- `elg_2026`: ELG, Art. 13 Abs. 1 und 2, S. 13 (wie Bund und Kantone die EL tragen).
- `ahvg_2026`: AHVG, Art. 107 Abs. 1 (womit der Ausgleichsfonds belastet wird).

**Verworfene Alternativen:**

- Rendite des AHV-Fonds plus Unterschied (bisher): koppelt zwei Töpfe, die nichts miteinander zu tun haben; wer den AHV-Fonds verstellt, änderte ungewollt den Topf.
- Feste nominale Rendite von 5 Prozent mit der Teuerung des Modells: Die reale Rendite fiele, sobald jemand die Teuerung erhöht, ohne dass sich an der Anlage etwas ändert.
- Nur die Finanzierung durch den Bund: verdeckt, was die Reform kostet.
- Anlage mit schwankender Rendite: Die Unsicherheit zeigt die Empfindlichkeit; ein Zufallsmodell für Aktien ist nicht Teil des Modells.

**Wirkung:** Mit 30’000 Franken ab 2030 liegen Ende 2095 688 Mrd. Franken im Topf (Preise von 2025), davon 170 Mrd. einbezahlt. Bei 4 Prozent nominal (2,67 Prozent real) sind es 455, bei 3 Prozent 309 und bei 6 Prozent 1’064 Mrd. Franken. Zahlt die AHV die Einlagen in beide Töpfe, sinkt ihr Fonds 2070 auf −245,4 statt −111,8 Prozent einer Jahresausgabe und liegt 2130 bei −32,6 statt −98,7 Prozent. Bis 2127 steht er tiefer als ohne Töpfe, erst danach höher. Zahlt der Bund, allein oder mit den Kantonen, bleibt der AHV-Fonds bis 2094 unverändert und erreicht 2130 545,5 Prozent. Von den Einlagen in beide Töpfe im Jahr 2030 (2,88 Mrd. Franken zu Preisen von 2025) tragen im dritten Weg der Bund 0,88 und die Kantone 2,00 Mrd. (Tabelle in [Empfindlichkeit der zwei Töpfe](../hebel-empfindlichkeit.md), erzeugt von `scripts/hebel_empfindlichkeit.py`).

**Im Modell:** Parameter `birth_capital_nominal_return`, `birth_capital_inflation`, `birth_capital_cost_rate`, `birth_capital_financed_by_ahv` und dieselben mit `solidarity_fund_`; Gleichungen `@eq-kap-rendite` und `@eq-kap-kapital`; Funktionen `own_real_return` in `src/ahv_model/reforms/capital.py`, `pot_real_return` in `src/ahv_model/reforms/__init__.py` und `federal_share_of_el` in `src/ahv_model/benefits/supplementary.py`; Spalten `birth_capital_payments_ahv`, `birth_capital_payments_federal` und `birth_capital_payments_cantons` der Jahrestabelle; wer wie viel trägt in `src/ahv_model/web_pots.py`.

**Regler:** ja: Rendite 0 bis 8 Prozent, Teuerung 0 bis 4 Prozent, Kosten 0 bis 2 Prozent, je in Stufen von 0,1; Zahler AHV, Bund oder Bund und Kantone.

**Geprüft:** `tests/test_birth_capital.py` (`test_real_return_comes_from_nominal_return_inflation_and_cost`, `test_the_pots_do_not_depend_on_the_return_of_the_ahv_fund`, `test_the_real_return_holds_with_another_inflation_of_the_model`, `test_capital_balance_closes_every_year`, `test_ahv_financing_is_an_expenditure_the_federal_way_is_not`, `test_confederation_and_cantons_pay_like_the_el`, `test_higher_return_gives_more_relief`), `tests/test_web_pots.py` (`test_who_bears_the_payments_of_the_first_year`, `test_what_the_page_shows_as_borne_by_the_fund_is_what_the_fund_loses`).

**Festgelegt von:** der KI (Claude).

<a id="d-5-3"></a>

## D-5.3 Rentenumwandlung und Kollektiv

**Frage:** Wie und ab wann wird aus dem Kapital eine lebenslange Rente, und was geschieht mit dem Kapital von Verstorbenen und Ausgewanderten?

**Entscheid:** Jeder Jahrgang und jedes Geschlecht ist ein Topf. Ab dem Referenzalter (einstellbar) erhält jede überlebende Person dieselbe Rente, die mit den Preisen steigt und das Kapital des Topfes gerade aufbraucht; das Kapital der Verstorbenen bleibt im Topf.

1. Rente: $R = K_{T-1} / \sum_{t \ge T} N_t P_t w_t$ mit Überlebenden $N_t$ aus den Geburten und den Sterbewahrscheinlichkeiten von Modul A, Preisindex $P_t$ und Gewichten $w_t$ der Rendite (Gleichungen `@eq-kap-rente` und `@eq-kap-barwert`).
2. Rentenbarwert $a_T$: die erste Jahresrente ist das Kapital je überlebende Person bei Rentenbeginn geteilt durch $a_T$; der Barwert nutzt Überleben und Rendite des Modells, nach 2130 die Werte von 2130.
3. Rentenbeginn: das erste Jahr, in dem der Jahrgang das Referenzalter des Jahrgangs und Geschlechts plus $d$ Jahre erreicht hat. Bruchteile zählen erst ab dem nächsten ganzen Alter (Gleichung `@eq-kap-beginn`; [Entscheid C-1.1 (Referenzalter je Jahrgang, einmal für alle Module)](C-1-rentenalter-und-rentenbezug.md#c-1-1)). Vorgabe $d = 0$: Die Rente beginnt mit dem Referenzalter und geht mit, wenn jemand es ändert (Referenzalter 66: ab 66, Jahrgang 2030 ab 2096).
4. Dauer der Anlage: $d$ ist einstellbar, von 10 Jahren vor bis 10 Jahre nach dem Referenzalter. Beim Referenzalter 65 ist das Geld damit 55 bis 75 Jahre angelegt.
5. Auszahlung vor dem Referenzalter: Die AHV zahlt dem Jahrgang noch keine Rente, es gibt also nichts zu ersetzen. Die Rente des Topfs kommt zusätzlich, lebenslang. Die AHV entlastet sie erst ab dem Referenzalter.
6. Auszahlung nach dem Referenzalter: Bis dahin zahlt die AHV die ganze Rente. Danach ersetzt die höhere Rente des Topfs mehr davon, höchstens bis zum Deckel (Entscheid D-5.4).
7. Vereinfachung: Überlebende zählen nur aus den Geburten des Jahrgangs, ohne Zu- und Auswanderung. Wer auswandert, behält den Anspruch, wie wenn er bliebe; die Rente fliesst auch ins Ausland. Wer zuwandert, hat keinen Anspruch und bezieht die ganze AHV-Rente.

**Begründung:** Eine Rente, die das Kapital gerade aufbraucht, ist die einfachste Art, es lebenslang auszuzahlen; ein Topf je Jahrgang und Geschlecht braucht keine Annahme über Verteilung zwischen Männern und Frauen und folgt den Referenzaltern beider. Dass die Verstorbenen im Topf bleiben (Tontine), ist die Voraussetzung dafür, dass die Rente höher ist als eine Rückzahlung des Kapitals; so arbeitet jede Rentenversicherung im Kollektiv. Dass das Kapital für alle Überlebenden gleich hoch ist, vermeidet jede Annahme über die Streuung der Lebensdauer innerhalb des Jahrgangs. Eine Rente mit den Preisen erhält den Wert über Jahrzehnte; eine feste nominale Rente verlöre bei 2 Prozent Teuerung in 35 Jahren die Hälfte.

Zur Dauer: Der Zinseszins wirkt über Jahrzehnte, darum hängt das Ergebnis stark daran, wie lange das Geld liegt. Von Hand werden aus 30’000 Franken zu 3,66 Prozent real nach 60 Jahren 259’295, nach 65 Jahren 310’348 und nach 70 Jahren 371’454 Franken (Preise des Einzahlungsjahrs). Fünf Jahre mehr sind also ein Fünftel mehr Kapital. Die Rente steigt stärker, um gut ein Drittel, weil weniger Menschen sie erhalten und sie kürzer läuft. Die Vorgabe bleibt das Referenzalter, weil die Rente AHV-Rente ersetzen soll. Eingestellt wird der Abstand zum Referenzalter und kein festes Alter, damit der Beginn bei einem anderen Referenzalter von selbst mitgeht. Wer früher auszahlt, bekommt eine tiefere Rente und eine kleinere Entlastung: Die Zeit vor dem Referenzalter kostet Kapital und spart der AHV nichts. Der Bereich ist weiter als der Rentenbezug der AHV (Vorbezug ab 63, Aufschub um höchstens fünf Jahre, also bis 70), damit man die Wirkung sieht; er sagt nicht, was sinnvoll oder erlaubt wäre.

Die Rechnung ohne Wanderung ist eine Vereinfachung mit bekannter Richtung. Das Kapital und die Summe der Renten stimmen auch mit Wanderung, weil jedes Kind seinen Anteil behält. Zu hoch ist die Entlastung der AHV: Wer als Kind auswandert, bekäme ohnehin keine oder nur eine kleine AHV-Rente, der Topf ersetzt dort also wenig. Nach der Statistik des BFS nach Geburtsort leben mit dem Wanderungsverhalten von 2010 bis 2025 rund 10 von 100 hier Geborenen mit 65 nicht mehr hier, 6 davon gehen als Kind. Die meisten anderen haben eine Teilrente, die der Topf trotzdem ganz ersetzt, weil seine Rente nur gut die Hälfte einer mittleren Altersrente ist. So fallen nach eigener Rechnung 7 bis 8 Prozent der Entlastung aus. Der AHV-Fonds stünde 2130 mit beiden Töpfen bei rund −82 statt −33 Prozent, und der Gewinn in Franken wäre weniger als halb so gross.

Die Höhe der Rente hängt stark daran, wie lange die Jahrgänge leben. Das Modell nimmt die Sterblichkeit des BFS-Szenarios von 2025 und schreibt sie nach 2055 fort (Männer des Jahrgangs 2030 leben mit 65 noch 25,7 Jahre). Die Kohortensterbetafel 2023 des BFS lässt denselben Jahrgang länger leben (28,8 Jahre). Dasselbe Kapital gibt dann für Männer 10,5 und für Frauen 7,9 Prozent weniger Rente.

**Quellen:**

- `ahvg_2026`: AHVG, Art. 21 Abs. 1 (Referenzalter), Art. 33ter (Rentenanpassung), Art. 39 Abs. 1, S. 31 (Aufschub um höchstens fünf Jahre), Art. 40 Abs. 1, S. 31 (Vorbezug ab dem vollendeten 63. Altersjahr).
- Sterbewahrscheinlichkeiten: Modul A, Methodenbericht Kapitel «Demografie».
- `bfs_kohortensterbetafeln_2023`: BFS, Kohortensterbetafeln 2023, Geburtsjahrgang 2030 (Überlebende je Alter), für die Gegenprobe.
- `bfs_bevoelkerung_geburtsort`: BFS, ständige Wohnbevölkerung nach Geburtsort und Alter, 2010 bis 2025 (wie viele hier Geborene noch hier leben).

**Verworfene Alternativen:**

- Rente nach Lebenserwartung des Jahres, nicht des Jahrgangs: übersieht, dass spätere Jahrgänge länger leben.
- Rückzahlung des Kapitals an die Erben: wäre keine Altersvorsorge.
- Feste nominale Rente: erodiert mit den Preisen.
- Festes Auszahlungsalter statt Abstand zum Referenzalter: bliebe bei 65 stehen, wenn jemand das Referenzalter auf 66 stellt; ein Jahr lang käme die Rente dann ungewollt zusätzlich.
- Auszahlung vor dem Referenzalter als vorbezogene AHV-Rente zählen: Die AHV zahlt vor 63 Jahren nichts und kürzt einen Vorbezug lebenslang; der Topf würde eine Rente ersetzen, die es nicht gibt.
- Kapital der Auswandernden auszahlen: verlangt Annahmen über Rückwanderung und Anspruchsrecht, die der Hebel nicht hat.
- Der Anteil jener, die ohne AHV-Rente wegziehen, bleibt im Topf: Alle anderen bekämen eine höhere Rente, und die Entlastung wäre gleich gross wie im Modell. Das ist eine Frage des Gesetzes, die Menschen entscheiden müssten.

**Wirkung:** Das Kapital eines Topfes ist nach der letzten Rente genau aufgebraucht (Test); der Rentenbarwert hängt von Überleben und Rendite ab. Mit den Vorgaben wird aus 30’000 Franken bis 2094 ein Wert von rund 295’000 Franken pro Kind (Preise von 2025) und daraus ab 2095 eine Rente von rund 1’550 Franken pro Monat. Sie liegt unter der vollen Minimalrente der AHV in jenem Jahr; der Deckel (Entscheid D-5.4) greift darum nicht.

Die Dauer ändert das Ergebnis so (nur Kapital pro Geburt, die AHV zahlt die Einlagen): Mit Auszahlung ab 60 sind es 246’561 Franken pro Kind und 1’160 Franken Rente pro Monat ab 2090, mit Auszahlung ab 70 353’226 und 2’132 Franken ab 2100. Der AHV-Fonds steht 2130 bei −108,1 (ab 60), 48,8 (ab 65) und 32,7 Prozent einer Jahresausgabe (ab 70). Beginnt die Rente erst mit 70 statt 65, ist sie höher. Sie entlastet die AHV bis 2130 aber weniger, weil diese bis zum Beginn die ganze Rente zahlt (Tabelle in [Empfindlichkeit der zwei Töpfe](../hebel-empfindlichkeit.md)).

**Im Modell:** Parameter `birth_capital_payout_shift`; Gleichungen `@eq-kap-beginn`, `@eq-kap-rente` und `@eq-kap-barwert` im Kapitel «Reformmodule»; Funktionen `annuity_factor`, `survival_of_cohort`, `capital_fund` in `src/ahv_model/reforms/capital.py`.

**Regler:** ja: Beginn der Auszahlung 10 Jahre vor bis 10 Jahre nach dem Referenzalter, in Stufen von einem Jahr. Die Umwandlung in eine Rente hat keinen Regler, die Rendite schon (Entscheid D-5.2).

**Geprüft:** `tests/test_birth_capital.py` (`test_capital_per_child_after_60_65_and_70_years_by_hand`: Zinseszins von Hand; `test_a_payout_before_the_reference_age_replaces_no_pension_until_then`, `test_a_payout_after_the_reference_age_relieves_the_ahv_later`, `test_the_payout_follows_the_reference_age`; `test_pension_of_the_first_cohort_by_hand`: Lehrbuchformel mit derselben Sterblichkeit für 60, 65 und 70 Jahre, Übereinstimmung auf ein Promille; `test_pension_of_the_first_cohort_with_the_cohort_life_table_of_the_bfs`: amtliche Kohortensterbetafel; `test_annuity_factor_by_hand`, `test_annuity_factor_without_return_is_the_expected_number_of_pension_years`, `test_capital_of_one_cohort_is_used_up_exactly`, `test_survival_of_a_cohort_follows_the_death_probabilities`).

**Festgelegt von:** der KI (Claude).

<a id="d-5-4"></a>

## D-5.4 Ersatz der AHV-Rente

**Frage:** Wie wirkt die Rente des Fonds auf die Ausgaben der AHV und auf den Bundesbeitrag?

**Entscheid:** Die Rente des Topfs ersetzt AHV-Rente bis zur durchschnittlichen Altersrente. Das senkt die Ausgaben der AHV und den Bundesbeitrag. Zahlt die AHV die Einlagen, zählen sie zu ihren Ausgaben, und der Bund trägt seinen Anteil (umschaltbar).

1. Entlastung $E_t = \sum N_t \min(R P_t, m_{s,t})$ ab dem Referenzalter des Jahrgangs (Entscheid D-5.3), mit der durchschnittlichen Altersrente $m_{s,t}$ (mit 13. Altersrente und dem Kalibrierungsfaktor der Renten, also so, wie die AHV sie bezahlt), nach Geschlecht (Gleichung `@eq-kap-entlastung`).
2. Wie jede Rente zählt die Entlastung als Mittel zweier Jahresenden ([Entscheid C-5.8](C-5-rentensumme-13-altersrente-und-rentenzuschlag.md#c-5-8)). Sie senkt die Ordentlichen Renten und die 13. Altersrente im Verhältnis 12 zu 1; der Rest der Rente des Topfs, über $m_{s,t}$ hinaus, wird ausbezahlt, ersetzt aber keine AHV-Rente.
3. Der Bundesbeitrag beträgt 20,2 Prozent der jährlichen Ausgaben der Versicherung (Art. 103 AHVG). Er sinkt mit der Entlastung und steigt mit den Einlagen, die die AHV zahlt.
4. Einstellung «AHV zahlt alles»: Die Einlagen zählen nicht zur Grundlage des Bundesbeitrags.

Gilt ab Version 2.0. Vorher (unveröffentlicht) zählten die Einlagen nie zur Grundlage.

**Begründung:** Die Rente des Topfs soll die AHV entlasten: Sie tritt an die Stelle eines Teils der AHV-Rente. Der Deckel bei der durchschnittlichen Altersrente verhindert, dass der Topf mehr entlastet, als die AHV zahlt; die Verteilung der Renten innerhalb eines Jahrgangs kennt das Modell nicht, daher der Durchschnitt. Mit den Vorgaben ist der Deckel ohne Bedeutung, weil die Rente des Topfs (rund 1’550 Franken pro Monat) unter der vollen Minimalrente jenes Jahres liegt. Ab etwa 6 Prozent nominaler Rendite greift er.

Zum Bundesbeitrag: Art. 103 AHVG sagt «20,2 Prozent der jährlichen Ausgaben der Versicherung» und nennt keine Ausnahme. Er beschränkt den Beitrag nicht auf Leistungen; auch die Verwaltungskosten, die der Fonds trägt, zählen in der Betriebsrechnung zu den Ausgaben. Sind die Einlagen eine Ausgabe der AHV, gilt der Anteil nach dem Wortlaut auch für sie. Dieselbe Regel gilt im Modell überall: Was die Ausgaben hebt oder senkt, hebt oder senkt den Beitrag des Bundes. Die frühere Lesart («nur Leistungsausgaben») stützte sich auf Art. 107 Abs. 1 AHVG. Dieser Artikel regelt aber, womit der Fonds belastet werden darf, nicht die Höhe des Bundesbeitrags; nach ihm dürfte die AHV die Einlagen heute gar nicht zahlen. Es braucht also ohnehin ein neues Gesetz, und das könnte den Beitrag des Bundes auf den Einlagen ausschliessen. Darum ist die Wahl umschaltbar.

Zwei frühere Fälle zeigen in verschiedene Richtungen. 2011 überwies der AHV-Fonds einmalig 5 Milliarden Franken an die IV. Das stand ausserhalb der Ausgaben, und der Bund zahlte nichts daran. Die jährlichen Beiträge an Organisationen (Art. 101bis AHVG) stehen dagegen in den Ausgaben, und der Bund trägt seinen Anteil mit. Eine Einlage für jede Geburt in jedem Jahr gleicht eher diesen Beiträgen.

**Quellen:**

- `ahvg_2026`: AHVG, Art. 103, S. 69 (Bundesbeitrag 20,2 Prozent der jährlichen Ausgaben der Versicherung), Art. 107 Abs. 1, S. 70 (Belastung des Ausgleichsfonds), Art. 101bis (Beiträge an Organisationen).
- `bsv_svs_2026_ahv_finanzen` und `bsv_svs_2026_iv_finanzen`: BSV, Blätter «AHV_AVS_2.2» und «IV_AI_2.2», Jahr 2011 (Ausgaben, Beitrag des Bundes, Kapitaltransfer an die IV).

**Verworfene Alternativen:**

- Keine Obergrenze: Die Rente des Topfs könnte die AHV-Rente übersteigen; die Entlastung wäre grösser als die Ausgaben.
- Obergrenze bei der Maximalrente: wäre ein zweiter Wert ohne Bezug zur mittleren Rente der Jahrgänge.
- Einlagen nie in der Grundlage des Bundesbeitrags (bisher): verlangt eine Ausnahme, die im Gesetz nicht steht; bleibt als Einstellung.

**Wirkung:** Mit 30’000 Franken ab 2030 ersetzt der Topf 2100 AHV-Renten von 8,2 Mrd. und 2130 von 40,9 Mrd. Franken (Preise von 2025). Von den Einlagen in beide Töpfe (2030 2,88 Mrd. Franken) trägt der AHV-Fonds 2,30 Mrd., der Bund 0,58 Mrd.; mit «AHV zahlt alles» liegt der AHV-Fonds 2070 bei −280,0 statt −245,4 Prozent (Tabelle in [Empfindlichkeit der zwei Töpfe](../hebel-empfindlichkeit.md)).

**Im Modell:** Gleichung `@eq-kap-entlastung`; Parameter `birth_capital_in_federal_base` und `solidarity_fund_in_federal_base`; Funktionen `mean_old_age_pension` und `apply_to_expenditure` in `src/ahv_model/reforms/__init__.py`; Bundesbeitrag in `src/ahv_model/finance/__init__.py`.

**Regler:** ja: Beitrag des Bundes auf den Einlagen der AHV (ja oder nein); der Deckel nein, er folgt aus der Rechnung.

**Geprüft:** `tests/test_birth_capital.py` (`test_payouts_replace_ahv_pensions_one_to_one_below_the_cap`, `test_federal_contribution_follows_the_payments_of_the_ahv_unless_switched_off`); die Buchhaltung der AHV (`check_accounts`) läuft bei jedem Lauf.

**Festgelegt von:** der KI (Claude).
