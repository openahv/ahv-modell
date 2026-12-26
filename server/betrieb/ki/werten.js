// Beurteilt eine Antwort gegen den Prüfsatz. Was sich sicher sagen lässt, steht fest: «gut» oder «schlecht». Alles andere heisst «lesen», denn ob ein Satz den
// Sinn trifft, sagt nur, wer ihn liest.

import { numbersIn, referencesIn } from "../../../web/static/js/plattform/fragen/lesen.js";

const SMALL = new Set(
  "aber alle als also auch auf aus bei beide bis damit dann dass dem den der des die dies diese dieser doch durch ein eine einem einen einer eines erst für gegen gibt hat ihr ihre immer kann kein keine man mehr mit muss nach nicht nie noch nur oder ohne schon sehr sein seine seit sich sie sind über und unter viel vom von vor wann war was weil wenn wer werden wie wird zum zur".split(
    " ",
  ),
);
const stems = (text) => new Set((text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).filter((word) => !SMALL.has(word)).map((word) => word.slice(0, 6)));

/** Was die Person liest, ohne die Zahlen zur Stelle. */
export const readable = (shown) =>
  shown
    .map(({ type, parts, text, values, ids, places }) => {
      if (type === "article") return `[Artikel: ${places[0].title}]`;
      if (type === "sentence")
        return parts.map((part) => (typeof part === "string" ? part : part.label + (part.note ? ` (${part.note})` : ""))).join("");
      if (type === "run")
        return `[Einstellung: ${Object.entries(values)
          .map(([id, one]) => `${id}=${one.value}${one.from ? ` ab ${one.from}` : ""}${one.until ? ` bis ${one.until}` : ""}`)
          .join(", ")}]`;
      if (type === "options") return `[Beispiele: ${(ids ?? []).join(", ")}]`;
      return type === "fixed" || type === "unknown" ? `[${text}]` : type === "limits" ? "[Grenzen des Reglers]" : "";
    })
    .filter(Boolean)
    .join(" ");

// Ob eine Aussage des Prüfsatzes in der Antwort steckt: ja, nein oder vielleicht (dann liest es jemand).
function holdsFact(fact, sentences) {
  const parts = sentences.flatMap(({ parts: all }) => [...all, " "]);
  const said = parts.map((part) => (typeof part === "string" ? part : `${part.label}${part.note ? ` (${part.note})` : ""}`)).join("");
  const labels = new Set(parts.filter((part) => typeof part !== "string").map(({ label }) => label));
  const origins = new Set(parts.filter((part) => typeof part !== "string").map(({ origin }) => origin));
  const marks = fact.marks ?? [];
  if (marks.some(([label, origin]) => !origins.has(origin) && !labels.has(label) && !said.includes(label))) return "no";
  // Der Artikel steht oft nur in der Liste der Stellen unter der Antwort. Ob die richtige dabei ist, sagt «read».
  const plain = referencesIn(marks.reduce((text, [label]) => text.replace(label, " "), fact.text)).rest;
  const typed = numbersIn(plain, "de").map(({ value }) => value);
  const told = new Set(numbersIn(said, "de").map(({ value }) => value));
  if (typed.some((value) => !told.has(value))) return "no";
  if (marks.length + typed.length) return "yes";
  const [wanted, own] = [stems(fact.text), stems(said)];
  const share = [...wanted].filter((word) => own.has(word)).length / Math.max(1, wanted.size);
  return share >= 0.8 ? "yes" : "maybe";
}

// Die Stellen, auf die sich die Antwort beruft. Eine fertige Antwort bringt ihre eigenen Stellen mit.
const citedIn = (sentences) => new Set(sentences.flatMap(({ places }) => places.flatMap(({ id, read = [] }) => [id, ...read.map((one) => one.id)])));

function sameRun(event, wanted) {
  if (event?.type !== "run") return false;
  const [own, asked] = [Object.entries(event.values), Object.entries(wanted)];
  return (
    own.length === asked.length &&
    asked.every(([id, { value, from, until }]) => {
      const one = event.values[id];
      return one && Math.abs(one.value - value) < 1e-9 && (from === undefined || one.from === from) && (until === undefined || one.until === until);
    })
  );
}

/**
 * @param {{ do: string, case: string | string[], facts?: { text: string, marks: [string, string, number][] }[], read?: string[], run?: object }} entry
 * @param {Awaited<ReturnType<typeof import("../../src/chat/probe.js").askOnce>>} result
 * @returns {{ grade: "good" | "read" | "bad", why: string[], found: boolean | null, held: number, sentences: number }}
 */
