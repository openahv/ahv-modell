// Hintergrund-Thread des Rechners: Hier läuft das Modell selbst, der Python-Code aus dem Repo,
// unverändert, mit der Python-Laufzeit Pyodide (CPython als WebAssembly). Alle Dateien kommen von
// dieser Webseite; nichts wird an einen Server gesendet. Gerechnet wird mit
// ahv_model.web_export.calculate_json, das run() aufruft (Entscheide G-3.1 und G-3.6).

import { loadPyodide } from "../pyodide/pyodide.mjs";

const PACKAGES = ["numpy", "pandas", "pydantic", "ruamel-yaml"];
let calculateJson = null;
let scenarioFileJson = null;
let paceSupportJson = null;
let fan = null; // Fächer einer eigenen Einstellung (web_stochastic): start, step, result
let effectsJson = null;
let runtime = null; // Pyodide, für ein Modul, das erst auf Wunsch dazukommt (zusatz)

const step = (name) => postMessage({ type: "status", step: name });

async function load(name, options = {}) {
  const response = await fetch(new URL(`../modell/${name}`, import.meta.url), options);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return response.arrayBuffer();
}

// Lädt alles gleichzeitig: Laufzeit, Pakete, das Modell und, wenn der Bau sie mitgibt («bytecode»), die übersetzte Fassung
// der Pakete und des Modells. Ohne sie übersetzt Python im Browser jede Datei bei jedem Besuch neu, mit gleichem Ergebnis.
async function start({ bytecode }) {
  step("laufzeit");
  const model = load("ahv-modell.zip");
  const known = load("gelesen.pickle").catch(() => null); // was der Bau schon gelesen und geprüft hat (web_start.py)
  // Das Übersetzte ist gross und nur ein Vorteil, wenn es rechtzeitig da ist: Der Rechner wartet nicht darauf, und im
  // Sparmodus oder mit 2G und 3G holt er es nicht. (Die Schätzung in Mbit/s taugt nicht dafür: An einer schnellen Leitung
  // nannte der Browser beim ersten Besuch 1,6.)
  const { saveData = false, effectiveType = "4g" } = navigator.connection ?? {};
  const fast = !saveData && effectiveType === "4g";
  const late = new AbortController();
  let translated = null;
  if (bytecode && fast) load("uebersetzt.zip", { priority: "low", signal: late.signal }).then((content) => (translated = content)).catch(() => {});
  const pyodide = await loadPyodide({ indexURL: new URL("../pyodide/", import.meta.url).href, packages: PACKAGES });
  runtime = pyodide;
  step("pakete");
  pyodide.FS.mkdirTree("/repo");
  pyodide.unpackArchive(await model, "zip", { extractDir: "/repo" });
  if (translated) pyodide.unpackArchive(translated, "zip", { extractDir: "/" });
  else late.abort();
  await pyodide.runPythonAsync('import sys\nsys.path.insert(0, "/repo/standard")\nimport numpy, pandas, pydantic, ruamel.yaml\n');
  step("modell");
  await pyodide.runPythonAsync('sys.path.insert(0, "/repo/src")\nfrom ahv_model import web_export, web_start\n');
  step("prueft");
  // inputs() lädt und prüft Quellen, Parameter und Tabellen wie auf einem Rechner. Was der Bau schon gelesen und geprüft hat,
  // gilt nur für eine Datei mit derselben Prüfsumme; jede andere liest und prüft das Modell hier.
  const read = await known;
  if (read) {
    pyodide.FS.writeFile("/repo/gelesen.pickle", new Uint8Array(read));
    await pyodide.runPythonAsync('from pathlib import Path\nweb_start.use(Path("/repo/gelesen.pickle").read_bytes())\n');
  }
  await pyodide.runPythonAsync("web_export.inputs()\n");
  calculateJson = pyodide.globals.get("web_export").calculate_json;
  scenarioFileJson = pyodide.globals.get("web_export").scenario_file_json;
  paceSupportJson = pyodide.globals.get("web_export").pace_support_json;
  effectsJson = pyodide.globals.get("web_export").effects_json;
  await pyodide.runPythonAsync("from ahv_model import web_stochastic\n");
  const module = pyodide.globals.get("web_stochastic");
  fan = { start: module.fan_start_json, step: module.fan_step_json, result: module.fan_result_json };
  postMessage({ type: "bereit" });
}

