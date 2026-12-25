// Ein Bild als einfache Liste von Formen. Im Browser werden daraus Knoten, beim Bau der Seite und für eine Datei wird daraus Text. So gibt es jede
// Zeichnung nur einmal. Attribute stehen als Attribute da und nie in «style», denn das sperrt die Sicherheitsregel der Seite.

import { cleanText } from "../zeichen.js";

const SVG = "http://www.w3.org/2000/svg";

/** @typedef {{ tag: string, attributes: object, children: (Shape | string)[] }} Shape */

/**
 * Eine Form, zum Beispiel shape("line", { x1: 0, y1: 0, x2: 10, y2: 0 }).
 * @returns {Shape}
 */
export function shape(tag, attributes = {}, ...children) {
  const kept = Object.entries(attributes).filter(([, value]) => value !== null && value !== undefined && value !== false);
  return {
    tag,
    attributes: Object.fromEntries(kept.map(([name, value]) => [name, typeof value === "number" ? Number(value.toFixed(2)) : value])),
    children: children.flat(Infinity).filter((child) => child !== null && child !== undefined && child !== false),
  };
}

/** Als Knoten für die Seite. */
export function toNode(item) {
  if (typeof item !== "object") return document.createTextNode(String(item));
  const node = document.createElementNS(SVG, item.tag);
  for (const [name, value] of Object.entries(item.attributes)) node.setAttribute(name, value);
  node.append(...item.children.map(toNode));
  return node;
}

const SAFE = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const safe = (text) => cleanText(String(text)).replace(/[&<>"]/g, (sign) => SAFE[sign]);

/** Als Text für eine Datei oder für die gebaute Seite. */
export function toMarkup(item) {
  if (typeof item !== "object") return safe(item);
  const attributes = Object.entries(item.attributes).map(([name, value]) => ` ${name}="${safe(value)}"`);
  const start = `<${item.tag}${attributes.join("")}`;
  return item.children.length ? `${start}>${item.children.map(toMarkup).join("")}</${item.tag}>` : `${start}/>`;
}

/** Ein ganzes Bild als eigene Datei. */
export const toFile = (item) => `${toMarkup({ ...item, attributes: { xmlns: SVG, ...item.attributes } })}\n`;
