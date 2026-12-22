# L-4 Stochastische Projektion

Teil von [L Langfrist und Szenarien](README.md#l-langfrist-und-szenarien). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). Das BFS und das BSV
veröffentlichen Szenarien, aber keine Wahrscheinlichkeiten. Diese Entscheide legen fest, wie OpenAHV trotzdem sagt,
wie wahrscheinlich ein Ergebnis ist: mit einer Monte-Carlo-Simulation um den Pfad eines Szenarios, deren
Wahrscheinlichkeiten nur unter den Annahmen des Modells gelten. Sie ergänzen das Band früherer Prognosen
([V-5 Bandbreite früherer Prognosen](V-5-bandbreite-frueherer-prognosen.md)) und die Sensitivität
([L-3 Sensitivität und Unsicherheit](L-3-sensitivitaet-und-unsicherheit.md)).

<a id="l-4-1"></a>

## L-4.1 Wahrscheinlichkeiten unter den Annahmen des Modells

**Frage:** Wie kann OpenAHV sagen, wie wahrscheinlich ein Ergebnis ist, obwohl das BFS und das BSV nur Szenarien
ohne Wahrscheinlichkeiten veröffentlichen?

**Entscheid:** Eine Monte-Carlo-Simulation lässt die wichtigsten Annahmen zufällig um den Pfad eines Szenarios
schwanken, nach Zeitreihenprozessen, die aus gemessenen Reihen geschätzt sind. Ihre Wahrscheinlichkeiten gelten nur
unter diesen Annahmen.

1. Ohne Zufall ist jeder Lauf das Szenario selbst; der Median der Läufe liegt nahe beim Szenario.
2. Nicht in der Simulation sind Gesetzesänderungen und Reformen, politische Entscheide, Krisen, die grösser sind als
   alles in den gemessenen Jahren, und Brüche in der Struktur (etwa ein anderes Verhalten bei der Pensionierung).
3. Es gibt keine Wahrscheinlichkeit für ein Szenario des BFS, für eine Reform oder für einen politischen Entscheid.
   Die Spanne von «tief» bis «hoch» bleibt ein Vergleichswert, keine Wahrscheinlichkeit.
4. Jede Wahrscheinlichkeit steht mit dem Zusatz «unter den Annahmen des Modells» und einem Verweis auf diese Methode.
5. Das Band früherer Prognosen bleibt: Es zeigt Erfahrung mit früheren Prognosen, der Fächer zeigt, was das Modell
   mit zufälligen Annahmen ergibt.

**Begründung:** Drei Szenarien «tief, Referenz, hoch» sagen nicht, wie wahrscheinlich ein Ergebnis dazwischen oder
ausserhalb ist. Sie setzen zudem alle günstigen oder alle ungünstigen Annahmen in jedem Jahr zusammen; dass alles
zugleich und dauernd in dieselbe Richtung läuft, ist sehr unwahrscheinlich, und wie unwahrscheinlich, sagt das
Szenario nicht. Darauf haben Lee und Tuljapurkar (1994) mit ihren stochastischen Bevölkerungsprognosen «jenseits von
hoch, mittel und tief» geantwortet, und Lee und Tuljapurkar (1998) haben damit erstmals die Finanzen einer
Altersvorsorge (US Social Security) mit Wahrscheinlichkeiten gerechnet. Die Social Security Trustees veröffentlichen
seit 2003 jedes Jahr eine solche Simulation neben ihren drei Szenarien, das Congressional Budget Office (CBO) seit
2001. Beide beschreiben das Vorgehen, das hier übernommen wird: Jede Grösse schwankt nach einer Gleichung, die das
Jahr mit dem Vorjahr verbindet und Zufall in der Grösse der gemessenen Schwankungen hinzufügt; ohne Zufall ergibt
jede Gleichung den Wert des mittleren Szenarios. Die UNO rechnet ihre Bevölkerungsprognosen seit 2015 ebenfalls mit
Wahrscheinlichkeiten (Raftery u. a. 2012).

Eine solche Wahrscheinlichkeit ist bedingt: Sie sagt, wie oft ein Ergebnis eintritt, wenn die Zukunft so schwankt wie
die gemessene Vergangenheit und das Gesetz bleibt. Die Trustees schreiben dazu selbst, die wahre Unsicherheit könne
grösser sein als ihre Simulation zeigt, weil die Zukunft Verschiebungen bringen kann, die in den gemessenen Jahren
nicht vorkommen. Darum steht jede Zahl mit dem Zusatz «unter den Annahmen des Modells». Für Reformen und politische
Entscheide gibt es keine Messreihe, aus der man eine Schwankung schätzen könnte; eine Wahrscheinlichkeit dafür wäre
erfunden und machte das Modell politisch ([Entscheid L-1.4 (Geltende Ordnung ohne Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

**Quellen:**

- `lee_tuljapurkar_1994` (Lee, Tuljapurkar 1994), Fundstelle: Abschnitt 1 (Einleitung, Kritik der Szenarien hoch,
  mittel, tief).
- `lee_tuljapurkar_1998` (Lee, Tuljapurkar 1998), Fundstelle: ganzer Beitrag (Wahrscheinlichkeiten für den Fonds der
  Social Security).
- `ssa_trustees_2025_stochastisch` (Social Security Trustees 2025, Anhang VI.E), Fundstelle: Abschnitte 1 «Background»
  und 2 «Stochastic Methodology».
- `cbo_2001_unsicherheit` (CBO 2001), Fundstelle: Zusammenfassung und Kapitel zur Methode.
- `raftery_2012_bevoelkerung` (Raftery u. a. 2012), Fundstelle: Zusammenfassung.

**Verworfene Alternativen:**

- Nur das Band früherer Prognosen: Es reicht nur bis 2033 und sagt nichts über die Wahrscheinlichkeit
  ([Entscheid V-5.1 (Bandbreite früherer Prognosen)](V-5-bandbreite-frueherer-prognosen.md#v-5-1)).
- Wahrscheinlichkeiten für die Szenarien «tief», «Referenz» und «hoch»: Die Szenarien sind nicht als Ereignisse mit
  Wahrscheinlichkeit gebaut, und das BFS gibt keine an.
- Wahrscheinlichkeiten nach dem Urteil von Fachleuten (Expertenbefragung): ohne Messreihe nicht nachprüfbar.
- Wahrscheinlichkeiten für Reformen: keine Daten, und das Projekt bleibt unpolitisch.

**Wirkung:** Keine auf den Basisfall und keinen bestehenden Lauf: Die Simulation rechnet mit veränderten Kopien der
Parameter und ändert nichts an der Rechnung selbst. Die Ergebnisse stehen in `validation/prognosen/stochastik.json`
(geschrieben von `scripts/stochastik.py`) und in [Entscheid L-4.5 (Prüfung des Fächers)](L-4-stochastische-projektion.md#l-4-5).

**Im Modell:** Modul `src/ahv_model/stochastic.py`; Kapitel «Unsicherheit», Abschnitt «Stochastische Projektion»
(@eq-ar1, @eq-zufallsweg).

**Regler:** nein; die Simulation ist eine Auswertung um ein Szenario, kein Parameter. Für eine eigene Einstellung
rechnet die Webseite einen kleineren Fächer auf Knopfdruck
([Entscheid L-4.6 (Darstellung auf der Webseite)](L-4-stochastische-projektion.md#l-4-6)).

**Geprüft:** `tests/test_stochastic.py`: Ohne Zufall ist ein Lauf gleich dem Szenario; der Basisfall bleibt bitgleich.

**Festgelegt von:** der KI (Claude).

<a id="l-4-2"></a>

## L-4.2 Zufallsgrössen und Prozesse

**Frage:** Welche Annahmen schwanken in der Simulation, und nach welchem Gesetz?

**Entscheid:** Acht Annahmen schwanken um den Pfad des Szenarios (Geburtenziffer, Lebenserwartung der Männer und
der Frauen, Ein- und Auswanderungen, Reallohn, Teuerung, Rendite), dazu ein Rest für die früheren Fehler des Modells
bei den Ausgaben.

1. AR(1): $x_k(t) = m_k + \varphi_k\,(x_k(t-1) - m_k) + \sigma_k\,\varepsilon_k(t)$ mit $x_k(2025) = 0$. Die
   Abweichung ist bei der Geburtenziffer in Kindern je Frau, bei Lohnwachstum, Teuerung und Rendite ein Anteil pro
   Jahr; Ein- und Auswanderungen werden mit $e^{x_k(t)}$ multipliziert.
2. Lebenserwartung: $x_k(t) = x_k(t-1) + m_k + \sigma_k\,\varepsilon_k(t)$ in Jahren, bis zum letzten Jahr vor den
   festen Rückgangsraten der Sterblichkeit (2075); danach bleibt die Abweichung.
3. Der Mittelwert $m_k$ wird je Lauf aus $N(0, s_k^2)$ gezogen; $s_k$ ist der Standardfehler des Mittelwerts der
   Messreihe.
4. Die Zufallszahlen $\varepsilon(t)$ sind normalverteilt, von Jahr zu Jahr unabhängig und zwischen den Grössen
   korreliert ([Entscheid L-4.3 (Schätzung aus den Messreihen)](L-4-stochastische-projektion.md#l-4-3)).
5. Rest: $r(t) = \delta \cdot \min(t - 2025, 8)$ mit $\delta \sim N(0, s_r^2)$ je Lauf, als Faktor $e^{r(t)}$ auf
   die Renten (Kalibrierungsfaktor der Renten); nach 2033 bleibt er.
6. Das Basisjahr bleibt gemessen. Das reale Wachstum der Mehrwertsteuer schwankt mit dem Reallohn, der Schuldzins eines
   leeren Fonds mit der Rendite ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).
7. Weicht die Lebenserwartung ab, ist der Wächter nach 2075 im Lauf aus; es gilt die Sterblichkeit, die das Modell
   rechnet.
8. Alle anderen Annahmen bleiben auf dem Pfad des Szenarios, auch Strukturfaktor, Erwerbsquoten und Recht.

**Begründung:** Gewählt sind die Grössen, die die Social Security Trustees und das CBO zufällig schwanken lassen und
die im Modell eine eigene Eingabe haben: Geburten, Sterblichkeit, Ein- und Auswanderung, Teuerung, Reallohn und
Rendite des Fonds. Für jede gibt es im Repo eine gemessene Reihe von mindestens 30 Jahren.

- **Geburtenziffer, Wanderung, Lohn, Teuerung, Rendite als AR(1):** Ein AR(1)-Prozess sagt: Eine Abweichung
  wirkt im nächsten Jahr zum Teil nach (Beharrung $\varphi$) und klingt dann ab. So beschreiben die Trustees ihre
  Gleichungen («a relationship between current and prior years' values»), und so modelliert die UNO die
  Geburtenziffer nach dem Rückgang auf ein tiefes Niveau (Phase III bei Alkema u. a. 2011) und die Wanderung
  (Azose u. a. 2016). Die Abweichung liegt um den Pfad des Szenarios; ohne Zufall bleibt sie null. Die Wanderung
  schwankt im Logarithmus, weil Ströme positiv bleiben und ihre Schwankung mit ihrer Grösse wächst; der Median eines
  Stroms bleibt dabei der Pfad, weil $e^{x}$ den Median von $x$ erhält.
- **Lebenserwartung als Zufallsweg:** Im Modell von Lee und Carter (1992), dem Standard der stochastischen
  Sterblichkeit (Booth und Tickle 2008), folgt der Zeitindex der Sterblichkeit einem Zufallsweg mit Drift, und die
  Lebenserwartung hängt nahezu linear daran. Eine Abweichung der Lebenserwartung klingt darum nicht ab, sie bleibt:
  Ein Fortschritt der Medizin geht nicht verloren. Das Modell steuert die Sterblichkeit über die Lebenserwartung bei
  Geburt ([Entscheid A-2.3](A-2-altersprofile-und-steuerung.md#a-2-3)); der Zufallsweg setzt dort an. Bis 2055
  verschiebt er den Pfad selbst, von 2056 bis 2075 trägt die Verschiebung der Lebenserwartung den Rest
  ([Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)](A-3-nach-dem-amtlichen-horizont.md#a-3-4)). Ab 2076
  gelten feste Rückgangsraten ([Entscheid A-3.6](A-3-nach-dem-amtlichen-horizont.md#a-3-6)); die Abweichung bleibt
  dort auf ihrem Stand von 2075, damit der Wächter der Lebenserwartung hält
  ([Entscheid A-3.8](A-3-nach-dem-amtlichen-horizont.md#a-3-8)).
- **Eigener Mittelwert je Lauf:** Die Trustees ziehen seit ihrem Bericht 2021 je Lauf einen eigenen Mittelwert
  («simulation-specific mean term levels»), weil auch der langfristige Wert einer Annahme unsicher ist, nicht nur
  ihre Schwankung von Jahr zu Jahr. Lee und Carter (1992) rechnen die Unsicherheit der Drift ebenso in ihre
  Intervalle ein. Die Streuung $s_k$ ist der Standardfehler, mit dem die Messreihe den Mittelwert bestimmt: Beim
  AR(1) $s_k = \sigma_k / ((1 - \varphi_k)\sqrt{n})$, beim Zufallsweg $s_k = \sigma_k/\sqrt{n}$. Je kürzer und
  beharrlicher eine Reihe, desto unsicherer ihr Mittel; das trifft vor allem Geburtenziffer und Rendite.
- **Normalverteilung:** Sie ist die einfachste Verteilung mit gemessenem Mittelwert und gemessener Streuung und die
  der genannten Verfahren. Ausreisser wie 2008 und 2022 bei der Rendite liegen in den Daten der Schätzung; seltene
  sehr grosse Ausschläge bildet sie schwächer ab als die Wirklichkeit (Grenze).
- **Mehrwertsteuer mit dem Reallohn:** Konsum und Löhne schwanken mit derselben Konjunktur; nach 2040 folgt die
  Mehrwertsteuer im Modell ohnehin dem Einkommen ([Entscheid D-1.5 (Mehrwertsteuer nach 2040)](D-1-einnahmen.md#d-1-5)).
  Ohne diese Verbindung hiesse ein Lohnschock mehr Beiträge, aber keine höhere Mehrwertsteuer.
- **Rest für die früheren Fehler des Modells:** Lohn, Teuerung und Rendite allein erklären nicht, wie weit die früheren
  Prognosen des Modells mit heutigem Recht bei den Ausgaben und beim Umlageergebnis daneben lagen; in der Rückrechnung
  liegt das Eingetretene bei den Ausgaben nur in 13 Prozent der Fälle im 80-Prozent-Fächer
  ([Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5)). Darin stecken Grössen, die die Simulation nicht
  schwanken lässt (Neurenten, Strukturfaktor, Erwerb) und Fehler des Modells selbst. Die europäischen stochastischen
  Bevölkerungsprognosen messen die Unsicherheit genau so an den Fehlern früherer Prognosen (Alho und Spencer 2005).
  Die Fehler wuchsen etwa im Verhältnis zum Horizont (0,3 Prozent nach einem Jahr, 5 Prozent nach acht), wie eine
  falsche Steigung, nicht wie ein Zufallsweg; darum ist der Rest eine zufällige Steigung je Lauf. Er wirkt auf die
  Renten, weil die Fehler aus den Ausgaben kamen. Nach acht Jahren gibt es keine Erfahrung mehr
  ([Entscheid V-5.1](V-5-bandbreite-frueherer-prognosen.md#v-5-1)); der Rest wächst darum nicht weiter, er bleibt.
- **Wächter der Lebenserwartung:** Im Szenario «hoch» liegt die Lebenserwartung nahe an der Untergrenze der
  Sterblichkeit. Dort halten die festen Rückgangsraten eine grosse Abweichung bis 2130 nicht ganz, und der Wächter
  ([Entscheid A-3.8](A-3-nach-dem-amtlichen-horizont.md#a-3-8)) bräche 8 von 1000 Läufen ab. Der Wächter schützt vor
  unstimmigen Eingaben von Hand; die Läufe der Simulation sind stimmig gebaut. Solche Läufe wegzulassen, schnitte den
  Rand mit der höchsten Lebenserwartung ab; darum gilt die Sterblichkeit, die das Modell rechnet.
- **Nicht zufällig:** Strukturfaktor, Erwerbsquoten, Rentenalter und Verhalten haben keine gemessene Jahresreihe im
  Repo, aus der sich eine Schwankung schätzen liesse; ihre Wirkung zeigt die Sensitivität
  ([Entscheid L-3.1 (Bandbreiten der Sensitivität)](L-3-sensitivitaet-und-unsicherheit.md#l-3-1)). Auch die
  Trustees lassen die Erwerbsquoten fest und schreiben, die Ergebnisse wären mit ihnen anders.

**Quellen:**

- `ssa_trustees_2025_stochastisch` (Social Security Trustees 2025, Anhang VI.E), Fundstelle: Abschnitt 2
  «Stochastic Methodology», erster bis dritter Absatz (Grössen, Gleichungen, Mittelwert je Lauf, feste Erwerbsquoten).
- `lee_carter_1992` (Lee, Carter 1992), Fundstelle: Abschnitte zum Zeitindex $k_t$ als Zufallsweg mit Drift und zu
  den Prognoseintervallen.
- `booth_tickle_2008` (Booth, Tickle 2008), Fundstelle: Abschnitt zum Lee-Carter-Modell.
- `alkema_2011_geburtenziffer` (Alkema u. a. 2011), Fundstelle: Abschnitt zur Phase III (AR(1) um ein langfristiges
  Niveau).
- `azose_2016_wanderung` (Azose, Ševčíková, Raftery 2016), Fundstelle: Abschnitt «Methods» (AR(1) der
  Wanderungsraten).
- `alho_spencer_2005` (Alho, Spencer 2005), Fundstelle: Kapitel zu Prognosefehlern als Mass der Unsicherheit.

**Verworfene Alternativen:**

- Ohne Rest: Der Fächer wäre bei Umlageergebnis und Ausgaben viel enger als die früheren Fehler des Modells.
- Rest als Zufallsweg: Er wäre im ersten Jahr zu breit (die früheren Fehler wuchsen linear, nicht mit der Wurzel).
- Rest nach 2033 weiter wachsen lassen: eine Annahme ohne Erfahrung.
- Lebenserwartung als AR(1) mit Rückkehr zum Pfad: Eine Abweichung verschwände wieder, als ginge ein Fortschritt der
  Medizin verloren; das widerspricht Lee und Carter.
- Sterblichkeit je Alter nach Lee-Carter: Das Modell steuert über die Lebenserwartung bei Geburt (A-2.3); ein
  zweites Sterbemodell daneben hiesse eine Formel zweimal ([Entscheid G-3.1 (Ein Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)).
- Zufallsweg der Lebenserwartung auch nach 2075: Die festen Rückgangsraten nach 2075 und der Wächter A-3.8 lassen nur
  eine feste Verschiebung zu; der Fächer der Lebenserwartung wächst darum nach 2075 nicht mehr (Grenze).
- Ziehen ganzer Jahre aus der Vergangenheit (Bootstrap): hielte die gemessenen Ausreisser, kennt aber nur 31 Jahre der
  Wirtschaft und keine Beharrung über einen Block hinaus.
- Saldo der Wanderung statt Ein- und Auswanderungen: Das Modell rechnet mit beiden Strömen nach Alter
  ([Entscheid A-1.5](A-1-fortschreibung-der-bevoelkerung.md#a-1-5)).
- Strukturfaktor und Erwerbsquoten zufällig: keine gemessene Jahresreihe im Repo, aus der man die Schwankung
  schätzen könnte.

**Wirkung:** Keine auf den Basisfall. Welche Grösse wie viel zur Breite des Fächers beiträgt, zeigt
[Entscheid L-4.5 (Prüfung des Fächers)](L-4-stochastische-projektion.md#l-4-5).

**Im Modell:** `PROCESSES`, `RESIDUAL`, `GUARD`, `draw` und `perturbed` in `src/ahv_model/stochastic.py`; Parameter
`pension_calibration`, `life_expectancy_tolerance_after_steering`,
`total_fertility_rate`, `life_expectancy_at_birth_men`, `life_expectancy_at_birth_women`,
`life_expectancy_shift_men`, `life_expectancy_shift_women`, `immigration`, `emigration`, `real_wage_growth`,
`vat_real_growth`, `inflation`, `fund_real_return`; Kapitel «Unsicherheit», @eq-ar1 und @eq-zufallsweg.

**Regler:** nein; die Prozesse sind Teil der Methode. Wer andere Pfade will, stellt das Szenario oder die eigene
Einstellung ein; der Fächer liegt dann um diesen Pfad.

**Geprüft:** `tests/test_stochastic.py`: Ohne Zufall gleich dem Szenario; das Basisjahr bleibt; die Lebenserwartung
hält den Wächter; der Fächer wird mit dem Horizont breiter.

**Festgelegt von:** der KI (Claude).

<a id="l-4-3"></a>

## L-4.3 Schätzung aus den Messreihen

**Frage:** Wie gross, wie beharrlich und wie verbunden sind die Schwankungen, und aus welchen Jahren wird das
geschätzt?

**Entscheid:** Beharrung und Schwankung kommen aus Kleinst-Quadrate-Schätzungen auf gemessenen Reihen, die
Beharrung zwischen 0 und 0,99; korreliert sind nur Paare mit bekanntem Mechanismus, deren Korrelation auf
dem 5-Prozent-Niveau gesichert ist.

1. Jahre: Geburtenziffer 1980–2025; Lebenserwartung 1970–2022; Ein- und Auswanderungen 1981–2025 (Logarithmus ohne
   linearen Trend); Reallohn, Teuerung und reale Rendite 1994–2025.
2. Die reale Rendite ist das Anlageergebnis geteilt durch das Kapital des Vorjahres plus das halbe Umlageergebnis,
   nach Abzug der Teuerung (wie [Entscheid D-2.3 (Anlageergebnis)](D-2-fonds-und-anlageergebnis.md#d-2-3)).
3. Beim Zufallsweg der Lebenserwartung kommt $\sigma$ aus Differenzen über fünf Jahre.
4. Mögliche Paare: Lebenserwartung Männer–Frauen, Einwanderungen–Auswanderungen, Einwanderungen–Reallohn,
   Reallohn–Teuerung, Teuerung–Rendite, Reallohn–Rendite.
5. Der Rest: $s_r^2 = \sum e^2 / \sum h^2$ über die Fehler der Ausgaben der früheren Prognosen des Modells mit dem
   Wissen von damals und dem Recht von heute (Test b, Startjahre 2015 bis 2023, Horizont bis 8).
6. Der Code schätzt aus `validation/reference/stochastik_messreihen.csv` und
   `validation/prognosen/stochastik_fehler.csv`; die Werte unten sind die des heutigen Stands.

| Grösse | Jahre | $\varphi$ (Standardfehler) | $\sigma$ | $s$ (Mittelwert) |
|---|---|---|---|---|
| Geburtenziffer (Kinder je Frau) | 1980–2025 | 0,958 (0,082) | 0,036 | 0,129 |
| Lebenserwartung Männer (Jahre) | 1970–2022 | Zufallsweg | 0,189 | 0,026 je Jahr |
| Lebenserwartung Frauen (Jahre) | 1970–2022 | Zufallsweg | 0,173 | 0,024 je Jahr |
| Einwanderungen (Logarithmus) | 1981–2025 | 0,779 (0,093) | 0,101 | 0,069 |
| Auswanderungen (Logarithmus) | 1981–2025 | 0,893 (0,069) | 0,055 | 0,078 |
| Reallohn (Anteil) | 1994–2025 | 0,149 (0,189) | 0,0092 | 0,0019 |
| Teuerung (Anteil) | 1994–2025 | 0,354 (0,174) | 0,0086 | 0,0024 |
| Reale Rendite (Anteil) | 1994–2025 | 0 (geschätzt −0,091; 0,185) | 0,045 | 0,0081 |
| Rest (Logarithmus der Renten) | 2015–2025 (28 Paare) | Steigung bis 2033 | – | 0,0066 je Jahr |

Korrelationen der Zufallszahlen: Lebenserwartung Männer–Frauen 0,69 (52 Jahre); Reallohn–Teuerung −0,87,
Teuerung–Rendite −0,63, Reallohn–Rendite 0,45 (je 31 Jahre). Nicht gesichert und darum null:
Einwanderungen–Auswanderungen 0,15 und Einwanderungen–Reallohn −0,11.

**Begründung:** Die Jahre jeder Reihe sind so gewählt, dass sie gleich gemessen sind und zur Lage passen, für die das
Szenario gilt; sonst wird die Reihe so lang wie möglich genommen.

- **Geburtenziffer ab 1980:** Die Tabelle des BFS hat Jahreswerte erst ab 1980 (davor nur 1960 und 1970). Der
  Rückgang nach dem Babyboom war 1980 vorbei; seither schwankt die Ziffer um ein tiefes Niveau.
- **Lebenserwartung 1970–2022:** Seit etwa 1970 steigt sie vor allem durch die sinkende Sterblichkeit im Alter, wie in
  den Pfaden des BFS. 2022 ist das letzte gemessene Jahr der Periodensterbetafeln 2023; spätere Jahre sind dort
  Vorausrechnungen. Die Pandemie 2020 bleibt in den Daten.
- **Wanderung 1981–2025:** alle Jahreswerte im Repo. Der lineare Trend des Logarithmus nimmt das Wachstum der
  Bevölkerung heraus, das der Pfad des Szenarios schon enthält.
- **Lohn, Teuerung und Rendite ab 1994:** Seit 1994 misst das BFS Löhne und Preise als Jahresmittel, davor im Oktober
  (Fussnoten 1 und 2 der Tabelle T 39); die Reihen davor sind nicht gleich gemessen. Die Jahre seit 1994 sind zudem eine
  Zeit tiefer Teuerung, wie sie das BSV mit 1 Prozent annimmt. Als Probe: Die mittlere reale Rendite 1995–2023 nach
  dieser Rechnung ist 1,97 Prozent; das BSV begründet seine 2 Prozent mit genau diesen Jahren.
- **Beharrung zwischen 0 und 0,99:** Ein negativer Wert hiesse, dass ein gutes Jahr ein schlechtes nach sich zieht;
  dafür gibt es keinen Mechanismus, und die Schätzung bei der Rendite (−0,09) ist nicht von null verschieden. Über 0,99
  wäre der Prozess praktisch ein Zufallsweg ohne Rückkehr.
- **Zufallsweg aus Differenzen über fünf Jahre:** Die jährlichen Gewinne der Lebenserwartung sind negativ
  autokorreliert (Männer −0,46): Auf ein schlechtes Jahr wie 2015 oder 2020 folgt ein gutes. Diese Schwankung kehrt
  sich um und gehört nicht in einen Zufallsweg. Über fünf Jahre gemessen fällt sie weg; die Streuung sinkt bei den
  Männern von 0,27 auf 0,19 Jahre.
- **Korrelationen nur mit Mechanismus und Nachweis:** Aus 31 Jahren lassen sich nicht 28 Korrelationen verlässlich
  schätzen; zufällig grosse Werte gäbe es sicher (etwa Einwanderungen und Rendite −0,5, ohne bekannten Grund). Darum
  sind nur Paare zugelassen, die ein bekannter Mechanismus verbindet, und nur, wenn der Test nach Fisher sie sichert.
  Reallohn und Teuerung: Die Nominallöhne werden im Voraus verhandelt, eine unerwartete Teuerung senkt darum den
  Reallohn. Teuerung und Rendite: Eine unerwartete Teuerung senkt reale Renditen (2022). Reallohn und Rendite: die
  Konjunktur. Lebenserwartung: gemeinsame Ursachen der Sterblichkeit.
- **Unsicherheit der Parameter:** Die Standardfehler zeigen sie. Beim Reallohn ist die Beharrung 0,15 ± 0,19, also
  kaum bestimmt; bei der Geburtenziffer überschätzt die Kleinst-Quadrate-Schätzung in kurzen Reihen die Rückkehr zum
  Mittel eher (Verzerrung nach Kendall), die wahre Beharrung kann näher bei 1 liegen. Der eigene Mittelwert je Lauf
  ([Entscheid L-4.2](L-4-stochastische-projektion.md#l-4-2)) nimmt einen Teil dieser Unsicherheit auf; den Rest nennt
  [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5) als Grenze.

**Quellen:**

- `bfs_geburten_geburtenziffer` (BFS, Lebendgeburten und Geburtenziffer), Fundstelle: Zeile 25 der Blätter
  «1960-1989» bis «2020-2025».
- `bfs_periodensterbetafeln_2023` (BFS, Periodensterbetafeln 2023), Fundstelle: Würfel px-x-0102020300_102,
  Beobachtungseinheit «Lebenserwartung (ex)», Alter «0 Jahre», 1970–2022.
- `bfs_wanderung_staatsangehoerigkeit` (BFS, Internationale Wanderung), Fundstelle: Spalten B und E, 1981–2025.
- `bfs_lohnindex_t39` (BFS, Tabelle T 39), Fundstelle: Blätter «2010-2025» und «1976-2009», Spalten E, H und L,
  1994–2025; Fussnoten 1 und 2.
- `bfs_ahv_finanzen` (BFS, Finanzen der AHV), Fundstelle: Zeilen «Anlageergebnis», «Umlageergebnis» und «Kapital»,
  1993–2025.
- `bsv_fp_2026_lesehilfe` (BSV, Lesehilfe), Fundstelle: S. 4, Kommentar 11 (reale Rendite 2 Prozent, begründet mit
  1995–2023).

**Verworfene Alternativen:**

- Längere Reihen für Lohn und Teuerung (ab 1943): bis 1993 anders gemessen, und die hohe Teuerung der 1970er-Jahre
  gehört nicht zur Lage, die das Szenario annimmt.
- Alle 28 Korrelationen frei geschätzt: zufällig grosse Werte ohne Mechanismus.
- Keine Korrelationen: Der Reallohn und die Teuerung hängen eng zusammen (−0,87); ohne das wären Nominallöhne zu
  unsicher.
- Beharrung nach Kendall korrigiert: Bei der Geburtenziffer läge sie über 1, der Prozess wäre nicht mehr stationär.
- Schätzung nach Bayes mit Vorwissen: genauer in der Unsicherheit der Parameter, aber schwer nachzurechnen.

**Wirkung:** Die Werte der Tabelle bestimmen die Breite des Fächers; ihre Wirkung je Grösse steht in
[Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5).

**Im Modell:** `PERIODS`, `PHI_LIMITS`, `RANDOM_WALK_STEP`, `CORRELATED_PAIRS`, `estimate`, `fit_ar1`,
`fit_random_walk`, `correlation_matrix` und `fund_real_returns` in `src/ahv_model/stochastic.py`; Messreihen in
`validation/reference/stochastik_messreihen.csv`, geschrieben von `scripts/reference_stochastik.py`.

**Regler:** nein; die Werte sind aus Messungen geschätzt.

**Geprüft:** `tests/test_stochastic.py`: Die Schätzung trifft einen bekannten AR(1)-Prozess; die Messreihen sind
aktuell (`scripts/reference_stochastik.py --check`); die Korrelationsmatrix ist positiv definit.

**Festgelegt von:** der KI (Claude).

<a id="l-4-4"></a>

## L-4.4 Zahl der Läufe, Startwert und gespeichertes Ergebnis

**Frage:** Wie viele Läufe rechnet die Simulation, wie bleibt sie nachrechenbar, und was wird gespeichert?

**Entscheid:** 1000 Läufe je amtlichem Szenario mit dem festen Startwert 20261218, je Lauf ein eigener Strom von
Zufallszahlen; das Ergebnis steht mit Prüfsumme in `validation/prognosen/stochastik.json`, und die Tests rechnen nur
eine kleine Stichprobe nach.

1. Gespeichert werden je Jahr die Perzentile 5, 10, 25, 50, 75, 90 und 95 für den Fonds und das Umlageergebnis in
   Prozent der Ausgaben, das Umlageergebnis und die Ausgaben in Millionen Franken zu Preisen von 2025.
2. «Fonds leer» ist das erste Jahr mit negativem Fonds; gespeichert werden der Anteil der Läufe je Jahr, die
   Perzentile 10, 50 und 90 und der Anteil der Läufe ohne leeren Fonds bis 2130.
3. Je Jahr die Wahrscheinlichkeit, dass der Fonds unter 0 und unter 50 Prozent der Ausgaben liegt.
4. Ein Fingerabdruck: der Fonds der ersten Läufe in einigen Jahren, damit ein Test die Läufe nachrechnen kann.

**Begründung:** Mit 1000 Läufen ist der Fehler der Simulation klein gegen das, was sie zeigt: Eine Wahrscheinlichkeit
$p$ hat den Standardfehler $\sqrt{p(1-p)/1000}$, höchstens 1,6 Prozentpunkte; ein Perzentil 5 oder 95 liegt auf etwa
ein Zehntel der Streuung genau. Die Trustees rechnen 5000 Läufe, das CBO 500 (2015). Ein Lauf braucht rund 0,05
Sekunden, 1000 Läufe je Szenario also rund eine Minute; das ist für jede Prüfung zu lang, darum steht das Ergebnis
einmal gerechnet und geprüft im Repo. Ein eigener Strom je Lauf (abgeleitet aus dem Startwert) macht Lauf $i$ gleich,
wie viele Läufe man auch rechnet; so kann ein Test die ersten Läufe nachrechnen und mit dem Fingerabdruck vergleichen.
Die Prüfsumme zeigt, dass niemand die Datei von Hand geändert hat.

**Quellen:**

- `ssa_trustees_2025_stochastisch` (Social Security Trustees 2025, Anhang VI.E), Fundstelle: Abschnitt 2 (5000
  Läufe).
- `cbo_2015_social_security` (CBO 2015), Fundstelle: Anhang zur Unsicherheit (500 Läufe).

**Verworfene Alternativen:**

- 5000 Läufe: rund fünfmal so lange, der Fehler sinkt nur um den Faktor $\sqrt5$.
- Die Simulation bei jedem Test oder jedem Bau der Webseite rechnen: dauert Minuten.
- Ein gemeinsamer Strom für alle Läufe: Lauf $i$ hinge an der Zahl der Läufe davor.

**Wirkung:** Keine auf den Basisfall; Ergebnisse in [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5).

**Im Modell:** `SEED`, `RUNS`, `PERCENTILES`, `THRESHOLDS`, `run_generators`, `simulate` und `summary` in
`src/ahv_model/stochastic.py`; Skript `scripts/stochastik.py` (schreibt und prüft die Datei und ihre Prüfsumme).

**Regler:** nein.

**Geprüft:** `tests/test_stochastic.py`: gleicher Startwert, gleiche Läufe; der Fingerabdruck der Datei lässt sich
nachrechnen; die Prüfsumme stimmt; die Perzentile sind geordnet.

**Festgelegt von:** der KI (Claude).

<a id="l-4-5"></a>

## L-4.5 Prüfung des Fächers

**Frage:** Woran wird geprüft, ob der Fächer zu eng oder zu weit ist?

**Entscheid:** Am Band früherer Prognosen und an den früheren Fehlern des Modells mit heutigem Recht, je Horizont
2027–2033 mit einem zweiseitigen Test auf dem 5-Prozent-Niveau, dazu an einer Rückrechnung ab 2015 und am Median.

1. Für jeden Horizont $h$ ist $p_h = \hat F(b)^k$ die Wahrscheinlichkeit, dass die grösste von $k$ unabhängigen
   Abweichungen des Fächers im Band $b$ bleibt ($\hat F(b)$: Anteil der Läufe mit $|e| \le b$; $k$: Zahl der
   Startjahre des Bandes). Vereinbar heisst $0{,}025 \le p_h \le 0{,}975$.
2. Verlangt ist das für $h = 2$ bis $8$ beim Fonds und bei den Ausgaben gegen das Band früherer Prognosen
   ([Entscheid V-5.1](V-5-bandbreite-frueherer-prognosen.md#v-5-1)) und beim Fonds, beim Umlageergebnis und bei den
   Ausgaben gegen die früheren Fehler des Modells mit heutigem Recht.
3. Gezeigt, aber nicht verlangt: das Umlageergebnis gegen das Band V-5.1, weil es Gesetzesänderungen enthält, und
   der Horizont $h = 1$, weil die früheren Prognosen die erste Hälfte dieses Jahres schon kannten.
4. Rückrechnung: Um die Prognosen der Startjahre 2015, 2017, 2019, 2021 und 2023 mit dem Wissen von damals und dem
   Recht von heute schwanken Reallohn, Teuerung und Rendite (je 200 Läufe), einmal ohne und einmal mit dem Rest;
   gezählt wird, wie oft das Eingetretene im 80- und im 90-Prozent-Fächer liegt.
5. Median: Der Median des Fonds liegt 2030, 2040, 2050, 2070 und 2100 höchstens drei Standardfehler eines Medians
   aus 1000 Läufen plus 0,5 Prozentpunkte neben dem Szenario.

**Begründung:** Ist der Fächer richtig, sind die früheren Fehler Ziehungen aus ihm. Dann bleibt die grösste von $k$
Abweichungen mit der Wahrscheinlichkeit $\hat F(b)^k$ im Band, und diese Grösse ist, über alle möglichen Daten
gesehen, gleichverteilt. Liegt $p_h$ nahe bei 1, ist das Band unwahrscheinlich breit, der Fächer also zu eng; nahe
bei 0 ist er zu weit. Der zweiseitige Test auf dem üblichen 5-Prozent-Niveau verwirft nur, was in einen der beiden
äussersten 2,5-Prozent-Bereiche fällt. Er ist eine Näherung: Die Startjahre überlappen sich und sind nicht ganz
unabhängig. Er ist aber der direkteste Vergleich, den die Daten erlauben, und er nimmt die Zahl der Startjahre ernst
(bei $h = 7$ und $8$ nur zwei).

Zwei Vergleiche, weil das Band V-5.1 mehr enthält als die Simulation. Seine Paare rechnen mit dem Recht von damals,
und die Fassungen von 2016 und 2018 kannten die STAF noch nicht: Beim Start 2015 senkt das Recht von damals die
Einnahmen ohne Kapitalertrag 2025 um 6,63 Prozentpunkte. Die Simulation schliesst Gesetzesänderungen aus
([Entscheid L-4.1](L-4-stochastische-projektion.md#l-4-1)); ihr fairer Massstab sind die Fehler des Modells mit dem
Wissen von damals und dem Recht von heute (Test b, `law = later`,
[Entscheid V-3.3](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-3)). Das Band V-5.1 wird trotzdem verlangt, wo es
keine Gesetzesänderung trägt: beim Fonds und bei den Ausgaben. Den Horizont 1 kannten die Fassungen des BSV zur
Hälfte, weil sie im Sommer nach dem Startjahr erschienen ([Entscheid V-3.2](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2));
dort ist das Band schmaler, als es eine Prognose ohne dieses Wissen hätte.

Ergebnis für «BFS Referenz» ($p_h$ für $h = 2$ bis $8$, 2027–2033; `validation/prognosen/stochastik.json`, Schlüssel
`band_check`):

| Vergleich | Grösse | $p_2$ bis $p_8$ | vereinbar |
|---|---|---|---|
| Band V-5.1 | Fonds | 0,75; 0,52; 0,58; 0,54; 0,64; 0,90; 0,95 | ja |
| Band V-5.1 | Ausgaben (Preise 2025) | 0,25; 0,55; 0,48; 0,55; 0,48; 0,65; 0,59 | ja |
| Band V-5.1 | Umlageergebnis (gezeigt) | 0,92; 0,99; 1,00; 1,00; 1,00; 1,00; 1,00 | ab $h = 3$ nein |
| Recht von heute | Fonds | 0,67; 0,41; 0,19; 0,32; 0,41; 0,41; 0,47 | ja |
| Recht von heute | Umlageergebnis | 0,61; 0,85; 0,66; 0,89; 0,81; 0,88; 0,82 | ja |
| Recht von heute | Ausgaben | 0,05; 0,12; 0,39; 0,50; 0,39; 0,67; 0,54 | ja |

Die halbe Breite des 90-Prozent-Fächers des Fonds ist 2030 23,9 Prozentpunkte einer Jahresausgabe (Band 19,0), 2033
43,4 (Band 58,5). Beim Umlageergebnis ist das Band V-5.1 ab 2028 deutlich breiter als der Fächer; das ist die STAF.
Mit dem Recht von heute passt auch das Umlageergebnis.

Die Rückrechnung zeigt, warum es den Rest braucht ([Entscheid L-4.2](L-4-stochastische-projektion.md#l-4-2)). Lohn,
Teuerung und Rendite allein legen das Eingetretene in 37 Prozent der 120 Paare in den 80-Prozent-Fächer und in 48
Prozent in den 90-Prozent-Fächer; beim Umlageergebnis in 20 und 27, bei den Ausgaben in 13 und 23 Prozent. Sie erklären
die früheren Fehler also nicht. Mit dem Rest sind es 72 und 83 Prozent (Fonds 80 und 97, Ausgaben 93 und 100,
Umlageergebnis 47 und 67, Einnahmen 67 und 67). Diese zweite Zahl ist keine unabhängige Prüfung, weil der Rest aus
denselben Fehlern geschätzt ist; sie zeigt nur, dass die Eichung trifft.

Der Median des Fonds liegt 2030 2,0, 2040 4,4, 2050 6,8 und 2070 5,7 Prozentpunkte unter dem Szenario und 2100 3,0
darüber; die Toleranz von Regel 5 ist 2030 2,2 und 2050 14 Prozentpunkte. Ein Teil ist Zufall der Simulation, ein Teil
kommt aus Regeln, die nicht symmetrisch wirken: Die Renten folgen der Teuerung mit dem Mischindex und Schwellen
([Entscheid C-4.1](C-4-rentenanpassung.md#c-4-1)), und ein Fonds mit schwankender Rendite wächst im Median langsamer
als mit fester (rund $\sigma^2/2$, 0,1 Prozent im Jahr). «Fonds leer» liegt im Median 2048, im Szenario 2049.

**Quellen:**

- Die Fassungen des BSV und die Betriebsrechnung von [V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1):
  `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2022`, `bsv_fp_2024_vernehmlassung`.
- `alho_spencer_2005` (Alho, Spencer 2005), Fundstelle: Kapitel zu Prognosefehlern als Mass der Unsicherheit.

**Verworfene Alternativen:**

- Test auf 10 Prozent (5 bis 95 Prozent), wie im ersten Entwurf dieses Entscheids: strenger, als üblich; beim Fonds
  2033 ($p_8 = 0{,}955$) läge das Band knapp darüber, getragen von zwei Startjahren mit der STAF.
- Nur die Abdeckung in der Rückrechnung: Die Paare überlappen sich, und mit dem Rest ist sie nicht unabhängig.
- Den Fächer so weit machen, dass er auch das Umlageergebnis des Bandes V-5.1 trifft: Er trüge dann
  Gesetzesänderungen in sich, die L-4.1 ausschliesst.

**Wirkung:** Keine auf den Basisfall. Ergebnis für «BFS Referenz» (1000 Läufe): Fonds leer im Median 2048, mit 80
Prozent Wahrscheinlichkeit zwischen 2037 und nach 2130; in 29 Prozent der Läufe ist der Fonds bis 2130 nie negativ.
Wahrscheinlichkeit, dass der Fonds 2040 unter 50 Prozent einer Jahresausgabe liegt: 61 Prozent; dass er 2050 unter 0
liegt: 54 Prozent. Fächer des Fonds (Perzentile 10, 50 und 90, Prozent einer Jahresausgabe): 2030 70, 87 und 107; 2040
−40, 31 und 118; 2050 −147, −11 und 154. Am meisten trägt der Rest zur Breite bei, danach Reallohn, Einwanderungen
und Rendite: Allein schwankend gibt der Rest dem 80-Prozent-Fächer des Fonds 2040 eine Breite von 139 Prozentpunkten,
der Reallohn 45, die Einwanderungen 41, die Rendite 35, die Teuerung 22, die Lebenserwartung der Frauen 13
(`drivers` in der Datei). Mit «BFS tief» ist der Fonds im Median 2040 leer (80 Prozent: 2036 bis 2057), mit «BFS hoch»
in 69 Prozent der Läufe bis 2130 nie.

**Im Modell:** `band_check`, `bands_of_v_5_1`, `band_of_today`, `hindcast_coverage`, `drivers` und `COMPATIBLE` in
`src/ahv_model/stochastic.py`; Schlüssel `band_check`, `hindcast`, `median_gap` und `drivers` in
`validation/prognosen/stochastik.json`; frühere Fehler in `validation/prognosen/stochastik_fehler.csv`.

**Regler:** nein.

**Geprüft:** `tests/test_stochastic.py`, Tests `test_the_fan_agrees_with_the_band_of_earlier_forecasts`,
`test_the_median_lies_near_the_scenario`, `test_the_fan_widens_with_the_horizon` und
`test_the_file_of_past_errors_is_what_test_b_gives`.

**Festgelegt von:** der KI (Claude).

<a id="l-4-6"></a>

## L-4.6 Darstellung auf der Webseite

**Frage:** Wie zeigt die Webseite den Fächer und die Wahrscheinlichkeiten?

**Entscheid:** Ein Schalter «Unsicherheit (Monte-Carlo)» im Rechner und auf «Szenarien» zeigt den Fächer um das
Szenario, abgestuft nach Perzentilen, und Kennzahlen zu «Fonds leer»; jede Wahrscheinlichkeit steht mit
«unter den Annahmen des Modells» und Verweis auf die Methode.

1. Der Schalter ist vorgegeben aus. Der Fächer liegt um die Linie des Szenarios («BFS Referenz», «BFS tief», «BFS
   hoch»; auf «Szenarien» um das Szenario, von dem der Satz abweicht), mit drei Flächen: 90 Prozent der Läufe
   (Perzentile 5 bis 95), 80 Prozent (10 bis 90) und die Hälfte (25 bis 75).
2. Es gibt ihn für den Fonds und das Umlageergebnis in Prozent der Ausgaben und für das Umlageergebnis und die
   Ausgaben in Franken zu Preisen von 2025.
3. Unter der Grafik: «Fonds leer» im Median und mit 80 Prozent Wahrscheinlichkeit, die Wahrscheinlichkeit eines
   Fonds unter 50 Prozent 2040 und unter 0 Prozent 2050, je mit «(unter den Annahmen des Modells, Methode)».
4. Eigene Einstellung: Der Knopf «Fächer für meine Einstellung rechnen» rechnet 200 Läufe im Browser, in Schritten,
   mit Fortschritt und «Abbrechen»; abgebrochen zeigt er die bis dahin gerechneten Läufe. Der Fächer gilt nur für die
   Einstellung, für die er gerechnet ist; sonst sagt ein Hinweis, dass er nur für das Szenario gilt.
5. Das Band früherer Prognosen bleibt daneben und lässt sich zugleich zeigen. Die Seite «Fragen» und der Kasten
   «Woher?» erklären den Fächer in Worten.

**Begründung:** Die Social Security Trustees zeigen ihre Simulation ebenso: Median und die Bereiche, in denen 80 und
95 Prozent der Läufe liegen, je Jahr über alle Läufe, nicht einzelne Läufe. Drei Flächen statt einer zeigen, dass die
Mitte wahrscheinlicher ist als der Rand. Vorgegeben aus ist der Schalter, weil die Szenarien der Ämter die erste
Ansicht bleiben; der Fächer ist eine Ergänzung mit Bedingungen, und wer ihn einschaltet, liest den Hinweis dazu. Der
Zusatz bei jeder Zahl verlangt [Entscheid L-4.1](L-4-stochastische-projektion.md#l-4-1).

Für eine eigene Einstellung rechnet das Modell selbst im Browser, wie jeden Lauf des Rechners; die Prozesse kommen aus
der gespeicherten Datei, die Messreihen braucht der Browser nicht. Ein Lauf dauert dort 0,05 bis 0,2 Sekunden, 200
Läufe also 10 Sekunden bis eine Minute (auf einem Laptop gemessen: 13 Sekunden). 200 Läufe bestimmen eine Wahrscheinlichkeit auf höchstens 3,5 Prozentpunkte genau; die
Überschrift der Kennzahlen nennt die Zahl der Läufe. Gerechnet wird in Schritten zu fünf Läufen, damit die Seite den
Fortschritt zeigen und abbrechen kann, ohne das Modell neu zu laden.

**Quellen:**

- `ssa_trustees_2025_stochastisch` (Social Security Trustees 2025, Anhang VI.E), Fundstelle: Abschnitt 3
  «Stochastic Results» (Median, 80- und 95-Prozent-Bereich je Jahr).

**Verworfene Alternativen:**

- Fächer immer an: mischte die Szenarien der Ämter mit Wahrscheinlichkeiten des Modells, ohne dass man es wählt.
- 1000 Läufe im Browser: mehrere Minuten.
- Fächer der Szenarien auch für eigene Einstellungen zeigen: Er gehörte zu einem anderen Pfad.
- Einzelne Läufe als dünne Linien: zeigen Zufall, keine Wahrscheinlichkeit.

**Wirkung:** Kein Rechenwert ändert sich; der Export hat einen neuen Schlüssel `stochastic` (Datei `laeufe.json`).

**Im Modell:** `src/ahv_model/web_stochastic.py` (`for_site`, `fan_start_json`, `fan_step_json`, `fan_result_json`);
Schlüssel `stochastic` in `web_export.site_data`; Zeichen der Art `w` in den Texten (`web/build.py`, Methode
`simulation_number`); Webseite
`web/static/js/faecher.js`, Zeichnung in `web/static/js/grafik.js`, Rechnung in `web/static/js/rechen-worker.js` und
`web/static/js/rechenkern.js`, Einbau in `web/static/js/rechner.js` und `web/static/js/szenarien.js`; Texte
`faecher.*` in `web/texts/de/ui.yaml`, `web/texts/de/herkunft.md` und `web/texts/de/pages/fragen.md`.

**Regler:** nein; der Schalter wählt nur die Darstellung.

**Geprüft:** `tests/test_stochastic.py`, Tests `test_the_site_carries_the_fan_of_every_official_scenario` und
`test_the_browser_fan_is_the_simulation_with_the_stored_processes`.

**Festgelegt von:** der KI (Claude).
