// Ein QR-Code als Bild, für den Schlüssel der App beim Einrichten. Nach ISO/IEC 18004, nur was es dafür braucht: Text als Bytes, Fehlerkorrektur «M»,
// Versionen 1 bis 20 (bis 666 Bytes). Der Schlüssel verlässt den Browser dabei nicht.

const LAST = 20;
// Je Version: Bytes zur Fehlerkorrektur je Block, und Zahl der Blöcke. Aus Tabelle 9 der Norm, Stufe M.
const CHECK = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26];
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];

// ---- Rechnen im Körper mit 256 Elementen (Reed und Solomon) ---------------------------------------------------------------------------------

const POWER = [];
const LOG = [];
for (let exponent = 0, value = 1; exponent < 255; exponent += 1) {
  POWER[exponent] = value;
  LOG[value] = exponent;
  value = (value << 1) ^ (value & 128 ? 0x11d : 0);
}
const times = (a, b) => (a && b ? POWER[(LOG[a] + LOG[b]) % 255] : 0);

/** Teiler vom Grad `count`: das Produkt aller (x − 2^i). Der höchste Beiwert ist 1 und fehlt. */
function divisorOf(count) {
  let divisor = [1];
  for (let i = 0; i < count; i += 1) divisor = [...divisor, 0].map((value, at) => value ^ times(divisor[at - 1] ?? 0, POWER[i]));
  return divisor.slice(1);
}
function remainderOf(data, divisor) {
  const rest = divisor.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ rest.shift();
    rest.push(0);
    for (const [at, value] of divisor.entries()) rest[at] ^= times(value, factor);
  }
  return rest;
}

// ---- Masse einer Version --------------------------------------------------------------------------------------------------------------------

const sizeOf = (version) => 17 + 4 * version;
function alignmentOf(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const last = sizeOf(version) - 7;
  const step = Math.ceil((last - 6) / (count - 1) / 2) * 2;
  return [6, ...Array.from({ length: count - 1 }, (_, index) => last - (count - 2 - index) * step)];
}
/** Wie viele Bytes die Felder fassen, die nicht für Muster gebraucht werden. */
function bytesOf(version) {
  const marks = alignmentOf(version).length;
  let bits = sizeOf(version) ** 2 - 3 * 64 - 2 * (sizeOf(version) - 16) - 31;
  if (marks) bits -= (marks ** 2 - 3) * 25 - (marks - 2) * 10;
  if (version >= 7) bits -= 36;
  return Math.floor(bits / 8);
}
const dataBytesOf = (version) => bytesOf(version) - CHECK[version - 1] * BLOCKS[version - 1];

// ---- Inhalt ---------------------------------------------------------------------------------------------------------------------------------

function contentOf(bytes, version) {
  const bits = [];
  const add = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
  };
  add(0b0100, 4); // «Bytes»
  add(bytes.length, version < 10 ? 8 : 16);
  for (const byte of bytes) add(byte, 8);
  const room = dataBytesOf(version) * 8;
  add(0, Math.min(4, room - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let filler = 0xec; bits.length < room; filler ^= 0xec ^ 0x11) add(filler, 8);
  const data = Array.from({ length: bits.length / 8 }, (_, at) => Number.parseInt(bits.slice(at * 8, at * 8 + 8).join(""), 2));

  // In Blöcke teilen, die ersten sind ein Byte kürzer, dann abwechselnd aus jedem Block eines
  const [blocks, check] = [BLOCKS[version - 1], CHECK[version - 1]];
  const short = blocks - (bytesOf(version) % blocks);
  const length = Math.floor(bytesOf(version) / blocks) - check;
  const divisor = divisorOf(check);
  const parts = Array.from({ length: blocks }, (_, at) => data.splice(0, length + (at < short ? 0 : 1)));
  const proofs = parts.map((part) => remainderOf(part, divisor));
  const mix = (lists, longest) =>
    Array.from({ length: longest }, (_, at) => lists.map((entry) => entry[at]))
      .flat()
      .filter((value) => value !== undefined);
  return [...mix(parts, length + 1), ...mix(proofs, check)];
}

// ---- Bild -----------------------------------------------------------------------------------------------------------------------------------

const MASKS = [
  (x, y) => (x + y) % 2,
  (_, y) => y % 2,
  (x) => x % 3,
  (x, y) => (x + y) % 3,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3),
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
];
/** Prüfbits hinter eine kurze Zahl hängen, für Format und Version. */
function guarded(value, length, divisor) {
  let rest = value;
  const top = 31 - Math.clz32(divisor);
  for (let i = 0; i < length; i += 1) rest = (rest << 1) ^ ((rest >>> (top - 1)) * divisor);
  return (value << length) | rest;
}

