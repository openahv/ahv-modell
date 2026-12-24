// Was beim Teilen eines Links erscheint. Jeder Teil davon wandert auch einzeln weiter, darum sagt jeder für sich, von wem das ist (131.11): Der Titel beginnt mit
// der Person, Beschreibung und Bild sagen «nicht von OpenAHV». Das Bild ist für alle gleich und nennt keine Zahl.

import { profileAt, stateAt } from "./lesen.js";

const IMAGE = "/daten/recht/teilen-vorschlag.png";
const CLOSED = { status: 200, title: "Zurzeit nicht sichtbar", description: "Dieser Vorschlag ist zurzeit nicht sichtbar.", index: false };
const GONE = { status: 410, title: "Gelöscht", description: "Diesen Vorschlag gibt es nicht mehr.", index: false };

async function proposal([code, number]) {
  const found = await stateAt(code, number === undefined ? null : Number(number));
  if (found.state === "none" || (found.row?.kind ?? found.kind ?? found.gone?.kind) !== "proposal") return null;
  if (found.state === "gone") return GONE;
  if (found.state === "hidden") return CLOSED;
  if (!found.row) return { status: 200, title: "Zurückgezogen", description: "Die Person hat diesen Vorschlag zurückgezogen.", index: false };
  const { title, author_name: name, author_speaks_for: organisation } = found.row;
  const voice = organisation ? `Spricht für ${organisation}.` : "Spricht in eigenem Namen.";
  return {
    status: 200,
    title: `${found.state === "withdrawn" ? "Zurückgezogen: " : ""}Vorschlag von ${name}: ${title}`,
    description: `Vorschlag von ${name}, nicht von OpenAHV. ${voice} Gerechnet mit dem offenen Modell der AHV-Finanzen.`,
    image: IMAGE,
    // Suchmaschinen führen nur zur neusten Fassung
    index: number === undefined,
  };
}

async function person([name]) {
  const row = await profileAt(name);
  if (row === null) return null;
  if (row === "hidden")
    return { status: 200, title: "Zurzeit nicht sichtbar", description: "Dieses Profil ist zurzeit nicht sichtbar.", index: false };
  return {
    status: 200,
    title: `${row.display_name}, Profil`,
    description: `Vorschläge und Interessenbindungen von ${row.display_name}. Diese Person gehört nicht zu OpenAHV.`,
    image: IMAGE,
    index: name === row.handle,
  };
}

export const pages = [
  { pattern: /^\/vorschlag\/([2-9A-HJKMNP-TV-Z]{6})(?:\/([1-9]\d{0,3}))?$/, file: "vorschlag.html", stage: 2, publicFrom: 3, preview: proposal },
  { pattern: /^\/person\/([a-z][a-z0-9-]{2,39}|[2-9A-HJKMNP-TV-Z]{6})$/, file: "person.html", stage: 2, publicFrom: 3, preview: person },
];
