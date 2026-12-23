// Sätze der Plattform. Sie stehen in web/texts/de/plattform/<name>.yaml, nie im Code. Der Bau macht daraus daten/plattform/texte-<name>.json.
//
//   const t = await textsOf("konten");
//   t("anmelden.titel")
//   t("anmelden.gruss", { name: "Beispielperson A" })
//
// Die gemeinsamen Sätze (gemeinsam.yaml) kennt jedes t. Ein fehlender Schlüssel ist ein Fehler, wie in kern.js.

const cache = new Map();

const root = () => document.body.dataset.root ?? "/";

function load(name) {
  if (!cache.has(name)) {
    const loading = fetch(`${root()}daten/plattform/texte-${name}.json`).then((response) => {
      if (!response.ok) throw new Error(`Texte ${name}: ${response.status}`);
      return response.json();
    });
    loading.catch(() => cache.delete(name)); // beim nächsten Mal nochmals versuchen
    cache.set(name, loading);
  }
  return cache.get(name);
}

/** Setzt Werte in einen Satz ein. Endet ein Wert mit einem Punkt, steht nur einer. */
export function fill(sentence, values = {}) {
  return sentence.replace(/\{([a-z_]+)\}/g, (match, name) => (name in values ? String(values[name]) : match)).replace(/\.\.(?!\.)/g, ".");
}

/** @param {string} [name] Name der Datei ohne Endung. Ohne Angabe gibt es nur die gemeinsamen Sätze */
export async function textsOf(name = "gemeinsam") {
  const [shared, own] = await Promise.all([load("gemeinsam"), name === "gemeinsam" ? {} : load(name)]);
  return (key, values) => {
    const sentence = own[key] ?? shared[key];
    if (sentence === undefined) throw new Error(`Text «${key}» fehlt in ${name}.yaml und gemeinsam.yaml`);
    return fill(sentence, values);
  };
}
