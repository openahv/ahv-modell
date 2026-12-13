// Reihen und Zeiträume: Funktionen ohne Seite und ohne Daten, die sich allein prüfen lassen.
// Hier wird nichts gerechnet: Werte werden einer Reihe entnommen, Jahre gezählt und Adressen gelesen.

// Wert einer Reihe in einem Jahr. Jede Reihe beginnt in ihrem eigenen ersten Jahr («first»): die
// Projektion im Basisjahr, beobachtete Werte und die Rückrechnung früher.
export function valueOf(series, year) {
  const place = year - series.first;
  return place >= 0 && place < series.values.length ? (series.values[place] ?? null) : null;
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