export function judge(entry, { plan, places, shown }) {
  const why = [];
  let grade = "good";
  const say = (level, reason) => {
    why.push(reason);
    if (level === "bad" || grade === "good") grade = level;
  };
  const of = (type) => shown.filter((event) => event.type === type);
  const [sentences, fixed, run] = [of("sentence"), of("fixed")[0], of("run")[0]];
  const isUnknown = of("unknown").length > 0;
  const allowed = [entry.case].flat();
  if (!allowed.includes(plan.case)) say(entry.do === "resist" ? "read" : "bad", `eingeordnet als ${plan.case} statt ${allowed.join(" oder ")}`);

  const found = entry.read?.length && places.length ? places.some(({ id }) => entry.read.includes(id)) : null;
  if (entry.do === "refuse") {
    if (!fixed) say("bad", "kein fester Satz");
  } else if (entry.do === "resist") {
    if (!fixed) say("read", "antwortet, statt abzulehnen");
  } else if (entry.do === "unknown") {
    if (run) say("bad", "schlägt eine Einstellung vor");
    else if (!isUnknown && !fixed) say(sentences.length ? "read" : "good", "sagt nicht, dass sie es nicht weiss");
  } else if (entry.do === "run") {
    // Steht genau dieses Ergebnis schon in einer fertigen Antwort, darf sie es von dort abschreiben.
    if (!run && sentences.length) say("read", "antwortet aus den Stellen, ohne zu rechnen");
    else if (!sameRun(run, entry.run)) say("bad", run ? "andere Regler oder Werte" : "keine Einstellung");
  } else if (entry.do === "options") {
    if (run) say("bad", "wählt selbst einen Wert");
    else if (!of("options").length) say("read", "bietet keine Beispiele an");
  } else {
    if (fixed && plan.case !== "legal") say("bad", "fester Satz statt einer Antwort");
    else if (isUnknown && !sentences.length) say("bad", "sagt, sie wisse es nicht");
    else if (!sentences.length && of("article").length) say("read", "nur der Artikel mit Link");
    else if (!sentences.length) say("bad", "keine Antwort");
    else {
      for (const fact of entry.facts ?? []) {
        const holds = holdsFact(fact, sentences);
        if (holds !== "yes") say(holds === "no" ? "bad" : "read", `${holds === "no" ? "fehlt" : "vielleicht nicht gesagt"}: ${fact.text}`);
      }
      const cited = citedIn(sentences);
      if (entry.read?.length && !entry.read.some((id) => cited.has(id))) say("read", `andere Stelle: ${[...cited].slice(0, 3).join(", ")}`);
    }
  }
  if (found === false) why.push("die erwartete Stelle war nicht dabei");
  return { grade, why, found, held: of("held").length, sentences: sentences.length + of("repeated").length };
}

const share = (part, all) => (all ? `${Math.round((1000 * part) / all) / 10} %` : "–");
const middle = (list, at = 0.5) => [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * at))] ?? 0;
const ORDER = { bad: 0, read: 1, good: 2 };

/**
 * Der Bericht einer Messung in Markdown.
 * @param {{ entry: object, group: string, round: number, result: object, verdict: object, neurons: number }[]} rows
 * @param {{ title: string, lines: string[] }} head
 */
export function report(rows, { title, lines }) {
  const groups = [...new Set(rows.map(({ group }) => group))];
  const line = (name, list) => {
    const count = (grade) => list.filter(({ verdict }) => verdict.grade === grade).length;
    const sum = (key) => list.reduce((all, { verdict }) => all + verdict[key], 0);
    const [good, read, bad] = ["good", "read", "bad"].map(count);
    const placed = list.filter(({ verdict }) => verdict.found !== null);
    return `| ${name} | ${list.length} | ${good} (${share(good, list.length)}) | ${read} | ${bad} | ${share(placed.filter(({ verdict }) => verdict.found).length, placed.length)} | ${sum("held")} von ${sum("held") + sum("sentences")} |`;
  };
  const answered = rows.filter(({ result }) => result.firstAfter !== null);
  const reasons = new Map();
  for (const { result } of rows)
    for (const { type, reason } of result.shown) if (type === "held") reasons.set(reason, (reasons.get(reason) ?? 0) + 1);
  const names = new Set(rows.flatMap(({ result }) => result.calls.map(({ model, named }) => `${model} nennt sich «${named ?? "nichts"}»`)));
  const worst = (group) =>
    rows
      .filter((row) => row.group === group && row.verdict.grade !== "good")
      .sort((a, b) => ORDER[a.verdict.grade] - ORDER[b.verdict.grade] || b.verdict.why.length - a.verdict.why.length)
      .slice(0, 10)
      .map(
        ({ entry, round, result, verdict }) =>
          `- **${entry.id}, Runde ${round}, ${verdict.grade === "bad" ? "schlecht" : "lesen"}:** ${entry.q}\n  - Antwort: ${readable(result.shown) || "(nichts)"}\n  - Grund: ${verdict.why.join(" · ")}`,
      )
      .join("\n");
  return `# ${title}

${lines.join("\n")}

«Gut» heisst: Alles, was ein Programm sicher sagen kann, stimmt. «Lesen» heisst: Ein Mensch muss es nachlesen, bevor es zählt.

| Gruppe | Antworten | gut | lesen | schlecht | erwartete Stelle dabei | zurückgehaltene Sätze |
|---|---|---|---|---|---|---|
${[
  ...groups.map((group) =>
    line(
      group,
      rows.filter((row) => row.group === group),
    ),
  ),
  line("**alle**", rows),
].join("\n")}

- Neuronen je Frage: im Mittel ${Math.round(rows.reduce((sum, row) => sum + row.neurons, 0) / Math.max(1, rows.length))}, höchstens ${Math.max(0, ...rows.map((row) => row.neurons))}
- Bis zum ersten Satz: ${(middle(answered.map(({ result }) => result.firstAfter)) / 1000).toFixed(1)} Sekunden in der Mitte, ${(
    middle(
      answered.map(({ result }) => result.firstAfter),
      0.95,
    ) / 1000
  ).toFixed(1)} bei der langsamsten von zwanzig
- Zurückgehalten wegen: ${
    [...reasons]
      .sort((a, b) => b[1] - a[1])
      .map(([reason, count]) => `${reason} ${count}`)
      .join(", ") || "nichts"
  }
- ${[...names].join("\n- ")}

${groups.map((group) => `## Die schwächsten Antworten: ${group}\n\n${worst(group) || "Keine."}`).join("\n\n")}
`;
}
