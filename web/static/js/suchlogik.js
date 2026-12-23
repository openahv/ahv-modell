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

// ---------------------------------------------------------------------------------------------
// Suche mit ganzen Fragen: für die Hilfe, die Seite «Fragen», die Bibliothek der Grafiken und das
// Melden. Der Index entsteht beim Bau (web/wissen/) und bringt alle Regeln mit, mit denen er die
// Wörter zerlegt hat. Hier werden nur die Gewichte der Wörter zusammengezählt.
// ---------------------------------------------------------------------------------------------

// Wie viel ein Wort zählt, das nicht genau so eingetippt wurde: das Fachwort zu einem Alltagswort,
// ein Teil eines zusammengesetzten Wortes und ein Wort mit einem Tippfehler.
const EVERYDAY_WEIGHT = 0.8;
const TYPO_WEIGHT = 0.9;
const SAME_PAGE = 1.15; // Stellen der Seite, auf der jemand fragt, zählen etwas mehr

// Wie gut der beste Treffer zur ganzen Frage passen muss, von 0 bis 1. Darunter ist er Zufall: Die Seite sagt dann lieber,
// dass sie nichts gefunden hat.
const LEAST_MATCH = 0.3;

// Die Wörter eines Textes ohne Füllwörter, klein und ohne Umlautpunkte (words() in suchindex.py).
export function wordsOf(text, rules) {
  const joined = text.replace(/([0-9])[’' ](?=[0-9]{3}(?![0-9]))/g, "$1");
  const found = fold(joined).replace(/ß/g, "ss").match(/[a-z0-9]+/g) ?? [];
  return found.filter((word) => !rules.stop.includes(word) && (word.length > 1 || /[0-9]/.test(word)));
}

// Grobe Grundform: Endungen fallen weg, zuerst jene der weiblichen Form, solange genug vom Wort bleibt
// (stem() in suchindex.py).
export function stem(word, rules) {
  if (/^[0-9]+$/.test(word) || rules.kept.includes(word)) return word;
  return rules.endings.reduce((form, endings) => {
    const ending = endings.find((one) => form.endsWith(one) && form.length - one.length >= rules.stem);
    return ending ? form.slice(0, -ending.length) : form;
  }, word);
}

// Die zwei bekannten Wörter, aus denen eine Grundform besteht, sonst null (parts() in suchindex.py).
export function partsOf(word, rules, known) {
  if (word.length < rules.compound || /^[0-9]+$/.test(word)) return null;
  for (let place = rules.stem; place <= word.length - rules.stem; place += 1) {
    const [first, second] = [word.slice(0, place), word.slice(place)];
    if (!known(second)) continue;
    const forms = [first, stem(first, rules), first.endsWith("s") ? first.slice(0, -1) : first];
    const form = forms.find((one) => one.length >= rules.stem && known(one));
    if (form) return [form, second];
  }
  return null;
}

// Ob zwei Wörter sich höchstens um einen Buchstaben unterscheiden: einer zu viel, zu wenig, falsch
// oder zwei nebeneinander vertauscht.
export function nearlySame(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let start = 0;
  while (start < a.length && a[start] === b[start]) start += 1;
  let end = 0;
  while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end += 1;
  const [restA, restB] = [a.slice(start, a.length - end), b.slice(start, b.length - end)];
  if (restA.length <= 1 && restB.length <= 1) return true;
  return restA.length === 2 && restB.length === 2 && restA[0] === restB[1] && restA[1] === restB[0];
}

// Was eine Frage sucht: Grundform -> Gewicht.
export function wanted(index, text) {
  const { rules, terms, words } = index;
  const known = (word) => word in terms;
  const weights = new Map();
  const add = (word, weight) => {
    if (known(word)) weights.set(word, Math.max(weights.get(word) ?? 0, weight));
  };
  const addWithParts = (word, weight) => {
    add(word, weight);
    for (const part of partsOf(word, rules, known) ?? []) add(part, weight * (known(word) ? rules.part : 1));
  };
  for (const word of wordsOf(text, rules)) {
    const form = stem(word, rules);
    addWithParts(form, 1);
    if (known(form) || partsOf(form, rules, known) || form.length < rules.stem || /[0-9]/.test(form)) continue;
    // Ein Wort, das nirgends steht: Je weniger ähnliche es gibt, desto sicherer ist eines davon gemeint.
    const near = Object.keys(terms).filter((one) => one[0] === form[0] && nearlySame(one, form));
    for (const one of near) add(one, TYPO_WEIGHT / Math.sqrt(near.length));
  }
  const folded = ` ${fold(text)} `;
  for (const [everyday, technical] of Object.entries(words)) {
    const at = folded.indexOf(everyday);
    if (at < 1 || /[a-z0-9]/.test(folded[at - 1])) continue;
    // Ein kurzes Wort muss ganz dastehen: «EL» steht nicht am Anfang von «Eltern».
    if (everyday.length < rules.stem && /[a-z0-9]/.test(folded[at + everyday.length])) continue;
    for (const term of technical) for (const word of wordsOf(term, rules)) addWithParts(stem(word, rules), EVERYDAY_WEIGHT);
  }
  return weights;
}

// Die Stellen, die am besten zu einer Frage passen, die beste zuerst: [{ place, score }].
export function ranked(index, text, page = "") {
  const scores = new Map();
  for (const [word, weight] of wanted(index, text)) {
    const pairs = index.terms[word];
    let place = 0;
    for (let i = 0; i < pairs.length; i += 2) {
      place += pairs[i];
      scores.set(place, (scores.get(place) ?? 0) + weight * pairs[i + 1]);
    }
  }
  const here = page.replace(/\.html$/, "");
  return [...scores]
    .map(([place, score]) => {
      const same = here && index.places[place].link.replace(/\.html(#.*)?$/, "") === here;
      return { place: index.places[place], score: same ? score * SAME_PAGE : score };
    })
    .sort((a, b) => b.score - a.score);
}

// Wie viele Punkte ein Treffer hätte, der jedes Wort der Frage so gut trifft wie die beste Stelle. Ein Wort, das die Seite
// nicht kennt, zählt wie ein seltenes.
function bestPossible(index, text) {
  const { rules, terms } = index;
  return wordsOf(text, rules).reduce((sum, word) => {
    const pairs = terms[stem(word, rules)];
    return sum + (pairs ? Math.max(...pairs.filter((_, i) => i % 2)) : rules.unknown);
  }, 0);
}

// Die Treffer für eine Frage, höchstens `count`: [{ id, kind, page, title, sentence, link }]. Jede Adresse kommt nur einmal
// vor; die Begriffe teilen sich eine. Passt nichts, ist die Liste leer. kinds: nur diese Arten, zum Beispiel ["chart"].
export function hitsFor(index, text, page = "", { count = 3, kinds = null } = {}) {
  const found = [];
  const seen = new Set();
  const best = bestPossible(index, text);
  for (const { place, score } of ranked(index, text, page)) {
    if (!found.length && score < LEAST_MATCH * best) return [];
    if (kinds && !kinds.includes(place.kind)) continue;
    if (seen.has(place.link) && place.kind !== "term") continue;
    seen.add(place.link);
    found.push({ id: place.id, kind: place.kind, page: place.page, title: place.title, sentence: place.text, link: place.link });
    if (found.length === count) break;
  }
  return found;
}

// Wo die gebaute Seite beginnt: «../» auf einer Seite, die in einem Ordner liegt.
const siteRoot = () => globalThis.document?.body?.dataset.root ?? "";

async function readJson(path) {
  const answer = await fetch(siteRoot() + path);
  if (!answer.ok) throw new Error(`${path}: ${answer.status}`);
  return answer.json();
}

let loading = null;

// Der Index der Suche. Er lädt beim ersten Aufruf und danach nie wieder; misslingt es, versucht es der nächste Aufruf neu.
// Sein Name trägt den Stand der Seite, so passt er immer zu ihr.
export function knowledge() {
  loading ??= readJson("daten/stand.json")
    .then((stand) => readJson(`daten/wissen/index-${stand.commit_short}.json`))
    .catch((error) => {
      loading = null;
      throw error;
    });
  return loading;
}

// Der ganze Text einer Stelle: { id, title, link, pieces, … }, bei einer fertigen Antwort auch parts und read.
export async function placeOf(id) {
  const { commit } = await knowledge();
  return readJson(`daten/wissen/${commit}/${id}.json`);
}

// Sucht in der ganzen Seite, auch mit einer Frage in eigenen Worten. page: die Seite, auf der jemand fragt («rechner»).
// Die Links gelten von dieser Seite aus. Lädt der Index nicht, ist die Liste leer: Wer sucht, soll weiterarbeiten können.
export async function searchSite(text, page = "", options = {}) {
  try {
    const hits = hitsFor(await knowledge(), text, page, options);
    return hits.map((hit) => ({ ...hit, link: siteRoot() + hit.link }));
  } catch {
    return [];
  }
}
