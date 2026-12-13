# Geprüft und bewusst so belassen

Prüfungen des Modells melden auch Punkte, die nach Abwägung so bleiben, wie sie sind. Dieses Register sammelt sie:
Befunde früherer Prüfungen, die bewusst nicht geändert wurden, je mit dem Grund und mit den Entscheiden, die sie regeln.
Künftige Prüferinnen und Prüfer finden hier, was schon geprüft und begründet ist, und müssen es nicht neu melden; wer
einen Punkt anders beurteilt, setzt bei der Begründung an. Die Entscheide stehen im [Entscheidkatalog](README.md).
Begriffe: [Begriffe und Abkürzungen](README.md#begriffe).

**Lesehilfe.** Jede Begründung beginnt mit der Art des Belassens:

- **Grenze:** eine bekannte Vereinfachung, offen ausgewiesen.
- **Annahme:** bewusst gewählt, mit Alternative.
- **verworfen:** Der Befund trifft nicht zu, oder die Änderung wäre falsch.
- **verschoben:** berechtigt, aber nicht jetzt.

Die Nummern der Punkte (G1, Q1 …) bleiben fest; eine fehlende Nummer ist erledigt. Die dritte Spalte nennt die
Entscheide, die den Punkt regeln, und die betroffenen Parameter.

## G Grundlagen und Arbeitsweise

| Punkt | Warum so belassen | Entscheid |
|---|---|---|
| G1 · Das Modell ist nur von KI-Modellen geprüft; kein Mensch hat den Code gelesen und freigegeben. | **Grenze.** Jeder Bauschritt wurde von einem anderen Claude-Modell geprüft als dem, das ihn gebaut hat, jeder Befund von einem Gegenprüfer nachgerechnet, das Stichjahr 2030 ohne Code in allen Spalten nachgerechnet. Eine Prüfung durch Fachleute steht aus; das steht auf der Seite «Qualitätssicherung», im README und auf der Webseite, und eine Vorlage für Fachleute zum Nachrechnen folgt als offener Punkt. | [G-4.8](G-4-pruefung-und-freigabe.md#g-4-8), [G-1.6](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6), [G-4.2](G-4-pruefung-und-freigabe.md#g-4-2), [G-3.5](G-3-technik-und-aufbau.md#g-3-5) |
| G2 · Bauen und Prüfen mit Modellen desselben Herstellers ist keine unabhängige Prüfung. | **Grenze.** Gebaut und geprüft wurde nie mit demselben Modell; geprüft wurde mit mehreren Prüfern und einem Skeptiker, der jede Zahl selbst nachrechnet. Unabhängig im strengen Sinn ist erst die Prüfung durch Fachleute (siehe G1). | [G-4.2](G-4-pruefung-und-freigabe.md#g-4-2), [G-4.8](G-4-pruefung-und-freigabe.md#g-4-8) |
| G3 · Der Schutz des Hauptzweigs (Hook) lässt sich umgehen (Shell-Umwege, Browser, Git-Aliase, Skripte, Löschen über `cd` in den Hook-Ordner). | **Grenze.** Der Hook ist eine Leitplanke gegen Versehen einer KI-Sitzung, kein Sicherheitsschutz; die bekannten Lücken stehen im Entscheid zu den Grenzen des Schutzes. Ab der Veröffentlichung schützt der Branch-Schutz von GitHub; danach wird der Hook vereinfacht. Den Hook ändert nur ein Mensch. | [G-5.3](G-5-schutz-des-hauptzweigs.md#g-5-3), [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1), [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2) |
| G4 · Der Hook blockiert manchmal harmlose Befehle (z. B. `sed`-Muster, `--jq`, Lesen des Hooks mit `awk`). | **Annahme.** Im Zweifel blockieren ist sicherer als durchlassen; alle abgelehnten Befehle liessen sich einfacher schreiben. Änderungen am Hook macht nur ein Mensch. | [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1), [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2) |
| G5 · GitHub-Actions sind per Tag statt per Commit-Prüfsumme gebunden; Quarto wird ohne Prüfsumme geladen. | **verschoben.** Betrifft nur die Werkzeugkette, nicht die Zahlen; vor der Veröffentlichung entscheidet ein Mensch. | [G-3.3](G-3-technik-und-aufbau.md#g-3-3) |
| G6 · Kein CI-Schritt markiert Änderungen an `.claude/` oder `.github/workflows/`. | **verschoben.** Solche Änderungen werden im Pull-Request-Text genannt und von einem Menschen angesehen; ein eigener CI-Schritt ist bewusst offen. | [G-5.3](G-5-schutz-des-hauptzweigs.md#g-5-3), [G-4.1](G-4-pruefung-und-freigabe.md#g-4-1) |
| G7 · Alle Commits tragen die noreply-Adresse des Projektkontos, die dessen Namen enthält. | **Annahme.** Autor ist das Projektkonto, keine private Adresse und kein Personenname; das ist für die Veröffentlichung so gewollt. | [G-1.5](G-1-offenheit-name-und-veroeffentlichung.md#g-1-5), [G-1.4](G-1-offenheit-name-und-veroeffentlichung.md#g-1-4) |
| G8 · Git-Hook `pre-push` auch lokal; Rechte des CI-Tokens; Regel für `main` auf GitHub. | **verschoben.** Einstellungen auf GitHub setzt nur ein Mensch, bei der Veröffentlichung (Branch-Schutz, Token nur lesen). | [G-5.1](G-5-schutz-des-hauptzweigs.md#g-5-1), [G-5.2](G-5-schutz-des-hauptzweigs.md#g-5-2), [G-1.6](G-1-offenheit-name-und-veroeffentlichung.md#g-1-6) |
| G12 · Einige Zahlen im Bericht stammen aus Nebenrechnungen ohne Skript im Repo. | **verschoben.** Sie sind als «Nebenrechnung ohne Skript» gekennzeichnet und ändern kein Ergebnis (Vorbezug der Übergangsgeneration, Rentenhöhe im Vorbezug bei Referenzalter 67, verlorene Vorbezüge des Jahrgangs 1962, Spanne 33 bis 36 Jahre für L, Läufe des Stresstests, Rückrechnung der verworfenen Neurenten-Regel). Die Zahlen «ohne Altersfaktor» stehen von Hand im Bericht; ein Test vergleicht sie mit einem Lauf. Beim Zins auf der Schuld der IV steht keine Zahl, sondern «Wirkung nicht beziffert». Offen ist ein Satz zum Übergang der Frauen im Kapitel B (0,5 Jahre gegen 4 Prozentpunkte), der eine Nebenrechnung ohne Skript trägt. Ziel bleibt jede Zahl aus einem nachvollziehbaren Lauf. | [G-4.6](G-4-pruefung-und-freigabe.md#g-4-6) |
| G15 · Im Methodenbericht haben einzelne Zeichen mehrere Bedeutungen (η, E, L, s, σ, G, N, W, R), und die Symboltabelle des Glossars passt für Kapitel C nicht mehr. | **verschoben.** Das Glossar wird neu aufgebaut. Die neuen Zeichen (Bezug des Rentenindexes, Verschiebung der Lebenserwartung nach 2055, Zuschlag auf die Rendite bei negativem Fonds) stehen schon darin. Offen sind die Symboltabelle für Kapitel C, die Zeichen mit mehreren Bedeutungen (in F und D haben N, W, R und G eine andere Bedeutung als im Glossar) und die Spalten von Modul C (Einheit Minimalrenten, «davon» bei den Kinderrenten). | [G-2.3](G-2-sprachen-und-texte.md#g-2-3) |
