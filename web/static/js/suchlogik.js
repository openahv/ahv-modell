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

// ---------------------------------------------------------------------------------------------
// Suche mit ganzen Fragen: für die Hilfe, die Seite «Fragen», die Bibliothek der Grafiken und das
// Melden. Der Index entsteht beim Bau (web/wissen/) und bringt alle Regeln mit, mit denen er die
// Wörter zerlegt hat. Hier werden nur die Gewichte der Wörter zusammengezählt.
// ---------------------------------------------------------------------------------------------

// Wie viel ein Wort zählt, das nicht genau so eingetippt wurde: das Fachwort zu einem Alltagswort,
// ein Teil eines zusammengesetzten Wortes und ein Wort mit einem Tippfehler.
const EVERYDAY_WEIGHT = 0.8;
const TYPO_WEIGHT = 0.9;
const LONG_WORD = 8; // ab so vielen Buchstaben darf ein Wort zwei Tippfehler haben
const ASKING_WEIGHT = 0.8; // «wann», «wie viel» und andere Wörter, die sagen, was für eine Frage es ist
const SAME_PAGE = 1.15; // Stellen der Seite, auf der jemand fragt, zählen etwas mehr
const LIKE_TITLE = 4; // Hochzahl: Lautet eine Frage wie der Titel, zählt die Stelle doppelt, ist sie nur ähnlich, kaum mehr als sonst
const YEAR_WEIGHT = 0.5; // Ein Jahr sagt wenig darüber, worum es geht
const ASKED_YEAR = 1.8; // Nennt die Frage ein Jahr, passt eine Karte mit den Zahlen aller Jahre besser

// Wie gut der beste Treffer zur ganzen Frage passen muss, von 0 bis 1. Darunter ist er Zufall: Die Seite sagt dann lieber,
// dass sie nichts gefunden hat.
const LEAST_MATCH = 0.33;
const WEAK_MATCH = 0.1; // darunter hat eine Stelle mit der Frage gar nichts zu tun
const LEAST_ASKING = 20; // so viele Punkte braucht eine Stelle für «Wie viel bekomme ich?», eine Frage ohne Wort zum Thema

// Alle Wörter eines Textes, klein und ohne Umlautpunkte (all_words() in suchindex.py).
function allWords(text) {
  const joined = text.replace(/([0-9])[’' ](?=[0-9]{3}(?![0-9]))/g, "$1");
  return fold(joined).replace(/ß/g, "ss").match(/[a-z0-9]+/g) ?? [];
}

// Die Wörter, die sagen, worum es geht (words() in suchindex.py).
export function wordsOf(text, rules) {
  return allWords(text).filter((word) => !rules.stop.includes(word) && (word.length > 1 || /[0-9]/.test(word)));
}

// Die Wörter, die sagen, was für eine Frage es ist: «wann», «wie viel», «bekomme ich» (asking_words() in suchindex.py).
export function askingWordsOf(text, rules) {
  return allWords(text).filter((word) => rules.stop.includes(word));
}

// Die Jahre, nach denen eine Frage fragt und für die es Zahlen gibt: «AHV Defizit 2035» -> [2035].
export function yearsOf(text, { years: [first, last] }) {
  const named = allWords(text).filter((word) => /^[0-9]{4}$/.test(word)).map(Number);
  return [...new Set(named)].filter((year) => year >= first && year <= last);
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
    const form = [first, stem(first, rules)].find((one) => one.length >= rules.stem && known(one));
    if (form) return [form, second];
  }
  return null;
}

// Ob zwei Wörter bis auf Tippfehler gleich sind. Ein Fehler ist ein Buchstabe zu viel, zu wenig oder falsch, oder zwei
// nebeneinander vertauscht. Lange Wörter dürfen zwei Fehler haben («Lebenserwartng»), kurze einen.
export function nearlySame(a, b) {
  const allowed = Math.min(a.length, b.length) < LONG_WORD ? 1 : 2;
  if (Math.abs(a.length - b.length) > allowed) return false;
  let before = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2] + 1 : Infinity;
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1), swapped);
    }
    if (Math.min(...next) > allowed) return false;
    [before, row] = [row, next];
  }
  return row[b.length] <= allowed;
}

