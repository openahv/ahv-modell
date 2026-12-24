// Liniengrafik als SVG und der Rahmen einer Abbildung (Titel, Schalter, Legende, Tabelle, Quelle).
// Die Grafik zeichnet Zahlen, die das Modell gerechnet hat; sie rechnet nur Bildschirmpunkte.
// Bedienung: Maus, Finger und Tastatur (Pfeiltasten wählen das Jahr); jede Grafik gibt es als Tabelle.

import { saveImage } from "./bild.js";
import { CSV_MARK, formatAxis, formatDate, formatNumber, formatQuantity, today } from "./format.js";
import { zoneOf } from "./herkunft.js";
import { clear, el, stand, t, texts } from "./kern.js";
import { csvOf, shownSeries, valueOf, yearsOf } from "./zeitreihen.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const CHAR = 7.1; // mittlere Zeichenbreite der Achsenschrift in Pixel, für den Platz der Beschriftung
const BAND = 16; // Höhe des Bands über der Fläche, das die Herkunft der Jahre zeigt
const BAND_CHAR = 6.4; // mittlere Zeichenbreite seiner Schrift
let chartCount = 0; // für eindeutige Namen der Streifen jeder Grafik

// Die Zusammenfassung einer Grafik (vorgelesen und über der Tabelle), mit der Herkunft ihrer Jahre.
function summaryOf(config) {
  const zones = config.zones ?? [];
  if (!zones.length) return config.summary;
  return `${config.summary} ${t("grafik.zusammenfassung_herkunft", { zonen: zones.map((zone) => zone.label).join("; ") })}`;
}

function svg(tag, attributes = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== null && value !== undefined) node.setAttribute(name, value);
  }
  for (const child of children.flat(Infinity)) {
    if (child !== null && child !== undefined) {
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  }
  return node;
}

// Runde Achsenwerte, die den Bereich abdecken.
export function ticksFor(min, max, wanted) {
  const span = max - min || 1;
  const raw = span / wanted;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((value) => value >= raw);
  const ticks = [];
  // Jeder Strich ist ein Vielfaches der Schrittweite. Wer sie aufaddiert, trifft die Null nicht genau, und an der Achse stünde «0,0000 %».
  for (let count = Math.floor(min / step); count * step <= max + step * 0.999; count += 1) {
    ticks.push(Number((count * step).toPrecision(12)));
  }
  return ticks;
}

function yearTicks(from, to, width) {
  const span = to - from;
  const step = [1, 2, 5, 10, 20, 25].find((candidate) => (span / candidate) * 46 <= width) ?? 25;
  const ticks = [];
  for (let year = Math.ceil(from / step) * step; year <= to; year += step) ticks.push(year);
  if (ticks[0] - from >= step * 0.6) ticks.unshift(from);
  return ticks;
}

