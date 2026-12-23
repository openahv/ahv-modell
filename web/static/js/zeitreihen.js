// Reihen und Zeiträume: Funktionen ohne Seite und ohne Daten, die sich allein prüfen lassen.
// Hier wird nichts gerechnet: Werte werden einer Reihe entnommen, Jahre gezählt und Adressen gelesen.

// Wert einer Reihe in einem Jahr. Jede Reihe beginnt in ihrem eigenen ersten Jahr («first»): die
// Projektion im Basisjahr, beobachtete Werte und die Rückrechnung früher.
export function valueOf(series, year) {
  const place = year - series.first;
  return place >= 0 && place < series.values.length ? (series.values[place] ?? null) : null;
}

// Wie lange das Geld im Fonds eines Laufs reicht (Entscheid D-2.1). empty: das Jahr, an dessen Ende es aufgebraucht ist. idle: das Jahr,
// ab dem schon nichts mehr angelegt ist, wenn es früher kommt oder das Geld nie ganz aufgebraucht ist. gone: das erste der beiden; ist
// es null, reicht das Geld bis zum Ende der Rechnung. Nur dann sagt die Seite «nie» und «reicht».
export function fundYears(run) {
  const { fund_used_up_first: empty, fund_debt_interest_first: borrowing } = run.landmarks;
  const idle = borrowing !== null && (empty === null || borrowing < empty) ? borrowing : null;
  return { empty, idle, gone: idle ?? empty };
}

// Die Zeiträume am Stück, in denen eine Reihe unter einem Wert liegt: [{ von, bis }, …].
export function spansBelow(series, limit) {
  const spans = [];
  series.values.forEach((value, i) => {
    if (value === null || value >= limit) return;
    const year = series.first + i;
    if (spans.at(-1)?.bis === year - 1) spans.at(-1).bis = year;
    else spans.push({ von: year, bis: year });
  });
  return spans;
}

// Alle Jahre eines Zeitraums, vom ersten bis zum letzten.
export function yearsOf(config) {
  const years = [];
  for (let year = config.from; year <= config.to; year += 1) years.push(year);
  return years;
}

// Die Reihen, die im gewählten Zeitraum eine Linie ergeben: mindestens zwei Jahre mit einem Wert.
// Eine Projektion, von der nur das Basisjahr im Zeitraum liegt, erscheint so nicht.
export function shownSeries(config) {
  const years = yearsOf(config);
  return config.series.filter((series) => years.filter((year) => valueOf(series, year) !== null).length > 1);
}

// Die Zahlen einer Abbildung für jedes Jahr des Zeitraums als CSV: ungerundet, Punkt als
// Dezimalzeichen, ein leeres Feld, wo eine Reihe keinen Wert hat. labels: { year, unit }.
export function csvOf(config, labels) {
  const series = shownSeries(config);
  const quote = (value) => `"${String(value).replace(/"/g, '""')}"`;
  const lines = [[labels.year, ...series.map((one) => `${one.legend ?? one.label} (${labels.unit})`)].map(quote).join(",")];
  for (const year of yearsOf(config)) lines.push([year, ...series.map((one) => valueOf(one, year) ?? "")].join(","));
  return `${lines.join("\n")}\n`;
}

// limits: { first, last, standard: { von, bis } }: erstes und letztes wählbares Jahr und der
// Zeitraum, mit dem die Abbildungen beginnen.
export function validRange(von, bis, limits) {
  return Number.isInteger(von) && Number.isInteger(bis) && von >= limits.first && bis <= limits.last && von < bis;
}

// Die Angaben im Hash einer Adresse. Ein Hash ohne «=» ist ein Sprungziel der Seite, keine Angabe.
function queryOf(hash) {
  const raw = hash.replace(/^#/, "");
  return new URLSearchParams(raw.includes("=") ? raw : "");
}

// Liest von=… und bis=… aus dem Hash; fehlt eines oder passen sie nicht, gilt der Standard.
export function readRange(hash, limits) {
  const query = queryOf(hash);
  const von = Number(query.get("von") ?? limits.standard.von);
  const bis = Number(query.get("bis") ?? limits.standard.bis);
  return validRange(von, bis, limits) ? { von, bis } : { ...limits.standard };
}

// Setzt von und bis in den Angaben einer Adresse; der Standard steht nicht in der Adresse.
export function setRangeIn(query, range, limits) {
  if (range.von === limits.standard.von && range.bis === limits.standard.bis) {
    query.delete("von");
    query.delete("bis");
  } else {
    query.set("von", String(range.von));
    query.set("bis", String(range.bis));
  }
  return query;
}

// Schalter in der Adresse: «name=1» heisst ein; fehlt die Angabe, ist der Schalter aus.
export function readFlags(hash, names) {
  const query = queryOf(hash);
  return Object.fromEntries(names.map((name) => [name, query.get(name) === "1"]));
}

export function setFlagsIn(query, flags) {
  for (const [name, on] of Object.entries(flags)) {
    if (on) query.set(name, "1");
    else query.delete(name);
  }
  return query;
}

// Der Hash mit Zeitraum und Schaltern; andere Angaben dort (Szenario und Regler des Rechners) bleiben.
export function writeView(hash, range, flags, limits) {
  const text = setFlagsIn(setRangeIn(queryOf(hash), range, limits), flags).toString();
  return text ? `#${text}` : "";
}

// Die Jahre der Wirkungstabelle aus dem Zeitraum der Grafik: runde Jahre und das letzte, höchstens «most». Das erste Jahr mit einer
// Wirkung («since») steht vorn, damit sich nachzählen lässt, was sich seither summiert. limits: { first, standard } mit
// dem ersten Jahr der Projektion und dem Zeitraum, der gilt, wenn die Grafik nur die Vergangenheit zeigt.
export function tableYears(range, since, limits, most = 5) {
  const { von, bis: to } = range.bis >= limits.first ? range : limits.standard;
  const from = Math.max(von, limits.first);
  const step = [1, 2, 5, 10, 20, 25, 50].find((one) => Math.floor(to / one) - Math.ceil(from / one) < 5) ?? 50;
  let years = [];
  for (let year = Math.ceil(from / step) * step; year <= to; year += step) years.push(year);
  if (years.at(-1) !== to) {
    if (years.length > 1 && to - years.at(-1) < step / 2) years.pop();
    years.push(to);
  }
  if (since !== null && since !== undefined && since >= from && since <= to) years = [since, ...years.filter((year) => year > since)];
  while (years.length > most) {
    // Das Jahr fällt weg, das am wenigsten Lücke lässt; die ersten zwei und das letzte bleiben.
    let out = 2;
    for (let i = 3; i < years.length - 1; i += 1) if (years[i + 1] - years[i - 1] <= years[out + 1] - years[out - 1]) out = i;
    years.splice(out, 1);
  }
  return years;
}