// Welche Wörter der Seite ein getipptes Wort meint: Grundform -> Gewicht. Es selbst oder, wenn es nirgends steht, ähnliche
// Wörter, dazu die Teile eines zusammengesetzten Wortes.
function meant(index, typed) {
  const { rules, terms } = index;
  const known = (word) => word in terms;
  const form = stem(typed, rules);
  const found = new Map(known(form) ? [[form, 1]] : []);
  if (!found.size && form.length >= rules.stem && !/[0-9]/.test(form)) {
    const near = Object.keys(terms).filter((one) => one[0] === form[0] && nearlySame(one, form));
    // Je weniger ähnliche Wörter es gibt, desto sicherer ist eines davon gemeint.
    for (const one of near) found.set(one, TYPO_WEIGHT / Math.sqrt(near.length));
  }
  const weight = found.size ? rules.part : 1;
  for (const part of partsOf(form, rules, known) ?? []) found.set(part, weight);
  return found;
}

// Die Alltagswörter (suchwoerter.yaml), die in einer Frage stehen.
function everydayIn({ rules, words }, text) {
  const folded = ` ${fold(text)} `;
  return Object.keys(words).filter((everyday) => {
    const at = folded.indexOf(everyday);
    if (at < 1 || /[a-z0-9]/.test(folded[at - 1])) return false;
    // Ein kurzes Wort muss ganz dastehen: «EL» steht nicht am Anfang von «Eltern».
    return everyday.length >= rules.stem || !/[a-z0-9]/.test(folded[at + everyday.length]);
  });
}

// Was eine Frage sucht: Grundform -> Gewicht.
export function wanted(index, text) {
  const { rules, words } = index;
  const weights = new Map();
  const add = (found, factor) => {
    for (const [word, weight] of found) weights.set(word, Math.max(weights.get(word) ?? 0, weight * factor));
  };
  const years = yearsOf(text, rules);
  for (const word of wordsOf(text, rules)) add(meant(index, word), years.includes(Number(word)) ? YEAR_WEIGHT : 1);
  for (const everyday of everydayIn(index, text))
    for (const term of words[everyday]) for (const word of wordsOf(term, rules)) add(meant(index, word), EVERYDAY_WEIGHT);
  return weights;
}

// Die Wörter einer Frage oder eines Titels als Grundformen. Auch die kleinen gehören dazu: «Was ist die AHV?» meint genau die
// Antwort, die so heisst. Ein Begriff heisst nur «AHV», darum zählt bei ihm, worum es geht.
const formsOf = (text, isTerm, rules) => new Set((isTerm ? wordsOf : allWords)(text, rules).map((word) => stem(word, rules)));
const titles = new WeakMap(); // Stelle -> Grundformen ihrer Titel. Jede Frage braucht sie alle, darum bleiben sie stehen.

// Wie sehr eine Frage und der Titel einer Stelle dieselben Wörter benutzen, von 0 bis 1. Eine Antwort hat mehrere Titel: die
// Frage über ihr und die Umschreibungen (also).
function likeness(place, asked, rules) {
  const isTerm = place.kind === "term";
  if (!titles.has(place)) titles.set(place, [place.title, ...(place.also ?? [])].map((title) => formsOf(title, isTerm, rules)));
  const like = (title) => (2 * [...asked].filter((word) => title.has(word)).length) / (title.size + asked.size);
  return Math.max(...titles.get(place).map(like));
}

// Wie viel besser eine Karte mit Zahlen passt, wenn die Frage ein Jahr nennt. Am besten passt jene, deren Titel die Frage
// nennt: «Ausgaben 2060» meint die Karte «Ausgaben der AHV».
function yearFactor(place, weights, rules) {
  const title = wordsOf(place.title, rules).map((word) => stem(word, rules));
  return ASKED_YEAR * (1 + title.filter((word) => weights.has(word)).length / title.length);
}

// Zählt zu `scores` (Nummer der Stelle -> Punkte) die Gewichte eines Wortes dazu. pairs: Abstand zur letzten Stelle, Gewicht, …
function addTo(scores, pairs, weight) {
  let place = 0;
  for (let i = 0; i < pairs.length; i += 2) {
    place += pairs[i];
    scores.set(place, (scores.get(place) ?? 0) + weight * pairs[i + 1]);
  }
}

