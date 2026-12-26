// Was beim Teilen eines Links zu einer Grafik oder einem Vortrag erscheint. Titel, Beschreibung und Bild wandern oft einzeln weiter, darum sagt jedes für
// sich, von wem das ist: Der Titel beginnt mit der Person, Beschreibung und Bild sagen «nicht von OpenAHV». Keine Zahl steht darin.

import { stateAt } from "../oeffentlich/lesen.js";

const KINDS = {
  chart: {
    noun: "Grafik",
    subject: "Diese Grafik",
    object: "diese Grafik",
    image: "/daten/fakten/teilen-grafik.png",
    about: "Auswahl und Titel stammen von dieser Person. Die Quelle steht im Bild.",
  },
  deck: {
    noun: "Vortrag",
    subject: "Dieser Vortrag",
    object: "diesen Vortrag",
    image: "/daten/fakten/teilen-vortrag.png",
    about: "Titel und eigene Texte stammen von dieser Person.",
  },
};

const previewOf =
  (kind) =>
  async ([code, number]) => {
    const { noun, subject, object, image, about } = KINDS[kind];
    const found = await stateAt(code, number === undefined ? null : Number(number));
    // Unter /grafik/… gibt es keinen Vortrag, auch wenn der Code stimmt
    if (found.state === "none" || (found.row?.kind ?? found.kind ?? found.gone?.kind) !== kind) return null;
    if (found.state === "gone") return { status: 410, title: "Gelöscht", description: `${subject} gibt es nicht mehr.`, index: false };
    if (found.state === "hidden")
      return { status: 200, title: "Zurzeit nicht sichtbar", description: `${subject} ist zurzeit nicht sichtbar.`, index: false };
    if (!found.row) return { status: 200, title: "Zurückgezogen", description: `Die Person hat ${object} zurückgezogen.`, index: false };
    const { title, author_name: name, author_speaks_for: organisation } = found.row;
    const voice = organisation ? `Spricht für ${organisation}.` : "Spricht in eigenem Namen.";
    return {
      status: 200,
      title: `${found.state === "withdrawn" ? "Zurückgezogen: " : ""}${noun} von ${name}: ${title}`,
      description: `${noun} von ${name}, nicht von OpenAHV. ${voice} ${about}`,
      image,
      index: number === undefined, // Suchmaschinen führen nur zur neusten Fassung
    };
  };

const page = (path, kind) => ({
  pattern: new RegExp(`^/${path}/([2-9A-HJKMNP-TV-Z]{6})(?:/([1-9]\\d{0,3}))?$`),
  file: `${path}.html`,
  stage: 3,
  publicFrom: 3,
  preview: previewOf(kind),
});
export const pages = [page("grafik", "chart"), page("folien", "deck")];
