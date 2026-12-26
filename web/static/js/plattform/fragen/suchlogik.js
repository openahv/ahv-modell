// Suche mit ganzen Fragen: für das Fenster «Suchen», die Hilfe, die Seite «Fragen», die Bibliothek der Grafiken und das Melden.
//
//   const hits = await searchSite("Wann ist die AHV leer?", "rechner", { count: 5 });
//   const charts = rankedCharts(await knowledge(), "Wer bezahlt das alles?"); // nur die Bibliothek der Grafiken
//
// Der Index entsteht beim Bau (web/wissen/) und bringt alle Regeln mit, mit denen er die Wörter zerlegt hat. Hier werden nur die Gewichte der Wörter
// zusammengezählt. ../../suchlogik.js ist die einfache Suche der heutigen Seite, sie läuft auch ohne Plattform.

import { fold } from "../../suchlogik.js";
import { loadData } from "../daten.js";
import { dayHere, isOver, isUnread, lineOf } from "./gueltig.js";

// Wie viel ein Wort zählt, das nicht genau so eingetippt wurde: das Fachwort zu einem Alltagswort,
// ein Teil eines zusammengesetzten Wortes und ein Wort mit einem Tippfehler.
const EVERYDAY_WEIGHT = 0.8;
const TYPO_WEIGHT = 0.9;
const LONG_WORD = 8; // ab so vielen Buchstaben darf ein Wort zwei Tippfehler haben
export const LONGEST = 500; // so viele Zeichen einer Frage zählen, mehr nimmt auch das Feld nicht an
const ASKING_WEIGHT = 0.8; // «wann», «wie viel» und andere Wörter, die sagen, was für eine Frage es ist
const SAME_PAGE = 1.15; // Stellen der Seite, auf der jemand fragt, zählen etwas mehr
const LIKE_TITLE = 4; // Hochzahl: Lautet eine Frage wie der Titel, zählt die Stelle doppelt, ist sie nur ähnlich, kaum mehr als sonst
const YEAR_WEIGHT = 0.5; // Ein Jahr sagt wenig darüber, worum es geht
const ASKED_YEAR = 1.8; // Nennt die Frage ein Jahr, passt eine Karte mit den Zahlen aller Jahre besser

// Wie gut der beste Treffer zur ganzen Frage passen muss, von 0 bis 1. Darunter ist er Zufall: Die Seite sagt dann lieber,
// dass sie nichts gefunden hat.
const LEAST_MATCH = 0.33;
const WEAK_MATCH = 0.1; // darunter hat eine Stelle mit der Frage gar nichts zu tun
const SURE_TYPO = 6; // ab so vielen Buchstaben darf auch ein Wort einer solchen Lage einen Tippfehler haben
const CLEAR = 0.7; // ab diesem Anteil steht auch bei einer persönlichen Frage eine Antwort zuoberst, die nicht von der eigenen Rente handelt
const SHORT_ASKED = 5; // «Mein Mami ist gestorben» sagt mit so wenigen Wörtern alles
const OTHER_MATTER = 0.4; // ab diesem Anteil spricht eine Antwort zu etwas anderem dafür, dass es nicht nur um den Todesfall geht
const UNSURE = 0.5; // unter diesem Anteil der möglichen Punkte ist die beste Antwort auf eine persönliche Frage nur geraten
const LOST = 0.4; // darunter hat die Suche die Frage nicht verstanden
const LEAST_ASKING = 20; // so viele Punkte braucht eine Stelle für «Wie viel bekomme ich?», eine Frage ohne Wort zum Thema