// config: { from, to, unit, series: [{id, label, short, tip, values, first, cls, thin, band, observed, back, bsv, earlier}],
//           marks: [{value, label}], zones: [{kind, from, to, label, short, mini, tip}], summary, reading, empty }
// Reihen mit «layer» (Nummer ab 0) stapelt die Grafik als Flächen, unten die erste; «yearMarks» sind senkrechte Marken in
// einem Jahr: [{year, label, row}]; row setzt den Namen eine Zeile tiefer, wenn zwei Marken nahe beieinander stehen.
// reading: Lesesatz unter dem Titel der Abbildung (wer die Linien rechnet, woher die Annahmen kommen).
// label: Name in Legende und Tabelle; short: am Linienende; tip: beim Zeiger (sonst label). legendValue: ein Wert hinter dem Namen
// in der Legende, der auf dem Handy wegfällt.
export function lineChart(container, getConfig) {
  const tip = el("div", { class: "grafik-tipp leer", role: "group" });
  const live = el("p", { class: "nur-vorlesen", "aria-live": "polite" });
  chartCount += 1;
  const stripes = `herkunft-streifen-${chartCount}`;
  let active = null;
  let geometry = null;
  let closeCurrent = null;
  // Ein Tipp daneben oder Esc schliesst das Infofeld; nichts bleibt hängen.
  const outside = (event) => {
    if (active !== null && !container.contains(event.target)) closeCurrent?.();
  };
  const escape = (event) => {
    if (event.key === "Escape" && active !== null) closeCurrent?.();
  };
  document.addEventListener("pointerdown", outside);
  document.addEventListener("keydown", escape);

  function draw() {
    const config = getConfig();
    // Vergrösserung für den Vortrag (scale): Linien, Punkte und Schrift wachsen zusammen.
    const scale = config.scale ?? 1;
    const width = Math.max(280, Math.floor(container.clientWidth / scale));
    const wide = width >= 560;
    const height = config.height ?? Math.min(430, Math.max(250, Math.round(width * 0.52)));
    const years = yearsOf(config);
    const visible = shownSeries(config).map((series) => ({
      ...series,
      points: years.map((year) => valueOf(series, year)),
    }));
    if (!visible.length) {
      // Kein Wert im Zeitraum (etwa nur Jahre vor der Projektion, zu denen es keine amtliche Zahl gibt)
      clear(container).append(el("p", { class: "grafik-leer" }, config.empty ?? t("grafik.leer")), live);
      return;
    }

    const all = visible.flatMap((series) => series.points).filter((value) => value !== null);
    // Der Schatten der Bandbreite früherer Prognosen (bandbreite.js) liegt um die Linie und zählt für die Achse mit.
    for (const series of visible) {
      series.spread = series.half ? years.map((year) => valueOf({ values: series.half, first: series.first }, year)) : null;
      series.spread?.forEach((half, place) => {
        if (half !== null && series.points[place] !== null) all.push(series.points[place] - half, series.points[place] + half);
      });
      // Der Fächer der Monte-Carlo-Simulation (faecher.js): Flächen zwischen zwei Perzentilen, zählt für die Achse mit.
      series.fanPoints = series.fan
        ? series.fan.map((band) => ({
            level: band.level,
            lo: years.map((year) => valueOf({ values: band.lo, first: series.first }, year)),
            hi: years.map((year) => valueOf({ values: band.hi, first: series.first }, year)),
          }))
        : null;
      for (const band of series.fanPoints ?? []) all.push(...band.lo.filter((v) => v !== null), ...band.hi.filter((v) => v !== null));
    }
    for (const mark of config.marks ?? []) all.push(mark.value);
    let min = Math.min(0, ...all);
    let max = Math.max(0, ...all);
    const pad = (max - min) * 0.04 || 1;
    min -= min < 0 ? pad : 0;
    max += pad;
    const ticks = ticksFor(min, max, height < 300 ? 4 : 5);
    min = Math.min(min, ticks[0]);
    max = Math.max(max, ticks[ticks.length - 1]);

    const tickLabels = ticks.map((value) => formatAxis(value, config.unit));
    const left = 28 + Math.max(...tickLabels.map((label) => label.length)) * CHAR; // 18 px für den Titel der y-Achse
    const endLabels = wide ? visible.filter((series) => series.layer === undefined && !series.unnamed && series.points[series.points.length - 1] !== null) : [];
    // Am Linienende steht der kurze Name einer Vergleichsreihe («BSV»); der volle steht in der Legende.
    const endText = (series) => series.short ?? series.label;
    const right = endLabels.length ? 14 + Math.max(...endLabels.map((series) => endText(series).length)) * (config.char ?? CHAR) : 14; // char: Zeichenbreite, wo die Schrift grösser ist
    const top = config.zones ? BAND + 14 : 12;
    const bottom = 46; // Zahlen der x-Achse und ihr Titel «Jahr»
    const x = (year) => left + ((year - config.from) / (config.to - config.from)) * (width - left - right);
    const y = (value) => top + ((max - value) / (max - min)) * (height - top - bottom);
    geometry = { config, years, visible, x, y, width, height, left, right, top, bottom };

    const root = svg("svg", {
      viewBox: `0 0 ${width} ${height}`,
      width: width * scale,
      height: height * scale,
      role: "img",
      tabindex: 0,
      "aria-label": `${summaryOf(config)} ${t("grafik.bedienung")}`,
    });

    // Herkunft der Jahre: über der Fläche ein Band in der Farbe jeder Herkunft (beobachtet grau, amtliche
    // Annahmen blau, gemischt gestreift, fortgeschrieben orange), mit Text, wo er Platz hat. Die Fläche
    // der Jahre nach den amtlichen Horizonten ist leicht getönt.
    const zones = (config.zones ?? []).filter((zone) => zone.to >= config.from && zone.from <= config.to);
    if (zones.some((zone) => zone.kind === "gemischt")) {
      root.append(
        svg(
          "defs",
          {},
          svg(
            "pattern",
            { id: stripes, width: 10, height: 10, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
            svg("rect", { class: "g-streifen-grund", width: 10, height: 10 }),
            svg("rect", { class: "g-streifen", width: 5, height: 10 }),
          ),
        ),
      );
    }
    zones.forEach((zone, position) => {
      const start = position === 0 ? config.from : Math.max(zone.from - 0.5, config.from);
      const end = position === zones.length - 1 ? config.to : Math.min(zone.to + 0.5, config.to);
      if (end <= start) return;
      const span = x(end) - x(start);
      root.append(
        svg("rect", { class: `g-zone g-zone-${zone.kind}`, x: x(start), y: top, width: span, height: height - top - bottom }),
        svg("rect", { class: `g-band g-band-${zone.kind}`, x: x(start), y: 6, width: span, height: BAND, fill: zone.kind === "gemischt" ? `url(#${stripes})` : null }),
      );
      if (position > 0) root.append(svg("line", { class: "g-grenze", x1: x(start), x2: x(start), y1: 6, y2: height - bottom }));
      const label = [zone.short, zone.mini].find((text) => text && text.length * BAND_CHAR <= span - 8);
      if (label) root.append(svg("text", { class: `g-bandtext g-bandtext-${zone.kind}`, x: x(start) + 4, y: 6 + BAND - 4 }, label));
    });

    // Gitter und Achsen
    ticks.forEach((value, position) => {
      root.append(
        svg("line", { class: value === 0 ? "g-null" : "g-gitter", x1: left, x2: width - right, y1: y(value), y2: y(value) }),
        svg("text", { class: "g-text", x: left - 6, y: y(value) + 4, "text-anchor": "end" }, tickLabels[position]),
      );
    });
    for (const year of yearTicks(config.from, config.to, width - left - right)) {
      root.append(
        svg("line", { class: "g-achse", x1: x(year), x2: x(year), y1: height - bottom, y2: height - bottom + 5 }),
        svg("text", { class: "g-text", x: x(year), y: height - bottom + 19, "text-anchor": "middle" }, year),
      );
    }
    // Titel der Achsen: links die Grösse mit Einheit (gedreht), unten «Jahr».
    const plotMiddle = (top + height - bottom) / 2;
    // Passt der Titel nicht in die Höhe der Fläche, gilt die kurze Einheit, zuletzt eine gekürzte.
    const unitTitle = t(`achse.y.${config.unit}`);
    const fit = Math.floor((height - top - bottom) / 6.2);
    let yTitle = config.yTitle ?? unitTitle;
    if (yTitle.length > fit) yTitle = unitTitle;
    if (yTitle.length > fit) yTitle = `${yTitle.slice(0, Math.max(3, fit - 1))}…`;
    root.append(
      svg("text", { class: "g-achsentitel", x: 0, y: 0, transform: `translate(12 ${plotMiddle}) rotate(-90)`, "text-anchor": "middle" }, yTitle),
      svg("text", { class: "g-achsentitel", x: left + (width - left - right) / 2, y: height - 6, "text-anchor": "middle" }, t("achse.x")),
    );

    // Spannweite: je Jahr vom tiefsten bis zum höchsten Wert der Läufe mit «band»
    const banded = visible.filter((series) => series.band);
    if (banded.length > 1) {
      const upper = [];
      const lower = [];
      years.forEach((year, position) => {
        const values = banded.map((series) => series.points[position]).filter((value) => value !== null);
        if (!values.length) return;
        upper.push(`${x(year)},${y(Math.max(...values))}`);
        lower.unshift(`${x(year)},${y(Math.min(...values))}`);
      });
      root.append(svg("polygon", { class: "g-spanne", points: [...upper, ...lower].join(" ") }));
    }

    // Fächer der Monte-Carlo-Simulation: die breiteste Fläche zuerst, die schmalste zuletzt (dunkelste)
    for (const series of visible.filter((one) => one.fanPoints)) {
      for (const band of series.fanPoints) {
        const upper = [];
        const lower = [];
        years.forEach((year, place) => {
          if (band.lo[place] === null || band.hi[place] === null) return;
          upper.push(`${x(year)},${y(band.hi[place])}`);
          lower.unshift(`${x(year)},${y(band.lo[place])}`);
        });
        if (upper.length > 1) root.append(svg("polygon", { class: `g-faecher f-${band.level} b-${series.fanCls ?? "referenz"}`, points: [...upper, ...lower].join(" ") }));
      }
    }

    // Bandbreite früherer Prognosen: ein heller Schatten um die Linie, nur in Jahren mit Erfahrung
    for (const series of visible.filter((one) => one.spread)) {
      const upper = [];
      const lower = [];
      years.forEach((year, place) => {
        const half = series.spread[place];
        if (half === null || series.points[place] === null) return;
        upper.push(`${x(year)},${y(series.points[place] + half)}`);
        lower.unshift(`${x(year)},${y(series.points[place] - half)}`);
      });
      if (upper.length > 1) root.append(svg("polygon", { class: `g-bandbreite b-${series.bandCls ?? "referenz"}`, points: [...upper, ...lower].join(" ") }));
    }

    // Schichten: Flächen aufeinander, dazwischen ein Spalt in der Farbe des Grunds; der Name steht in der Fläche, wo er Platz hat
    drawLayers(root, visible.filter((series) => series.layer !== undefined), years, x, y, (config.yearMarks ?? []).map((mark) => mark.year));

    // Marke in einem Jahr (senkrecht, gestrichelt), ihr Name oben neben der Linie
    for (const mark of config.yearMarks ?? []) {
      if (mark.year < config.from || mark.year > config.to) continue;
      // Der Name steht rechts der Linie, sonst links davon; wo beides nicht reicht (Handy), so weit rechts, wie er in die Grafik passt.
      const wide = mark.label.length * CHAR;
      const [after, before] = [x(mark.year) + 6 + wide < width - right, x(mark.year) - 6 - wide >= left];
      const place = after ? x(mark.year) + 6 : before ? x(mark.year) - 6 : Math.max(left + 2, width - right - wide);
      root.append(
        svg("line", { class: "g-marke-grund", x1: x(mark.year), x2: x(mark.year), y1: top, y2: height - bottom }),
        svg("line", { class: "g-marke", x1: x(mark.year), x2: x(mark.year), y1: top, y2: height - bottom }),
        svg("text", { class: "g-text-stark g-marke-text", x: place, y: top + 13 + 17 * (mark.row ?? 0), "text-anchor": after || !before ? "start" : "end" }, mark.label),
      );
    }

    // Richtgrössen (gestrichelt)
    for (const mark of config.marks ?? []) {
      root.append(svg("line", { class: "g-marke", x1: left, x2: width - right, y1: y(mark.value), y2: y(mark.value) }));
    }

    // Linien
    for (const series of visible.filter((one) => one.layer === undefined).sort((a, b) => Number(Boolean(b.thin)) - Number(Boolean(a.thin)))) {
      // Balken statt Linie (Finanzierungslücke): ein Balken je Jahr von null bis zum Wert
      if (series.bars) {
        const barWidth = Math.max(1.5, ((width - left - right) / Math.max(1, years.length)) * 0.72);
        years.forEach((year, position) => {
          const value = series.points[position];
          if (value === null || value === 0) return;
          const [top0, top1] = [y(0), y(value)];
          root.append(svg("rect", { class: `g-balken f-${series.cls}`, x: (x(year) - barWidth / 2).toFixed(1), y: Math.min(top0, top1).toFixed(1), width: barWidth.toFixed(1), height: Math.abs(top0 - top1).toFixed(1) }));
        });
        continue;
      }
      let path = "";
      let open = false;
      years.forEach((year, position) => {
        const value = series.points[position];
        if (value === null) {
          open = false;
          return;
        }
        path += `${open ? "L" : "M"}${x(year).toFixed(1)},${y(value).toFixed(1)}`;
        open = true;
      });
      root.append(svg("path", { class: `g-linie f-${series.cls}${kindOf(series)}`, d: path }));
      // Beobachtete Jahre sind einzelne amtliche Werte: jeder bekommt einen Punkt.
      if (series.observed) {
        years.forEach((year, position) => {
          const value = series.points[position];
          if (value !== null) root.append(svg("circle", { class: `g-marker p-${series.cls}`, cx: x(year).toFixed(1), cy: y(value).toFixed(1), r: 2.7 }));
        });
      }
    }

    // Beschriftung am Linienende (nur wenn Platz ist), ohne Überlappung
    const placed = endLabels
      .map((series) => ({ series, at: y(series.points[series.points.length - 1]) }))
      .sort((a, b) => a.at - b.at);
    placed.forEach((item, position) => {
      item.at = Math.max(item.at, top + 6, position ? placed[position - 1].at + 15 : -Infinity);
    });
    for (let position = placed.length - 1; position >= 0; position -= 1) {
      const limit = position === placed.length - 1 ? height - bottom : placed[position + 1].at - 15;
      placed[position].at = Math.min(placed[position].at, limit);
    }
    // Kräftig steht nur der Name einer kräftigen Linie des Modells, nicht der einer Vergleichsreihe.
    const quiet = (series) => series.thin || series.observed || series.back || series.bsv || series.earlier;
    for (const { series, at } of placed) {
      root.append(svg("text", { class: quiet(series) ? "g-text" : "g-text-stark", x: width - right + 8, y: at + 4 }, endText(series)));
    }

    // Zeiger für ein Jahr
    const pointer = svg("g", { visibility: "hidden" });
    const line = svg("line", { class: "g-zeiger", y1: top, y2: height - bottom });
    pointer.append(line);
    const dots = visible.map((series) => {
      const dot = svg("circle", { class: `g-punkt p-${series.cls}`, r: series.thin ? 4 : 5 });
      pointer.append(dot);
      return dot;
    });
    root.append(pointer);
    // Das Infofeld ist eine feste Zeile unter der Grafik: Es verdeckt nie die Linie (Auftrag Infofeld).
    geometry.show = (year) => {
      if (year === null) {
        pointer.setAttribute("visibility", "hidden");
        clear(tip).append(el("span", { class: "tipp-hinweis" }, t("grafik.zeiger_hinweis")));
        tip.classList.add("leer");
        return;
      }
      const position = years.indexOf(year);
      pointer.setAttribute("visibility", "visible");
      line.setAttribute("x1", x(year));
      line.setAttribute("x2", x(year));
      visible.forEach((series, number) => {
        const value = series.layer === undefined ? series.points[position] : null;
        dots[number].setAttribute("visibility", value === null ? "hidden" : "inherit");
        if (value !== null) {
          dots[number].setAttribute("cx", x(year));
          dots[number].setAttribute("cy", y(value));
        }
      });
      // Kopf: das Jahr und, als kleines Kürzel in der Farbe des Bands, die Herkunft des Jahres.
      const zone = zoneOf(zones, year);
      const own = visible.find((series) => series.diffTo);
      const reference = own ? visible.find((series) => series.id === own.diffTo) : null;
      clear(tip).append(
        el("strong", { class: "tipp-jahr" }, String(year)),
        zone ? el("span", { class: `tipp-herkunft tipp-herkunft-${zone.kind}`, title: zone.tip }, zone.mini) : "",
        ...visible
          .filter((series) => series.points[position] !== null && !(series.layer !== undefined && series.points[position] === 0))
          .map((series) => {
            const value = series.points[position];
            const range = series.fanPoints?.find((band) => band.level === 80); // 8 von 10 Läufen (faecher.js)
            const inYear = range && range.lo[position] !== null && range.hi[position] !== null ? [range.lo, range.hi].map((list) => formatQuantity(list[position], config.unit, texts)) : null;
            const gap = series === own && reference && reference.points[position] !== null ? value - reference.points[position] : null;
            return el(
              "span",
              { class: "zeile" },
              el("span", { class: `tipp-farbe f-${series.cls}` }),
              el("span", { class: "tipp-name" }, series.tip ?? series.label),
              el("span", { class: "tipp-wert" }, formatQuantity(value, config.unit, texts)),
              gap === null ? null : el("span", { class: "tipp-diff" }, `(${gap > 0 ? "+" : ""}${config.unit === "percent_of_expenditure" ? t("grafik.band_punkte", { zahl: formatNumber(gap, 1) }) : formatQuantity(gap, config.unit, texts)})`),
              series.spread?.[position] == null
                ? null
                : el("span", { class: "tipp-diff" }, t("grafik.band_tipp", { zahl: series.halfPoints ? t("grafik.band_punkte", { zahl: formatNumber(series.spread[position], 1) }) : formatQuantity(series.spread[position], config.unit, texts) })),
              inYear ? el("span", { class: "tipp-diff" }, t("faecher.tipp", { von: inYear[0], bis: inYear[1] })) : null,
            );
          }),
      );
      const addendum = config.addendum?.(year);
      if (addendum) tip.append(el("span", { class: "tipp-zusatz" }, addendum));
      tip.classList.remove("leer");
    };

    const yearAt = (event) => {
      const box = root.getBoundingClientRect();
      const px = ((event.clientX - box.left) * width) / box.width;
      const raw = config.from + ((px - left) / (width - left - right)) * (config.to - config.from);
      return Math.min(config.to, Math.max(config.from, Math.round(raw)));
    };
    const close = () => {
      active = null;
      geometry.show(null);
    };
    root.addEventListener("pointermove", (event) => {
      if (event.pointerType === "mouse") {
        active = yearAt(event);
        geometry.show(active);
      }
    });
    // Maus: Zeigen genügt. Finger und Stift: Tippen wählt ein Jahr, ein zweites Tippen auf dieselbe Stelle schliesst.
    root.addEventListener("pointerdown", (event) => {
      const year = yearAt(event);
      if (event.pointerType !== "mouse" && year === active) close();
      else {
        active = year;
        geometry.show(year);
      }
    });
    root.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "mouse") close();
    });
    closeCurrent = close;
    root.addEventListener("keydown", (event) => {
      const steps = { ArrowLeft: -1, ArrowRight: 1, PageUp: -10, PageDown: 10 };
      if (event.key === "Escape") active = null;
      else if (event.key === "Home") active = config.from;
      else if (event.key === "End") active = config.to;
      else if (event.key in steps) {
        const step = steps[event.key] * (event.shiftKey ? 10 : 1);
        active = Math.min(config.to, Math.max(config.from, (active ?? config.from - step) + step));
      } else return;
      event.preventDefault();
      geometry.show(active);
      const zone = active === null ? null : zoneOf(zones, active);
      live.textContent =
        active === null
          ? ""
          : `${active}${zone ? ` (${zone.tip})` : ""}: ${visible
              .filter((series) => series.points[years.indexOf(active)] !== null)
              .map((series) => `${series.label} ${formatQuantity(series.points[years.indexOf(active)], config.unit, texts)}`)
              .join("; ")}`;
    });
    root.addEventListener("blur", close);

    clear(container).append(root, tip, live);
    if (active !== null && active >= config.from && active <= config.to) geometry.show(active);
    else geometry.show(null);
  }

  let lastWidth = 0;
  const observer = new ResizeObserver(() => {
    const width = Math.floor(container.clientWidth);
    if (width !== lastWidth) {
      lastWidth = width;
      draw();
    }
  });
  observer.observe(container);
  draw();
  // Eine Seite, die ihre Grafiken neu aufbaut (vorstellen.js), räumt die alten weg.
  function remove() {
    observer.disconnect();
    document.removeEventListener("pointerdown", outside);
    document.removeEventListener("keydown", escape);
  }
  return { redraw: draw, remove };
}

