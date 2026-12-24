// Lädt eine Datei absichtlich falsch. Benutzt nur starten.js, mit der Nummer des Fehlers in GEGENPROBE.

import { registerHooks } from "node:module";
import { MISTAKES } from "./fehler.js";

const mistake = MISTAKES[Number(process.env.GEGENPROBE)];
if (mistake)
  registerHooks({
    load(url, context, next) {
      const loaded = next(url, context);
      if (!url.endsWith(`/server/${mistake.file}`)) return loaded;
      const source = String(loaded.source);
      if (source.split(mistake.from).length !== 2) throw new Error(`Gegenprobe «${mistake.name}»: Die Stelle kommt nicht genau einmal vor`);
      return { ...loaded, source: source.replace(mistake.from, () => mistake.to) };
    },
  });
