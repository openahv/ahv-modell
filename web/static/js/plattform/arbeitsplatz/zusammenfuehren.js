// Führt zwei Stände zusammen, die von einem gemeinsamen ausgehen: den von diesem Gerät und den vom anderen. Was nur einer änderte, gilt. Haben beide
// dieselbe Stelle verschieden geändert, bleibt eine stehen, und die andere kommt in die Liste der Streitfälle. Dann wählt die Person. Kein Text geht dabei
// je verloren, auch nicht, wenn ein Gerät löscht, was das andere gerade ändert.
//
// Dieselbe Funktion macht «Zurück»: gemeinsam ist der Stand nach der Änderung, meiner der davor, ihrer der jetzige. So nimmt «Zurück» nur die eigene
// Änderung weg und nie, was inzwischen vom anderen Gerät kam.
//
// Diese Datei weiss nicht, was ein Vorschlag ist. Sie geht für Grafiken und Folien genauso. Was als ein Stück gilt, sagt `whole`.

/** Steht für «gibt es nicht». In einem Streitfall heisst `other: undefined` dasselbe. */
const NONE = undefined;

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);

/** Ein Wert als Text zum Vergleichen, egal in welcher Reihenfolge die Felder stehen. */
export function textOf(value) {
  if (Array.isArray(value)) return `[${value.map(textOf).join()}]`;
  if (!isObject(value)) return JSON.stringify(value) ?? "";
  const names = Object.keys(value).filter((name) => value[name] !== NONE);
  return `{${names
    .sort()
    .map((name) => `${JSON.stringify(name)}:${textOf(value[name])}`)
    .join()}}`;
}
export const same = (a, b) => a === b || textOf(a) === textOf(b);

// Woran man einen Eintrag einer Liste wiedererkennt. Eine Annahme hat keine Kennung, sie heisst nach ihrem Ort.
const keyOf = (entry) => (isObject(entry) ? (entry.id ?? entry.ref ?? null) : null);
const isKeyed = (list) => list.every((entry) => keyOf(entry) !== null) && new Set(list.map(keyOf)).size === list.length;
const isPlain = (list) => list.every((entry) => entry === null || typeof entry !== "object");

/**
 * @param {object} base der letzte gemeinsame Stand
 * @param {object} mine der Stand von diesem Gerät
 * @param {object} theirs der Stand vom anderen
 * @param {{ sent?: object, prefer?: "mine" | "theirs", whole?: (path: string[]) => boolean, quiet?: (path: string[]) => boolean }} [options]
 *   sent: ein eigener Stand, von dem niemand weiss, ob er ankam. Steht er drüben, ist das kein Streit mit sich selbst
 *   prefer: welche Fassung bei einem Streit stehen bleibt
 *   whole: Stellen, die man nur als Ganzes nimmt, zum Beispiel die Einstellung eines Reglers
 *   quiet: Stellen, bei denen niemand wählen muss, zum Beispiel die Fassung des Modells
 * @returns {{ value: any, conflicts: { path: string[], kept: "mine" | "theirs", other: any }[] }} path nennt Einträge einer Liste mit ihrer Kennung.
 *   other ist die Fassung, die nicht dasteht. undefined heisst, dort ist die Stelle gelöscht
 */
