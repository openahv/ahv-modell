# Wissensbasis

Daraus antworten die Suche, die Seite «Fragen», das Fenster «Hilfe» und später die KI. Der Bau liest die fertigen Seiten und den Export des Modells und schreibt nach `web/dist/daten/wissen/`:

- `index-<Stand>.json`: der Index der Suche. Er lädt erst, wenn jemand sucht (rund 400 kB gepackt).
- `<Stand>/<Kennung>.json`: je Stelle eine kleine Datei mit ihrem ganzen Text. Die Seite holt nur jene, die sie zeigt.

Ist die Plattform eingeschaltet, baut `web/build.py` sie am Schluss selbst. Von Hand geht es so:

```bash
uv run python web/build.py            # zuerst die ganze Seite
uv run python web/wissen/bauen.py     # dann die Wissensbasis, unter einer Minute
```

## Was wo steht

| Datei | Inhalt |
|---|---|
| `antworten.yaml` | fertige Antworten auf die häufigsten Fragen, die Rechnungen dafür und drei Beispielfragen je Seite |
| `alltag.yaml` | wie Laien nach einer Stelle fragen. Nur für die Suche, die Seite zeigt es nicht |
| `aussen.yaml` | Artikel aus Gesetzen im Wortlaut und Seiten der Ämter, auf die sich Antworten stützen |
| `begriffe.yaml` | Begriffe, die im Verzeichnis des Entscheidkatalogs fehlen oder dort nur kurz stehen. Bei beiden gilt dieser Eintrag |
| `zahlen.yaml` | je Gruppe von Reihen eine Karte. Sie kennt jedes Jahr, «AHV Defizit 2037» zeigt genau dieses |
| `faelle.yaml` | feste Sätze, zum Beispiel wenn jemand eine Empfehlung will |
| `suchwoerter.yaml` | Alltagswort und das Wort, unter dem die Seite die Sache führt. Dazu kommen jene aus `../texts/de/suchwoerter.yaml`, die auch die Seite ohne Plattform braucht |
| `bauen.py`, `stellen.py`, `suchindex.py` | Bau, Zerlegung der Seiten in Stellen, Gewichte der Suche |
| `../static/js/plattform/fragen/suchlogik.js` | die Suche im Browser. Sie zerlegt Wörter genau gleich wie `suchindex.py` |

## Eine Antwort schreiben

Ein Eintrag in `antworten.yaml`, mehr braucht es nicht. Was die Felder heissen, steht oben in der Datei.

1. **Zuerst die Stelle lesen,** die unter `read` steht. Was dort nicht steht, gehört nicht in die Antwort.
2. **Nie ein Ergebnis des Modells tippen.** Es steht als Marke da, zum Beispiel `[[q fund_ratio base 2040]]`. Für eine andere Einstellung trägt man sie oben unter `runs` ein, und der Bau rechnet sie. Unterschiede rechnet er auch: `[[calc 0.001 1 q … - q …]]`.
3. **Hängt ein Satz an einem Ergebnis,** zum Beispiel «Das Geld reicht bis 2130», kommt die Bedingung unter `holds`.
4. **Kurze Sätze, einfache Wörter, kein Urteil** über eine Reform. Keine Gedankenstriche und keine Semikolons.
5. **Gilt etwas nur bis zu einem Tag,** zum Beispiel vor einer Abstimmung, steht er unter `until`. Danach zeigt die Suche die Antwort nicht mehr, auch wenn die Seite seither nicht neu gebaut ist.
6. **Unter `also`** ein paar andere Arten, dasselbe zu fragen. Das hilft der Suche mehr als alles andere.

## Ein Gesetz zitieren

Auf Fragen nach den eigenen Rechten antwortet die Seite nur mit der allgemeinen Regel und nennt den Artikel. Der steht in `aussen.yaml`, Wort für Wort aus der Datei in `data/raw/`. Ein Test vergleicht jeden Satz. Auslassen ist erlaubt, «…» zeigt es.

Seiten der Ämter stehen dort in eigenen Worten, mit dem Tag, an dem sie jemand gelesen hat. Sie veralten. Wer eine Antwort ändert, liest zuerst die Seite nach.

Kommt ein neues Gesetz, zum Beispiel mit neuen Beträgen, zuerst die Datei und `data/sources.yaml` erneuern, dann hier `source`, `stand` und den Wortlaut.

## Wann der Bau abbricht

Ein Link führt ins Leere. Eine Bedingung gilt nicht mehr. Eine getippte Zahl steht an keiner der genannten Stellen. Ein Anteil steht ohne Prozentzeichen da. Eine Reihe des Modells hat keine Karte. Der Rechner nimmt eine Einstellung nicht an. Die Seiten zeigen einen anderen Stand als der Export, oder das Modell rechnet heute anders als beim Bau der Seite.

Nur ein Hinweis kommt, wenn `alltag.yaml` eine Stelle nennt, die es nicht mehr gibt, oder wenn eine Antwort abgelaufen ist.

## Prüfen

```bash
uv run pytest tests/test_plattform_fragen_suche.py     # die Suche, ohne Modell und ohne Bau
uv run pytest tests/test_plattform_fragen_wissen.py    # die echte Seite, dazu jede Prüfung gegen etwas Kaputtes
cd server && npm test                                  # die Ansicht «Fragen» in einem nachgebauten Browser
```

Ob die Suche gut ist, sagen diese Tests nicht, denn ihre Fragen sind bekannt. Das zeigen nur neue Fragen von jemandem, der die Seite nicht kennt.

Antworten und Alltagsfragen hat eine KI geschrieben. Das Gegenlesen durch einen Menschen steht aus.