// Die Stellen, die am besten zu einer Frage passen, die beste zuerst: [{ place, score, subject }]. subject: die Punkte nur der
// Wörter, die sagen, worum es geht. Eine Karte mit Zahlen passt auch darin besser, wenn die Frage ein Jahr nennt.
export function ranked(index, text, page = "") {
  const subject = new Map();
  const weights = wanted(index, text);
  for (const [word, weight] of weights) addTo(subject, index.terms[word], weight);
  const scores = new Map(subject);
  for (const word of new Set(askingWordsOf(text, index.rules).map((one) => stem(one, index.rules))))
    if (word in index.asking) addTo(scores, index.asking[word], ASKING_WEIGHT);
  const here = page.replace(/\.html$/, "");
  const dated = yearsOf(text, index.rules).length > 0;
  const [asked, askedTerm] = [false, true].map((isTerm) => formsOf(text, isTerm, index.rules));
  return [...scores]
    .map(([number, score]) => {
      const place = index.places[number];
      const same = here && place.link.replace(/\.html(#.*)?$/, "") === here;
      const factor = dated && place.kind === "number" ? yearFactor(place, weights, index.rules) : 1;
      const alike = 1 + likeness(place, place.kind === "term" ? askedTerm : asked, index.rules) ** LIKE_TITLE;
      return { place, score: score * factor * alike * (same ? SAME_PAGE : 1), subject: (subject.get(number) ?? 0) * factor };
    })
    .sort((a, b) => b.score - a.score);
}

// Wie viele Punkte ein Treffer hätte, der jedes Wort der Frage so gut trifft wie die beste Stelle. Ein Wort, das die Seite
// nicht kennt, zählt wie ein seltenes, ausser es steht bei den Alltagswörtern. Ein Jahr zählt nicht.
function bestPossible(index, text) {
  const strongest = (word) => Math.max(...index.terms[word].filter((_, i) => i % 2));
  const everyday = everydayIn(index, text).flatMap((entry) => entry.split(" "));
  const years = yearsOf(text, index.rules);
  return wordsOf(text, index.rules).reduce((sum, typed) => {
    if (years.includes(Number(typed))) return sum;
    const found = [...meant(index, typed)].map(([word, weight]) => weight * strongest(word));
    if (found.length) return sum + Math.max(...found);
    return sum + (everyday.some((word) => typed.startsWith(word)) ? 0 : index.rules.unknown);
  }, 0);
}

// Begriffe stehen alle auf derselben Seite. Antworten und Karten mit Zahlen gehen gleich hier auf, auch wenn zwei zur selben Stelle führen.
const SHARED_LINK = ["term", "answer", "number"];

// Die Treffer für eine Frage, höchstens `count`: [{ id, kind, page, title, sentence, link, earlier }]. Jede andere Adresse
// kommt nur einmal vor. Passt nichts, ist die Liste leer. earlier: Die Stelle zeigt, was früher galt. kinds: nur diese
// Arten, zum Beispiel ["chart"]. weak: auch, was nur entfernt passt. Wer es zeigt, sagt es dazu.
// Stimmt eine Antwort nur bis zu einem Tag, zum Beispiel vor einer Abstimmung, fehlt sie danach. today: heute, für Tests.
export function hitsFor(index, text, page = "", { count = 3, kinds = null, weak = false, today = new Date().toISOString().slice(0, 10) } = {}) {
  const found = [];
  const seen = new Set();
  const about = wordsOf(text, index.rules).length > 0;
  const best = bestPossible(index, text);
  for (const { place, score, subject } of ranked(index, text, page)) {
    // «wann» allein macht noch keinen Treffer. Sagt eine Frage gar nicht, worum es geht, ist alles nur geraten.
    if (about ? !subject : !weak || score < LEAST_ASKING) continue;
    if (!found.length && subject < (weak ? WEAK_MATCH : LEAST_MATCH) * best) continue;
    if (kinds && !kinds.includes(place.kind)) continue;
    if (place.until && place.until < today) continue;
    if (seen.has(place.link) && !SHARED_LINK.includes(place.kind)) continue;
    seen.add(place.link);
    const { id, kind, page: where, title, text: sentence, link, earlier = false } = place;
    // Eine fertige Antwort tritt an den Platz der Stelle, aus der sie stammt. Sie sagt dasselbe kürzer und führt dorthin.
    const origin = kind === "answer" ? found.findIndex((hit) => hit.link === link && !SHARED_LINK.includes(hit.kind)) : -1;
    found.splice(origin < 0 ? found.length : origin, 1, { id, kind, page: where, title, sentence, link, earlier });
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

// Von jeder Seite aus. Eine Stelle ausserhalb der Webseite, zum Beispiel ein Gesetz, hat schon ihre ganze Adresse.
export const linkTo = (link) => (link.startsWith("https://") ? link : siteRoot() + link);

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
    return hits.map((hit) => ({ ...hit, link: linkTo(hit.link) }));
  } catch {
    return [];
  }
}
