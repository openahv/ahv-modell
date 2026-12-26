// Eine Antwort der KI holen, bei Cloudflare, bei Infomaniak oder nachgestellt. Gehört dem Baustein «chat» (133).
//
//   const answer = await ai.ask({ models, before, signal, instruction, messages, maxTokens });
//   if (!answer) …                                  kein Modell durfte antworten, dann hilft die Suche
//   answer.provider, answer.model                   wer wirklich antwortet. Das steht unter jeder Antwort
//   for await (const piece of answer.pieces) …      Text, so wie er ankommt. Prüfen und zerlegen tut der Baustein
//   answer.usage                                    Verbrauch laut Anbieter, erst nach dem letzten Stück, sonst null
//   answer.swapped                                  welche Modelle vorher ausfielen, weil unter ihrem Namen ein anderes antwortete
//   answer.named                                    wie sich das Modell in seiner Antwort selbst nennt. Dienste leiten alte Namen still um
//
//   models       der Reihe nach, zum Beispiel [{ provider: "cloudflare", model: "@cf/…", options: { … } }, { provider: "cloudflare", model: "@cf/…" }]
//                options geht unverändert an den Dienst, zum Beispiel, dass das Modell nicht lange nachdenken soll
//                accepts: (name) => true oder false. Nennt sich das Modell anders als erwartet, gilt es wie ein Ausfall. Der Fehler hat den code «other_model»
//   before       async ({ provider, model }) => true oder false, vor jedem Versuch. Hier bucht der Baustein ab, was der Versuch höchstens kostet
//   signal       aus den Angaben des Aufrufs. Bricht ab, sobald die Person das Fenster schliesst. Danach fragt der Aufruf kein weiteres Modell. Fragen Sie
//                die KI erst im Strom: `return events((async function* () { const answer = await ai.ask(…) … })())`. In der Laufzeit von Cloudflare kam das
//                Zeichen im Versuch erst an, wenn die Antwort schon lief (24.12.2026, lokal)
//   instruction  die Anweisung des Projekts, nie mit Text von Besuchenden vermischt
//   messages     [{ role: "user", content: "…" }]
//   maxTokens    harte Obergrenze
//
// Antwortet ein Modell nicht, kommt das nächste dran. Nach dem ersten Wort wechselt es nie mehr, sonst stünden zwei Modelle in einer Antwort und der
// Name darunter wäre falsch. Bricht eine Antwort mittendrin ab oder bleibt sie stehen, wirft `pieces` den Fehler.

// Was ein Dienst als Fehler meldet, könnte die Frage enthalten. Darum geht sein Text nie weiter, auch nicht ins Protokoll. Unsere eigenen Sätze schon.
class AiError extends Error {}
// Unter dem Namen des Modells antwortet ein anderes. Was es schreibt, hat niemand gemessen, darum erscheint davon nichts.
class OtherModel extends AiError {
  code = "other_model";
}
const withoutText = (error) => {
  if (error instanceof AiError || error?.name === "AbortError") return error;
  const [code = ""] = /(?<!\d)\d{3,4}(?!\d)/.exec(String(error?.message)) ?? [];
  return new AiError(`Das Modell antwortet nicht (${[error?.name, code].filter(Boolean).join(" ")})`);
};

const FIRST_WORD = 8000; // so viele Millisekunden darf es bis zum ersten Wort dauern
const NEXT_WORD = 15_000; // und so viele von einem Stück zum nächsten

// Das nächste Stück mit Inhalt. Wartet nie länger als erlaubt und hört sofort auf, wenn niemand mehr liest. Ein leeres Stück ist noch kein Wort.
async function nextWord(source, patience, signal) {
  let timer;
  let leave;
  const over = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new AiError(`Seit ${patience} Millisekunden kam kein Wort`)), patience);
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
 *   `signal` (bricht ab, was niemand mehr liest), `used(usage)` für den Verbrauch und `named(name)` für den Namen, den der Dienst nennt, und gibt den
 *   Text Stück für Stück
 */
