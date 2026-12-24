// Der Weg von einem Vorschlag in den öffentlichen Rechner. Dort liest weiterrechnen.js die Kennung wieder.

import { writeSettings } from "../../einstellung.js";

const LABOUR = "reference_age_pass_through_labour"; // reist in der Adresse mit, sobald jemand die andere Hälfte dieser Annahme setzt

/** Die Einstellung eines Vorschlags so, wie der Rechner sie in der Adresse liest. */
export function settingsOf(known, { scenario, values }, version) {
  return writeSettings({ parameters: { [LABOUR]: { values: { base: known.levers[LABOUR]?.today } } } }, scenario, values, version);
}

/**
 * Adresse des Rechners mit der Einstellung eines Vorschlags.
 * @param {object} known daten/recht/regler.json
 * @param {object} content Inhalt des Vorschlags
 * @param {string | null} spot «K7M2QX/2». Fehlt bei einem Entwurf, dann weiss der Rechner nicht, woher es kommt
 */
export function calculatorAddress(known, content, spot = null) {
  const hash = settingsOf(known, content.settings, content.model.version);
  return `/rechner${spot ? `?vorschlag=${spot}` : ""}${hash ? `#${hash}` : ""}`;
}
