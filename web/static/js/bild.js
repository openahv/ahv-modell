// Eine Grafik der Seite als Bild (PNG) sichern, etwa für eine Folie: mit Titel, Untertitel und Quelle, in doppelter Grösse. Das Bild
// entsteht im Browser; nichts wird gesendet.

const SVG_NS = "http://www.w3.org/2000/svg";
const LOOKS = ["fill", "stroke", "stroke-width", "stroke-dasharray", "stroke-linejoin", "stroke-linecap", "opacity", "font-size", "font-weight", "font-style", "font-family", "paint-order", "text-anchor", "visibility"];
const EDGE = 28;
const SCALE = 2;

// Die Zeichnung ohne das Stylesheet der Seite: Jede Form bekommt die Farben und Schriften, die sie gerade hat.
function standalone(svg) {
  const copy = svg.cloneNode(true);
  const seen = [svg, ...svg.querySelectorAll("*")];
  [copy, ...copy.querySelectorAll("*")].forEach((node, place) => {
    const style = getComputedStyle(seen[place]);
    for (const name of LOOKS) if (!node.hasAttribute(name) || !["fill", "stroke"].includes(name)) node.setAttribute(name, style.getPropertyValue(name));
    node.removeAttribute("class");
  });
  return copy;
}

function textLine(text, y, size, weight, colour, family) {
  const node = document.createElementNS(SVG_NS, "text");
  for (const [name, value] of Object.entries({ x: EDGE, y, "font-size": size, "font-weight": weight, fill: colour, "font-family": family })) node.setAttribute(name, value);
  node.textContent = text;
  return node;
}

// Bricht einen Text in Zeilen, die in die Breite passen (gemessen mit der Schrift des Bilds).
function wrapped(text, width, font) {
  const pen = document.createElement("canvas").getContext("2d");
  pen.font = font;
  const lines = [];
  for (const word of text.split(/\s+/)) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && pen.measureText(longer).width <= width) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

// heading: die Überschrift, deren Schrift der Titel im Bild bekommt.
export async function saveImage(svg, { title, subtitle = "", source, name, heading = svg.closest("section")?.querySelector("h2") }) {
  const { width, height } = svg.viewBox.baseVal;
  const family = heading ? getComputedStyle(heading).fontFamily : "Georgia, serif"; // dieselbe Schrift wie der Titel der Seite
  const plain = getComputedStyle(document.body).fontFamily;
  const titleLines = wrapped(title, width, `700 26px ${family}`);
  const underLines = subtitle ? wrapped(subtitle, width, `15px ${plain}`) : [];
  const sourceLines = wrapped(source, width, `13px ${plain}`);
  const under = EDGE + titleLines.length * 32; // hier beginnt der Untertitel
  const top = under + underLines.length * 21 + 8;
  const full = { width: width + 2 * EDGE, height: top + height + 18 + sourceLines.length * 18 + EDGE - 6 };
  const root = document.createElementNS(SVG_NS, "svg");
  for (const [key, value] of Object.entries({ xmlns: SVG_NS, viewBox: `0 0 ${full.width} ${full.height}`, width: full.width * SCALE, height: full.height * SCALE })) root.setAttribute(key, value);
  const ground = document.createElementNS(SVG_NS, "rect");
  for (const [key, value] of Object.entries({ width: full.width, height: full.height, fill: "#ffffff" })) ground.setAttribute(key, value);
  const drawing = standalone(svg);
  for (const [key, value] of Object.entries({ x: EDGE, y: top, width, height })) drawing.setAttribute(key, value);
  root.append(ground, ...titleLines.map((line, place) => textLine(line, EDGE + 22 + place * 32, 26, 700, "#1d2430", family)), ...underLines.map((line, place) => textLine(line, under + 12 + place * 21, 15, 400, "#4b5563", plain)), drawing, ...sourceLines.map((line, place) => textLine(line, top + height + 26 + place * 18, 13, 400, "#4b5563", plain)));

  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(root))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = full.width * SCALE;
  canvas.height = full.height * SCALE;
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `${name}.png`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