// Gestapelte Flächen (Reihen mit «layer»): jede Schicht liegt auf der Summe der Schichten unter ihr.
function drawLayers(root, layers, years, x, y, marked) {
  let base = years.map(() => 0);
  const spans = layers.map((series) => {
    const upper = years.map((_, place) => base[place] + (series.points[place] ?? 0));
    const span = { series, base, upper };
    if (upper.some((value, place) => value > base[place])) {
      const top = years.map((year, place) => `${x(year).toFixed(1)},${y(upper[place]).toFixed(1)}`);
      const low = years.map((year, place) => `${x(year).toFixed(1)},${y(base[place]).toFixed(1)}`).reverse();
      root.append(svg("polygon", { class: `g-schicht s-${series.layer}`, points: [...top, ...low].join(" ") }));
    }
    base = upper;
    return span;
  });
  // Der Name steht dort, wo die Schicht auf der ganzen Breite des Textes am dicksten ist, nie auf einer Jahresmarke und nur,
  // wenn er hineinpasst.
  for (const { series, base: lower, upper } of spans) {
    const half = (series.label.length * BAND_CHAR) / 2 + 2;
    let best = null;
    for (const year of years) {
      if (x(year) - half < x(years[0]) || x(year) + half > x(years[years.length - 1])) continue;
      if (marked.some((other) => Math.abs(x(other) - x(year)) < half + 3)) continue;
      const near = years.map((other, place) => (Math.abs(x(other) - x(year)) <= half ? place : -1)).filter((place) => place >= 0);
      const ceiling = Math.max(...near.map((place) => y(upper[place])));
      const floor = Math.min(...near.map((place) => y(lower[place])));
      if (floor - ceiling >= 14 && (best === null || floor - ceiling > best.room)) best = { room: floor - ceiling, at: x(year), middle: (floor + ceiling) / 2 };
    }
    if (best) root.append(svg("text", { class: `g-schichttext t-${series.layer}`, x: best.at, y: best.middle + 4, "text-anchor": "middle" }, series.label));
  }
}

