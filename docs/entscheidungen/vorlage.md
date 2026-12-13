# X-n Titel des Überthemas

Teil von [X Name des Modellteils](README.md#x-name-des-modellteils). Begriffe: [Begriffe und
Abkürzungen](README.md#begriffe). _Ein bis drei Sätze: was dieses Überthema
umfasst und wie seine Entscheide zusammenhängen._

> **Hinweise zur Vorlage** (beim Kopieren löschen)
>
> - Eine Seite je Überthema, Dateiname `X-n-kurzer-titel.md` (Kleinbuchstaben, Umlaute als ae, oe, ue). `X` ist der
>   Buchstabe des Modellteils: G Grundlagen und Arbeitsweise, Q Quellen und Daten, A Demografie, B Erwerb und
>   Beiträge, C Leistungen, D Finanzen, L Langfrist und Szenarien, V Prüfung an der Vergangenheit.
> - Ein Entscheid beantwortet genau eine Frage, die man für sich ändern könnte. Kürzel `X-n.m`; die Nummern laufen
>   innerhalb des Überthemas ohne Lücke und bleiben fest. Ein neuer Entscheid bekommt die nächste freie Nummer.
> - Vor jedem Entscheid steht sein fester Anker `<a id="x-n-m"></a>` (Kleinbuchstaben, Bindestriche), dann die
>   Überschrift `## X-n.m Titel`. Verweise schreiben `[Entscheid C-2.1 (Treiber der Witwenrenten)](C-2-hinterlassenen-und-kinderrenten.md#c-2-1)`.
> - Jedes der zehn Felder steht in jedem Entscheid, in dieser Reihenfolge. Gibt es nichts zu sagen, steht das dort
>   mit Grund (z. B. «Regler: nein, Recht des Basisjahres»).
> - Jede Zahl in «Wirkung» kommt aus einem Lauf, der im Repo nachvollziehbar ist: eine Szenariodatei oder ein Skript,
>   im Feld genannt (meist die [Kernzahlen der Läufe](kernzahlen.md)). Gibt es keinen solchen Lauf, steht die
>   Wirkung in Worten.
> - Ändert sich ein Entscheid nach Version 1.0, steht darin «gilt ab Version …» und was vorher galt. Danach eine
>   Zeile im Index ([README](README.md)) und ein Eintrag in `CHANGELOG.md`.
> - Keine Personennamen; Rollen statt Namen. Keine Zugangsdaten, nichts Vertrauliches.

<a id="x-n-1"></a>

## X-n.1 Titel des Entscheids

**Frage:** _Eine Frage, so gestellt, dass sie ohne Vorwissen verständlich ist._

**Entscheid:** _Leitsatz, der die Frage beantwortet, höchstens rund 250 Zeichen._

1. _Teilregel, wenn nötig: kurz, eine je Zeile._
2. _…_

**Begründung:** _Warum so? Ausführlich und für Aussenstehende verständlich: Logik, Rechnung, Gesetz, Fachpraxis. Wer
die Begründung gelesen hat, soll den Entscheid nachvollziehen und prüfen können._

**Quellen:**

- _Quellen-ID aus `data/sources.yaml` (Herausgeber, Titel) mit Fundstelle: Tabelle, Seite, Artikel._

**Verworfene Alternativen:**

- _Alternative: warum nicht. Eine Zeile je Alternative._

**Wirkung:** _Was ändert der Entscheid an den Kernzahlen, mit dem Lauf, aus dem die Zahl stammt; sonst in Worten._

**Im Modell:** _Parameter-IDs, Gleichung im Methodenbericht (Kapitel und Marke, z. B. `@eq-fortschreibung` im Kapitel
«Demografie»), Funktion im Code._

**Regler:** _ja (Parameter, Bereich) oder nein (Grund)._

**Geprüft:** _Tests (Datei), Nachrechnung, Vergleich mit amtlichen Zahlen._

**Festgelegt von:** _der KI (Claude) | dem Projekt OpenAHV._
