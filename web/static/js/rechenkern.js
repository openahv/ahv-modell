// Rechenadapter: die einzige Stelle, an der die Seite das Modell rechnen lässt. Dahinter steht heute
// das Modell im Browser (rechen-worker.js). Eine Rechen-API liesse sich hier anschliessen, ohne dass
// die Seiten sich ändern: start(), rechnen(basedOn, values) und szenariodatei(basedOn, values) blieben gleich.

export class Rechenkern {
  // bytecode: ob der Bau die übersetzte Fassung der Pakete mitgibt (daten/stand.json).
  constructor(onStatus, bytecode = false) {
    this.onStatus = onStatus;
    this.bytecode = bytecode;
    this.worker = null;
    this.ready = null;
    this.running = null; // { id, resolve }
    this.waiting = null; // neueste Anfrage, die auf den laufenden Lauf wartet
    this.count = 0;
    this.file = null; // { id, resolve } der Szenariodatei, die das Modell gerade schreibt
    this.pace = null; // { id, resolve } der Umrechnung eines Tempos in einen Stützpunkt
    this.fan = null; // { id, resolve } eines Schritts des Fächers
    this.tasks = new Map(); // id -> resolve der Schritte der Wirkung je Einstellung
  }

  // Lädt Laufzeit, Pakete und Modell. Mehrfach aufrufbar; geladen wird einmal.
  start() {
    if (this.ready) return this.ready;
    this.ready = new Promise((resolve, reject) => {
      this.worker = new Worker(new URL("./rechen-worker.js", import.meta.url), { type: "module" });
      this.worker.onerror = (event) => reject(new Error(event.message || "Worker"));
      this.worker.onmessage = (event) => {
        const message = event.data;
        if (message.type === "status") this.onStatus(message.step);
        else if (message.type === "bereit") resolve();
        else if (message.type === "fehler") reject(new Error(message.message));
        else if (message.type === "ergebnis") this.finish(message);
        else if (message.type === "faecher" && this.fan?.id === message.id) {
          this.fan.resolve(message.answer);
          this.fan = null;
        } else if (message.type === "wirkung" || message.type === "nebenbei" || message.type === "zusatz") {
          this.tasks.get(message.id)?.(message.answer);
          this.tasks.delete(message.id);
        } else if (message.type === "tempo" && this.pace?.id === message.id) {
          this.pace.resolve(message.answer);
          this.pace = null;
        } else if (message.type === "datei" && this.file?.id === message.id) {
          this.file.resolve(message.answer);
          this.file = null;
        }
      };
      this.worker.postMessage({ type: "start", bytecode: this.bytecode });
    });
    return this.ready;
  }

  finish(message) {
    const done = this.running;
    this.running = null;
    if (done && done.id === message.id) done.resolve({ ...message.answer, ms: message.ms });
    if (this.waiting) {
      const next = this.waiting;
      this.waiting = null;
      this.send(next.request, next.resolve);
    }
  }

  send(request, resolve) {
    this.count += 1;
    this.running = { id: this.count, resolve };
    this.worker.postMessage({ type: "rechnen", id: this.count, request });
  }

  // Die Einstellungen als Szenariodatei (YAML), geschrieben vom Modell selbst (web_export.scenario_file).
  szenariodatei(basedOn, values) {
    return new Promise((resolve) => {
      this.count += 1;
      this.file = { id: this.count, resolve };
      this.worker.postMessage({ type: "szenariodatei", id: this.count, request: { based_on: basedOn, values } });
    });
  }

  // Der Stützpunkt, der zu einem Tempo gehört (web_export.pace_support); das Modell rechnet ihn, nicht die Seite.
  // setting: die Einstellung der Karte, weil Messwert-Start und Zwischenwert den Anfang der Linie bestimmen.
  tempo(basedOn, card, perYear, setting = null) {
    return new Promise((resolve) => {
      this.count += 1;
      this.pace = { id: this.count, resolve };
      this.worker.postMessage({ type: "tempo", id: this.count, request: { based_on: basedOn, card, per_year: perYear, setting } });
    });
  }

  // Ein Schritt des Fächers einer eigenen Einstellung (web_stochastic): "start" mit Einstellung, Modell und
  // Zahl der Läufe, "schritt" mit der Zahl der nächsten Läufe, "ergebnis" für die Zusammenfassung.
  faecher(step, request = {}) {
    return new Promise((resolve) => {
      this.count += 1;
      this.fan = { id: this.count, resolve };
      this.worker.postMessage({ type: "faecher", id: this.count, step, request });
    });
  }

  // Die Wirkung je Einstellung (web_export.effects_json). Mit «step» rechnet das Modell nur einen Lauf und merkt ihn
  // sich, ohne «step» liefert es das Ergebnis aus den gemerkten Läufen. Die Schritte laufen einzeln, damit der Rechner
  // dazwischen frei bleibt.
  wirkung(request) {
    return new Promise((resolve) => {
      this.count += 1;
      this.tasks.set(this.count, resolve);
      this.worker.postMessage({ type: "wirkung", id: this.count, request });
    });
  }

  // Ein Lauf neben der Einstellung der Person (eine gespeicherte Variante, ein anderes Szenario): Er wartet, bis das Modell frei ist, und
  // verdrängt keine Anfrage des Rechners.
  nebenbei(basedOn, values) {
    return new Promise((resolve) => {
      this.count += 1;
      this.tasks.set(this.count, resolve);
      this.worker.postMessage({ type: "nebenbei", id: this.count, request: { based_on: basedOn, values } });
    });
  }

  // Eine Stelle zum Anknüpfen für die Plattform der Fachleute: ruft eine Funktion aus einem Modul auf, das der Rechner nicht mitlädt
  // (rechen-worker.js). Ohne Plattform ruft das niemand auf.
  zusatz(module, call, request) {
    return new Promise((resolve) => {
      this.count += 1;
      this.tasks.set(this.count, resolve);
      this.worker.postMessage({ type: "zusatz", id: this.count, module, call, request });
    });
  }

  // Ein Lauf des Modells: Ausgangsszenario und Reglerwerte. Läuft schon einer, wartet nur die
  // neueste Anfrage; ältere wartende werden mit { superseded: true } beantwortet. need: Start- und Zieljahr des
  // Finanzierungsbedarfs, oder false, wenn er nicht gebraucht wird (er kostet mehrere Läufe).
  rechnen(basedOn, values, need = undefined) {
    return new Promise((resolve) => {
      const request = { based_on: basedOn, values, ...(need === undefined ? {} : { need }) };
      if (this.running) {
        if (this.waiting) this.waiting.resolve({ superseded: true });
        this.waiting = { request, resolve };
      } else {
        this.send(request, resolve);
      }
    });
  }
}