// Dieselben Zahlen als Tabelle: bei kurzen Zeiträumen jedes Jahr, sonst jedes fünfte und das letzte. Was sie zeigt, steht darüber und nicht
// in der Tabelle: Ist sie breiter als der Platz, würde der Text sonst abgeschnitten.
let tableCount = 0;
export function dataTable(config) {
  tableCount += 1;
  const id = `tabelle-text-${tableCount}`;
  const frame = el("div", { class: "tabellenrahmen", tabindex: 0, role: "group", "aria-labelledby": id }, numbersOf(config, id));
  const hint = el("p", { class: "klein tabelle-hinweis", hidden: true }, t("grafik.tabelle_schieben"));
  new ResizeObserver(() => {
    hint.hidden = frame.scrollWidth <= frame.clientWidth + 1;
  }).observe(frame);
  return el("div", {}, el("p", { class: "tabelle-text", id }, summaryOf(config)), hint, frame);
}

function numbersOf(config, id) {
  const every = config.to - config.from <= 20 ? 1 : 5;
  const years = yearsOf(config).filter((year) => (year - config.from) % every === 0 || year === config.to);
  const series = shownSeries(config);
  return el(
    "table",
    { class: "tabelle-daten", "aria-describedby": id },
    el("thead", {}, el("tr", {}, el("th", { scope: "col" }, t("grafik.jahr")), series.map((one) => el("th", { scope: "col", class: "z" }, one.legend ?? one.label)))),
    el(
      "tbody",
      {},
      years.map((year) =>
        el(
          "tr",
          {},
          el("th", { scope: "row" }, String(year)),
          series.map((one) => el("td", { class: "z" }, formatQuantity(valueOf(one, year), config.unit, texts))),
        ),
      ),
    ),
  );
}

