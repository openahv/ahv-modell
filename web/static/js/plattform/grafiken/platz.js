// Wo hat eine Beschriftung Platz? Sie darf aus dem Bild nicht hinauslaufen, keine andere überdecken und möglichst keine Linie kreuzen.

const overlap = (a, b, gap) => a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap;
const inside = (box, [x, y], gap) => x > box.x - gap && x < box.x + box.w + gap && y > box.y - gap && y < box.y + box.h + gap;

const CROSSING = 8; // Kosten je getroffener Stelle einer Linie, alle drei Pixel eine
const STEP = 3;

/** Punkte auf einem Linienzug, alle drei Pixel einer. */
function sampled(points) {
  const found = [];
  points.forEach(([x, y], index) => {
    const [x0, y0] = points[index - 1] ?? [x, y];
    const count = Math.max(1, Math.ceil(Math.hypot(x - x0, y - y0) / STEP));
    for (let part = 1; part <= count; part += 1) found.push([x0 + ((x - x0) * part) / count, y0 + ((y - y0) * part) / count]);
  });
  return found;
}

/**
 * Eine Fläche, auf der Beschriftungen Platz suchen.
 * @param {{ x: number, y: number, w: number, h: number }} area
 */
export function boardFor(area) {
  const boxes = [];
  const tracks = [];
  const costOf = (box, gap) => {
    if (box.x < area.x - 0.5 || box.y < area.y - 0.5 || box.x + box.w > area.x + area.w + 0.5 || box.y + box.h > area.y + area.h + 0.5)
      return Infinity;
    if (boxes.some((other) => overlap(box, other, gap))) return Infinity;
    return tracks.reduce((sum, track) => sum + track.filter((point) => inside(box, point, gap)).length * CROSSING, 0);
  };
  return {
    /** Hier steht schon etwas. */
    block: (box) => void boxes.push(box),
    /** Hier läuft eine Linie durch. */
    track: (points) => void tracks.push(sampled(points)),
    /**
     * Sucht den besten Platz und belegt ihn.
     * @param {{ x: number, y: number, w: number, h: number, rank: number }[]} options die liebsten zuerst, rank kleiner ist besser
     * @param {{ gap?: number, limit?: number }} [more] limit: Kosten, ab denen die Beschriftung lieber wegbleibt
     * @returns {object | null}
     */
    place(options, { gap = 3, limit = Infinity } = {}) {
      let best = null;
      for (const option of options) {
        const cost = costOf(option, gap) + option.rank;
        if (cost <= limit && Number.isFinite(cost) && (!best || cost < best.cost)) best = { ...option, cost };
      }
      if (best) boxes.push(best);
      return best;
    },
  };
}

/**
 * Plätze rund um einen Punkt: oben, unten, schräg und daneben, zuerst nahe, dann immer weiter weg.
 * @returns {{ x: number, y: number, w: number, h: number, rank: number, anchor: string, far: boolean }[]}
 */
export function around([px, py], w, h, near, area) {
  const slack = near * 0.4;
  const beside = near * 0.7; // ganz neben dem Punkt, falls dort eine senkrechte Linie durchläuft
  const options = [];
  for (const [ring, gap] of [near, near * 2.6, near * 5].entries()) {
    const [above, below] = [py - gap - h, py + gap];
    const spots = [
      [px - w / 2, above, "middle"],
      [px - w / 2, below, "middle"],
      [px - slack, above, "start"],
      [px - w + slack, above, "end"],
      [px - slack, below, "start"],
      [px - w + slack, below, "end"],
      [px + gap, py - h / 2, "start"],
      [px - gap - w, py - h / 2, "end"],
      [px - beside - w, above, "end"],
      [px + beside, above, "start"],
      [px + beside, below, "start"],
      [px - beside - w, below, "end"],
    ];
    spots.forEach(([x, y, anchor], place) => {
      options.push({ x, y, w, h, anchor, far: ring > 0, rank: ring * 24 + place * 2 });
    });
  }
  // Am Rand rutscht die Beschriftung so weit hinein, wie sie muss.
  return options.map((option) => {
    const x = Math.min(Math.max(option.x, area.x), area.x + area.w - w);
    return Math.abs(x - option.x) < 0.5 ? option : { ...option, x, rank: option.rank + 3, anchor: x > option.x ? "start" : "end" };
  });
}

/** Verteilt Namen am rechten Rand, damit sie sich nicht überdecken. Jeder bleibt so nahe wie möglich an seiner Linie. */
export function spread(wanted, gap, low, high) {
  const order = wanted.map((at, index) => ({ at, index })).sort((a, b) => a.at - b.at);
  order.forEach((item, place) => {
    item.at = Math.max(item.at, low, place ? order[place - 1].at + gap : -Infinity);
  });
  for (let place = order.length - 1; place >= 0; place -= 1)
    order[place].at = Math.min(order[place].at, place === order.length - 1 ? high : order[place + 1].at - gap);
  const result = [];
  for (const { at, index } of order) result[index] = at;
  return result;
}
