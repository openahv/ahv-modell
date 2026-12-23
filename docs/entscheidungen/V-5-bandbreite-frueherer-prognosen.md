# V-5 Bandbreite früherer Prognosen

Teil von [V Prüfung an der Vergangenheit](README.md#v-pruefung-an-der-vergangenheit). Begriffe: [Begriffe und Abkürzungen](README.md#begriffe). BFS und BSV
veröffentlichen Szenarien, aber keine Wahrscheinlichkeiten. Dieses Überthema legt fest, was OpenAHV stattdessen zeigt:
wie weit frühere Prognosen neben dem lagen, was eingetreten ist. Es baut auf der Prognose mit dem damaligen Wissen auf
([V-3 Prognose mit dem damaligen Wissen](V-3-prognose-mit-dem-damaligen-wissen.md)).

<a id="v-5-1"></a>

## V-5.1 Bandbreite früherer Prognosen

**Frage:** Wie zeigt OpenAHV, wie unsicher eine Prognose ist, ohne Wahrscheinlichkeiten zu erfinden?

**Entscheid:** Die Webseite zeigt um die Linie «Referenz» und um die eigene Einstellung einen hellen Schatten: die
grösste Abweichung «Prognose minus eingetreten», die frühere Prognosen bei diesem Horizont hatten. Das Band zeigt
frühere Abweichungen; es ist keine Wahrscheinlichkeit.

1. Die Paare sind die Prognosen des Modells mit dem Wissen und dem Recht von damals und die Finanzperspektiven des BSV
   der Startjahre 2015, 2017, 2019, 2021 und 2023, je gegen die Betriebsrechnung bis 2025 (Test b,
   [Entscheid V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1)). Das Prognosen-Archiv
   (`validation/prognosen/`) hat noch kein eingetretenes Jahr. Ältere Fassungen des BSV (Abrechnungen 2004 bis 2014) liegen
   seit Version 2.0 im Repo, aber nur mit Ausgaben und Beiträgen und nur für die Monte-Carlo-Simulation
   ([Entscheid L-4.3](L-4-stochastische-projektion.md#l-4-3)); im Band stehen sie nicht.
2. Der Horizont h ist das Zieljahr minus das Startjahr (1, 2, … Jahre). Die Abweichung ist bei Ausgaben und Einnahmen
   ein Anteil des eingetretenen Werts, beim Umlageergebnis und beim Fonds ein Anteil der eingetretenen Ausgaben (Fonds
   und Umlageergebnis in Prozent der Jahresausgabe also in Prozentpunkten). Beträge in Preisen von 2025 nehmen die Fehler
   zu den Preisen der Fassung, alle anderen die zu laufenden Preisen.
3. Das Band bei h ist die grösste absolute Abweichung aller Paare bei h oder bei einem kürzeren Horizont. Es wird nicht
   schmaler, wenn der Horizont wächst. Das Band ist symmetrisch (±), auch wo die Fehler früher nur in eine Richtung
   lagen. Dann sagt es die Webseite: Lagen ab dem vierten Jahr mindestens neun von zehn Prognosen zu tief, steht unter der
   Grafik, wie viele es waren.
4. Ein Horizont bekommt nur ein Band, wenn Paare von mindestens zwei Startjahren vorliegen; das sind h = 1 bis 8, also
   die Jahre 2026 bis 2033. Für spätere Jahre gibt es kein Band, sondern den Hinweis: «Für spätere Jahre gibt es keine
   Erfahrung mit Prognosen.» Es wird nicht fortgeschrieben.
5. Der Schatten wird um jede Linie mit der Breite des Horizonts gelegt; die Breite hängt nur vom Horizont ab, nicht vom
   Szenario. Er wird für Ausgaben, Einnahmen ohne Kapitalertrag, Umlageergebnis, Fonds und die zwei Kennzahlen (Fonds in
   Prozent der Ausgaben, Umlageergebnis in Prozent der Ausgaben) gezeigt.

**Begründung:** Eine Wahrscheinlichkeit für künftige Ereignisse müsste man annehmen; die Daten tragen sie nicht. Fünf
Startjahre mit überlappenden Läufen sind keine Stichprobe, aus der man Perzentile schätzen kann: Die Läufe teilen
dieselben Ist-Jahre und sind nicht unabhängig, und bei Horizont 7 und 8 liegen je nur zwei Startjahre vor. Bei so
wenigen Paaren ist die grösste Abweichung ehrlicher als ein 10.–90.-Perzentil, das eine Genauigkeit vortäuschte. Sie
ist auch einfach zu erklären: «So weit lag eine frühere Prognose bei diesem Horizont schon daneben.» Mit der
grössten Abweichung ist das Band eine Untergrenze der Unsicherheit, keine Obergrenze: Ein künftiger Fehler kann
grösser sein. Modell und BSV zusammen zu nehmen verdoppelt die Paare und macht das Band zu dem einer Prognose der
Art, wie sie die AHV seit zehn Jahren kennt, nicht zu dem eines einzelnen Modells. Das Band hängt von den
Ereignissen dieser Jahre ab (Teuerung 2022, Anlageergebnisse); es kennt keine künftigen Gesetze und Reformen und sagt
darüber nichts. Dass das Band nicht schmaler wird, begründet sich so: Ein Fehler, der nach fünf Jahren schon
vorkam, gehört auch zum Fehler nach sieben Jahren.

*Die Richtung der Fehler.* Ab dem vierten Jahr stand der Fonds in 28 von 28 Vergleichen (je 14 von Modell und BSV) besser
da als vorausgesagt, das Umlageergebnis in 27, die Einnahmen in 26 von 28. Bei den Ausgaben lagen die Fehler auf beiden
Seiten (8 von 28 zu tief). Ein Teil kommt von neuen Gesetzen, die eine Prognose nicht kennen kann, vor allem der STAF.
Aber auch mit dem Recht von heute gerechnet lag das Modell beim Fonds in 16 von 16 Fällen zu tief: Nach den Prognosen ab
2015 und 2017 wuchsen die Renten langsamer, nach jenen ab 2019 und 2021 die Einnahmen schneller als angenommen. Das Band
bleibt trotzdem symmetrisch. Die 28 Vergleiche sind nicht unabhängig, sie stammen aus vier Startjahren mit denselben
Ist-Jahren; daraus zu schliessen, dass auch die nächste Prognose zu tief liegt, wäre eine Annahme. Verschwiegen werden
darf es aber nicht: Wer ein Band nach beiden Seiten sieht, hält sonst beide für gleich erprobt.

**Quellen:**

- Die Fassungen des BSV und die Betriebsrechnung von [V-3.1](V-3-prognose-mit-dem-damaligen-wissen.md#v-3-1):
  `bsv_fp_2016`, `bsv_fp_2018`, `bsv_fp_2020`, `bsv_fp_2022`, `bsv_fp_2024_vernehmlassung`.

**Verworfene Alternativen:**

- Wahrscheinlichkeiten für Szenarien oder für Reformen: Es gibt keine Daten dafür, und sie wären erfunden.
- 10.–90.-Perzentil: bei höchstens zehn Paaren je Horizont und nicht unabhängigen Läufen nicht verlässlich.
- Das Band auch für spätere Jahre mit einer Regel fortschreiben (zum Beispiel mit der Wurzel des Horizonts): Das wäre
  eine Annahme, keine Erfahrung.
- Ein einseitiges Band, nur nach oben: machte aus vier Startjahren eine Regel für die Zukunft.
- Die Fassungen des BSV vor 2016 dazunehmen: Ihre Fehler bestehen zum grössten Teil aus der Teuerung, die sie zu hoch
  annahmen (1,5 bis 2 Prozent, eingetreten ist fast keine), dazu kommen Buchungen von damals (Nationalbankgold 2007, 5
  Milliarden Franken an die IV 2011). Das Band zeigte dann vor allem diese zwei Dinge. Es reichte dafür länger als bis
  2033; ob das den Preis wert ist, bleibt offen.
- Nur Paare des Modells: Das BSV-Paar derselben Startjahre zeigt, wie weit auch die amtliche Prognose lag.

**Wirkung:** Kein Rechenwert ändert sich; der Basisfall rechnet bitgleich. Das Band für «Referenz» beträgt beim Fonds
±19,0 Prozentpunkte der Jahresausgabe im Jahr 2030 (h = 5), ±56,9 Prozentpunkte 2033 (h = 8); 2035 und 2040 gibt es
keines. Bei den Ausgaben ±4,3 Prozent 2030 und ±6,5 Prozent 2033 (`validation/prognosen/bandbreite.csv`).

**Im Modell:** `src/ahv_model/bandwidth.py` (Funktionen `bandwidth_table`, `band_for_site`), Skript
`scripts/bandbreite.py` (schreibt und prüft `validation/prognosen/bandbreite.csv`), Export `web_export.site_data`
(Schlüssel `bandwidth`), Webseite `web/static/js/bandbreite.js`.

**Regler:** nein (eine Auswertung der Vergangenheit, kein Parameter des Modells); der Schalter «Bandbreite früherer
Prognosen zeigen» der Webseite ist vorgegeben an.

**Geprüft:** `tests/test_bandwidth.py`: Das Band lässt sich aus den Fehlern von Test b nachrechnen, es endet am letzten
Horizont mit zwei Startjahren, die Zahl der zu tiefen Prognosen stimmt mit den Fehlern überein, und der Basisfall ist
unverändert.

**Festgelegt von:** der KI (Claude).
