// Absichtliche Fehler beim Ergebnis eines Vorschlags und bei der Eichung. Aufbau wie in fehler.js. Jene im Modell selbst fängt
// tests/test_plattform_vorschlaege_ergebnis.py.

const script = (path, test) => (name, from, to, only) => ({
  name: `Ergebnis: ${name}`,
  file: path,
  from,
  to,
  tests: [`tests/vorschlaege/${test}.test.js`],
  only,
});
const browser = script("../web/static/js/plattform/vorschlaege/ergebnis.js", "ergebnis");
const kernel = script("../web/static/js/rechenkern.js", "ergebnis");
const worker = script("../web/static/js/rechen-worker.js", "rechen-worker");
const server = script("src/ergebnisse/eichung.js", "ergebnis");

export const PROPOSALS = [
  // ---- Der Weg durch den Browser
  browser(
    "nach einem Abbruch rechnet er weiter",
    "    onProgress?.(share);\n    signal?.throwIfAborted();",
    "    onProgress?.(share);",
    "ein Abbruch",
  ),
  browser(
    "nach einem Abbruch bewegt sich der Balken noch",
    "    signal?.throwIfAborted();\n    onProgress?.(share);",
    "    onProgress?.(share);",
    "ein Abbruch",
  ),
  browser("das Laden lässt sich nicht abbrechen", "if (!signal) return work;", "return work;", "beim Laden ab"),
  browser("eine Seite mit Rechner lädt einen zweiten", "given ? started(given) : ownKernel()", "ownKernel()", "schon einen Rechner"),
  browser("nach einem Fehler geht es nie mehr", "      own = null; // der nächste Aufruf versucht es nochmals\n", "", "heisst es «offline»"),
  browser("eine Ablehnung gilt als Ergebnis", "if (!answer.ok)", "if (false)", "lehnt das Modell"),
  browser("fehlt das Netz, heisst es «abgelehnt»", 'if (answer.fault === "offline")', "if (false)", "Modul für Vorschläge"),
  browser("ein Fehler im Code heisst «abgelehnt»", 'answer.fault ?? "refused"', '"refused"', "ein Fehler im Code"),
  browser("nach einem Absturz fragt er den toten Rechner", "      own = null;\n      kernel.worker", "      kernel.worker", "stürzt der Rechner"),
  browser("die Karte nennt ihr Modell nicht", "card: { ...card, model }", "card", "erst am Schluss"),
  kernel("die Antwort des Modells kommt nie an", ' || message.type === "zusatz"', "", "erst am Schluss"),
  worker("eine Fehlerseite gilt als Modul", '!response.ok || source.startsWith("<")', "!response.ok"),
  worker("nach einem Fehler kommt das Modul nie mehr", 'if (fault === "offline") extras.delete(module);', ""),
  worker("das Modul kommt bei jeder Frage neu", "if (!extras.has(module)) ", ""),
  worker("ein Fehler im Modul heisst «offline»", '    fault = "failed";\n', ""),
  // ---- Die Eichung
  browser("ein Browser, der falsch rechnet, fällt nicht auf", "if (!fits)", "if (false)", "Browser und Server"),
  browser("eine fehlende Zahl fällt nicht auf", "numbers.length === expected.numbers.length && ", "", "Browser und Server"),
  browser("der Browser ist grosszügiger als der Server", "const TOLERANCE = 1e-9;", "const TOLERANCE = 1e-6;", "Browser und Server"),
  server("der Server nimmt jede Zahl", "TOLERANCE = 1e-9", "TOLERANCE = 1e9", "Browser und Server"),
  server("grosse Zahlen müssen genauer sein als kleine", "TOLERANCE * Math.max(1, Math.abs(expected))", "TOLERANCE", "Browser und Server"),
  server("ohne die Zahlen des Baus gilt alles", "expected.length > 0 && numbers.length === expected.length && ", "", "Zahlen des Baus"),
];
