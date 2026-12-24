// Eine Antwort der KI holen. Die Form des Aufrufs steht fest, die echten Anbieter baut der Baustein «chat».
//
//   const answer = await ai.ask({ models, before, signal, instruction, messages, form, effort, maxTokens });
//   if (!answer) …                                  kein Modell durfte antworten, dann hilft die Suche
//   answer.provider, answer.model                   wer wirklich antwortet. Das steht unter jeder Antwort
//   for await (const piece of answer.pieces) …      Text, so wie er ankommt. Prüfen und zerlegen tut der Baustein
//   answer.usage                                    Verbrauch laut Anbieter, erst nach dem letzten Stück, sonst null
//
//   models       der Reihe nach, zum Beispiel [{ provider: "cloudflare", model: "@cf/…" }, { provider: "cloudflare", model: "@cf/…" }]
//   before       async ({ provider, model }) => true oder false, vor jedem Versuch. Hier bucht der Baustein ab, was der Versuch höchstens kostet
//   signal       aus den Angaben des Aufrufs. Bricht ab, sobald die Person das Fenster schliesst. Danach fragt der Aufruf kein weiteres Modell. Fragen Sie
//                die KI erst im Strom: `return events((async function* () { const answer = await ai.ask(…) … })())`. In der Laufzeit von Cloudflare kam das
//                Zeichen im Versuch erst an, wenn die Antwort schon lief (24.12.2026, lokal)
//   instruction  die Anweisung des Projekts, nie mit Text von Besuchenden vermischt
//   messages     [{ role: "user", content: "…" }]
//   form         JSON-Schema, wenn die Antwort eine feste Form haben muss, sonst weglassen
//   effort       wie lange das Modell nachdenkt, zum Beispiel «none»
//   maxTokens    harte Obergrenze
//
// Antwortet ein Modell nicht, kommt das nächste dran. Nach dem ersten Wort wechselt es nie mehr, sonst stünden zwei Modelle in einer Antwort und der
// Name darunter wäre falsch. Bricht eine Antwort mittendrin ab oder bleibt sie stehen, wirft `pieces` den Fehler.

const FIRST_WORD = 8000; // so viele Millisekunden darf es bis zum ersten Wort dauern
const NEXT_WORD = 15_000; // und so viele von einem Stück zum nächsten

// Das nächste Stück mit Inhalt. Wartet nie länger als erlaubt und hört sofort auf, wenn niemand mehr liest. Ein leeres Stück ist noch kein Wort.
async function nextWord(source, patience, signal) {
  let timer;
  let leave;
  const over = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Seit ${patience} Millisekunden kam kein Wort`)), patience);
    leave = () => reject(signal.reason);
  });
  signal?.addEventListener("abort", leave, { once: true });
  try {
    signal?.throwIfAborted();
    for (;;) {
      const piece = await Promise.race([source.next(), over]);
      if (piece.done || piece.value !== "") return piece;
    }
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", leave);
  }
}

/**
 * Macht aus den Anbietern den Aufruf `ask()`.
 * @param {Record<string, (request: object) => AsyncIterable<string>>} providers je Anbieter eine Funktion. Sie bekommt die Anfrage mit `model`, dazu
 *   `signal` (bricht ab, was niemand mehr liest) und `used(usage)` für den Verbrauch, und gibt den Text Stück für Stück
 */
export function aiOf(providers) {
  return {
    async ask({ models, before = async () => true, signal = null, patience = FIRST_WORD, silence = NEXT_WORD, ...request }) {
      for (const { provider } of models) if (!providers[provider]) throw new TypeError(`Den Anbieter «${provider}» gibt es nicht`);
      let problem = null;
      for (const { provider, model } of models) {
        signal?.throwIfAborted();
        if (!(await before({ provider, model }))) continue;
        const stop = new AbortController();
        const answer = { provider, model, usage: null, pieces: null };
        const used = (usage) => {
          answer.usage = usage;
        };
        const source = providers[provider]({ ...request, model, signal: stop.signal, used })[Symbol.asyncIterator]();
        // Erst das Zeichen, dann das Ende: So hört der Anbieter auf zu zählen und räumt auch auf, wenn er gerade an einem Stück steht.
        const end = () => {
          stop.abort();
          source.return?.().catch(() => {});
        };
        signal?.addEventListener("abort", end, { once: true }); // auch wenn nie jemand ein Stück abholt
        let first;
        try {
          first = await nextWord(source, patience, signal);
          if (first.done) throw new Error("Die Antwort ist leer");
        } catch (error) {
          end();
          signal?.throwIfAborted();
          problem = error;
          continue;
        }
        answer.pieces = (async function* () {
          try {
            for (let next = first; !next.done; next = await nextWord(source, silence, signal)) yield next.value;
          } finally {
            end(); // auch wenn niemand mehr weiterliest
          }
        })();
        return answer;
      }
      if (problem) throw problem;
      return null;
    },
  };
}

/**
 * Nachgestellte KI für Tests und für den Laptop. Gibt der Reihe nach die Antworten zurück, die der Test hineinlegt, sonst einen festen Satz.
 * `down` sind Modelle, die nicht antworten, `fail` ist ein Fehler für alle.
 */
export function fakeAi() {
  const fake = { requests: [], answers: [], fail: null, down: new Set() };
  async function* answer({ signal, used, ...request }) {
    fake.requests.push(request);
    if (fake.fail) throw fake.fail;
    if (fake.down.has(request.model)) throw new Error("Dieses Modell antwortet nicht");
    const text = fake.answers.shift() ?? "Das ist eine nachgestellte Antwort.";
    for (const piece of text.match(/.{1,12}/gsu) ?? []) {
      if (signal.aborted) return;
      yield piece;
    }
    used({ input: 100, output: text.length });
  }
  return Object.assign(fake, aiOf({ cloudflare: answer, infomaniak: answer }));
}
