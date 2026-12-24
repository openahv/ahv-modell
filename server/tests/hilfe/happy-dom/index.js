// Diese Datei bekommt, wer in einem Test «happy-dom» holt (package.json). So läuft die Speicherwacht bei jedem Test mit einer Seite mit, auch wenn ihn
// jemand direkt mit «node --test» startet. Genau das füllte am 24.12.2026 ein zweites Mal den Speicher. Das Paket selbst heisst hier «happy-dom-echt».

import "../speicherwacht.js";

export * from "happy-dom-echt";