export function merge(base, mine, theirs, { sent = NONE, prefer = "mine", whole = () => false, quiet = () => false } = {}) {
  const conflicts = [];

  function dispute(path, mineHere, theirsHere) {
    // Wo die eine Seite löscht und die andere ändert, bleibt immer der Text stehen.
    const kept = mineHere === NONE ? "theirs" : theirsHere === NONE ? "mine" : prefer;
    if (!quiet(path)) conflicts.push({ path, kept, other: kept === "mine" ? theirsHere : mineHere });
    return kept === "mine" ? mineHere : theirsHere;
  }

  function node(path, b, m, t, s) {
    if (same(m, t)) return m;
    if (same(t, b)) return m;
    if (same(m, b)) return t;
    if (s !== NONE && same(t, s)) return m; // das war ich, früher
    if (!whole(path)) {
      if (isObject(m) && isObject(t)) return fields(path, isObject(b) ? b : {}, m, t, isObject(s) ? s : NONE);
      if (Array.isArray(m) && Array.isArray(t)) {
        const [b2, s2] = [Array.isArray(b) ? b : [], Array.isArray(s) ? s : NONE];
        if (isPlain(m) && isPlain(t)) return set(b2, m, t, s2);
        if (isKeyed(m) && isKeyed(t)) return list(path, b2, m, t, s2);
      }
    }
    return dispute(path, m, t);
  }

  function fields(path, b, m, t, s) {
    const result = {};
    for (const name of new Set([...Object.keys(t), ...Object.keys(m)])) {
      const value = node([...path, name], b[name], m[name], t[name], s?.[name]);
      if (value !== NONE) result[name] = value;
    }
    return result;
  }

  // Eine Liste von Namen, zum Beispiel die Belege eines Schritts: was einer dazutat, kommt dazu, was einer wegnahm, geht weg.
  function set(b, m, t, s = b) {
    const known = [...b, ...s];
    const left = t.filter((entry) => m.includes(entry) || !known.includes(entry));
    return [...left, ...m.filter((entry) => !left.includes(entry) && !(b.includes(entry) && !t.includes(entry)))];
  }

  // Eine Liste von Teilen, jeder mit einer Kennung.
  function list(path, b, m, t, s) {
    const find = (entries, key) => entries?.find((entry) => keyOf(entry) === key);
    const result = new Map();
    for (const key of orderOf(b, m, t)) {
      const value = node([...path, key], find(b, key), find(m, key), find(t, key), find(s, key));
      if (value !== NONE) result.set(key, value);
    }
    return [...result.values()];
  }

  // Wer umordnet, dessen Reihenfolge gilt. Was nur in der anderen Liste steht, kommt hinter den Eintrag, hinter dem es dort stand.
  function orderOf(b, m, t) {
    const [base2, mine2, theirs2] = [b, m, t].map((entries) => entries.map(keyOf));
    const common = (keys, others) => keys.filter((key) => others.includes(key));
    const iMoved = common(mine2, base2).join("\n") !== common(base2, mine2).join("\n");
    const [first, second] = iMoved ? [mine2, theirs2] : [theirs2, mine2];
    const order = [...first];
    for (const [index, key] of second.entries())
      if (!order.includes(key)) order.splice(index === 0 ? 0 : order.indexOf(second[index - 1]) + 1, 0, key);
    return order;
  }

  return { value: node([], base, mine, theirs, sent), conflicts };
}

/** Der Wert an einer Stelle, oder undefined. `path` wie in einem Streitfall. */
export const valueAt = (content, path) =>
  path.reduce((node, name) => (Array.isArray(node) ? node.find((entry) => keyOf(entry) === name) : node?.[name]), content);

/**
 * Setzt eine Stelle auf einen anderen Wert und gibt den neuen Inhalt zurück. undefined löscht sie. Was fehlt, kommt in einer Liste ans Ende. Gibt es den
 * Teil nicht mehr, zu dem die Stelle gehörte, bleibt alles, wie es ist.
 */
export function withValueAt(content, path, value) {
  if (!path.length) return value;
  const [name, ...rest] = path;
  if (content === null || typeof content !== "object") return content;
  if (!Array.isArray(content)) {
    const { [name]: before, ...others } = content;
    if (rest.length && before === NONE) return content;
    const next = rest.length ? withValueAt(before, rest, value) : value;
    if (next === NONE) return others;
    return name in content ? { ...content, [name]: next } : { ...others, [name]: next };
  }
  const place = content.findIndex((entry) => keyOf(entry) === name);
  if (place < 0) return rest.length || value === NONE ? content : [...content, value];
  const next = rest.length ? withValueAt(content[place], rest, value) : value;
  return next === NONE ? content.toSpliced(place, 1) : content.with(place, next);
}

// ---- Vorschläge ---------------------------------------------------------------------------------------------------------------------------------

/** Was an einem Vorschlag ein Stück ist: die Einstellung eines Reglers mit Wert, Beginn und Tempo, das Ziel zum Nachrechnen, die Fassung des Modells. */
export function wholeInProposal(path) {
  const [first, second] = path.at(0) === "draft" ? path.slice(1) : path;
  const last = path.at(-1);
  return (
    (path.at(-2) === "values" && path.at(-3) === "settings") ||
    first === "model" ||
    (first === "goal" && second === "tests") ||
    last === "written_for" ||
    (last === "settings" && path.at(-3) === "alternatives")
  );
}
export const quietInProposal = (path) =>
  (path.at(0) === "draft" ? path.at(1) : path.at(0)) === "model" ||
  path.at(-1) === "written_for" ||
  (path.at(-3) === "evidence" && path.at(-1) === "kind");
