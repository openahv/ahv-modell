# L-4 Stochastische Projektion

Teil von [L Langfrist und Szenarien](README.md#l-langfrist-und-szenarien). Begriffe: [Begriffe und
Abkürzungen](README.md#begriffe). Das BFS und das BSV veröffentlichen Szenarien, aber keine Wahrscheinlichkeiten.
Diese Entscheide legen fest, wie OpenAHV trotzdem sagt, wie wahrscheinlich ein Ergebnis ist: mit einer
Monte-Carlo-Simulation um den Pfad eines Szenarios, deren Wahrscheinlichkeiten nur unter den Annahmen des Modells
gelten. Sie ergänzen das Band früherer Prognosen ([V-5 Bandbreite früherer
Prognosen](V-5-bandbreite-frueherer-prognosen.md)) und die Sensitivität ([L-3 Sensitivität und
Unsicherheit](L-3-sensitivitaet-und-unsicherheit.md)).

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
erfunden und machte das Modell politisch ([Entscheid L-1.4 (Geltende Ordnung ohne
Reformen)](L-1-szenarien-und-rechtsstand.md#l-1-4)).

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
(geschrieben von `scripts/stochastik.py`) und in [Entscheid L-4.5 (Prüfung des
Fächers)](L-4-stochastische-projektion.md#l-4-5).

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
der Frauen, Ein- und Auswanderungen, Reallohn, Teuerung, Rendite), dazu zwei Reste für die Fehler früherer Prognosen,
einer bei den Renten und einer bei den Beiträgen.

1. AR(1): $x_k(t) = m_k + \varphi_k\,(x_k(t-1) - m_k) + \sigma_k\,\varepsilon_k(t)$ mit $x_k(2025) = 0$. Die
   Abweichung ist bei der Geburtenziffer in Kindern je Frau, bei Lohnwachstum, Teuerung und Rendite ein Anteil pro
   Jahr; Ein- und Auswanderungen werden mit $e^{x_k(t)}$ multipliziert.
2. Lebenserwartung: $x_k(t) = x_k(t-1) + m_k + \sigma_k\,\varepsilon_k(t)$ in Jahren, bis zum letzten Jahr vor den
   festen Rückgangsraten der Sterblichkeit (2075); danach bleibt die Abweichung.
3. Der Mittelwert $m_k$ wird je Lauf aus $N(0, s_k^2)$ gezogen; $s_k$ ist der Standardfehler des Mittelwerts der
   Messreihe.
4. Die Zufallszahlen $\varepsilon(t)$ sind normalverteilt, von Jahr zu Jahr unabhängig und zwischen den Grössen
   korreliert ([Entscheid L-4.3 (Schätzung aus den Messreihen)](L-4-stochastische-projektion.md#l-4-3)).
5. Reste: $r(t) = \delta \cdot \min(t - 2025, H)$ mit $\delta \sim N(0, s_r^2)$ je Lauf, als Faktor $e^{r(t)}$ auf die
   Renten ($H = 8$, bis 2033) und auf die Beiträge ($H = 12$, bis 2037), je über den Kalibrierungsfaktor. Danach bleibt
   der Rest stehen. Die zwei Steigungen werden zusammen gezogen, mit dem Zusammenhang $r$ der früheren Fehler beider
   Seiten ([Entscheid L-4.3](L-4-stochastische-projektion.md#l-4-3)): $\delta_1 = s_1 z_1$ und
   $\delta_2 = s_2\,(r\,z_1 + \sqrt{1 - r^2}\,z_2)$.
6. Das Basisjahr bleibt gemessen. Das reale Wachstum der Mehrwertsteuer schwankt mit dem Reallohn, der Schuldzins eines
   aufgebrauchten Fonds mit der Rendite ([Entscheid D-2.5 (Negativer Fonds)](D-2-fonds-und-anlageergebnis.md#d-2-5)).
7. Weicht die Lebenserwartung ab, ist der Wächter nach 2075 im Lauf aus; es gilt die Sterblichkeit, die das Modell
   rechnet.
8. Alle anderen Annahmen bleiben auf dem Pfad des Szenarios, auch Strukturfaktor, Erwerbsquoten und Recht.

Punkt 5 gilt ab Version 2.0 in dieser Form. Ein früherer Stand derselben Version hatte nur den Rest auf den Renten und
begründete das damit, dass die Fehler aus den Ausgaben gekommen seien. Das war falsch: Bei den Beiträgen lagen die
früheren Prognosen gut doppelt so weit daneben ([Entscheid L-4.3](L-4-stochastische-projektion.md#l-4-3)).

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
- **Zwei Reste für die Fehler früherer Prognosen:** Lohn, Teuerung und Rendite allein erklären nicht, wie weit frühere
  Prognosen daneben lagen ([Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5)). Darin stecken Grössen, die die
  Simulation nicht schwanken lässt (bei den Ausgaben etwa Neurenten und Strukturfaktor, bei den Beiträgen Beschäftigung
  und Struktur der Löhne), und Fehler der Modelle selbst. Beide Seiten der Rechnung haben solche Fehler, darum hat jede
  ihren eigenen Rest. Früher traten sie zusammen auf: Zu hohe Ausgaben und zu tiefe Beiträge kamen in denselben
  Prognosen vor. Darum werden die zwei Reste zusammen gezogen. Was Löhne, Preise und Rentenbeträge an den früheren
  Fehlern erklären, ist herausgerechnet, damit es nicht doppelt zählt
  ([Entscheid L-4.3](L-4-stochastische-projektion.md#l-4-3)). Die europäischen stochastischen Bevölkerungsprognosen messen
  die Unsicherheit ebenfalls an den Fehlern früherer Prognosen (Alho und Spencer 2005). Die Fehler wuchsen etwa im
  Verhältnis zum Horizont, wie eine falsche Steigung, nicht wie ein Zufallsweg; darum ist jeder Rest eine zufällige
  Steigung je Lauf. Wie lange er wächst, sagen die Fehler selbst: Bei den Ausgaben waren sie nach mehr als acht Jahren
  nicht grösser als nach acht, bei den Beiträgen wuchsen sie weiter. Grenze: Der Rest der Beiträge ändert die Renten nicht.
  In Wirklichkeit bekäme später mehr Renten, wer mehr Beiträge zahlt; weit in der Zukunft ist der Fächer darum eher zu
  breit.
- **Wächter der Lebenserwartung:** Im Szenario «hoch» liegt die Lebenserwartung nahe an der Untergrenze der
  Sterblichkeit. Dort halten die festen Rückgangsraten eine grosse Abweichung bis 2130 nicht ganz, und der Wächter
  ([Entscheid A-3.8](A-3-nach-dem-amtlichen-horizont.md#a-3-8)) bräche 9 von 1000 Läufen ab, in «Referenz» und «tief»
  keinen (`guard_stops` in der Datei). Der Wächter schützt vor unstimmigen Eingaben von Hand; die Läufe der Simulation
  sind stimmig gebaut. Das Modell rechnet auch dort gültig: Die Sterblichkeit bleibt zwischen ihren Grenzen, nur
  trifft die Lebenserwartung nach 2075 die gezogene Abweichung nicht mehr ganz. Solche Läufe wegzulassen, schnitte den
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

- Ohne Reste: Der Fächer wäre bei Umlageergebnis und Ausgaben viel enger als die früheren Fehler.
- Nur ein Rest auf den Renten: Der Fächer wäre beim Umlageergebnis enger, als die früheren Fehler es erlauben (2 von 7
  Vergleichen verfehlt, auf der strengeren Schwelle 4, [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5)).
- Den Rest der Renten grösser wählen, bis auch das Umlageergebnis passt: Er trüge dann Fehler der Beiträge, und die
  Ausgaben schwankten stärker als je beobachtet.
- Reste als Zufallsweg: Sie wären im ersten Jahr zu breit (die früheren Fehler wuchsen linear, nicht mit der Wurzel).
- Reste ohne Ende wachsen lassen: eine Annahme ohne Erfahrung.
- Der Rest der Beiträge über den Strukturfaktor: Er hätte auch die Neurenten verändert, für die die Fehler schon im Rest
  der Renten stecken.
- Lebenserwartung als AR(1) mit Rückkehr zum Pfad: Eine Abweichung verschwände wieder, als ginge ein Fortschritt der
  Medizin verloren; das widerspricht Lee und Carter.
- Sterblichkeit je Alter nach Lee-Carter: Das Modell steuert über die Lebenserwartung bei Geburt (A-2.3); ein zweites
  Sterbemodell daneben hiesse eine Formel zweimal ([Entscheid G-3.1 (Ein
  Rechenkern)](G-3-technik-und-aufbau.md#g-3-1)).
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

**Im Modell:** `PROCESSES`, `RESIDUALS`, `RESIDUAL_FACTORS`, `GUARD`, `draw` und `perturbed` in
`src/ahv_model/stochastic.py`; Parameter `pension_calibration`, `contribution_calibration`,
`life_expectancy_tolerance_after_steering`, `total_fertility_rate`, `life_expectancy_at_birth_men`,
`life_expectancy_at_birth_women`, `life_expectancy_shift_men`, `life_expectancy_shift_women`, `immigration`,
`emigration`, `real_wage_growth`, `vat_real_growth`, `inflation`, `fund_real_return`; Kapitel «Unsicherheit», @eq-ar1
und @eq-zufallsweg.

**Regler:** nein; die Prozesse sind Teil der Methode. Wer andere Pfade will, stellt das Szenario oder die eigene
Einstellung ein; der Fächer liegt dann um diesen Pfad.

**Geprüft:** `tests/test_stochastic.py`: Ohne Zufall gleich dem Szenario; das Basisjahr bleibt; die Lebenserwartung
hält den Wächter; der Fächer wird mit dem Horizont breiter; jeder Rest bewegt nur seine Seite der Rechnung, wächst bis zu
seinem letzten Horizont und bleibt dann stehen.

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
2. Die reale Rendite misst nur das Geld, das wirklich angelegt ist, auf derselben Grundlage wie das Modell
   ([Entscheid D-2.3](D-2-fonds-und-anlageergebnis.md#d-2-3) und [D-2.6](D-2-fonds-und-anlageergebnis.md#d-2-6)):
   Anlageergebnis ohne den Zins der IV, geteilt durch das Kapital des Vorjahres ohne die Schuld der IV und ohne das Geld im
   laufenden Betrieb, plus das halbe Umlageergebnis, nach Abzug der Teuerung.
3. Beim Zufallsweg der Lebenserwartung kommt $\sigma$ aus Differenzen über fünf Jahre.
4. Mögliche Paare: Lebenserwartung Männer–Frauen, Einwanderungen–Auswanderungen, Einwanderungen–Reallohn,
   Reallohn–Teuerung, Teuerung–Rendite, Reallohn–Rendite.
5. Die Reste: $s_r^2 = \sum e^2 / \sum h^2$ über die Fehler $e$ früherer Prognosen der Ausgaben und der Beiträge bis zum
   Horizont $H$. Es zählen die Fehler, die bleiben, wenn man in die alte Prognose die eingetretenen Löhne, Preise und
   Rentenbeträge einsetzt. Ihr Zusammenhang ist gleich gemessen, also ebenfalls um null:
   $r = \sum e_a e_c \big/ \sqrt{\sum e_a^2 \sum e_c^2}$ über die gemeinsamen Paare von Startjahr und Horizont bis $h = 8$.
6. Startjahre: jedes zweite Jahr, zehn im Ganzen. 2015 bis 2023 aus dem Modell mit dem Wissen von damals und dem Recht
   von heute (Test b), 2004, 2007, 2009, 2011 und 2013 aus den Fassungen des BSV von damals. Deren letztes Zieljahr ist
   bei den Ausgaben 2023 (danach wirkt die AHV 21), bei den Beiträgen 2019 (danach die STAF).
7. Wie lange ein Rest wächst: $s_r$ aus den ersten acht Jahren sagt voraus, wie gross die Fehler danach wären, wenn der
   Rest stehen bliebe und wenn er weiter wüchse. Was im Logarithmus näher am quadratischen Mittel der Fehler liegt, gilt;
   wächst er weiter, dann bis zum letzten Horizont mit zwei Startjahren, und $s_r$ kommt aus allen Paaren bis dahin.
8. Der Code schätzt aus `validation/reference/stochastik_messreihen.csv` und
   `validation/prognosen/stochastik_rest.csv`; die Werte unten sind die des heutigen Stands.

Punkte 5 bis 7 gelten ab Version 2.0 in dieser Form. Frühere Stände derselben Version schätzten nur einen Rest auf den
Ausgaben aus fünf Startjahren und zogen die Varianz ab, die Lohn, Teuerung und Rendite in der Simulation haben
($s_r$ 0,0059, davor ohne Abzug 0,0066).

| Grösse | Jahre | $\varphi$ (Standardfehler) | $\sigma$ | $s$ (Mittelwert) |
|---|---|---|---|---|
| Geburtenziffer (Kinder je Frau) | 1980–2025 | 0,958 (0,082) | 0,036 | 0,128 |
| Lebenserwartung Männer (Jahre) | 1970–2022 | Zufallsweg | 0,189 | 0,026 je Jahr |
| Lebenserwartung Frauen (Jahre) | 1970–2022 | Zufallsweg | 0,173 | 0,024 je Jahr |
| Einwanderungen (Logarithmus) | 1981–2025 | 0,779 (0,093) | 0,101 | 0,069 |
| Auswanderungen (Logarithmus) | 1981–2025 | 0,893 (0,069) | 0,055 | 0,077 |
| Reallohn (Anteil) | 1994–2025 | 0,149 (0,189) | 0,0092 | 0,0019 |
| Teuerung (Anteil) | 1994–2025 | 0,354 (0,174) | 0,0086 | 0,0024 |
| Reale Rendite des angelegten Geldes (Anteil) | 1994–2025 | 0 (geschätzt −0,145; 0,184) | 0,065 | 0,0117 |
| Rest der Renten (Logarithmus) | 2004–2025 (68 Paare) | Steigung bis 2033 | – | 0,0038 je Jahr |
| Rest der Beiträge (Logarithmus) | 2004–2025 (78 Paare) | Steigung bis 2037 | – | 0,0092 je Jahr |

Korrelationen der Zufallszahlen: Lebenserwartung Männer–Frauen 0,69 (52 Jahre); Reallohn–Teuerung −0,87,
Teuerung–Rendite −0,61, Reallohn–Rendite 0,43 (je 31 Jahre). Zusammenhang der zwei Reste −0,69 (66 gemeinsame Paare). Nicht gesichert und darum null:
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
  Zeit tiefer Teuerung, wie sie das BSV mit 1 Prozent annimmt. Als Probe: Auf dem ganzen Kapital gerechnet ist die
  mittlere reale Rendite 1995–2023 1,97 Prozent. Das BSV begründet seine 2 Prozent mit genau diesen Jahren. Die Simulation
  braucht das Mittel nicht, sie nimmt nur die Schwankung.
- **Beharrung zwischen 0 und 0,99:** Ein negativer Wert hiesse, dass ein gutes Jahr ein schlechtes nach sich zieht;
  dafür gibt es keinen Mechanismus, und die Schätzung bei der Rendite (−0,15) ist nicht von null verschieden. Über 0,99
  wäre der Prozess praktisch ein Zufallsweg ohne Rückkehr.
- **Zufallsweg aus Differenzen über fünf Jahre:** Die jährlichen Gewinne der Lebenserwartung sind negativ
  autokorreliert (Männer −0,46): Auf ein schlechtes Jahr wie 2015 oder 2020 folgt ein gutes. Diese Schwankung kehrt
  sich um und gehört nicht in einen Zufallsweg. Über fünf Jahre gemessen fällt sie weg; die Streuung sinkt bei den
  Männern von 0,27 auf 0,19 Jahre.
- **Korrelationen nur mit Mechanismus und Nachweis:** Aus 31 Jahren lassen sich nicht 28 Korrelationen verlässlich
  schätzen; zufällig grosse Werte gäbe es sicher (etwa Einwanderungen und Rendite −0,4, ohne bekannten Grund). Darum
  sind nur Paare zugelassen, die ein bekannter Mechanismus verbindet, und nur, wenn der Test nach Fisher sie sichert.
  Reallohn und Teuerung: Die Nominallöhne werden im Voraus verhandelt, eine unerwartete Teuerung senkt darum den
  Reallohn. Teuerung und Rendite: Eine unerwartete Teuerung senkt reale Renditen (2022). Reallohn und Rendite: die
  Konjunktur. Lebenserwartung: gemeinsame Ursachen der Sterblichkeit.
- **Reste aus alten Fassungen des BSV:** Fünf Startjahre aus einem Jahrzehnt sind wenig. Für frühere Startjahre kann
  das Modell selbst nicht rechnen, weil die Szenarien des BFS vor 2015 nicht nach Einzelalter vorliegen ([Entscheid
  V-1.5](V-1-grundsaetze.md#v-1-5)). Das BSV hat aber Finanzperspektiven seit 2008 im Archiv, und die Botschaft vom
  21.12.2005 enthält eine Tabelle mit der Abrechnung 2004. Eine Fassung mit der Abrechnung 2005 oder 2006 mit Werten
  für jedes Jahr fand sich nicht. Die Fassungen dazwischen (Abrechnung 2008, 2010, 2012, 2014) teilen fast alles mit
  ihren Nachbarn; mit ihnen wären die Steigungen der ersten acht Jahre 0,0034 statt 0,0038 (Ausgaben) und 0,0075 statt
  0,0085 (Beiträge).
- **Löhne, Preise und Rentenbeträge einsetzen statt abziehen:** Die Fassungen vor 2015 nahmen 1,5 bis 2 Prozent
  Teuerung an; eingetreten ist fast keine. So lag die Fassung 2008 bei den Ausgaben 2023 um 25,5 Prozent zu hoch, mit
  den eingetretenen Löhnen, Preisen und Renten aber nur um 2,1 Prozent. Dieser Teil trifft Renten und Löhne zugleich
  und hebt sich in Prozent der Ausgaben zu einem guten Teil auf; als Faktor allein auf die Renten machte er den Fächer
  falsch breit. Die bisherige Formel (Varianz abziehen) hätte ihn dort gelassen und mit allen zehn Startjahren rund
  0,008 ergeben, weil sie annimmt, dass die Wirtschaftsannahmen von damals nur so weit daneben lagen, wie die
  Simulation schwankt.
- **Wie eingesetzt wird:** Beim Modell läuft dieselbe Prognose noch einmal, mit der eingetretenen Teuerung, dem
  eingetretenen Reallohn und den Minimalrenten der Verordnungen; der Strukturfaktor von damals bleibt. Bei den
  Fassungen des BSV werden die Ausgaben mit dem Verhältnis der eingetretenen zur angenommenen Minimalrente umgerechnet
  und die Beiträge mit jenem der Löhne. Die angenommene Minimalrente nennt das BSV nicht; sie folgt aus seinen
  Annahmen zu Lohn und Preisen nach der Regel des Gesetzes, ohne Rundung auf 5 Franken. Am Modell ab 2015 geprüft,
  gibt dieser einfache Weg bei den Ausgaben bis Horizont 8 dasselbe wie der neue Lauf (Abweichung unter 0,1 Prozent).
- **Zwei Seiten:** In allen zehn Startjahren lagen die Ausgaben danach zu hoch, in acht von zehn die Beiträge zu tief,
  am stärksten bei den Fassungen 2005 und 2008, die mit den Bevölkerungsszenarien des BFS von 2000 und 2005 rechneten.
  Beide Fehler machten die Prognosen zu düster. Der Fächer bleibt trotzdem symmetrisch, aus demselben Grund wie das
  Band früherer Prognosen ([Entscheid V-5.1](V-5-bandbreite-frueherer-prognosen.md#v-5-1)). Die Steigungen der zwei
  Seiten hängen darum zusammen, um null gemessen mit $r$ = −0,69. Um den Mittelwert gemessen wären es nur −0,24. Diese
  Zahl gehört aber nicht zur Grösse der Reste, denn $s_r$ ist um null gemessen und enthält die gemeinsame Schieflage.
  Ein früherer Stand nahm die Zahl um den Mittelwert (damals −0,19), nannte den Zusammenhang nicht gesichert und zog die Reste unabhängig. Das unterschätzte den
  Fehler, auf den es ankommt: Beim Umlageergebnis lagen dieselben zehn Prognosen im quadratischen Mittel 0,93 Prozent der
  Ausgaben pro Jahr daneben, zwei unabhängige Reste geben 0,73.
- **Wie sicher der Zusammenhang ist:** Nicht sehr. Bei zehn Startjahren geben 3,7 Prozent aller zufälligen Vorzeichen
  einen so grossen Wert, bei fünf Bevölkerungsszenarien 12,5 Prozent. Kein einzelnes Startjahr trägt ihn (ohne je eines
  −0,64 bis −0,75). Einen belegten Grund haben wir nicht gefunden. Er bleibt trotzdem drin, weil er zur gemessenen Grösse
  der Reste gehört und nicht eine zusätzliche Annahme ist.
- **Zehn Startjahre, aber nur fünf Szenarien:** Hinter den zehn Startjahren stehen fünf Bevölkerungsszenarien des BFS
  (von 2000, 2005, 2010, 2015 und 2020). Prognosen mit demselben Szenario lagen ähnlich daneben. In der Rechnung mit
  unsicheren Schätzwerten zählen die Reste darum mit vier Freiheitsgraden und nicht mit neun (nach Satterthwaite 3,7 bei
  den Beiträgen und 4,3 bei den Renten).
- **Rendite nur auf dem angelegten Geld:** Das Darlehen an die IV trägt einen festen Zins, und das Geld im laufenden
  Betrieb trägt keinen. Ein früherer Stand teilte durch das ganze Kapital und mass darum eine zu ruhige Rendite (Streuung
  4,4 statt 6,4 Prozent). Eine Probe an den Geschäftsberichten von compenswiss zeigt, dass die neue Messung trifft: 2022
  sind es −12,4 Prozent (compenswiss −12,85), 2024 7,1 (7,33) und 2025 5,8 (6,34).
- **Wie lange die Reste wachsen:** Bei den Ausgaben waren die Fehler bei Horizont 9 bis 16 im quadratischen Mittel 2,7
  Prozent; stehen gebliebene gäben 3,0, weiter gewachsene 4,5 Prozent. Der Rest bleibt also nach acht Jahren stehen.
  Bei den Beiträgen waren es bei Horizont 9 bis 12 10,2 Prozent; stehen gebliebene gäben 6,8, weiter gewachsene 8,7.
  Er wächst also weiter, bis Horizont 12.
- **Wie viel an der Fassung von 2005 hängt:** Bei den Beiträgen viel. Ohne sie wäre der Rest der Beiträge 0,0057 statt
  0,0092 je Jahr und wüchse nur bis 2035. Bei den Ausgaben änderte sich nichts. Die Fassung von 2005 rechnete im
  Basisszenario mit festen Quoten der Beitragszahlenden und dem Bevölkerungsszenario von 2000, einfacher als heute.
  Sie bleibt trotzdem drin: Sie war die amtliche Prognose, und einen grossen Fehler wegzulassen, weil er gross ist,
  machte den Fächer zu eng. [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5) zeigt darum auch den Fächer mit
  Resten, die nur bis 2033 wachsen, und mit Resten allein aus dem Modell.
- **Reihenfolge der Arbeit:** Startjahre, Fehlermass, Formel und die Regel in Punkt 7 standen für den Rest der
  Ausgaben fest, bevor ein Fehler gerechnet war (Commit «Rechenplan vor der Rechnung»). Der Rest der Beiträge kam
  danach dazu, weil der Fächer mit dem kleineren Rest der Ausgaben allein die Prüfung beim Umlageergebnis verfehlte.
  Er folgt derselben Formel und derselben Regel, ohne eigene Wahl.
- **Kleine Rechtsänderungen in den alten Fehlern:** Zwei Änderungen bei den Ausgaben sind nicht herausgerechnet. 2008
  fielen Beiträge an Institutionen weg (293 auf 105 Mio. Franken, 0,6 Prozent der Ausgaben); das betrifft nur die
  Fassung von 2005, die späteren kannten es schon. 2011 stiegen die Hilflosenentschädigungen um 39 Mio. Franken (0,1
  Prozent). Beides ist klein gegen Fehler von 2 bis 5 Prozent.
- **Was doppelt bleibt:** Die Fehler der damaligen Bevölkerungsszenarien stecken in den Resten, und die Simulation
  lässt die Bevölkerung selbst auch schwanken. Allein gibt sie 2033 den Ausgaben eine Streuung von 0,5 und den
  Beiträgen von 2,0 Prozent, gegen 3,0 und 7,4 Prozent aus den Resten. Der Fächer ist dadurch bei den Beiträgen um
  rund 4 Prozent zu breit; das ist klein gegen die Unsicherheit der Reste selbst.
- **Unsicherheit der Parameter:** Die Standardfehler zeigen sie. Beim Reallohn ist die Beharrung 0,15 ± 0,19, also
  kaum bestimmt; bei der Geburtenziffer überschätzt die Kleinst-Quadrate-Schätzung in kurzen Reihen die Rückkehr zum
  Mittel eher (Verzerrung nach Kendall), die wahre Beharrung kann näher bei 1 liegen. Der eigene Mittelwert je Lauf
  ([Entscheid L-4.2](L-4-stochastische-projektion.md#l-4-2)) nimmt einen Teil dieser Unsicherheit auf. Wie viel breiter
  der Fächer wäre, wenn auch Beharrung und Schwankung je Lauf gezogen würden, steht in
  [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5).
- **Kurze Reihen:** Für Lohn, Teuerung und Rendite gibt es 31 Jahresschritte. Beginnen alle AR(1)-Reihen erst 2000 (25
  Schritte), ändert sich der Fächer kaum
  ([Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5)): Beim Reallohn ist die Beharrung 0,14 statt 0,15 und die
  Schwankung 0,0097 statt 0,0092. Die Wahl des ersten Jahres trägt das Ergebnis also nicht. Kurz ist die Reihe trotzdem:
  Was in diesen Jahren nicht vorkam, kennt der Fächer nicht.

**Quellen:**

- `bfs_geburten_geburtenziffer` (BFS, Lebendgeburten und Geburtenziffer), Fundstelle: Zeile 25 der Blätter
  «1960-1989» bis «2020-2025».
- `bfs_periodensterbetafeln_2023` (BFS, Periodensterbetafeln 2023), Fundstelle: Würfel px-x-0102020300_102,
  Beobachtungseinheit «Lebenserwartung (ex)», Alter «0 Jahre», 1970–2022.
- `bfs_wanderung_staatsangehoerigkeit` (BFS, Internationale Wanderung), Fundstelle: Spalten B und E, 1981–2025.
- `bfs_lohnindex_t39` (BFS, Tabelle T 39), Fundstelle: Blätter «2010-2025» und «1976-2009», Spalten E, H und L,
  1994–2025; Fussnoten 1 und 2.
- `bfs_ahv_finanzen` (BFS, Finanzen der AHV), Fundstelle: Zeilen «Anlageergebnis», «Umlageergebnis» und «Kapital»,
  1993–2025; «Total Ausgaben», «Beiträge Versicherte und Arbeitgebende» und «Übrige Einnahmen», 2004–2025.
- `bbl_2006_1957` (Botschaft zur 11. AHV-Revision vom 21.12.2005), Fundstelle: BBl 2006 S. 2041, Anhangtabelle 1
  (Abrechnung 2004, Ausgaben und Beiträge 2004–2020, Annahmen zu Lohn und Preis).
- `bsv_fp_2008` bis `bsv_fp_2015` (BSV, Finanzperspektiven der AHV 2008 bis 2015), Fundstelle: Hauptszenario der geltenden
  Ordnung, Spalten «Ausgaben» und «Beiträge und Regress» und Annahmen über die wirtschaftliche Entwicklung; die Zelle
  jedes Werts steht in `validation/reference/bsv_finanzperspektiven_fruehere.csv`.
- `bsv_svs_2026_ahv_renten_entwicklung` (BSV, Entwicklung der Renten), Fundstelle: Blatt «AHV_AVS_5.1», Zeile 4
  (Minimalrente 2004–2025).
- `bsv_svs_2026_ahv_finanzen` (BSV, Finanzen der AHV im Detail), Fundstelle: Blatt «AHV_AVS_2.2», Zeilen 29
  (Hilflosenentschädigungen 2010 und 2011) und 38 (Beiträge an Institutionen und Organisationen 2007 und 2008).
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
- Die veröffentlichten Fehler der alten Fassungen ohne Umrechnung nehmen: Sie bestehen zum grössten Teil aus der zu hoch
  angenommenen Teuerung, die Einnahmen und Ausgaben gleich trifft.
- Die Botschaft vom 2.2.2000 (Abrechnung 1998) dazunehmen: Bis 2001 wurden die Ehepaarrenten auf Einzelrenten
  umgestellt, und das Rentenalter der Frauen stieg in zwei Schritten; solche Umstellungen des Rechts gehören nicht in
  den Rest.
- Alle Fassungen einzeln zählen: Zwei Fassungen im Abstand eines Jahres sind fast dieselbe Prognose.

**Wirkung:** Die Werte der Tabelle bestimmen die Breite des Fächers; ihre Wirkung je Grösse steht in
[Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5).

*Vor der Rechnung festgelegt (23.12.2026).* Zwei Änderungen der Methode, der Zusammenhang der Reste und die Rendite nur auf
dem angelegten Geld, standen mit ihren erwarteten Werten fest, bevor die Simulation neu lief. Erwartet war ein breiterer
Fächer: Der Bereich, in dem 80 Prozent der Läufe liegen, 2030 rund 45 bis 50 statt 37 Prozentpunkte, 2040 rund 260 bis 275
statt 227 und 2050 rund 540 bis 580 statt 475. Die Mitte bleibt beim Szenario, der Anteil der Läufe, in denen das Geld bis
2130 reicht, ändert sich um höchstens 3 Punkte, und in 1 von 10 Läufen ist es ein bis zwei Jahre früher aufgebraucht. Was
eingetreten ist, steht in [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5). Bis zur Prüfung durch Fachleute ändert
sich an der Methode nichts mehr.

**Im Modell:** `src/ahv_model/forecast_errors.py` (Fehler der früheren Prognosen); `residual_pairs`, `fit_residual`,
`growth_horizon` und `rest_report`; `PERIODS`, `PHI_LIMITS`, `RANDOM_WALK_STEP`, `CORRELATED_PAIRS`, `estimate`,
`fit_ar1`, `fit_random_walk`, `correlation_matrix` und `fund_real_returns` in `src/ahv_model/stochastic.py`;
Messreihen in `validation/reference/stochastik_messreihen.csv`, geschrieben von `scripts/reference_stochastik.py`;
alte Fassungen des BSV in `validation/reference/bsv_finanzperspektiven_fruehere.csv`, geschrieben von
`scripts/reference_bsv_fruehere_fassungen.py`.

**Regler:** nein; die Werte sind aus Messungen geschätzt.

**Geprüft:** `tests/test_stochastic.py`: Die Schätzung trifft einen bekannten AR(1)-Prozess; die Messreihen sind
aktuell (`scripts/reference_stochastik.py --check`); die Korrelationsmatrix ist positiv definit; Steigung, Wachstumsregel,
angenommene Minimalrente und je ein Fehler des BSV bei Ausgaben und Beiträgen sind von Hand nachgerechnet; jede Fassung
beginnt bei der veröffentlichten Abrechnung.

**Festgelegt von:** der KI (Claude).

<a id="l-4-4"></a>

## L-4.4 Zahl der Läufe, Startwert und gespeichertes Ergebnis

**Frage:** Wie viele Läufe rechnet die Simulation, wie bleibt sie nachrechenbar, und was wird gespeichert?

**Entscheid:** 1000 Läufe je amtlichem Szenario mit festem Startwert, je zwei Läufe mit denselben Zufallszahlen und
umgekehrten Vorzeichen; das Ergebnis steht mit Prüfsumme in `validation/prognosen/stochastik.json`, und die Tests rechnen
nur eine kleine Stichprobe nach.

1. Gespeichert werden je Jahr die Perzentile 5, 10, 25, 50, 75, 90 und 95 für den Fonds und das Umlageergebnis in
   Prozent der Ausgaben, das Umlageergebnis und die Ausgaben in Millionen Franken zu Preisen von 2025.
2. «Aufgebraucht» ist das Geld im ersten Jahr, an dessen Ende der Fonds ohne die Forderung an die IV unter null liegt
   ([Entscheid D-2.1 (Fonds und Schuld der IV)](D-2-fonds-und-anlageergebnis.md#d-2-1)); gespeichert werden der Anteil der
   Läufe je Jahr, die Perzentile 10, 50 und 90, der Anteil der Läufe, in denen das Geld bis 2130 reicht, und der Name der
   gemessenen Grösse (`column`).
3. Je Jahr die Wahrscheinlichkeit, dass der Fonds mit der Forderung unter 0 und unter 50 Prozent der Ausgaben liegt.
4. Ein Fingerabdruck: der Fonds der ersten Läufe in einigen Jahren, damit ein Test die Läufe nachrechnen kann.
5. Der Startwert ist 20261218.

**Begründung:** Mit 1000 Läufen ist der Fehler der Simulation klein gegen das, was sie zeigt: Eine Wahrscheinlichkeit
wie «unter 50 Prozent» hat höchstens den Standardfehler $\sqrt{p(1-p)/1000}$, also 1,6 Prozentpunkte. Weil die Läufe in
Paaren kommen, ist er in Wirklichkeit kleiner (0,2 bis 1,0). Gerechnet wird er aus den Mitteln der Paare
(`pair_standard_error`). Bei zweiseitigen Aussagen wie «zwischen 0 und 100 Prozent» ist er grösser als die Formel (rund
2,0), solche stehen nicht auf der Webseite. Ein Perzentil 5 oder 95 liegt auf etwa
ein Zehntel der Streuung genau. Die Trustees rechnen 5000 Läufe, das CBO 500 (2015). Ein Lauf braucht rund 0,05
Sekunden, 1000 Läufe je Szenario also rund eine Minute; das ist für jede Prüfung zu lang, darum steht das Ergebnis
einmal gerechnet und geprüft im Repo. Ein eigener Strom je Paar (abgeleitet aus dem Startwert) macht Lauf $i$ gleich,
wie viele Läufe man auch rechnet; so kann ein Test die ersten Läufe nachrechnen und mit dem Fingerabdruck vergleichen.
Die Paare mit umgekehrten Vorzeichen (antithetische Ziehung) halten die Mitte des Fächers ruhig: Zu jeder guten Ziehung
gibt es die gleich grosse schlechte. Ohne sie lag das mittlere Jahr, in dem der Fonds mit der Forderung an die IV unter null fällt, bei 200 Läufen je nach Startwert
zwischen 2043 und 2055, mit ihnen zwischen 2046 und 2048 (acht Startwerte). Die Paare gelten seit dem zweiten Rest
([Entscheid L-4.3](L-4-stochastische-projektion.md#l-4-3)); vorher hatte jeder Lauf einen eigenen Strom.
Die Prüfsumme zeigt, dass niemand die Datei von Hand geändert hat.

**Quellen:**

- `ssa_trustees_2025_stochastisch` (Social Security Trustees 2025, Anhang VI.E), Fundstelle: Abschnitt 2 (5000
  Läufe).
- `cbo_2015_social_security` (CBO 2015), Fundstelle: Anhang zur Unsicherheit (500 Läufe).

**Verworfene Alternativen:**

- 5000 Läufe: rund fünfmal so lange, der Fehler sinkt nur um den Faktor $\sqrt5$.
- Die Simulation bei jedem Test oder jedem Bau der Webseite rechnen: dauert Minuten.
- Ein gemeinsamer Strom für alle Läufe: Lauf $i$ hinge an der Zahl der Läufe davor.
- Jeder Lauf für sich gezogen, ohne Paare: Der Median hinge stärker am Startwert, vor allem beim kleinen Fächer im
  Browser.
- Einen Startwert wählen, der gut zum Szenario passt: Das wäre eine Auswahl nach dem Ergebnis.

**Wirkung:** Keine auf den Basisfall; Ergebnisse in [Entscheid L-4.5](L-4-stochastische-projektion.md#l-4-5).

**Im Modell:** `SEED`, `RUNS`, `PERCENTILES`, `THRESHOLDS`, `run_generators`, `Mirrored`, `simulate` und `summary` in
`src/ahv_model/stochastic.py`; Skript `scripts/stochastik.py` (schreibt und prüft die Datei und ihre Prüfsumme).

**Regler:** nein.

**Geprüft:** `tests/test_stochastic.py`: gleicher Startwert, gleiche Läufe; der zweite Lauf eines Paars ist das
Spiegelbild des ersten; der Fingerabdruck der Datei lässt sich
nachrechnen; die Prüfsumme stimmt; die Perzentile sind geordnet.

**Festgelegt von:** der KI (Claude).

<a id="l-4-5"></a>

## L-4.5 Prüfung des Fächers

**Frage:** Woran wird geprüft, ob der Fächer zu eng oder zu weit ist, und wie stark hängt er an der Methode?

**Entscheid:** An den früheren Fehlern des Modells mit heutigem Recht, je Horizont 2027–2033 mit einem zweiseitigen Test,
dessen Schwelle von 5 Prozent vor der Rechnung feststeht.

Dazu kommen der Vergleich mit dem Band früherer Prognosen, eine Rückrechnung ab 2015, eine Prüfung der Reste an
Startjahren, aus denen sie nicht geschätzt sind, eine Probe nur mit dem Wissen von Ende 2015, der Median und sieben
Rechnungen mit anderer Methode.

1. Für jeden Horizont $h$ ist $p_h = \hat F(b)^k$ die Wahrscheinlichkeit, dass die grösste von $k$ unabhängigen
   Abweichungen des Fächers im Band $b$ bleibt ($\hat F(b)$: Anteil der Läufe mit $|e| \le b$; $k$: Zahl der
   Startjahre des Bandes). Vereinbar heisst $0{,}025 \le p_h \le 0{,}975$; daneben steht das Ergebnis mit 0,05 und 0,95.
2. Der Massstab sind die früheren Fehler des Modells mit dem **Recht von heute** (Fonds, Umlageergebnis, Ausgaben),
   weil die Simulation Gesetzesänderungen ausschliesst. Das Band V-5.1 rechnet mit dem Recht von damals; der Vergleich
   damit wird gezeigt, mit allen Treffern und Fehlschlägen.
3. Der Horizont $h = 1$ wird nur gezeigt, weil die früheren Prognosen die erste Hälfte dieses Jahres schon kannten.
4. Ein Fehlschlag ändert die Schwelle nicht. Er steht mit seiner Erklärung hier, und ein Test hält fest, welche es sind.
5. Rückrechnung: Um die Prognosen der Startjahre 2015, 2017, 2019, 2021 und 2023 mit dem Wissen von damals und dem
   Recht von heute schwanken Reallohn, Teuerung und Rendite (je 200 Läufe), einmal ohne und einmal mit den Resten;
   gezählt wird, wie oft das Eingetretene im 80- und im 90-Prozent-Fächer liegt.
6. Jeder Rest wird zehnmal neu geschätzt, je ohne ein Startjahr, und an dessen Fehlern geprüft.
7. Median: Der Median des Fonds liegt 2030, 2040, 2050, 2070 und 2100 höchstens drei Standardfehler plus 1 Prozent der
   Breite des 80-Prozent-Fächers neben dem Szenario. Der Standardfehler kommt aus den Mitteln der Paare. Ein früherer Stand
   rechnete wie bei unabhängigen Läufen und liess darum 2040 11 und 2050 23 Punkte zu, eine schiefe Mitte wäre so nicht
   aufgefallen.
8. Probe nur mit dem Wissen von Ende 2015 (`known_in_2015`): Alle Schwankungen kommen aus Messreihen bis 2015 und die Reste aus
   den Fassungen des BSV mit Zieljahr bis 2015. Geprüft wird an denselben 21 Vergleichen. Diese Fehler lagen 2015 noch
   in der Zukunft.

Gilt ab Version 2.0. Ein früherer Stand derselben Version verlangte die Vereinbarkeit auch gegen das Band V-5.1 beim
Fonds und änderte die Schwelle von 10 auf 5 Prozent, nachdem $p_8 = 0{,}955$ bekannt war. Das ist kein sauberes
Vorgehen: Eine Schwelle, die man nach dem Ergebnis wählt, prüft nichts mehr. Für diesen Stand war die Schwelle von 5
Prozent festgelegt, bevor die Simulation neu gerechnet wurde, und sie blieb, obwohl ein Vergleich sie verfehlte (Fonds
2033 gegen das Band V-5.1). Seit der neuen Schätzung der Reste ([Entscheid
L-4.3](L-4-stochastische-projektion.md#l-4-3)) hält der Fonds sie; geändert hat sich nur die Rechnung, nicht die
Schwelle und nicht der Massstab.

**Begründung:** Ist der Fächer richtig, sind die früheren Fehler Ziehungen aus ihm. Dann bleibt die grösste von $k$
Abweichungen mit der Wahrscheinlichkeit $\hat F(b)^k$ im Band, und diese Grösse ist, über alle möglichen Daten
gesehen, gleichverteilt. Liegt $p_h$ nahe bei 1, ist das Band unwahrscheinlich breit, der Fächer also zu eng; nahe
bei 0 ist er zu weit. Der Test ist eine Näherung: Die Startjahre überlappen sich und sind nicht ganz unabhängig. Er ist
aber der direkteste Vergleich, den die Daten erlauben, und er nimmt die Zahl der Startjahre ernst (bei $h = 7$ und $8$
nur zwei).

*Warum das Recht von heute der Massstab ist.* Die Simulation schliesst Gesetzesänderungen aus
([Entscheid L-4.1](L-4-stochastische-projektion.md#l-4-1)). Die Fassungen von 2016 und 2018 kannten die STAF noch nicht:
Beim Start 2015 senkt das Recht von damals die Einnahmen ohne Kapitalertrag 2025 um 6,72 Prozentpunkte. Diese Einnahmen
sammeln sich im Fonds. Darum trägt auch das Band des Fonds die STAF in sich, nicht nur das des Umlageergebnisses: 2033
ist es mit dem Recht von damals ±56,9 Prozentpunkte breit, mit dem Recht von heute ±26,1. Mehr als die Hälfte kommt
also vom Gesetz. (Ein früherer Stand sagte, das Band des Fonds trage keine Gesetzesänderung; das war falsch.) Den
Horizont 1 kannten die Fassungen des BSV zur Hälfte, weil sie im Sommer nach dem Startjahr erschienen
([Entscheid V-3.2](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-2)).

Ergebnis für «BFS Referenz» ($p_h$ für $h = 2$ bis $8$, 2027–2033; `validation/prognosen/stochastik.json`, Schlüssel
`band_check`):

| Vergleich | Grösse | $p_2$ bis $p_8$ | vereinbar, 5 Prozent | 10 Prozent |
|---|---|---|---|---|
| Recht von heute | Fonds | 0,47; 0,22; 0,10; 0,15; 0,21; 0,24; 0,29 | 7 von 7 | 7 von 7 |
| Recht von heute | Umlageergebnis | 0,04; 0,38; 0,23; 0,49; 0,40; 0,57; 0,47 | 7 von 7 | 6 von 7 (2027 nicht) |
| Recht von heute | Ausgaben | 0,25; 0,43; 0,73; 0,83; 0,68; 0,89; 0,79 | 7 von 7 | 7 von 7 |
| Band V-5.1 | Ausgaben (Preise 2025) | 0,38; 0,80; 0,81; 0,83; 0,81; 0,89; 0,85 | 7 von 7 | 7 von 7 |
| Band V-5.1 | Fonds | 0,53; 0,26; 0,31; 0,33; 0,41; 0,72; 0,80 | 7 von 7 | 7 von 7 |
| Band V-5.1 | Umlageergebnis | 0,54; 0,68; 0,80; 0,83; 0,80; 0,90; 0,86 | 7 von 7 | 7 von 7 |

**Was das heisst:** Den früheren Fehlern mit dem Recht von heute widerspricht der Fächer in keinem der 21 Vergleiche. Auf der
strengeren Schwelle ist einer verfehlt, das Umlageergebnis 2027: Dort ist der Fächer eher zu breit. Auch das Band V-5.1 hält er
jetzt in jedem Jahr. Ein Beweis, dass der Fächer stimmt, ist das nicht. Wie viel der Test sieht, zeigt eine
Gegenfrage (`widths_the_check_allows`): Um welchen Faktor könnte man alle Abweichungen strecken, ohne dass ein
Vergleich verfehlt wird? Beim Fonds 0,55 bis 1,50, bei den Ausgaben 0,75 bis 1,70, beim Umlageergebnis 0,50 bis 1,10.
Alle drei zugleich lassen 0,75 bis 1,10 zu. **Der Fächer liegt damit nahe am breiten Rand dessen, was die früheren Fehler
erlauben.** Vor der gemeinsamen Ziehung der Reste und der neuen Messung der Rendite waren es 0,75 bis 1,70. Beide Änderungen
folgen aus der Herleitung und nicht aus diesem Test, und sie machen den Fächer breiter, also vorsichtiger.

*Nur mit dem Wissen von Ende 2015* (`known_in_2015`): Auch dieser Fächer hält alle 21 Vergleiche auf der Schwelle von 5 Prozent. Einer
liegt genau auf der Grenze (Umlageergebnis 2027, 0,025). Er ist 2040 mit 258 Punkten fast gleich breit wie die Vorgabe (257). Diese Probe
ist strenger, weil die Fehler, an denen sie prüft, 2015 noch in der Zukunft lagen. Ganz unabhängig ist auch sie nicht, denn die Form
der Rechnung (zwei Reste, die gleichmässig wachsen) ist mit dem Wissen von heute gewählt.

*Erwartet und eingetreten.* Vor der Rechnung stand in [Entscheid L-4.3](L-4-stochastische-projektion.md#l-4-3), was die zwei Änderungen
bringen. Der Bereich mit 80 Prozent der Läufe ist 2030 47 Punkte breit (erwartet 45 bis 50), 2040 257 (erwartet 260 bis 275) und 2050 542
(erwartet 540 bis 580). In 1 von 10 Läufen ist das Geld zwei Jahre früher aufgebraucht (erwartet ein bis zwei). Nicht eingetroffen
ist die Erwartung zum Anteil der Läufe, in denen das Geld bis 2130 reicht: Er sank um 5 Punkte auf 36 Prozent, erwartet waren höchstens
3. Der Grund liegt nicht im Zufall. Der Basisfall selbst steht tiefer, und «nie» zählt nur noch, wenn auch das angelegte Geld nie weg ist.

Die Vergleiche mit fünf Startjahren und die zwei Schwellen sind dieselben wie vorher. **Unabhängig ist diese Prüfung
nicht.** Geprüft wird an den Fehlern von fünf Prognosen des Modells (Startjahre 2015 bis 2023). Aus denselben fünf
Prognosen sind auch die zwei Reste zum Teil geschätzt (28 von 68 und 30 von 78 Paaren). Dass der Fächer die 21 Vergleiche
hält, zeigt darum nur, dass Fächer und Erfahrung zusammenpassen. Es sind auch nicht 21 einzelne Belege, sondern drei
Grössen aus denselben fünf Prognosen in sieben Jahren. Sie zählen etwa wie zwei: Ein Fächer, der ein Fünftel zu schmal
ist, hielte in der Hälfte der Fälle alle 21. Und der Rest der
Beiträge kam dazu, weil die Prüfung ohne ihn fehlschlug. Mit dem Rest der Renten allein wären beim Umlageergebnis mit
dem Recht von heute 2 von 7 Vergleichen verfehlt, auf der strengeren Schwelle 4 (einmal gerechnet mit 1000 Läufen,
$p_3$ bis $p_8$ zwischen 0,91 und 0,99).

Die halbe Breite des 90-Prozent-Fächers des Fonds ist 2030 30,1 Prozentpunkte einer Jahresausgabe (Band V-5.1 19,0,
mit dem Recht von heute 13,2), 2033 59,3 (56,9 und 26,1).

*Die Reste.* Lohn, Teuerung und Rendite allein legen das Eingetretene in der Rückrechnung in 48 Prozent der 120 Paare
in den 80-Prozent-Fächer und in 56 Prozent in den 90-Prozent-Fächer; beim Umlageergebnis in 23 und 30, bei den
Ausgaben in 20 und 30 Prozent. Sie erklären die früheren Fehler also nicht; darum braucht es die Reste ([Entscheid
L-4.2](L-4-stochastische-projektion.md#l-4-2)). Mit ihnen sind es 84 und 93 Prozent (Fonds 97 und 97, Ausgaben 67 und
77, Umlageergebnis 97 und 100, Einnahmen 77 und 97). Diese zweite
Zahl ist keine unabhängige Prüfung, weil die Reste zum Teil aus denselben Fehlern geschätzt sind.

Unabhängiger ist die Prüfung mit je einem ausgelassenen Startjahr (`rest`, Schlüssel `out_of_sample`). Beim Rest der
Renten liegen 82 Prozent der 68 ausgelassenen Fehler im vorhergesagten 80-Prozent-Bereich und 91 Prozent im
90-Prozent-Bereich; der Rest schwankt dabei zwischen 0,0034 und 0,0041 je Jahr. Beim Rest der Beiträge sind es 81 und
83 Prozent von 78, und er schwankt zwischen 0,0060 und 0,0099: Ohne die Fassung von 2005 wäre er viel kleiner, und
deren Fehler wären dann bis zum 3,7-Fachen der vorhergesagten Streuung gross. Grosse Fehler sind also häufiger, als
eine Normalverteilung sagt. Es bleiben zehn Startjahre aus zwei Jahrzehnten, und ihre Fehler überlappen sich.

*Wie stark der Fächer an der Methode hängt.* Je 1000 Läufe um «BFS Referenz» mit denselben Zufallszahlen
(`sensitivity`); Fonds in Prozent einer Jahresausgabe, Perzentile 10, 50 und 90:

| Rechnung | 2030 | 2040 | 2050 | Fonds 2040 unter 50 % | Fonds 2050 unter 0 | bis 2130 nie leer |
|---|---|---|---|---|---|---|
| **Vorgabe** | 64, 86, 111 | −88, 29, 168 | −261, −11, 281 | 58 % | 52 % | 36 % |
| ohne Reste | 73, 86, 101 | −7, 29, 72 | −99, −11, 86 | 72 % | 55 % | 21 % |
| beide Reste wachsen nur bis 2033 | 64, 86, 111 | −74, 29, 149 | −220, −10, 231 | 59 % | 53 % | 33 % |
| Reste nur aus den fünf Startjahren des Modells | 64, 86, 110 | −68, 30, 143 | −217, −12, 210 | 59 % | 53 % | 32 % |
| Beharrung und Schwankung selbst unsicher | 60, 86, 116 | −112, 28, 197 | −316, −13, 349 | 57 % | 52 % | 36 % |
| Messreihen erst ab 2000 | 63, 86, 112 | −86, 29, 167 | −251, −13, 264 | 58 % | 53 % | 36 % |
| Start beim Messwert 2025 | 64, 87, 112 | −89, 30, 169 | −263, −13, 281 | 58 % | 52 % | 34 % |
| Schuldzins fest statt mit der Rendite schwankend | 64, 86, 111 | −87, 29, 168 | −263, −14, 281 | 58 % | 52 % | 36 % |
| nur mit dem Wissen von Ende 2015 | 62, 86, 114 | −90, 30, 168 | −252, −9, 268 | 57 % | 52 % | 35 % |

Die Breite hängt stark an den Resten: Sie machen 2040 69 Prozent des 80-Prozent-Fächers aus. Ohne sie lägen die
Wahrscheinlichkeiten bis zu 14 Prozentpunkte daneben, in den übrigen Rechnungen höchstens 4. Wachsen beide Reste nur
bis 2033, ist der Fächer 2040 13 Prozent schmaler, mit Resten nur aus dem Modell 18 Prozent. Zieht man auch die
Schätzwerte je Lauf aus ihrer Unsicherheit (Beharrung normalverteilt mit ihrem Standardfehler, Schwankung mit der
Chi-Quadrat-Verteilung ihrer Freiheitsgrade, bei den Resten vier, weil hinter den zehn Startjahren fünf
Bevölkerungsszenarien stehen), wird er 2040 um 20 Prozent
breiter. Die Vorgabe lässt das weg, weil es die Wahrscheinlichkeiten um
höchstens einen Punkt verschiebt und die Rechnung schwerer nachvollziehbar macht. **Ob der Fächer eher zu
schmal oder zu breit ist, lässt sich nicht sagen:** An den früheren Fehlern gemessen liegt er nahe am breiten Rand, mit unsicheren
Schätzwerten wäre er noch breiter. Ob der Schuldzins mit der Rendite schwankt oder fest bleibt, ändert fast nichts.

*Start beim Messwert.* Der Fächer beginnt beim Pfad des Szenarios, nicht beim Messwert: 2025 wurden 1,28 Kinder je
Frau gemessen, die Referenz rechnet mit 1,40; bei der Wanderung lagen die Messwerte höher als das Szenario. Beginnen
die Läufe bei den Messwerten und kehren mit der geschätzten Beharrung zum Pfad zurück, liegt der Median 2040 einen
Punkt höher (mehr Einwanderung) und 2100 70 Punkte tiefer (weniger Geburten). Die Vorgabe bleibt beim Szenario, weil der
Fächer zeigen soll, wie unsicher dieses Szenario ist.

Der Median des Fonds liegt 2030 0,9 und 2040 0,8 Prozentpunkte unter dem Szenario und 2050 4,2, 2070 9,3 und 2100 37,3
Prozentpunkte darüber (Standardfehler aus den Paaren 0,2, 0,7, 1,3, 3,7 und 12,9). Ein Teil ist Zufall der Simulation, ein Teil kommt aus
Regeln, die nicht symmetrisch wirken:
Die Renten folgen der Teuerung mit dem Mischindex und Schwellen ([Entscheid C-4.1](C-4-rentenanpassung.md#c-4-1)), und
ein Fonds mit schwankender Rendite wächst im Median langsamer als mit fester (rund $\sigma^2/2$, 0,2 Prozent im Jahr).
In der Hälfte der Läufe ist das Geld spätestens 2045 aufgebraucht, im gleichen Jahr wie im Szenario. Das ist keine eigene Erkenntnis: Die
Läufe liegen nach Bauart um das Szenario.

**Quellen:**

- Die Fassungen des BSV und die Betriebsrechnung von [V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1):
  `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2022`, `bsv_fp_2024_vernehmlassung`.
- `alho_spencer_2005` (Alho, Spencer 2005), Fundstelle: Kapitel zu Prognosefehlern als Mass der Unsicherheit.

**Verworfene Alternativen:**

- Die Schwelle nach dem Ergebnis anpassen oder einen verfehlten Vergleich weglassen: Der Test prüfte dann nichts mehr.
- Nur eine der zwei Schwellen zeigen: Wer strenger prüfen will, sähe das Ergebnis nicht.
- Nur die Abdeckung in der Rückrechnung: Die Paare überlappen sich, und mit den Resten ist sie nicht unabhängig.
- Den Fächer so weit machen, dass er auch das Band V-5.1 trifft: Er trüge dann Gesetzesänderungen in sich, die L-4.1
  ausschliesst.

**Wirkung:** Keine auf den Basisfall. Ergebnis für «BFS Referenz» (1000 Läufe): Das Geld im Fonds ist in der Hälfte der Läufe spätestens
2045 aufgebraucht (ohne das Darlehen an die IV), in 1 von 10 Läufen schon 2034. In 36 Prozent der Läufe ist bis 2130 immer Geld
angelegt. Dass der Fonds 2040 unter 50 Prozent einer Jahresausgabe liegt, kommt in 58 Prozent der Läufe vor, unter 0 im Jahr 2050
in 52 Prozent. Der 80-Prozent-Fächer des Fonds ist 2040 257 Prozentpunkte breit. Allein schwankend geben ihm diese Breite: der Rest der
Beiträge 196, der Rest der Renten 70, die Einwanderungen 50, der Reallohn 46, die Rendite 40, die Auswanderungen 22, die Teuerung 19
und die Lebenserwartung der Frauen 11 (`drivers` in der Datei). Mit «BFS tief» ist das Geld in der Hälfte der Läufe spätestens 2039
aufgebraucht (in 1 von 10 schon 2034, in 12 Prozent bis 2130 nie), mit «BFS hoch» reicht es in 57 Prozent der Läufe bis 2130. Bis und mit 2050
aufgebraucht ist es mit «BFS tief» in 74, mit der Referenz in 55 und mit «BFS hoch» in 38 Prozent der Läufe. Vor der Schlussprüfung war
der Fächer 2040 227 Punkte breit.

**Im Modell:** `band_check`, `widths_the_check_allows`, `bands_of_v_5_1`, `band_of_today`, `hindcast_coverage`,
`residual_out_of_sample`, `rest_report`, `population_spread`, `VARIANTS`, `drivers`, `COMPATIBLE` und `STRICTER` in
`src/ahv_model/stochastic.py`; Schlüssel `band_check`, `widths_the_check_allows`, `hindcast`, `rest`,
`population_spread`, `sensitivity`, `median_gap` und `drivers` in `validation/prognosen/stochastik.json`; frühere
Fehler in `validation/prognosen/stochastik_fehler.csv` (Massstab) und `validation/prognosen/stochastik_rest.csv`
(Reste).

**Regler:** nein.

**Geprüft:** `tests/test_stochastic.py`, Tests `test_the_fan_agrees_with_the_past_errors_under_the_law_of_today`,
`test_the_comparisons_that_fail_are_those_the_decision_names`, `test_the_rests_hold_what_the_decision_says`,
`test_the_median_lies_near_the_scenario`, `test_the_fan_widens_with_the_horizon` und
`test_the_file_of_past_errors_is_what_test_b_gives`.

**Festgelegt von:** der KI (Claude).

<a id="l-4-6"></a>

## L-4.6 Darstellung auf der Webseite

**Frage:** Wie zeigt die Webseite den Fächer und die Wahrscheinlichkeiten?

**Entscheid:** Ein Schalter «Unsicherheit (Monte-Carlo)» im Rechner und auf «Szenarien» zeigt den Fächer um das
Szenario, abgestuft nach Perzentilen, und wann der Fonds aufgebraucht ist; jede Wahrscheinlichkeit steht mit
«unter den Annahmen des Modells» und Verweis auf die Methode.

1. Der Schalter ist vorgegeben aus. Der Fächer liegt um die Linie des Szenarios («BFS Referenz», «BFS tief», «BFS
   hoch»; auf «Szenarien» um das Szenario, von dem der Satz abweicht), mit drei Flächen: 90 Prozent der Läufe
   (Perzentile 5 bis 95), 80 Prozent (10 bis 90) und die Hälfte (25 bis 75).
2. Es gibt ihn für den Fonds und das Umlageergebnis in Prozent der Ausgaben und für das Umlageergebnis und die
   Ausgaben in Franken zu Preisen von 2025.
3. Unter der Grafik stehen Häufigkeiten statt Fachwörter: in wie vielen Läufen das Geld im Fonds wann aufgebraucht ist («in
   der Hälfte der Läufe spätestens …, in 1 von 10 Läufen schon …», bis 2050) und 2040 weniger als die Hälfte einer
   Jahresausgabe darin liegt, je mit «(unter den Annahmen des Modells, Methode)». Ein Satz sagt, wie viel der Breite von den Fehlern
   früherer Prognosen kommt und dass die wahre Unsicherheit eher grösser ist.
4. Eigene Einstellung: Der Knopf «Fächer für meine Einstellung rechnen» rechnet 200 Läufe im Browser, in Schritten,
   mit Fortschritt und «Abbrechen»; abgebrochen zeigt er die bis dahin gerechneten Läufe. Der Fächer gilt nur für die
   Einstellung, für die er gerechnet ist; sonst sagt ein Hinweis, dass er nur für das Szenario gilt.
5. Das Band früherer Prognosen bleibt daneben und lässt sich zugleich zeigen. Die Seite «Fragen» und der Kasten
   «Woher?» erklären den Fächer in Worten.

**Begründung:** Die Social Security Trustees zeigen ihre Simulation ebenso: Median und die Bereiche, in denen 80 und
95 Prozent der Läufe liegen, je Jahr über alle Läufe, nicht einzelne Läufe. Drei Flächen statt einer zeigen, dass die
Mitte wahrscheinlicher ist als der Rand. Vorgegeben aus ist der Schalter, weil die Szenarien der Ämter die erste
Ansicht bleiben; der Fächer ist eine Ergänzung mit Bedingungen, und wer ihn einschaltet, liest den Hinweis dazu. Der
Zusatz bei jeder Zahl verlangt [Entscheid L-4.1](L-4-stochastische-projektion.md#l-4-1). «In 1 von 10 Läufen» versteht,
wer nie von einem Median oder Perzentil gehört hat, und es sagt dasselbe; die Wörter «Median» und «Wahrscheinlichkeit
von 80 Prozent» stehen darum nicht mehr auf der Webseite.

Für eine eigene Einstellung rechnet das Modell selbst im Browser, wie jeden Lauf des Rechners; die Prozesse kommen aus
der gespeicherten Datei, die Messreihen braucht der Browser nicht. Ein Lauf dauert dort 0,05 bis 0,2 Sekunden, 200
Läufe also 10 Sekunden bis eine Minute (auf einem Laptop gemessen: 13 Sekunden). 200 Läufe bestimmen eine
Wahrscheinlichkeit auf höchstens 3,5 Prozentpunkte genau; die Überschrift der Kennzahlen nennt die Zahl der Läufe.
Gerechnet wird in Schritten zu fünf Läufen, damit die Seite den Fortschritt zeigen und abbrechen kann, ohne das Modell
neu zu laden.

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