// Alle Wörter eines Textes, klein und ohne Umlautpunkte (all_words() in suchindex.py).
function allWords(text) {
  const joined = text.replace(/([0-9])[’' ](?=[0-9]{3}(?![0-9]))/g, "$1");
  return (
    fold(joined)
      .replace(/ß/g, "ss")
      .match(/[a-z0-9]+/g) ?? []
  );
}

// Die Wörter, die sagen, worum es geht (words() in suchindex.py).
export function wordsOf(text, rules) {
  return allWords(text).filter((word) => !rules.stop.includes(word) && (word.length > 1 || /[0-9]/.test(word)));
}

// Die Wörter, die sagen, was für eine Frage es ist: «wann», «wie viel», «bekomme ich» (asking_words() in suchindex.py). Füllwörter in Mundart zählen auch hier nicht.
export function askingWordsOf(text, rules) {
  return allWords(text).filter((word) => rules.stop.includes(word) && !rules.dialect.includes(word));
}

// Die Jahre, nach denen eine Frage fragt und für die es Zahlen gibt: «AHV Defizit 2035» -> [2035].
export function yearsOf(text, { years: [first, last] }) {
  const named = allWords(text)
    .filter((word) => /^[0-9]{4}$/.test(word))
    .map(Number);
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

// Die Wörter der Seite nach ihrem ersten Buchstaben. Ein Tippfehler trifft ihn fast nie, darum reicht es, dort zu vergleichen.
const byLetter = new WeakMap();
function wordsWith(letter, terms) {
  if (!byLetter.has(terms)) {
    const groups = {};
    for (const word of Object.keys(terms)) {
      groups[word[0]] ??= [];
      groups[word[0]].push(word);
    }
    byLetter.set(terms, groups);
  }
  return byLetter.get(terms)[letter] ?? [];
}

// Welche Wörter der Seite ein getipptes Wort meint: Grundform -> Gewicht. Es selbst oder, wenn es nirgends steht, ähnliche
// Wörter, dazu die Teile eines zusammengesetzten Wortes.
function meant(index, typed) {
  const { rules, terms } = index;
  const known = (word) => Object.hasOwn(terms, word); // «constructor» hat jedes Objekt, auf der Seite steht es nicht
  const form = stem(typed, rules);
  const found = new Map(known(form) ? [[form, 1]] : []);
  if (!found.size && form.length >= rules.stem && !/[0-9]/.test(form)) {
    const near = wordsWith(form[0], terms).filter((one) => nearlySame(one, form));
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
  const isLetter = (place) => /[a-z0-9]/.test(folded[place]);
  return Object.keys(words).filter((everyday) => {
    for (let at = folded.indexOf(everyday); at > 0; at = folded.indexOf(everyday, at + 1))
      // Ein kurzes Wort muss ganz dastehen: «EL» steht nicht am Anfang von «Eltern».
      if (!isLetter(at - 1) && (everyday.length >= rules.stem || !isLetter(at + everyday.length))) return true;
    return false;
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
// Frage über ihr und die Umschreibungen (also). counts: welche dieser Titel überhaupt zählen
function likeness(place, asked, rules, counts = () => true) {
  const isTerm = place.kind === "term";
  if (!titles.has(place))
    titles.set(
      place,
      [place.title, ...(place.also ?? [])].map((title) => formsOf(title, isTerm, rules)),
    );
  const like = (title) => (2 * [...asked].filter((word) => title.has(word)).length) / (title.size + asked.size);
  return Math.max(0, ...titles.get(place).filter(counts).map(like));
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

// ---- Nur unter den Grafiken ----------------------------------------------------------------------------------------------------------------------------------
//
// Unter 1500 Stellen ist eine Grafik eine von vielen. Unter gut 50 Grafiken zählt anderes: Wie selten ein Wort ist, misst sich nur an ihnen. Auch kleine Wörter
// unterscheiden («Woher kommt das Geld?», «Wie viele kommen und wie viele gehen?»). Und Stücke von vier Buchstaben führen «Pensionskässeli» zu «Pensionskasse».
// Die Zahlen hier und jene in suchindex.py (CHART_FIELDS) sind an den eigenen Fragen der Grafiken eingestellt: Jede fehlte einmal im Index, dann suchten wir sie.

const OFTEN = 100; // Ab so viel Gewicht zählt ein Wort halb so viel, wie es höchstens zählen kann
const SMALL_WEIGHT = 0.7; // ein kleines Wort: «mehr», «kommen», «wer»
const PIECE = 4; // Buchstaben eines Wortstücks
const PIECE_WEIGHT = 0.5;
const SITE_WEIGHT = 0.4; // so viel zählt daneben, wie gut die Grafik in der Suche der ganzen Seite passt

const piecesOf = (word) => Array.from({ length: word.length + 3 - PIECE }, (_, at) => `~${`<${word}>`.slice(at, at + PIECE)}`);

// Aus dem Index der Grafiken: Wort oder Wortstück -> { rarity, counts: Nummer der Grafik -> Gewicht }. Einmal je Index, die Seite braucht es für jede Suche.
const weighed = new WeakMap();
function chartWords({ rules, charts }) {
  if (weighed.has(charts)) return weighed.get(charts);
  const small = new Set(rules.stop.map((word) => stem(word, rules)));
  const words = new Map();
  const add = (word, chart, count) => {
    if (!words.has(word)) words.set(word, { rarity: 0, counts: new Map() });
    const { counts } = words.get(word);
    counts.set(chart, (counts.get(chart) ?? 0) + count);
  };
  for (const [word, pairs] of Object.entries(charts.terms))
    for (let i = 0; i < pairs.length; i += 2) {
      add(word, pairs[i], pairs[i + 1]);
      if (!small.has(word)) for (const piece of piecesOf(word)) add(piece, pairs[i], pairs[i + 1]);
    }
  for (const one of words.values()) one.rarity = Math.log(1 + (charts.at.length - one.counts.size + 0.5) / (one.counts.size + 0.5));
  weighed.set(charts, words);
  return words;
}

// Was eine Frage unter den Grafiken sucht: Wort oder Wortstück -> Gewicht. answer: die fertige Antwort, die am besten passt
function wantedOfCharts(index, text, answer) {
  const { rules, charts } = index;
  const known = chartWords(index);
  const weights = new Map();
  const add = (word, weight) => known.has(word) && weights.set(word, Math.max(weights.get(word) ?? 0, weight));
  for (const word of askingWordsOf(text, rules)) add(stem(word, rules), SMALL_WEIGHT);
  for (const word of wordsOf(text, rules)) {
    for (const [one, weight] of meant({ rules, terms: charts.terms }, word)) add(one, weight);
    for (const piece of piecesOf(stem(word, rules))) add(piece, PIECE_WEIGHT);
  }
  // Die Antwort sagt dasselbe in anderen Worten. Zusammen zählen ihre Wörter ungefähr so viel wie ein getipptes.
  const said = new Set(
    [answer?.title, ...(answer?.also ?? []), answer?.text].flatMap((one) => wordsOf(one ?? "", rules)).map((word) => stem(word, rules)),
  );
  for (const word of said) if (known.has(word)) weights.set(word, (weights.get(word) ?? 0) + 1 / Math.sqrt(said.size));
  return weights;
}

// Punkte im Verhältnis zu den besten: Schlüssel -> 0 bis 1
function shares(scores) {
  const most = Math.max(...scores.values());
  return new Map([...scores].map(([key, score]) => [key, score / most]));
}

// Die Grafiken zu einer Frage, die beste zuerst: [{ place, score }]. Für die Bibliothek der Grafiken. Die Suche der ganzen Seite stimmt mit, denn die beiden
// irren sich an verschiedenen Stellen. Da steht nur, was auch sie findet, das Verfahren hier ordnet es. Sonst brächte «Fussballmeisterschaft» wegen der Wortstücke
// alles, worin «Wirtschaft» vorkommt. Ausgenommen sind Fragen nur aus kleinen Wörtern («Wie viele kommen und wie viele gehen?»), denn die übergeht sie ganz.
export function rankedCharts(index, question) {
  const text = question.slice(0, LONGEST);
  const onSite = ranked(index, text);
  const known = chartWords(index);
  const own = new Map();
  for (const [word, weight] of wantedOfCharts(index, text, onSite.find(({ place }) => place.kind === "answer")?.place)) {
    const { rarity, counts } = known.get(word);
    for (const [chart, count] of counts) {
      const place = index.places[index.charts.at[chart]];
      own.set(place, (own.get(place) ?? 0) + (weight * rarity * count) / (count + OFTEN));
    }
  }
  const scores = shares(own);
  const charts = new Map(onSite.filter(({ place }) => place.kind === "chart").map(({ place, score }) => [place, score]));
  for (const [place, share] of shares(charts)) scores.set(place, (scores.get(place) ?? 0) + SITE_WEIGHT * share);
  const isSmall = !wordsOf(text, index.rules).length;
  return [...scores]
    .filter(([place]) => isSmall || charts.has(place))
    .map(([place, score]) => ({ place, score }))
    .sort((a, b) => b.score - a.score);
}

// ---- Auf der ganzen Seite ----------------------------------------------------------------------------------------------------------------------------------

// Die Stellen, die am besten zu einer Frage passen, die beste zuerst: [{ place, score, subject }]. subject: die Punkte nur der
// Wörter, die sagen, worum es geht. Eine Karte mit Zahlen passt auch darin besser, wenn die Frage ein Jahr nennt.
export function ranked(index, text, page = "") {
  const subject = new Map();
  const weights = wanted(index, text);
  for (const [word, weight] of weights) addTo(subject, index.terms[word], weight);
  const scores = new Map(subject);
  for (const word of new Set(askingWordsOf(text, index.rules).map((one) => stem(one, index.rules))))
    if (Object.hasOwn(index.asking, word)) addTo(scores, index.asking[word], ASKING_WEIGHT);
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

// ---- Lagen, in denen eine falsche Antwort weh tut (web/wissen/lagen.yaml) ------------------------------------------------------------------------------------

// Wie ein Wort klingt, damit Mundart ohne lange Listen auskommt: «gschtorbä», «gstorbe» und «gestorben» klingen gleich, «Chrankheit» und «Krankheit», «Mueter» und
// «Mutter». Kurze Wörter bleiben, wie sie sind, sonst wäre «Mann» dasselbe wie «man».
const SAME_SOUND = [
  [/^ch|ck/g, "k"],
  [/sch/g, "s"],
  [/ph|v/g, "f"],
  [/dt/g, "t"],
  [/y|ie/g, "i"],
  [/u[eoa](?=[a-z])/g, "u"],
  [/ou/g, "au"],
  [/([a-z])\1/g, "$1"],
  [/ge(?=[bcdfghklmnpqrstwz])/g, "g"],
  [/rant(?=[ea])/g, "rent"], // «Ränte»
];
const SHORT_WORD = 4;
const sounds = new Map();
const phrases = new Map();
function soundOf(word, isStart = false) {
  if (word.length <= SHORT_WORD) return word;
  const key = `${word}${isStart ? "*" : ""}`;
  if (!sounds.has(key)) {
    const sound = SAME_SOUND.reduce((so, [from, to]) => so.replace(from, to), word);
    sounds.set(key, isStart ? sound : sound.replace(/en$|a$/, "e"));
  }
  return sounds.get(key);
}
function phraseSound(entry) {
  if (!phrases.has(entry))
    phrases.set(
      entry,
      entry
        .split(" ")
        .map((word) => soundOf(word))
        .join(" "),
    );
  return phrases.get(entry);
}

// Ob eine Frage eines dieser Wörter enthält. «waise*» trifft jedes Wort, das so beginnt, «*unfall» jedes, das so endet. odd: die Wörter der Frage, die auf der
// Seite nirgends stehen. Nur sie können Tippfehler sein: «behandelt» ist kein falsch geschriebenes «behindert».
function hasOne(entries, { typed, spoken, odd }) {
  const written = ` ${typed.join(" ")} `;
  const heard = ` ${spoken.join(" ")} `;
  const isTypo = (part, whole) => whole.length >= SURE_TYPO && !whole.includes(" ") && part[0] === whole[0] && nearlySame(part, whole);
  return entries.some((entry) => {
    if (entry.startsWith("*")) return written.includes(`${entry.slice(1)} `);
    if (!entry.endsWith("*")) {
      return written.includes(` ${entry} `) || heard.includes(` ${phraseSound(entry)} `) || odd.some((word) => isTypo(word, entry));
    }
    const start = entry.slice(0, -1);
    if (written.includes(` ${start}`)) return true;
    if (start.includes(" ")) return false;
    // Ein kurzes Wort zählt nur so, wie es dasteht: «Seid ihr neutral?» klingt sonst wie «scheiden».
    const sounds = (word) => word.length > SHORT_WORD && soundOf(word, true).startsWith(soundOf(start, true));
    if (start.length > SHORT_WORD && typed.some(sounds)) return true;
    return start.length > SURE_TYPO && odd.some((word) => isTypo(word.slice(0, start.length), start));
  });
}

// Ob die Suche für diese Frage keine Antwort hat, die deutlich passt.
function isUnsure(index, text) {
  const top = ranked(index, text).find(({ place }) => place.kind === "answer");
  return !top || top.subject < UNSURE * bestPossible(index, text);
}

// Liest eine Frage mit den Wortgruppen der Lagen. has: ob ein Wort der Gruppe dasteht, says: ob es ohne Tippfehler dasteht, fits: ob eine Regel zutrifft.
function readerOf({ situations, rules, terms }, text) {
  const { words, guide, site } = situations;
  const typed = allWords(text);
  const spoken = typed.map((word) => soundOf(word));
  // Ein Füllwort steht in keinem Text und ist doch kein Tippfehler: «Was geschieht, wenn …» meint nicht «geschieden».
  const isKnown = (word) => rules.stop.includes(word) || rules.correct.includes(word) || Object.hasOwn(terms, stem(word, rules));
  const odd = typed.filter((word) => !isKnown(word));
  const has = (group) => hasOne(words[group], { typed, spoken, odd });
  const says = (group) => hasOne(words[group], { typed, spoken, odd: [] }); // Was eine Regel ausschliesst, darf kein Tippfehler sein
  const isCount = says(guide.count); // «Wie viele Menschen bekommen eine Rente, weil der Ehemann gestorben ist?»
  const isHard = !isCount && guide.hard.some(has); // ein Wort für eine schwere Lage
  // «Name ändern» kann das Konto auf dieser Seite meinen, «Name ändern nach der Heirat» meint die Ausgleichskasse.
  const isOffice = says(site.office);
  const hasAccounts = site.account.length > 0; // vor Stufe 2 gibt es dazu keine Antworten, und nichts davon gilt
  const isAccount = hasAccounts && says(site.sure) && !isOffice;
  const names = isAccount || guide.other.some(says); // ein Wort für Finanzen, Politik, Modell oder Bedienung
  const isBroad = !isHard && guide.general.some(says);
  const isInNeed = guide.need.some(says);
  const isFactual = isCount || names || isBroad || guide.factual.some(says);
  // «Schulden, Betreibung, AHV pfänden» meint sich selbst, «Wer bekommt eine Kinderrente?» nicht. «Können wir uns das leisten?» meint alle.
  const isSelf = !isCount && (guide.self.some(says) || (isInNeed && !isFactual));
  const isMe = !isCount && guide.self.some((group) => group !== guide.many && says(group));
  return {
    has,
    says,
    isHard,
    namesSite: isAccount || site.named.some(says),
    isAccount, // meint sicher das Konto auf dieser Seite oder einen Vorschlag
    isNearAccount: hasAccounts && has(site.near), // könnte es meinen
    isOffice, // handelt von der AHV, einem Amt oder der Politik
    // Antworten, zu denen die Frage nichts nennt. «Der Ständerat hat einen neuen Vorschlag zur AHV» meint keinen Vorschlag auf dieser Seite.
    unasked: situations.near
      .filter(({ group }) => !has(group) || (group === site.near && (isOffice || says(site.aside)) && !says(site.sure)))
      .flatMap(({ answers }) => answers),
    fits: ({ all, none }) => all.every(has) && !none.some(says),
    isPersonal: isHard ? isSelf || !names : isSelf && !names, // fragt für sich oder eine nahe Person
    isMe,
    isPension: guide.pension.some(says), // nennt die Rente oder das Geld
    isBare: typed.every((word) => rules.stop.includes(word) || word.length <= 2), // «wann chunnt's» sagt nicht, worum es geht
    isInNeed,
    isDialect: typed.some((word) => rules.dialect.includes(word)),
    isOther: names && !isHard, // handelt klar von etwas anderem
    isGeneral: names || isBroad || !(isHard || isInNeed || isMe), // klingt eher allgemein, auch wenn «mein» darin steht
    isBroad,
    isCount, // zählt Menschen und fragt nicht für sich
    isPlain: !isSelf && isFactual, // niemand spricht von sich, und die Frage ist sachlich
  };
}

// An welcher Stelle der Weg zur Auskunft steht, wenn keine Regel gilt: 1, 2 oder 0 für gar nicht. top: der erste Treffer, isNamed: die Frage steht genau so bei ihm,
// share: sein Anteil der möglichen Punkte, about: die Frage hat ein Wort zum Thema, isTitle: die Frage ist der Titel irgendeiner Stelle.
function guideRank({ claims, own, site }, reads, { top, isNamed, isTopic, share, about, isTitle }) {
  const {
    isPersonal,
    isMe,
    isPension,
    isBare,
    isInNeed,
    isDialect,
    isOther,
    isGeneral,
    isBroad,
    isCount,
    isPlain,
    namesSite,
    isAccount,
    isNearAccount,
    isOffice,
  } = reads;
  // «ausgesteuert mit 61, wie weiter»: besser die Auskunft als ein leeres Feld
  if (!top) return isMe || isBare || (isPersonal && !isPlain) || (about && !isOther && !isBroad) ? 1 : 0;
  // Nach Punkten stimmt bei der eigenen Rente nur jede zweite Antwort, auch wenn sie gut zu passen scheint. Darum steht dann die Auskunft zuoberst, auch ohne «ich»:
  // «Rente nicht gekommen diesen Monat».
  const isOwn = own.includes(top.id);
  if (isNamed || isTopic) return isPersonal || (isTopic && ((isMe && isPension) || isOwn)) ? 2 : 0;
  // «die Schrift auf dem Handy» fragt nach der Seite, nicht nach der Rente. Nennt niemand die Seite, muss die Antwort deutlich passen: «Vom Gerüst gefallen, was bekommt er?»
  const isSite = site.answers.includes(top.id);
  // «Neue Adresse melden»: Meint jemand die Mail-Adresse hier oder die Wohnadresse bei der AHV? Dann stehen beide Wege da.
  if (site.account.includes(top.id) && !isAccount) return (isPersonal && isOffice) || share < UNSURE ? 1 : 2;
  if (isSite && isNearAccount && !namesSite && !isPersonal) return 2;
  // Weder ein «ich» noch ein Zeichen für etwas Allgemeines: «Stelle verloren mit 61, AHV Beiträge weiter?». Dann steht die Auskunft wenigstens an zweiter Stelle.
  if (!isPersonal && !isSite && !isOther && !isBroad && !isPlain && !isTitle()) return isOwn || share < UNSURE ? 1 : 2;
  if (isSite && !namesSite && (isPersonal || isOffice) && share < CLEAR) return 1; // «Adresse ändern AHV» meint nicht den Link zu einer Einstellung
  // In Mundart kennt die Suche oft nur ein Wort der Frage. Dann passt schnell etwas scheinbar gut: «I wett mit 62 höre, wieviel wird mer abzoge?»
  const isGuessed = !isSite && ((isOwn && (isMe || !isGeneral)) || (!isGeneral && (isInNeed || (isMe && isDialect) || share < CLEAR)));
  if (isPersonal && !isPlain && (isGuessed || claims.includes(top.id))) return 1;
  // Das letzte Netz: Passt die beste Antwort kaum, hat die Suche die Frage nicht verstanden. «IV Revision Brief bekommen Angst» klingt nach Politik und meint sich selbst.
  const isLost = !isSite && !isAccount && share < LOST;
  // Eine Antwort zur eigenen Rente steht nie ohne den Weg zur Auskunft da, auch wenn niemand «ich» schreibt: «Erbschaft bekommen, EL weg?». Passt sie nicht deutlich,
  // steht er zuoberst.
  if (isOwn && !isPersonal && !isCount && share < UNSURE) return 1;
  // «Meine Frau wird 64, ändert sich dann meine Rente?» nennt auch etwas Allgemeines und meint doch sich.
  const isAboutMe = isMe && isPension && !isSite;
  return isPersonal || isOwn || isAboutMe || isLost ? 2 : 0; // «13. Rente, bekomm ich die auch mit IV?» handelt von beidem
}

// Stellt den Weg zur Auskunft unter die ersten zwei. Ist die erste Antwort falsch, bleibt so niemand ohne Hilfe.
const withGuide = (list, guide) => (list[0] === guide ? list : [...list.slice(0, 1), guide, ...list.slice(1).filter((one) => one !== guide)]);

// Die Antworten, die für eine solche Frage feststehen, die beste zuerst. Leer, wenn keine Regel zutrifft. Steht die Frage genau so bei einer Antwort, kommt diese
// zuerst. Ist sie der Titel einer anderen Stelle («Witwerrenten nach dem Urteil des EGMR»), sucht jemand diese, und es gilt keine Regel.
function settledAnswers(index, text, { fits, has, says, isPlain, isAccount, isHard, unasked }) {
  const { situations, places, rules } = index;
  if (isAccount && !isHard) return []; // «Vorschlag zurückziehen» meint keine Rückkehr in die Schweiz
  const fitting = situations.rules.filter(fits);
  const asked = formsOf(text, false, rules);
  const exact = places.filter((place) => place.kind !== "term" && likeness(place, asked, rules) === 1);
  const answer = exact.filter(({ kind }) => kind === "answer").slice(0, 1);
  if (exact.length && !answer.length) return [];
  // Das Netz darunter: Für jedes Wort, das in keiner Regel steht, gilt eine Regel mit unsure. Sie zählt nur, wenn sonst geraten würde.
  const clear = fitting.filter(({ unsure }) => !unsure);
  const found = clear.length || !fitting.length || exact.length || !isUnsure(index, text) ? clear : fitting;
  // Von jeder Lage gilt die erste Regel. Sind mehrere Lagen möglich («tödlicher Herzinfarkt»), steht von jeder zuerst die beste Antwort da.
  const each = found.filter(({ lage }, at) => found.findIndex((one) => one.lage === lage) === at);
  if (!each.length) return [];
  const { first, guide } = situations;
  const best = each.map(({ answers }) => answers[0]);
  const ids = [...new Set([...answer.map(({ id }) => id), ...best, ...each.flatMap(({ answers }) => answers)])];
  const toAnswers = (list) => list.map((id) => places.find((place) => place.id === id));
  if (each.every(({ lage }) => guide.without.includes(lage))) return toAnswers(ids);
  // Zuoberst steht eine Antwort nur, wenn der Beleg stark ist, nur eine Lage in Frage kommt und kein zweites Anliegen dasteht. Sonst zuerst die Auskunft. Die Suche
  // nach Punkten gibt eine zweite Meinung: Wo sich beide einig waren, war keine von 150 Antworten falsch. Beim Tod reicht die Regel, ausser eine Antwort zu etwas
  // anderem passt gut. Wer vom Tod schreibt, bekommt zuoberst nie eine andere Lage.
  const [{ lage, weak, asks }, second] = each;
  const isWeak = weak || (asks && !says(asks) && allWords(text).length > SHORT_ASKED);
  const agreed = () => {
    const top = ranked(index, text).find(({ place }) => place.kind === "answer" && !unasked.includes(place.id));
    if (lage !== first) return !second && !has(first) && top?.place.id === best[0];
    const known = situations.rules.filter((rule) => rule.lage === first).flatMap(({ answers }) => answers);
    return !top || known.includes(top.place.id) || top.subject < OTHER_MATTER * bestPossible(index, text);
  };
  const isSure = answer.length > 0 || (!isWeak && !guide.aside.some(says) && ((isPlain && !second) || agreed()));
  return toAnswers(isSure ? withGuide(ids, guide.answer) : [guide.answer, ...ids.filter((id) => id !== guide.answer)]);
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

// Die Grafik, nach der jemand fast wörtlich fragt: mit ihrem Titel oder einer ihrer Alltagsfragen. Nach Punkten stünden viele fertige Antworten vor ihr. Nur
// nach Punkten vorziehen lässt sie sich trotzdem nicht, sonst brächte «Wie alt sind eure Daten?» die Alterung der Bevölkerung.
const CHART_WITHIN = 3; // unter so vielen ersten Treffern steht sie dann
const NEARLY = 0.75; // so ähnlich muss die Frage sein (likeness)
function chartAsked(index, text) {
  const { rules } = index;
  const asked = formsOf(text, false, rules);
  const subject = [...formsOf(text, true, rules)]; // Jedes Wort, das sagt, worum es geht, muss vorkommen: «… hat die Post?» ist nicht «… hat die AHV?»
  const isAbout = (title) => subject.length > 0 && subject.every((word) => title.has(word));
  let [best, most] = [null, NEARLY];
  for (const place of index.places) {
    if (place.kind !== "chart") continue;
    const like = likeness(place, asked, rules, isAbout);
    if (like >= most) [best, most] = [place, like];
  }
  return best;
}

// Die Treffer für eine Frage, höchstens `count`: [{ id, kind, page, title, sentence, link, earlier, unread }]. Jede andere Adresse
// kommt nur einmal vor. Passt nichts, ist die Liste leer. earlier: Die Stelle zeigt, was früher galt. kinds: nur diese
// Arten, zum Beispiel ["chart"]. weak: auch, was nur entfernt passt. Wer es zeigt, sagt es dazu.
// unread: Seit einem Tag hat niemand mehr das Gesetz nachgelesen, aus dem sie stammt. fresh: ohne solche.
// Stimmt eine Antwort nur bis zu einem Tag, zum Beispiel vor einer Abstimmung, fehlt sie danach. today: heute, für Tests.
export function hitsFor(index, question, page = "", { count = 3, kinds = null, weak = false, fresh = false, today = dayHere() } = {}) {
  const text = question.slice(0, LONGEST);
  const found = [];
  const seen = new Set();
  const about = wordsOf(text, index.rules).length > 0;
  const best = bestPossible(index, text);
  const isValid = (place) => !isOver(place, today) && !(fresh && isUnread(place, today));
  const hitOf = (place) => {
    const { id, kind, page: where, title, link, earlier = false } = place;
    return { id, kind, page: where, title, sentence: lineOf(place, today), link, earlier, unread: isUnread(place, today) };
  };
  let first = { isNamed: false, share: 0 }; // ob die Frage genau so beim ersten Treffer steht, und sonst sein Anteil der möglichen Punkte
  // Steht für eine Lage fest, welche Antworten gelten, kommt keine andere dazu.
  const { situations } = index;
  const reads = situations && (!kinds || kinds.includes("answer")) ? readerOf(index, text) : null;
  const settled = reads ? settledAnswers(index, text, reads).filter(isValid) : [];
  // «Vom Gerüst gefallen, was bekommt er?» hat nichts mit «Einstellung teilen» zu tun. Solche Antworten braucht nur, wer die Seite oder den Rechner nennt.
  const asked = formsOf(text, false, index.rules);
  const isExact = (place) => likeness(place, asked, index.rules) === 1;
  const isAside = (place, share) => {
    if (!reads || isExact(place)) return false;
    // «AHV-Karte verloren, neue Nummer?» meint nicht das Konto auf dieser Seite. Dafür muss die Frage etwas nennen, das dazu gehört.
    if (reads.unasked.includes(place.id)) return true;
    if (!situations.site.answers.includes(place.id)) return reads.isAccount && !reads.isHard;
    return (reads.isHard || share < UNSURE) && !reads.namesSite;
  };
  found.push(...settled.slice(0, count).map(hitOf));
  // Beim Konto sagen Sache und Absicht zusammen genauer als Punkte, was jemand will: «Han mi bim Name vertippt». Steht die Frage genau so bei einer Antwort, gilt diese.
  // Bei häufigen Fragen zu den Finanzen und zur Bedienung auch, ausser jemand fragt für sich.
  const isRuled = (rule) => !reads.unasked.includes(rule.answer) && reads.fits(rule);
  const ruled =
    reads &&
    !settled.length &&
    !reads.isHard &&
    (situations.site.rules.find(isRuled) ?? ((!reads.isPersonal || reads.namesSite) && situations.topics.find(isRuled)));
  const answer =
    ruled && !index.places.some((place) => place.kind === "answer" && isExact(place)) && index.places.find(({ id }) => id === ruled.answer);
  if (answer && isValid(answer)) {
    found.push(hitOf(answer));
    first = { isNamed: false, share: 1, isTopic: situations.topics.includes(ruled) };
  }
  for (const { place, score, subject } of ranked(index, text, page)) {
    if (found.length >= count) break;
    if (place === answer || (place.kind === "answer" && (settled.length || isAside(place, subject / best)))) continue;
    // «wann» allein macht noch keinen Treffer. Sagt eine Frage gar nicht, worum es geht, ist alles nur geraten.
    if (about ? !subject : !weak || score < LEAST_ASKING) continue;
    if (found.length <= settled.length && subject < (weak ? WEAK_MATCH : LEAST_MATCH) * best) continue;
    if (kinds && !kinds.includes(place.kind)) continue;
    if (!isValid(place)) continue;
    if (seen.has(place.link) && !SHARED_LINK.includes(place.kind)) continue;
    seen.add(place.link);
    if (!found.length) first = { isNamed: isExact(place), share: subject / best };
    // Eine fertige Antwort tritt an den Platz der Stelle, aus der sie stammt. Sie sagt dasselbe kürzer und führt dorthin.
    const origin = place.kind === "answer" ? found.findIndex((hit) => hit.link === place.link && !SHARED_LINK.includes(hit.kind)) : -1;
    found.splice(origin < 0 ? found.length : origin, 1, hitOf(place));
  }
  if (settled.length) return found;
  // Geht es sicher um das Konto und passt keine Antwort, hilft das Team und nicht die Ausgleichskasse.
  const help = !found.length && reads?.isAccount && index.places.find(({ id }) => id === situations.site.help);
  if (help && isValid(help)) found.push(hitOf(help));
  const guide = reads && index.places.find(({ id }) => id === situations.guide.answer);
  if (guide && isValid(guide) && found[0]?.id !== guide.id) {
    const rank = guideRank(situations, reads, { top: found[0], ...first, about, isTitle: () => index.places.some(isExact) });
    const others = found.filter(({ id }) => id !== guide.id);
    if (rank) found.splice(0, found.length, ...others.slice(0, rank - 1), hitOf(guide), ...others.slice(rank - 1));
    found.splice(count);
  }
  const chart = !kinds || kinds.includes("chart") ? chartAsked(index, text) : null;
  if (!chart || found.slice(0, CHART_WITHIN).some(({ id }) => id === chart.id)) return found;
  const { id, kind, page: where, title, text: sentence, link } = chart;
  const others = found.filter((hit) => hit.id !== id);
  others.splice(CHART_WITHIN - 1, 0, { id, kind, page: where, title, sentence, link, earlier: false, unread: false });
  return others.slice(0, count);
}

// Wo die gebaute Seite beginnt: «../» auf einer Seite, die in einem Ordner liegt.
const siteRoot = () => globalThis.document?.body?.dataset.root ?? "";

// Von jeder Seite aus. Eine Stelle ausserhalb der Webseite, zum Beispiel ein Gesetz, hat schon ihre ganze Adresse.
export const linkTo = (link) => (link.startsWith("https://") ? link : siteRoot() + link);

// Der Index der Suche. Er lädt beim ersten Aufruf. Sein Name trägt den Stand der Seite, so passt er immer zu ihr.
export async function knowledge() {
  const { commit_short: commit } = await loadData("stand");
  return loadData(`wissen/index-${commit}`);
}

// Was der Index über eine Stelle weiss. Null, wenn es sie nicht gibt oder wenn ihre Antwort nicht mehr gilt. Ein alter Link kann beides nennen.
export async function entryOf(id) {
  const { places } = await knowledge();
  const place = places.find((one) => one.id === id);
  return place && !isOver(place, dayHere()) ? place : null;
}

/** Ob eine Stelle in der Ansicht aufgeht: eine fertige Antwort oder eine Karte mit Zahlen. Alles andere führt auf seine Seite. */
export const opensHere = ({ kind }) => kind === "answer" || kind === "number";

/** Die Kennung der fertigen Antwort, die genau so gefragt ist, sonst «». Endungen, Satzzeichen und die Reihenfolge der Wörter zählen nicht. */
export async function readyAnswer(question) {
  const index = await knowledge();
  const asked = formsOf(question, false, index.rules);
  const place = index.places.find((one) => one.kind === "answer" && !isOver(one, dayHere()) && likeness(one, asked, index.rules) === 1);
  return place?.id ?? "";
}

// Der ganze Text einer Stelle aus dem Index: { id, title, link, pieces, … }, bei einer fertigen Antwort auch parts und read.
export async function placeOf(id) {
  if (!(await entryOf(id))) throw new Error(`Die Stelle «${id}» gibt es nicht`);
  const { commit } = await knowledge();
  return loadData(`wissen/${commit}/${id}`);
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