// Eine Stelle zum Anknüpfen für die Plattform der Fachleute: Ein Modul des Modells, das der Rechner nicht braucht, kommt mit seinem ersten
// Aufruf dazu (daten/recht/<modul>.py). Ohne Plattform sendet niemand diese Nachricht. Kommt keine Antwort des Moduls zustande, sagt «fault»,
// warum: «offline», es kam nicht an, oder «failed», im Code ging etwas schief.
const extras = new Map(); // Name -> Versprechen des Quelltexts
async function loadExtra(name) {
  const response = await fetch(new URL(`../daten/recht/${name}.py`, import.meta.url));
  const source = await response.text();
  if (!response.ok || source.startsWith("<")) throw new Error(`${name}: ${response.status}`); // «<»: eine Seite statt der Datei
  runtime.FS.writeFile(`/repo/src/ahv_model/${name}.py`, source);
  await runtime.runPythonAsync("import importlib\nimportlib.invalidate_caches()\n");
}
async function extra({ module, call, request }) {
  let fault = "offline";
  try {
    if (!extras.has(module)) extras.set(module, loadExtra(module));
    await extras.get(module);
    fault = "failed";
    return JSON.parse(runtime.pyimport(`ahv_model.${module}`)[call](JSON.stringify(request)));
  } catch (error) {
    if (fault === "offline") extras.delete(module); // der nächste Aufruf versucht es nochmals
    return { ok: false, fault, message: String(error.message ?? error) };
  }
}

self.onmessage = (event) => {
  const message = event.data;
  if (message.type === "start") {
    start(message).catch((error) => postMessage({ type: "fehler", message: String(error.message ?? error) }));
  } else if (message.type === "szenariodatei") {
    try {
      postMessage({ type: "datei", id: message.id, answer: JSON.parse(scenarioFileJson(JSON.stringify(message.request))) });
    } catch (error) {
      postMessage({ type: "datei", id: message.id, answer: { ok: false, message: String(error.message ?? error) } });
    }
  } else if (message.type === "wirkung") {
    try {
      postMessage({ type: "wirkung", id: message.id, answer: JSON.parse(effectsJson(JSON.stringify(message.request))) });
    } catch (error) {
      postMessage({ type: "wirkung", id: message.id, answer: { ok: false, message: String(error.message ?? error) } });
    }
  } else if (message.type === "nebenbei") {
    try {
      postMessage({ type: "nebenbei", id: message.id, answer: JSON.parse(calculateJson(JSON.stringify(message.request))) });
    } catch (error) {
      postMessage({ type: "nebenbei", id: message.id, answer: { ok: false, message: String(error.message ?? error) } });
    }
  } else if (message.type === "tempo") {
    try {
      postMessage({ type: "tempo", id: message.id, answer: JSON.parse(paceSupportJson(JSON.stringify(message.request))) });
    } catch (error) {
      postMessage({ type: "tempo", id: message.id, answer: { ok: false, message: String(error.message ?? error) } });
    }
  } else if (message.type === "zusatz") {
    extra(message).then((answer) => postMessage({ type: "zusatz", id: message.id, answer }));
  } else if (message.type === "faecher") {
    // Ein Schritt des Fächers (Entscheid L-4.6): start, schritt oder ergebnis; die Seite ruft Schritt für
    // Schritt auf und kann so den Fortschritt zeigen und abbrechen.
    try {
      const call = { start: fan.start, schritt: fan.step, ergebnis: fan.result }[message.step];
      postMessage({ type: "faecher", id: message.id, answer: JSON.parse(call(JSON.stringify(message.request ?? {}))) });
    } catch (error) {
      postMessage({ type: "faecher", id: message.id, answer: { ok: false, message: String(error.message ?? error) } });
    }
  } else if (message.type === "rechnen") {
    const begin = performance.now();
    try {
      const answer = JSON.parse(calculateJson(JSON.stringify(message.request)));
      postMessage({ type: "ergebnis", id: message.id, answer, ms: performance.now() - begin });
    } catch (error) {
      postMessage({ type: "ergebnis", id: message.id, answer: { ok: false, message: String(error.message ?? error) }, ms: 0 });
    }
  }
};
