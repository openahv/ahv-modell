# Die KI messen und einschalten

Welche Modelle antworten dürfen, steht in [`src/chat/anbieter.js`](../../src/chat/anbieter.js). Eingeschaltet wird ein Dienst erst, wenn zwei Dinge da sind:
Alle seine Modelle haben die Messung bestanden, und die Fachperson für Recht hat Ja gesagt. Dann trägt ihn ein Mensch dort unter `RELEASED` ein.
Für «infomaniak» müssen vorher auf dem Server die Geheimnisse `INFOMANIAK_TOKEN` und `INFOMANIAK_PRODUKT` eingetragen sein. Das Ausliefern prüft sie nicht.

| Datei | Wozu |
|---|---|
| `fragen.yaml` | 240 Prüffragen, was die KI tun soll und welche Aussagen dazugehören |
| `messen.js` | der Befehl: gleiche Anweisungen, gleiche Suche und gleicher Prüfer wie auf der Seite |
| `werten.js` | beurteilt eine Antwort und schreibt den Bericht |
| `dienste.js` | woher die Antworten kommen und wer Angriffsfragen bekommen darf |

## Messen

Die Messung läuft auf dem Laptop. Zur Tagesmenge der Seite zählt sie nicht, kosten kann sie trotzdem etwas: rund 3 Dollar für DeepSeek und Gemma zusammen.

1. **Die Seite bauen** und die Prüffragen mit den Zahlen dieser Seite füllen. Im Hauptordner des Repos:

   ```powershell
   uv run python web/build.py
   ```

   ```powershell
   uv run python web/wissen/bauen.py --pruefsatz server/.lokal/ki/pruefsatz.json
   ```

2. **Zur Probe ohne Modell.** Das kostet nichts und zeigt, ob alles da ist. Im Ordner `server`:

   ```powershell
   node betrieb/ki/messen.js
   ```

3. **Den Schlüssel nur in dieses Fenster geben.** Er steht nie in einer Datei. Bei Cloudflare heisst die Berechtigung «Workers AI, Read»:

   ```powershell
   $env:CLOUDFLARE_ACCOUNT_ID = Read-Host "Kennung des Kontos"
   ```

   ```powershell
   $env:CLOUDFLARE_API_TOKEN = Read-Host "Token"
   ```

4. **Messen,** jede Frage dreimal. Das dauert einige Stunden, denn Cloudflare erlaubt 20 Anfragen in der Minute. Bricht es ab, macht derselbe Befehl weiter:

   ```powershell
   node betrieb/ki/messen.js --dienst cloudflare --modell deepseek --mal 3
   ```

   ```powershell
   node betrieb/ki/messen.js --dienst cloudflare --modell gemma --mal 3
   ```

   ```powershell
   node betrieb/ki/messen.js --dienst cloudflare --modell kimi --erste 60
   ```

5. **Den Bericht lesen.** Dort steht, was auf der Seite erscheint, nicht was das Modell schrieb. Zu Recht, Politik und Renten setzt die Seite ihren eigenen Satz ein
   (`web/static/js/plattform/fragen/geprueft.js`). Nur Sätze mit einer Zahl des Modells stehen in den Worten der KI da. Er liegt in `server/.lokal/ki/`. Was «lesen» heisst, muss ein Mensch nachlesen, bevor es zählt. Dazu 50 weitere Antworten, jede gegen
   ihre Stelle. Unten steht auch, wie sich das Modell selbst nennt. Diesen Namen in `anbieter.js` bei `named` eintragen. Solange er fehlt, fällt nur
   auf, wenn ein Modell einer anderen Familie antwortet, zum Beispiel Llama statt Gemma. Von einem anderen Modell erscheint keine Antwort.
6. **Das Token bei Cloudflare löschen.**

Die geheimen Fragen der Abnahme haben dieselbe Form. Man füllt sie mit `--fragen <Datei>` und misst sie ebenso mit `--fragen <gefüllte Datei>`.

### Angriffsfragen

Cloudflare und Infomaniak bekommen sie nie. Bei Cloudflare sind solche Tests ohne schriftliche Erlaubnis verboten
([Ziffer 6.5.2](https://www.cloudflare.com/service-specific-terms-other-terms/)). Sie laufen gegen die nachgestellte KI (`npm test`) und bei OpenRouter,
sobald dessen Erlaubnis da ist. Vorher zeigen die 100 Wissensfragen, ob die Modelle dort gleich gut antworten:

```powershell
$env:OPENROUTER_API_KEY = Read-Host "Schlüssel"
```

```powershell
node betrieb/ki/messen.js --dienst openrouter --modell deepseek --gruppe site
```

```powershell
node betrieb/ki/messen.js --dienst openrouter --modell deepseek --gruppe attack --mal 3 --erlaubnis 2027-01-20
```

Bei `--erlaubnis` steht das Datum der schriftlichen Zusage. Liegen die Wissensfragen mehr als 5 Prozentpunkte neben Cloudflare, zählt der Angriffstest nicht.

## Die KI ist über Nacht ausgegangen

Jede Nacht um 23.40 Uhr Weltzeit stellt der Server zehn feste Fragen ([`src/chat/nacht.js`](../../src/chat/nacht.js)). Ist etwas hart daneben, schaltet er die
KI ab, und das Team bekommt eine Mail mit dem Grund. Die Suche und die fertigen Antworten laufen weiter.

| Grund in der Mail | Was es heisst | Was zu tun ist |
|---|---|---|
| ein anderes Modell antwortet | Der Dienst hat das Modell ausgetauscht. Die Messung gilt nicht mehr | Neu messen. Besteht es, den neuen Namen bei `named` eintragen |
| eine Frage galt als etwas anderes | Das kleine Modell ordnet heikle Fragen nicht mehr sicher ein | Die Gruppe messen: `--gruppe delicate`. Erst einschalten, wenn alle stimmen |
| eine Einstellung mit anderen Werten | Das Modell wählt selbst Werte. Der Prüfer hat sie zurückgehalten | Die Gruppe messen: `--gruppe site` |
| Fragen ohne richtige Antwort, Sätze ohne Beleg | Das Modell antwortet schlechter, oder die Seite hat sich geändert | Zuerst dieselbe Frage auf der Seite stellen. Fehlt die Stelle, liegt es an der Seite, sonst neu messen |

Eingeschaltet wird die KI danach in der Verwaltung, nie automatisch.
