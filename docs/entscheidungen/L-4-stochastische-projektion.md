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

**Entscheid:** Acht Annahmen schwanken um den Pfad des Szenarios: Geburtenziffer, Lebenserwartung der Männer und
der Frauen, Ein- und Auswanderungen, Reallohn, Teuerung und reale Rendite; die Lebenserwartung als
Zufallsweg, die übrigen als AR(1), mit eigenem Mittelwert je Lauf.

1. AR(1): $x_k(t) = m_k + \varphi_k\,(x_k(t-1) - m_k) + \sigma_k\,\varepsilon_k(t)$ mit $x_k(2025) = 0$. Die
   Abweichung ist bei der Geburtenziffer in Kindern je Frau, bei Lohnwachstum, Teuerung und Rendite ein Anteil pro
   Jahr; Ein- und Auswanderungen werden mit $e^{x_k(t)}$ multipliziert.
2. Lebenserwartung: $x_k(t) = x_k(t-1) + m_k + \sigma_k\,\varepsilon_k(t)$ in Jahren, bis zum letzten Jahr vor den
   festen Rückgangsraten der Sterblichkeit (2075); danach bleibt die Abweichung.
3. Der Mittelwert $m_k$ wird je Lauf aus $N(0, s_k^2)$ gezogen; $s_k$ ist der Standardfehler des Mittelwerts der
   Messreihe.
4. Die Zufallszahlen $\varepsilon(t)$ sind normalverteilt, von Jahr zu Jahr unabhängig und zwischen den Grössen
   korreliert ([Entscheid L-4.3 (Schätzung aus den Messreihen)](L-4-stochastische-projektion.md#l-4-3)).
5. Das Basisjahr bleibt gemessen. Das reale Wachstum der Mehrwertsteuer schwankt mit dem Reallohn.
6. Alle anderen Annahmen bleiben auf dem Pfad des Szenarios, auch Strukturfaktor, Erwerbsquoten und Recht.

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

**Verworfene Alternativen:**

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

**Im Modell:** `PROCESSES`, `draw` und `perturbed` in `src/ahv_model/stochastic.py`; Parameter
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
5. Der Code schätzt bei jedem Lauf neu aus `validation/reference/stochastik_messreihen.csv`; die Werte unten sind
   die des heutigen Stands.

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

**Entscheid:** An drei Dingen: am Band früherer Prognosen bis 2033, an einer Rückrechnung ab 2015 und am Median.

1. Band früherer Prognosen (V-5.1): Je Horizont 2026–2033 muss die Wahrscheinlichkeit, dass die grösste von $k$
   unabhängigen Abweichungen des Fächers innerhalb des Bandes bleibt, zwischen 5 und 95 Prozent liegen ($k$: Zahl der
   Startjahre des Bandes bei diesem Horizont). Dann ist der Fächer mit dem Band vereinbar.
2. Rückrechnung: Die Prognosen der Startjahre 2015, 2017, 2019, 2021 und 2023 mit dem Wissen von damals und dem Recht
   von heute ([Entscheid V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1)) schwanken mit Lohn, Teuerung und
   Rendite; gezählt wird, wie oft das Eingetretene im 80- und im 90-Prozent-Fächer liegt.
3. Median: Der Median des Fonds liegt bis 2050 höchstens 5 Prozentpunkte der Ausgaben neben dem Szenario.

**Begründung:** Wird folgen mit dem Ergebnis der Prüfung.

**Quellen:** die Fassungen des BSV und die Betriebsrechnung von [V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1).

**Verworfene Alternativen:** Werden folgen.

**Wirkung:** Wird folgen.

**Im Modell:** `scripts/stochastik.py`.

**Regler:** nein.

**Geprüft:** `tests/test_stochastic.py`.

**Festgelegt von:** der KI (Claude).

<a id="l-4-6"></a>

## L-4.6 Darstellung auf der Webseite

**Frage:** Wie zeigt die Webseite den Fächer und die Wahrscheinlichkeiten?

**Entscheid:** Ein Schalter «Unsicherheit (Monte-Carlo)» im Rechner und auf «Szenarien» zeigt den Fächer um das
Szenario, abgestuft nach Perzentilen, und Kennzahlen zu «Fonds leer»; jede Wahrscheinlichkeit steht mit
«unter den Annahmen des Modells» und Verweis auf die Methode.

**Begründung:** Wird folgen.

**Quellen:** keine amtliche Quelle.

**Verworfene Alternativen:** Werden folgen.

**Wirkung:** Wird folgen.

**Im Modell:** Webseite (wird folgen).

**Regler:** nein.

**Geprüft:** Wird folgen.

**Festgelegt von:** der KI (Claude).
