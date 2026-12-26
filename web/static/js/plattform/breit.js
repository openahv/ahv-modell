// Was breiter ist als sein Platz, lässt sich seitlich schieben, zum Beispiel eine Tabelle auf dem Handy. Mit der Tastatur geht das nur, wenn das Feld
// erreichbar ist. Passt alles hinein, bleibt es aus dem Weg. Es gilt auch für Inhalte, die erst später erscheinen oder aufklappen.

// Was schon selbst einen Namen hat, ist immer erreichbar (die Zahlen zu einer Grafik in grafik.js). Das bleibt, wie es ist
const WIDE =
  ".gleichung math, .tabellenrahmen:not([aria-labelledby]), .v-slide, .v-scroll, .v-numbers, " +
  '.wirkung-tabellenfeld, .l-text table, .katalog math[display="block"]';

/** Ein Feld, in dem man anhält, braucht einen Namen: die Überschrift seiner Tabelle, sonst ihre Spalten. */
function nameOf(node) {
  if (node.localName !== "div") return null; // Eine Formel oder Tabelle, die sich selbst schiebt, bleibt für ein Vorleseprogramm, was sie ist
  const titles = [...node.querySelectorAll("caption")].slice(0, 1);
  const words = (titles.length ? titles : [...node.querySelectorAll("thead th")]).map(({ textContent }) => textContent.trim());
  return words.filter(Boolean).join(", ") || null;
}

function reach(node) {
  const isWide = node.scrollWidth > node.clientWidth;
  if (!isWide && node === document.activeElement) return; // Wer das Handy dreht, soll seinen Ort nicht verlieren. Beim nächsten Mal verschwindet es
  const name = isWide ? nameOf(node) : null;
  const wanted = { tabindex: isWide ? "0" : null, role: name && "region", "aria-label": name };
  for (const [key, value] of Object.entries(wanted)) {
    if (value === null) node.removeAttribute(key);
    else node.setAttribute(key, value);
  }
}

/** Behält alle solchen Felder in `root` im Auge, auch jene, die noch kommen. */
export function watchWide(root) {
  // Das Feld wird schmaler oder sein Inhalt breiter: Beides ändert, ob man schieben kann
  const sizes = new ResizeObserver((changes) => {
    for (const node of new Set(changes.map(({ target }) => target.closest(WIDE)))) if (node) reach(node);
  });
  function find(part) {
    for (const node of [part, ...part.querySelectorAll(WIDE)]) {
      if (!node.matches(WIDE)) continue;
      reach(node); // die Beobachtung meldet sich erst, wenn der Browser zeichnet, und das tut er im Hintergrund nicht
      sizes.observe(node);
      if (node.firstElementChild) sizes.observe(node.firstElementChild);
    }
  }
  find(root);
  const news = new MutationObserver((changes) => {
    for (const { addedNodes } of changes) for (const node of addedNodes) if (node.nodeType === 1) find(node.closest(WIDE) ?? node);
  });
  news.observe(root, { childList: true, subtree: true });
}
