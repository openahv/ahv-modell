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

const step = (name) => postMessage({ type: "status", step: name });

async function start() {
  step("laufzeit");
  const pyodide = await loadPyodide({ indexURL: new URL("../pyodide/", import.meta.url).href });
  step("pakete");
  await pyodide.loadPackage(PACKAGES, { messageCallback: () => {} });
  step("modell");
  const response = await fetch(new URL("../modell/ahv-modell.zip", import.meta.url));
  if (!response.ok) throw new Error(`ahv-modell.zip: ${response.status}`);
  pyodide.FS.mkdirTree("/repo");
  pyodide.unpackArchive(await response.arrayBuffer(), "zip", { extractDir: "/repo" });
  step("prueft");
  // inputs() lädt und prüft Quellen, Parameter und Tabellen wie auf einem Rechner (Schema, Prüfsummen).
  await pyodide.runPythonAsync(
    'import sys\nsys.path.insert(0, "/repo/src")\nfrom ahv_model import web_export\nweb_export.inputs()\n',
  );
  calculateJson = pyodide.globals.get("web_export").calculate_json;
  scenarioFileJson = pyodide.globals.get("web_export").scenario_file_json;
  paceSupportJson = pyodide.globals.get("web_export").pace_support_json;
  effectsJson = pyodide.globals.get("web_export").effects_json;
  await pyodide.runPythonAsync("from ahv_model import web_stochastic\n");
  const module = pyodide.globals.get("web_stochastic");
  fan = { start: module.fan_start_json, step: module.fan_step_json, result: module.fan_result_json };
  postMessage({ type: "bereit" });
}

self.onmessage = (event) => {
  const message = event.data;
  if (message.type === "start") {
    start().catch((error) => postMessage({ type: "fehler", message: String(error.message ?? error) }));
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
  } else if (message.type === "tempo") {
    try {
      postMessage({ type: "tempo", id: message.id, answer: JSON.parse(paceSupportJson(JSON.stringify(message.request))) });
    } catch (error) {
      postMessage({ type: "tempo", id: message.id, answer: { ok: false, message: String(error.message ?? error) } });
    }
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
