// Eine Antwort der KI holen. Die Form des Aufrufs steht fest, die zwei echten Anbieter baut der Baustein «chat».
//
//   for await (const piece of ai.stream({ provider, instruction, messages, form, maxTokens })) …
//
//   provider     Name aus chat/anbieter.js, zum Beispiel «infomaniak»
//   instruction  die Anweisung des Projekts, nie mit Text von Besuchenden vermischt
//   messages     [{ role: "user", content: "…" }]
//   form         JSON-Schema, wenn die Antwort eine feste Form haben muss, sonst weglassen
//   maxTokens    harte Obergrenze
//
// Die Stücke sind Text, so wie sie ankommen. Prüfen und zerlegen tut der Baustein.

/** Nachgestellte KI: gibt der Reihe nach die Antworten zurück, die der Test hineinlegt, sonst einen festen Satz. */
export function fakeAi() {
  const fake = {
    requests: [],
    answers: [],
    fail: null,
    async *stream(request) {
      fake.requests.push(request);
      if (fake.fail) throw fake.fail;
      const answer = fake.answers.shift() ?? "Das ist eine nachgestellte Antwort.";
      for (const piece of answer.match(/.{1,12}/gsu) ?? []) yield piece;
    },
  };
  return fake;
}
