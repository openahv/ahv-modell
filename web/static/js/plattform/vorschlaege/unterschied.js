// Was sich zwischen zwei Fassungen geändert hat: Regler, Ziel und jeder Text, Stelle für Stelle. Teile gehören über ihre Kennung zusammen, nicht über ihren Platz.
// Reine Verschiebungen zählen nicht, sie ändern keinen Satz.

const TEXTS = new Set([
  "title",
  "text",
  "why",
  "why_not",
  "affected",
  "says",
  "because",
  "answer",
  "comment",
  "short",
  "at",
  "url",
  "summary",
  "turning_point",
]);
const isObject = (value) => value !== null && typeof value === "object";
const keyOf = (part, index) => part?.id ?? part?.ref ?? String(index);

// Alle Blätter mit ihrem Weg: «steps.m1.why» -> Text
function* leaves(value, path) {
  if (Array.isArray(value)) {
    if (value.every((one) => !isObject(one)) || path.at(-1) === "tests") yield [path, value.length ? JSON.stringify(value) : ""];
    else for (const [index, one] of value.entries()) yield* leaves(one, [...path, keyOf(one, index)]);
  } else if (path[0] === "settings" && path[1] === "values" && path.length === 3) yield [path, JSON.stringify(value)];
  else if (isObject(value) && !["written_for", "model"].includes(path.at(-1)) && !(path.at(-1) === "settings" && path.length > 1))
    for (const [name, one] of Object.entries(value)) yield* leaves(one, [...path, name]);
  else if (!["id", "ref", "format"].includes(path.at(-1)) && !["written_for", "model"].includes(path.at(-1)))
    yield [path, isObject(value) ? JSON.stringify(value) : String(value ?? "")];
}

/**
 * @param {{ title: string, summary: string, content: object } | null} before frühere Fassung
 * @param {{ title: string, summary: string, content: object }} after
 * @returns {{ path: string[], kind: "text" | "lever" | "other", before: string, after: string }[]} path wie bei nameOfPath(): Teile stehen mit ihrer Kennung da
 */
export function differences(before, after) {
  const flat = ({ title, summary, content }) =>
    new Map(Array.from(leaves({ ...content, title, summary }, []), ([path, text]) => [path.join("."), { path, text }]));
  const [old, now] = [flat(before), flat(after)];
  return [...new Set([...now.keys(), ...old.keys()])]
    .map((key) => ({ path: (now.get(key) ?? old.get(key)).path, before: old.get(key)?.text ?? "", after: now.get(key)?.text ?? "" }))
    .filter((one) => one.before !== one.after)
    .map((one) => {
      const isLever = one.path[0] === "settings" && one.path.length === 3;
      return { ...one, kind: isLever ? "lever" : TEXTS.has(one.path.at(-1)) ? "text" : "other" };
    });
}

const MOST_WORDS = 1500; // darüber stehen alter und neuer Text ganz untereinander, sonst rechnet der Browser zu lange

/**
 * Zwei Texte Wort für Wort verglichen.
 * @returns {{ kind: "same" | "gone" | "new", text: string }[]}
 */
export function wordChanges(before, after) {
  // Jedes Wort trägt den Abstand danach mit, auch das letzte. Sonst klebten Weggefallenes und Neues zusammen.
  const [a, b] = [before, after].map((text) => `${text.trim()} `.match(/\S+\s+/g) ?? []);
  if (a.length > MOST_WORDS || b.length > MOST_WORDS || !a.length || !b.length)
    return [
      { kind: "gone", text: before },
      { kind: "new", text: after },
    ].filter(({ text }) => text);
  // Längste gemeinsame Folge, von hinten her gezählt
  const wide = b.length + 1;
  const long = new Uint16Array((a.length + 1) * wide);
  for (let i = a.length - 1; i >= 0; i -= 1)
    for (let j = b.length - 1; j >= 0; j -= 1)
      long[i * wide + j] =
        a[i].trim() === b[j].trim() ? long[(i + 1) * wide + j + 1] + 1 : Math.max(long[(i + 1) * wide + j], long[i * wide + j + 1]);
  const parts = [];
  const add = (kind, text) => {
    if (parts.at(-1)?.kind === kind) parts.at(-1).text += text;
    else parts.push({ kind, text });
  };
  let [i, j] = [0, 0];
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].trim() === b[j].trim()) {
      add("same", b[j]);
      i += 1;
      j += 1;
    } else if (j >= b.length || (i < a.length && long[(i + 1) * wide + j] >= long[i * wide + j + 1])) {
      add("gone", a[i]);
      i += 1;
    } else {
      add("new", b[j]);
      j += 1;
    }
  }
  parts.at(-1).text = parts.at(-1).text.trimEnd();
  return parts;
}