// Gibt einen Text als Datei zum Speichern: Die Datei entsteht im Browser, nichts wird geladen.
function saveText(name, content) {
  const address = URL.createObjectURL(new Blob([CSV_MARK, content], { type: "text/csv;charset=utf-8" }));
  const link = el("a", { href: address, download: name, hidden: true });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}

// Woher ein Bild kommt: die veröffentlichte Rechnung oder die eigene Berechnung einer Person.
const imageSource = () => t("grafik.bildquelle", { version: stand.version, stand: stand.commit_short, quellen_bis: stand.sources_until });
export const ownImageSource = () => t("vortrag.bildquelle", { version: stand.version, datum: formatDate(today()) });

// Die Grafik als Bild, eigens gezeichnet in fester Breite: Auf dem Handy fehlen an den Linien sonst die Namen.
const IMAGE_HEIGHT = 440;
async function savePicture(host, spec, heading) {
  const stage = el("div", { class: "bild-buehne", "aria-hidden": "true" });
  host.append(stage);
  const config = { ...spec.build(), height: IMAGE_HEIGHT };
  const drawing = lineChart(stage, () => config);
  try {
    const picture = stage.querySelector("svg");
    // Die Namen der Linien stehen im Bild. Was die übrigen Zeichen heissen, sagt auf der Seite die Legende, im Bild der Text darunter.
    const series = shownSeries(config);
    const signs = [
      ...(config.marks ?? []).map((mark) => t("grafik.bild_marke", { name: mark.label })),
      series.some((one) => one.half) ? t("grafik.bild_band") : null,
      series.some((one) => one.fan) ? `${t("faecher.legende")}.` : null,
      series.some((one) => one.bsv || one.earlier) ? t("grafik.bild_bsv") : null,
      series.some((one) => one.back) ? t("grafik.bild_rueck") : null,
    ].filter(Boolean);
    if (picture) await saveImage(picture, { title: spec.title(config), subtitle: spec.subtitle(config), source: [...signs, spec.imageSource?.() ?? imageSource()].join(" "), name: `openahv-${spec.id}-${config.from}-${config.to}`, heading });
  } finally {
    drawing.remove();
    stage.remove();
  }
}