export function aiOf(providers) {
  return {
    async ask({ models, before = async () => true, signal = null, patience = FIRST_WORD, silence = NEXT_WORD, ...request }) {
      for (const { provider } of models) if (!providers[provider]) throw new TypeError(`Den Anbieter «${provider}» gibt es nicht`);
      let problem = null;
      const swapped = []; // Modelle, unter deren Namen heute ein anderes antwortet
      for (const { provider, model, options = {}, accepts = () => true } of models) {
        signal?.throwIfAborted();
        if (!(await before({ provider, model }))) continue;
        const stop = new AbortController();
        const answer = { provider, model, named: null, usage: null, pieces: null, swapped };
        const used = (usage) => {
          answer.usage = usage;
        };
        const named = (name) => {
          if (!name) return;
          answer.named ??= name;
          if (accepts(name)) return;
          swapped.push({ provider, model, named: name });
          throw new OtherModel(`Unter dem Namen ${model} antwortet ein anderes Modell: ${String(name).slice(0, 80)}`);
        };
        const source = providers[provider]({ ...request, model, options, signal: stop.signal, used, named })[Symbol.asyncIterator]();
        // Erst das Zeichen, dann das Ende: So hört der Anbieter auf zu zählen und räumt auch auf, wenn er gerade an einem Stück steht.
        const end = () => {
          stop.abort();
          source.return?.().catch(() => {});
        };
        signal?.addEventListener("abort", end, { once: true }); // auch wenn nie jemand ein Stück abholt
        let first;
        try {
          first = await nextWord(source, patience, signal);
          if (first.done) throw new AiError("Die Antwort ist leer");
        } catch (error) {
          end();
          signal?.throwIfAborted();
          problem = withoutText(error);
          continue;
        }
        answer.pieces = (async function* () {
          try {
            for (let next = first; !next.done; next = await nextWord(source, silence, signal)) yield next.value;
          } catch (error) {
            throw withoutText(error);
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

// ---- Die zwei Dienste -----------------------------------------------------------------------------------------------------------------------------

// Beide nehmen und geben die Form von OpenAI. Temperatur 0: Dieselbe Frage soll möglichst dieselbe Antwort geben.
const bodyOf = ({ instruction, messages, maxTokens, options }) => ({
  messages: [{ role: "system", content: instruction }, ...messages],
  stream: true,
  stream_options: { include_usage: true },
  max_completion_tokens: maxTokens,
  temperature: 0,
  ...options,
});

/**
 * Liest einen Strom aus Zeilen «data: {…}». Was ein Modell laut nachdenkt (reasoning), gehört nie zur Antwort. Der Verbrauch steht in einem der letzten Stücke.
 * @param {ReadableStream<Uint8Array>} stream
 * @param {(usage: { input: number, output: number }) => void} used
 * @param {(name: string) => void} [named]
 */
export async function* readStream(stream, used, named = () => {}) {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  let isWhole = null; // ob das Modell sagt, dass es fertig ist. Bei «length» schnitt der Dienst die Antwort ab
  try {
    read: for (let next = await reader.read(); !next.done; next = await reader.read()) {
      const lines = (rest + next.value).split(/\r?\n/);
      rest = lines.pop();
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]" && isWhole !== false) return;
        if (data === "[DONE]") break read;
        const chunk = JSON.parse(data);
        const ending = chunk.choices?.[0]?.finish_reason;
        if (ending) isWhole = ending !== "length";
        // Dienste melden eine Störung auch mitten im Strom. Ihr Text kommt nicht ins Protokoll, er könnte die Frage enthalten.
        if (chunk.error) throw new Error("Der Dienst meldet einen Fehler");
        if (typeof chunk.model === "string") named(chunk.model);
        if (chunk.usage) used({ input: chunk.usage.prompt_tokens ?? 0, output: chunk.usage.completion_tokens ?? 0 });
        const text = chunk.choices?.[0]?.delta?.content ?? chunk.response ?? "";
        if (typeof text === "string" && text) yield text;
      }
    }
    // Eine halbe Antwort gilt nie als ganze: Der letzte Satz könnte die Ausnahme sein. Die Ansicht sagt, dass hier etwas fehlt.
    if (!isWhole) throw new Error("Die Antwort ist nicht zu Ende");
  } finally {
    reader.cancel().catch(() => {});
  }
}

/** Workers AI. Ohne AI Gateway, denn das speichert Fragen und Antworten. */
export const workersAi = (binding) =>
  async function* ({ model, signal, used, named, ...request }) {
    yield* readStream(await binding.run(model, bodyOf(request), { signal }), used, named);
  };

/** Ein Dienst mit der Schnittstelle von OpenAI, zum Beispiel Infomaniak. secret: gibt den Schlüssel erst im Moment des Aufrufs. */
export const openAiLike = (address, secret, more = {}) =>
  async function* ({ model, signal, used, named, ...request }) {
    const response = await fetch(typeof address === "function" ? address(model) : address, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret()}` },
      body: JSON.stringify({ model, ...bodyOf(request), ...more }),
      signal,
      redirect: "error",
    });
    if (!response.ok || !response.body) {
      response.body?.cancel().catch(() => {});
      throw new Error(`Der Dienst antwortet mit ${response.status}`);
    }
    yield* readStream(response.body, used, named);
  };

/**
 * Nachgestellte KI für Tests und für den Laptop. Gibt der Reihe nach die Antworten zurück, die der Test hineinlegt, sonst einen festen Satz.
 * `down` sind Modelle, die nicht antworten, `calledAs` ist der Name, unter dem ein anderes Modell antwortet, oder eine Funktion, die ihn je Anfrage nennt, `fail` ist ein Fehler für alle. `reply` schreibt eine Antwort zu einer Anfrage, zum Beispiel auf dem Laptop.
 */
export function fakeAi() {
  const fake = { requests: [], answers: [], fail: null, down: new Set(), reply: null, calledAs: null };
  async function* answer({ signal, used, named, options: _, ...request }) {
    fake.requests.push(request);
    if (fake.fail) throw fake.fail;
    if (fake.down.has(request.model)) throw new Error("Dieses Modell antwortet nicht");
    named((typeof fake.calledAs === "function" ? fake.calledAs(request) : fake.calledAs) ?? request.model);
    const text = fake.answers.shift() ?? fake.reply?.(request) ?? "Das ist eine nachgestellte Antwort.";
    for (const piece of text.match(/.{1,12}/gsu) ?? []) {
      if (signal.aborted) return;
      yield piece;
    }
    used({ input: 100, output: text.length });
  }
  return Object.assign(fake, aiOf({ cloudflare: answer, infomaniak: answer }));
}