function frameOf(version) {
  const size = sizeOf(version);
  const dark = Array.from({ length: size }, () => Array(size).fill(false));
  const taken = Array.from({ length: size }, () => Array(size).fill(false));
  const set = (x, y, value) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    dark[y][x] = Boolean(value);
    taken[y][x] = true;
  };
  const square = (cx, cy, reach, isDark) => {
    for (let dy = -reach; dy <= reach; dy += 1)
      for (let dx = -reach; dx <= reach; dx += 1) set(cx + dx, cy + dy, isDark(Math.max(Math.abs(dx), Math.abs(dy))));
  };
  for (let i = 0; i < size; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [x, y] of [
    [3, 3],
    [size - 4, 3],
    [3, size - 4],
  ])
    square(x, y, 4, (distance) => distance !== 2 && distance !== 4);
  const marks = alignmentOf(version);
  const last = marks.length - 1;
  for (const [i, x] of marks.entries())
    for (const [j, y] of marks.entries())
      if (!((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0))) square(x, y, 2, (distance) => distance !== 1);
  if (version >= 7) {
    const bits = guarded(version, 12, 0x1f25);
    for (let i = 0; i < 18; i += 1) {
      const [a, b] = [size - 11 + (i % 3), Math.floor(i / 3)];
      set(a, b, (bits >>> i) & 1);
      set(b, a, (bits >>> i) & 1);
    }
  }
  const format = (mask) => {
    const bits = guarded(mask, 10, 0x537) ^ 0x5412; // Stufe M hat die Nummer 0
    const bit = (i) => (bits >>> i) & 1;
    for (let i = 0; i <= 5; i += 1) set(8, i, bit(i));
    set(8, 7, bit(6));
    set(8, 8, bit(7));
    set(7, 8, bit(8));
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, bit(i));
    set(8, size - 8, 1);
  };
  format(0); // belegt die Felder schon jetzt
  return { size, dark, taken, format };
}

function fill({ size, dark, taken }, bytes) {
  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1)
      for (const x of [right, right - 1]) {
        const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
        if (taken[y][x] || at >= bytes.length * 8) continue;
        dark[y][x] = ((bytes[at >>> 3] >>> (7 - (at & 7))) & 1) === 1;
        at += 1;
      }
  }
}

/** Wie schlecht sich ein Bild lesen lässt: lange Streifen, Flächen, Verwechslung mit den Ecken, zu viel Schwarz oder Weiss. */
function penalty(dark) {
  const size = dark.length;
  let points = 0;
  for (const lines of [dark, dark.map((_, x) => dark.map((row) => row[x]))])
    for (const line of lines) {
      const text = line.map(Number).join("");
      for (const [run] of text.matchAll(/0{5,}|1{5,}/g)) points += run.length - 2;
      for (const pattern of ["10111010000", "00001011101"])
        for (let from = text.indexOf(pattern); from >= 0; from = text.indexOf(pattern, from + 1)) points += 40;
    }
  for (let y = 0; y < size - 1; y += 1)
    for (let x = 0; x < size - 1; x += 1)
      if (dark[y][x] === dark[y][x + 1] && dark[y][x] === dark[y + 1][x] && dark[y][x] === dark[y + 1][x + 1]) points += 3;
  const share = (dark.flat().filter(Boolean).length / size ** 2) * 100;
  return points + Math.floor(Math.abs(share - 50) / 5) * 10;
}

/**
 * Der QR-Code als Feld aus Wahr (dunkel) und Falsch.
 * @param {string} text
 * @param {{ mask?: number | null }} [more] mask: nur für Tests, sonst nimmt es die am besten lesbare von acht
 * @returns {boolean[][]}
 */
export function qrCode(text, { mask = null } = {}) {
  const bytes = new TextEncoder().encode(text);
  const version = Array.from({ length: LAST }, (_, index) => index + 1).find((entry) => bytes.length + (entry < 10 ? 2 : 3) <= dataBytesOf(entry));
  if (!version) throw new RangeError(`Zu lang für einen QR-Code: ${bytes.length} Bytes`);
  const content = contentOf(bytes, version);
  const drawn = (mask === null ? [...MASKS.keys()] : [mask]).map((number) => {
    const frame = frameOf(version);
    fill(frame, content);
    for (let y = 0; y < frame.size; y += 1)
      for (let x = 0; x < frame.size; x += 1) if (!frame.taken[y][x] && MASKS[number](x, y) === 0) frame.dark[y][x] = !frame.dark[y][x];
    frame.format(number);
    return frame.dark;
  });
  return drawn.map((dark) => ({ dark, points: penalty(dark) })).sort((a, b) => a.points - b.points)[0].dark;
}

/** Dasselbe als Bild, mit dem weissen Rand, den die Norm verlangt. @param {string} label für Vorleseprogramme */
export function qrPicture(text, label) {
  const dark = qrCode(text);
  const side = dark.length + 8;
  const space = "http://www.w3.org/2000/svg";
  const picture = document.createElementNS(space, "svg");
  for (const [name, value] of Object.entries({
    viewBox: `0 0 ${side} ${side}`,
    class: "p-qr",
    role: "img",
    "aria-label": label,
    "shape-rendering": "crispEdges",
  }))
    picture.setAttribute(name, value);
  const path = document.createElementNS(space, "path");
  path.setAttribute("d", dark.flatMap((row, y) => row.map((is, x) => (is ? `M${x + 4} ${y + 4}h1v1h-1z` : ""))).join(""));
  picture.append(path);
  return picture;
}