// Schalter mit zwei oder drei Möglichkeiten (Optionsfelder, mit Tastatur bedienbar).
let toggleCount = 0;
export function toggle(legend, options, current, onChange) {
  toggleCount += 1;
  const name = `schalter-${toggleCount}`;
  return el(
    "fieldset",
    { class: "umschalter-gruppe" },
    el("legend", {}, legend),
    el(
      "div",
      { class: "umschalter" },
      options.map((option) =>
        el(
          "label",
          {},
          el("input", {
            type: "radio",
            name,
            value: option.value,
            checked: option.value === current,
            onchange: (event) => onChange(event.target.value),
          }),
          el("span", {}, option.label),
        ),
      ),
    ),
  );
}

// Linienart nach Herkunft der Reihe: Modell durchgezogen, beobachtet dünn mit Punkten, Rückrechnung
// gepunktet, Finanzperspektiven des BSV strichpunktiert (frühere Fassungen dünner).
function kindOf(series) {
  if (series.observed) return " g-beobachtet";
  if (series.back) return " g-rueck";
  if (series.bsv) return " g-bsv";
  if (series.earlier) return " g-bsv g-bsv-frueher";
  return "";
}

function legendSwatch(series) {
  const node = svg("svg", { width: 26, height: 12, "aria-hidden": "true" });
  node.append(svg("line", { class: `g-linie f-${series.cls}${kindOf(series)}`, x1: 2, x2: 24, y1: 6, y2: 6 }));
  if (series.observed) node.append(svg("circle", { class: `g-marker p-${series.cls}`, cx: 13, cy: 6, r: 2.7 }));
  return node;
}

