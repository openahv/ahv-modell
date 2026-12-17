// Messung der Seite «Selbst rechnen» im Browser: Wörter im ersten Bildschirm, Pixel bis zur Grafik und ob die
// Grafik beim Scrollen durch alle Regler sichtbar bleibt. Einfügen in die Konsole des Browsers (oder in ein Werkzeug,
// das JavaScript in der Seite ausführt) auf http://127.0.0.1:8137/rechner.html, beim gewünschten Fenstermass
// (1280 × 800 oder 375 × 812). Der Ausdruck am Ende gibt das Ergebnis zurück.

(async () => {
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const view = () => ({ width: innerWidth, height: innerHeight });

  // Wörter im ersten Bildschirm: Wörter aller sichtbaren Textknoten, deren Zeile im Fenster liegt.
  function wordsInFirstScreen() {
    scrollTo(0, 0);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let count = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || ["SCRIPT", "STYLE", "NOSCRIPT"].includes(parent.tagName)) continue;
      const style = getComputedStyle(parent);
      if (style.visibility === "hidden" || style.display === "none") continue;
      if (parent.closest("[hidden], dialog:not([open])")) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const words = node.textContent.trim().split(/\s+/).filter(Boolean).length;
      if (!words) continue;
      const boxes = [...range.getClientRects()].filter((box) => box.width > 0 && box.height > 0);
      if (!boxes.length) continue;
      const inside = boxes.filter((box) => box.top < innerHeight && box.bottom > 0).length;
      count += Math.round((words * inside) / boxes.length);
    }
    return count;
  }

  // Abstand der Oberkante der Grafik vom Seitenanfang in Pixel.
  function pixelsToChart() {
    scrollTo(0, 0);
    const chart = document.querySelector(".grafik svg");
    return chart ? Math.round(chart.getBoundingClientRect().top + scrollY) : null;
  }

  // Scrollt in Schritten von einem halben Bildschirm bis ans Ende der Regler, mit allen Gruppen offen,
  // und zählt die Schritte, bei denen mindestens die Hälfte der Grafik im Fenster liegt.
  async function chartStaysVisible() {
    document.querySelectorAll("details.reglergruppe").forEach((group) => (group.open = true));
    await pause(300);
    const chart = document.querySelector(".grafik svg");
    let steps = 0;
    let visible = 0;
    // Nur bis ans Ende der Regler: Danach beginnt der Seitenfuss, in dem keine Regler mehr stehen.
    const raster = document.querySelector(".rechner-raster");
    const sliders = raster ? raster.getBoundingClientRect().bottom + scrollY - innerHeight : Infinity;
    const scrollers = [document.scrollingElement];
    for (const scroller of scrollers) {
      const limit = Math.min(scroller.scrollHeight - scroller.clientHeight, sliders);
      for (let top = 0; top <= limit + 1; top += innerHeight / 2) {
        scroller.scrollTop = top;
        await pause(40);
        const box = chart.getBoundingClientRect();
        const shown = Math.min(box.bottom, innerHeight) - Math.max(box.top, 0);
        steps += 1;
        if (shown >= box.height / 2) visible += 1;
      }
      scroller.scrollTop = 0;
    }
    scrollTo(0, 0);
    return { steps, visible, always: steps === visible };
  }

  return {
    window: view(),
    words: wordsInFirstScreen(),
    pixelsToChart: pixelsToChart(),
    chart: await chartStaysVisible(),
  };
})();
