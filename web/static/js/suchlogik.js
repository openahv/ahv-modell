// Suche über die ganze Seite: die reine Logik, ohne Bildschirm, damit ein Test sie prüfen kann.
// Der Index (daten/suche.json) entsteht beim Bau der Seite; hier wird nur verglichen und geordnet.

// Kleinschreibung ohne Akzente und Umlautpunkte, wie fold() in web/build.py.
export function fold(text) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

// Ein Wort der Eingabe und die Fachwörter, für die es als Alltagswort steht («rentenalter» steht
// auch für «referenzalter»). So zählt ein Titel mit dem Fachwort als Treffer im Titel.
function alternatives(index, word) {
  const terms = Object.entries(index.words ?? {})
    .filter(([everyday]) => everyday.startsWith(word))
    .flatMap(([, technical]) => technical);
  return [word, ...terms];
}

// Ob ein gefalteter Text jedes Wort der Eingabe enthält, auch als Fachwort zu einem Alltagswort (words: Alltagswort -> Fachwörter).
export const matches = (text, query, words) =>
  fold(query)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => alternatives({ words }, word).some((form) => text.includes(form)));

// Wo die Wörter der Eingabe im Titel stehen: 0 am Anfang, 1 irgendwo im Titel, 2 nur im übrigen Text.
function rank(index, entry, words) {
  const title = fold(entry.t);
  return words.reduce((sum, word) => {
    const forms = alternatives(index, word);
    if (forms.some((form) => title.startsWith(form))) return sum;
    return sum + (forms.some((form) => title.includes(form)) ? 1 : 2);
  }, 0);
}

// Alle Einträge, in denen jedes Wort der Eingabe vorkommt; die besten zuerst.
export function search(index, query) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const kinds = Object.keys(index.kinds);
  return index.entries
    .filter((entry) => words.every((word) => entry.k.includes(word)))
    .map((entry) => ({ entry, rank: rank(index, entry, words) }))
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        kinds.indexOf(a.entry.a) - kinds.indexOf(b.entry.a) ||
        a.entry.t.localeCompare(b.entry.t, "de"),
    )
    .map((hit) => hit.entry);
}

// Treffer nach Art gruppiert. Die Art mit dem besten Treffer steht zuerst; je Art höchstens `limit`.
export function grouped(index, hits, limit) {
  const groups = new Map();
  for (const entry of hits) {
    if (!groups.has(entry.a)) groups.set(entry.a, []);
    groups.get(entry.a).push(entry);
  }
  return [...groups].map(([kind, entries]) => ({
    kind,
    label: index.kinds[kind],
    entries: entries.slice(0, limit),
    more: Math.max(0, entries.length - limit),
  }));
}