function markSwatch() {
  const node = svg("svg", { width: 26, height: 12, "aria-hidden": "true" });
  node.append(svg("line", { class: "g-marke", x1: 1, x2: 25, y1: 6, y2: 6 }));
  return node;
}

// Zeichen einer Herkunft der Jahre in der Legende: dieselbe Farbe wie das Band über der Grafik.
function zoneSwatch(kind) {
  return el("span", { class: `zone-zeichen zone-${kind}`, "aria-hidden": "true" });
}

// Rahmen einer Abbildung. spec: { id, number, title, subtitle, controls: [Knoten], range: Knoten,
//   build(): config, keyFigures: (config) => [Knoten], notes: () => [Text oder Knoten],
//   woher: () => void, imageSource: () => Text oder null (Quelle im gesicherten Bild; ohne Text die der veröffentlichten Rechnung),
//   box: { node, update(config) } (Infobox unter den Kennzahlen),
//   compact: true (Rechner: auch Lesesatz und Werkzeuge stehen unter «Mehr zu dieser Grafik») }.
//   Sichtbar sind Titel, Zeitraum, Linien, Legende und Lesesatz; Vergleichsreihen, Herkunft der Jahre, Kennzahlen und
//   Hinweise stehen darunter zum Aufklappen. Gibt { refresh } zurück.
export function figure(host, spec) {
  const titleId = `abb-${spec.id}`;
  const chartBox = el("div", { class: "grafik" });
  const legend = el("ul", { class: "legende" });
  const zoneLegend = el("ul", { class: "legende legende-herkunft", "aria-label": t("grafik.herkunft") });
  const tableBox = el("div", { class: "tabelle-feld", hidden: true });
  const tableButton = el("button", { type: "button", class: "link-knopf", "aria-expanded": "false" }, t("grafik.als_tabelle"));
  const title = el("h3", { class: "abbildung-titel", id: titleId });
  const subtitle = el("p", { class: "abbildung-untertitel" });
  // Fester Lesesatz unter der Grafik: wer die Linien rechnet und woher ihre Annahmen kommen.
  const reading = el("p", { class: "abbildung-lesehilfe" });
  const notes = el("div", { class: "abbildung-hinweise" });
  const keyFigures = el("div", { class: "kennzahlen" });
  const named = []; // [Werkzeug, Funktion -> Schlüssel seines Namens]

  function refreshFrame() {
    const config = spec.build();
    clear(title).append(spec.number ? el("span", { class: "abbildung-nummer" }, `${t("grafik.abbildung", { nummer: spec.number })} `) : "", spec.title(config));
    // Die Werkzeuge jeder Abbildung heissen gleich; vorgelesen nennen sie, zu welcher sie gehören.
    for (const [node, key] of named) node.setAttribute("aria-label", `${t(key())}: ${title.textContent}`);
    subtitle.textContent = spec.subtitle(config);
    reading.textContent = config.reading ?? "";
    reading.hidden = !config.reading;
    const series = shownSeries(config);
    const lines = series.filter((one) => one.layer === undefined);
    clear(legend).append(...(series.length === 1 && lines[0]?.unnamed ? [] : lines).map((one) => el("li", { class: `legende-reihe${one.legendValue ? " legende-vergleich" : ""}` }, legendSwatch(one), el("span", {}, one.legendText ?? one.legend ?? one.label, one.legendValue ? el("span", { class: "legende-wert" }, one.legendValue) : null))));
    if (config.layerLegend) legend.append(el("li", {}, el("span", { class: "legende-schichten", "aria-hidden": "true" }), config.layerLegend));
    if (series.filter((one) => one.band).length > 1) {
      legend.append(el("li", {}, el("span", { class: "legende-spanne", "aria-hidden": "true" }), t("grafik.spanne")));
    }
    if (series.some((one) => one.half)) {
      legend.append(el("li", {}, el("span", { class: "legende-band", "aria-hidden": "true" }), t("grafik.band_legende")));
    }
    if (series.some((one) => one.fan)) {
      legend.append(el("li", {}, el("span", { class: "legende-faecher", "aria-hidden": "true" }), t("faecher.legende")));
    }
    for (const mark of config.marks ?? []) legend.append(el("li", {}, markSwatch(), mark.label));
    const zones = config.zones ?? [];
    clear(zoneLegend).append(el("li", { class: "legende-titel" }, t("grafik.herkunft")), ...zones.map((zone) => el("li", {}, zoneSwatch(zone.kind), zone.label)));
    zoneLegend.hidden = !zones.length;
    if (spec.box) spec.box.update(config);
    clear(keyFigures).append(...(spec.keyFigures ? spec.keyFigures(config) : []));
    clear(notes).append(...spec.notes(config).map((note) => el("p", {}, note)));
    if (!tableBox.hidden) clear(tableBox).append(dataTable(config));
  }

  const chart = lineChart(chartBox, () => spec.build());
  tableButton.addEventListener("click", () => {
    tableBox.hidden = !tableBox.hidden;
    tableButton.setAttribute("aria-expanded", String(!tableBox.hidden));
    tableButton.textContent = t(tableBox.hidden ? "grafik.als_tabelle" : "grafik.tabelle_zu");
    tableButton.setAttribute("aria-label", `${tableButton.textContent}: ${title.textContent}`);
    if (!tableBox.hidden) clear(tableBox).append(dataTable(spec.build()));
  });

  const tools = el("p", { class: "werkzeuge" });
  const woherButton = spec.woher ? el("button", { type: "button", class: "link-knopf", onclick: spec.woher }, t("grafik.woher")) : null;
  if (woherButton) tools.append(woherButton);
  tools.append(tableButton);
  // Die Zahlen der Abbildung im gewählten Zeitraum; die ganze Jahrestabelle des Laufs steht in «Woher?».
  const csvButton = el("button", { type: "button", class: "link-knopf" }, t("grafik.csv"));
  csvButton.addEventListener("click", () => {
    const config = spec.build();
    saveText(`openahv-${spec.id}-${config.from}-${config.to}.csv`, csvOf(config, { year: t("grafik.jahr"), unit: t(`rohwert.${config.unit}`) }));
  });
  const imageButton = el("button", { type: "button", class: "link-knopf", onclick: () => savePicture(host, spec, title) }, t("grafik.bild"));
  tools.append(imageButton, csvButton);
  named.push([imageButton, () => "grafik.bild"]);
  named.push([tableButton, () => (tableBox.hidden ? "grafik.als_tabelle" : "grafik.tabelle_zu")]);
  if (woherButton) named.push([woherButton, () => "grafik.woher"]);
  named.push([csvButton, () => "grafik.csv"]);

  // Kästchen für Vergleichsreihen stehen unter «Mehr zu dieser Grafik»; was die Grösse wählt, bleibt beim Titel.
  const controls = (spec.controls ?? []).filter(Boolean);
  const isSwitch = (node) => node.classList.contains("haken") || node.classList.contains("faecher-eigen");
  const switches = controls.filter(isSwitch);
  const choices = controls.filter((node) => !isSwitch(node));
  const toolbox = el("div", { class: "abbildung-fuss" }, tools, tableBox);
  const more = el(
    "details",
    { class: "abbildung-mehr" },
    el("summary", {}, t("grafik.mehr"), switches.length ? el("span", { class: "mehr-zusatz" }, t("grafik.mehr_zusatz")) : null),
    spec.compact ? reading : null,
    switches.length ? el("div", { class: "abbildung-schalter" }, switches) : null,
    zoneLegend,
    keyFigures,
    spec.box ? spec.box.node : null,
    notes,
    spec.compact ? toolbox : null,
  );
  clear(host).append(
    el(
      "figure",
      { class: "abbildung", "aria-labelledby": titleId },
      el("div", { class: "abbildung-kopf" }, el("div", {}, title, subtitle), choices.length ? el("div", { class: "abbildung-steuerung" }, choices) : null),
      spec.range ?? null,
      chartBox,
      legend,
      spec.compact ? null : reading,
      more,
      spec.compact ? null : toolbox,
    ),
  );
  refreshFrame();
  return {
    refresh() {
      refreshFrame();
      chart.redraw();
    },
  };
}
