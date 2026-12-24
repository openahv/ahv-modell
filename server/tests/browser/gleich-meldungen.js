// Die Fälle der Bausteine «meldungen» und «verwaltung» für gleich.test.js. NEUE steht für die Kennung der letzten gesendeten Meldung, SCHLÜSSEL für ihren
// Schlüssel und GESEHEN für den Stand des Falls, den jemand zuletzt geöffnet hat.

const G = "beispiel-g";
const I = "beispiel-i";
const TEAM = "beispiel-team";
const TEAM2 = "beispiel-team-2";

const KEY = "schluessel-beispiel-meldung-1";
const ticket = (more = {}) => [
  "POST",
  "/tickets",
  { client_key: KEY, kind: "wrong_number", subject: "seite:start", body: "Das stimmt nicht.", context: {}, ...more },
];
const own = (path, body = {}) => ["POST", `/tickets/NEUE/${path}`, { secret: "SCHLÜSSEL", ...body }];
const read = own("read");
const look = (code = "NEUE", more = "") => ["GET", `/admin/tickets/${code}${more}`];
const decide = (body, code = "NEUE") => ["POST", `/admin/tickets/${code}`, { seen: "GESEHEN", ...body }];
const inbox = ["GET", "/admin/inbox"];
const log = ["GET", "/admin/log"];
const person = (id, body = null) => (body ? ["POST", `/admin/people/${id}`, body] : ["GET", `/admin/people/${id}`]);
const flip = (name, on) => ["PUT", `/admin/switches/${name}`, { on, reason: "Probe" }];
const setting = (name, value, reason = "Beispiel") => ["PUT", `/admin/settings/${name}`, { value, reason }];
const close = { do: "close", result: "explained", message: "So ist es gemeint." };
/** Zuerst senden, dann als Team ansehen. */
const seen = (more) => [
  ["", ticket(more)],
  [TEAM, look()],
];

export const TICKETS = [
  // ---- Senden
  ["melden", "", [], ticket()],
  ["melden mit Konto", G, [], ticket({ with_account: true })],
  ["melden ohne Text", "", [], ticket({ body: "  " })],
  ["melden mit AHV-Nummer", "", [], ticket({ body: "Ich bin 756.1234.5678.97" })],
  ["melden mit AHV-Nummer in der Frage an die KI", "", [], ticket({ context: { chat: { question: "756.1234.5678.97?", answer: "Nein" } } })],
  ["melden mit fremder Angabe", "", [], ticket({ context: { ip: "x" } })],
  ["Einspruch", "", [], ticket({ kind: "appeal" })],
  ["Name bei einer falschen Zahl", "", [], ticket({ reporter_name: "Beispielperson Z" })],
  ["Stelle mit geheimem Link", "", [], ticket({ subject: "entwurf:K7M2QX#geheim" })],
  ["falsche Identität", "", [], ticket({ kind: "identity", subject: "person:beispielperson-g" })],
  // ---- Lesen und schreiben
  ["lesen", "", [["", ticket({ context: { page: "start" } })]], read],
  ["lesen, was zweimal gesendet wurde", "", [ticket(), ticket({ body: "Doch anders." })], read],
  [
    "lesen, was die Person nach dem Nachsehen mit einer anderen Art nochmals sendet",
    "",
    [
      ["", ticket()],
      [TEAM, decide({ do: "take" })],
      ["", ticket({ kind: "security", subject: "" })],
    ],
    read,
  ],
  ["lesen mit falschem Schlüssel", "", [ticket()], own("read", { secret: "falsch" })],
  ["lesen ohne Schlüssel mit Konto", G, [ticket({ with_account: true })], ["POST", "/tickets/NEUE/read", {}]],
  ["Fremdes lesen mit Konto", I, [[G, ticket({ with_account: true })]], ["POST", "/tickets/NEUE/read", {}]],
  ["eigene Meldungen", G, [], ["GET", "/tickets"]],
  ["eigene Meldungen, eine Frage wartet", I, [], ["GET", "/tickets"]],
  ["eigene Meldungen, gelesen", G, [["POST", "/tickets/M4XR7N/read", {}]], ["GET", "/tickets"]],
  ["Hinweis nach dem Anmelden", G, [], ["GET", "/session"]],
  ["Hinweis nach dem Lesen", G, [["POST", "/tickets/M4XR7N/read", {}]], ["GET", "/session"]],
  [
    "Stand",
    "",
    [ticket()],
    [
      "POST",
      "/tickets/states",
      {
        items: [
          { code: "NEUE", secret: "SCHLÜSSEL" },
          { code: "NEUE", secret: "x" },
        ],
      },
    ],
  ],
  [
    "Stand nach einer Antwort",
    "",
    [...seen(), [TEAM, decide(close)]],
    ["POST", "/tickets/states", { items: [{ code: "NEUE", secret: "SCHLÜSSEL" }] }],
  ],
  ["ergänzen", "", [ticket()], own("messages", { body: "Noch etwas." })],
  ["ergänzen, zweimal dasselbe", "", [ticket(), own("messages", { body: "Noch etwas." })], own("messages", { body: "Noch etwas." })],
  ["ergänzen mit AHV-Nummer", "", [ticket()], own("messages", { body: "756.1234.5678.97" })],
  ["ergänzen, leer", "", [ticket()], own("messages", { body: "   " })],
  ["nach dem Abschluss schreiben", "", [...seen(), [TEAM, decide(close)]], own("messages", { body: "Ich sehe es anders." })],
  ["zurückziehen", "", [ticket()], own("withdraw")],
  ["zurückziehen, danach lesen", "", [ticket(), own("withdraw")], read],
  ["einen Beleg zurückziehen", "", [ticket({ kind: "threat", subject: "person:x" })], own("withdraw")],
  // ---- Was wurde daraus?
  ["öffentliche Liste", "", [], ["GET", "/public/outcomes"]],
  [
    "öffentliche Liste mit Neuem",
    "",
    [
      ...seen(),
      [TEAM, decide({ ...close, result: "fixed", fixed_version: "2.1.0", outcome: "Behoben, siehe Entscheid V-3.12.", outcome_public: true })],
    ],
    ["GET", "/public/outcomes"],
  ],
  // ---- Eingang
  ["Eingang", TEAM, [], inbox],
  ["Eingang als Mitglied", G, [], inbox],
  [
    "Eingang mit drei gleichen Störungen",
    TEAM,
    [1, 2, 3].map((n) => ["", ticket({ client_key: `${KEY}-${n}`, kind: "broken", subject: "seite:rechner" })]),
    inbox,
  ],
  ["Eingang in den Ferien", TEAM, [setting("away_until", "2027-12-31")], inbox],
  ["Eingang vor den Ferien", TEAM, [setting("away_from", "2027-06-04"), setting("away_until", "2027-12-31")], inbox],
  ["Eingang, einen Fall hat jemand offen", TEAM, [[TEAM2, decide({ do: "take" }, "T8WK3C")]], inbox],
  ["Fall", TEAM, [], look("T8WK3C")],
  ["Fall über die zweite Meldung", TEAM, [], look("W2NC6J")],
  ["Fall mit Antwort der KI", TEAM, [], look("H5VQ2A")],
  ["Fall zum Lesen", TEAM, [], look("J2XV8D")],
  ["Fall mit Bekanntem zur selben Stelle", TEAM, [["", ticket({ kind: "barrier", subject: "seite:szenarien" })]], look()],
  ["erledigter Fall", TEAM, [], look("M4XR7N")],
  ["Fall, den es nicht gibt", TEAM, [], look("ZZZZZZ")],
  ["Fall mit Kontakt", TEAM, [], look("Z7RJ3X", "?contact=data")],
  ["Fall mit Kontakt aus dem Konto", TEAM, [[G, ticket({ with_account: true })]], look("NEUE", "?contact=question")],
  ["Protokoll nach dem Kontakt", TEAM, [setting("deputy", ""), look("Z7RJ3X", "?contact=data")], log],
  // ---- Entscheide
  ["nehmen", TEAM, [["", ticket()]], decide({ do: "take" })],
  [
    "nehmen, was jemand offen hat",
    TEAM,
    [
      ["", ticket()],
      [TEAM2, decide({ do: "take" })],
    ],
    decide({ do: "take" }),
  ],
  [
    "übernehmen, was jemand offen hat",
    TEAM,
    [
      ["", ticket()],
      [TEAM2, decide({ do: "take" })],
    ],
    decide({ do: "take", over: true }),
  ],
  ["nehmen, was erledigt ist", TEAM, [], decide({ do: "take" }, "M4XR7N")],
  ["antworten", TEAM, seen(), decide({ do: "answer", message: "Wir schauen es an." })],
  ["antworten ohne Text", TEAM, seen(), decide({ do: "answer" })],
  ["zurückfragen", TEAM, seen(), decide({ do: "ask", message: "Welches Jahr?" })],
  ["zurückfragen, wenn niemand eine Antwort will", TEAM, seen({ kind: "feedback", wants_reply: false }), decide({ do: "ask", message: "Warum?" })],
  ["abschliessen", TEAM, seen(), decide(close)],
  ["abschliessen ohne Ergebnis", TEAM, seen(), decide({ do: "close", message: "Danke." })],
  ["abschliessen ohne Satz", TEAM, seen(), decide({ do: "close", result: "explained" })],
  ["abschliessen ohne Stand", TEAM, seen(), ["POST", "/admin/tickets/NEUE", close]],
  ["abschliessen mit altem Stand", TEAM, [...seen(), ["", own("messages", { body: "Halt!" })]], decide(close)],
  ["abschliessen, was erledigt ist", TEAM, [look("M4XR7N")], decide(close, "M4XR7N")],
  ["zwei gleiche abschliessen", TEAM, [look("T8WK3C")], decide(close, "W2NC6J")],
  ["nur eine von zweien abschliessen", TEAM, [look("T8WK3C"), decide({ ...close, codes: ["W2NC6J"] }, "T8WK3C")], look("T8WK3C")],
  ["die eigene Meldung abschliessen", TEAM, [ticket({ with_account: true }), look()], decide(close)],
  ["öffentlich ohne Satz", TEAM, seen(), decide({ ...close, outcome_public: true })],
  ["Drohung öffentlich", TEAM, seen({ kind: "threat", subject: "person:x" }), decide({ ...close, outcome: "x", outcome_public: true })],
  ["zusammenlegen", TEAM, seen(), decide({ do: "merge", into: "F9TB4M", message: "Das gehört zusammen." })],
  ["zusammenlegen mit Bekanntem", TEAM, seen(), decide({ do: "merge", into: "Y6DM5E" })],
  [
    "zusammenlegen mit Bekanntem zur selben Stelle",
    TEAM,
    seen({ kind: "broken", subject: "seite:szenarien" }),
    decide({ do: "merge", into: "Y6DM5E" }),
  ],
  ["zusammenlegen mit sich selbst", TEAM, seen(), decide({ do: "merge", into: "NEUE" })],
  ["zusammenlegen mit Erledigtem", TEAM, seen(), decide({ do: "merge", into: "M4XR7N" })],
  // ---- Was im Eingang mehr als eine Meldung betrifft
  [
    "eine Drohung hinter einer harmlosen Meldung",
    TEAM,
    [
      ["", ticket({ kind: "rule", subject: "vorschlag:K7M2QX/1" })],
      ["", ticket({ client_key: "b".repeat(26), kind: "threat", subject: "vorschlag:K7M2QX/2" })],
    ],
    inbox,
  ],
  ["Meldung zur eigenen Person entscheiden", TEAM, seen({ kind: "insult", subject: "person:beispielperson-t" }), decide(close)],
  ["Meldung zur eigenen Person, von wem?", TEAM, seen({ kind: "insult", subject: "person:beispielperson-t" }), look("NEUE", "?contact=question")],
  ["nächste Seite des Eingangs", TEAM, [], ["GET", "/admin/inbox?cursor=50"]],
  ["öffentliche Zeile wegnehmen", TEAM, [decide({ do: "outcome", outcome_public: false }, "M4XR7N")], ["GET", "/public/outcomes"]],
  ["öffentliche Zeile ändern", TEAM, [decide({ do: "outcome", outcome: "Neu gesagt." }, "M4XR7N")], ["GET", "/public/outcomes"]],
  ["öffentliche Zeile ohne Angabe", TEAM, [], decide({ do: "outcome" }, "M4XR7N")],
  [
    "öffentliche Zeile zu einer Drohung",
    TEAM,
    seen({ kind: "threat", subject: "person:x" }),
    decide({ do: "outcome", outcome: "x", outcome_public: true }),
  ],
  ["Protokoll nach der öffentlichen Zeile", TEAM, [decide({ do: "outcome", outcome_public: false }, "M4XR7N")], log],
  ["an die Entwicklung", TEAM, seen(), ["POST", "/admin/tickets/NEUE/issue", { number: 7, seen: "GESEHEN", message: "Ist bei der Entwicklung." }]],
  ["an die Entwicklung ohne Satz", TEAM, seen(), ["POST", "/admin/tickets/NEUE/issue", { number: 7, seen: "GESEHEN" }]],
  [
    "Bitte um Daten an die Entwicklung",
    TEAM,
    [look("Z7RJ3X")],
    ["POST", "/admin/tickets/Z7RJ3X/issue", { number: 7, seen: "GESEHEN", message: "x" }],
  ],
  // ---- Personen
  ["Person finden", TEAM, [], ["GET", "/admin/people?query=beispielperson"]],
  ["Person finden über die Adresse des Profils", TEAM, [], ["GET", "/admin/people?query=person-g"]],
  ["niemand gefunden", TEAM, [], ["GET", "/admin/people?query=gibt es nicht"]],
  ["Person ansehen", TEAM, [], person(G)],
  ["Person ohne Bestätigung ansehen", TEAM, [], person(I)],
  ["Person ansehen, die es nicht gibt", TEAM, [], person("gibt-es-nicht")],
  ["sperren", TEAM, [], person(TEAM2, { decision: "block", reason: "Laptop verloren" })],
  ["sperren ohne Grund", TEAM, [], person(TEAM2, { decision: "block" })],
  ["sich selbst sperren", TEAM, [], person(TEAM, { decision: "block", reason: "x" })],
  ["zweimal sperren", TEAM, [person(G, { decision: "block", reason: "x" })], person(G, { decision: "block", reason: "x" })],
  ["sperren mit einem Grund, der gerade noch in die Mail passt", TEAM, [], person(G, { decision: "block", reason: "x".repeat(400) })],
  ["sperren mit zu langem Grund", TEAM, [], person(G, { decision: "block", reason: "x".repeat(401) })],
  [
    "entsperren mit zu langem Grund",
    TEAM,
    [person(G, { decision: "block", reason: "x" })],
    person(G, { decision: "unblock", reason: "x".repeat(401) }),
  ],
  ["überall abmelden mit zu langem Grund", TEAM, [], person(G, { decision: "end_sessions", reason: "x".repeat(401) })],
  ["zurücksetzen mit zu langem Grund", TEAM, [], person(G, { decision: "reset_factors", reason: "x".repeat(401) })],
  ["Leerzeichen im Grund zählen einmal", TEAM, [], person(G, { decision: "block", reason: `${"x ".repeat(100)}${" ".repeat(300)}y` })],
  ["ansehen nach dem Sperren", TEAM, [person(G, { decision: "block", reason: "x" })], person(G)],
  ["Eingang als gesperrte Person im Team", TEAM2, [[TEAM, person(TEAM2, { decision: "block", reason: "x" })]], inbox],
  // ---- Schalter und Einstellungen
  ["Pausentaste", TEAM, [], flip("platform", false)],
  ["Pausentaste ohne Grund", TEAM, [], ["PUT", "/admin/switches/platform", { on: false, reason: " " }]],
  ["Anmeldung schliessen", TEAM, [], flip("sign_in", false)],
  ["Anmeldung öffnen", TEAM, [], flip("sign_in", true)],
  ["Schalter, den es nicht gibt", TEAM, [], flip("licht", true)],
  ["melden bei gezogener Bremse", "", [[TEAM, flip("tickets", false)]], ticket()],
  ["Drohung melden bei gezogener Bremse", "", [[TEAM, flip("tickets", false)]], ticket({ kind: "threat", subject: "person:x" })],
  ["Ferien", TEAM, [], setting("away_until", "2027-07-15")],
  ["Beginn der Ferien", TEAM, [], setting("away_from", "2027-07-01")],
  ["Beginn der Ferien an einem Tag, den es nicht gibt", TEAM, [], setting("away_from", "2027-02-30")],
  ["Ferien an einem Tag, den es nicht gibt", TEAM, [], setting("away_until", "2027-02-30")],
  ["Ferien ohne Ende", TEAM, [], setting("away_until", "2099-01-01")],
  ["Dienst an jemanden ausserhalb des Teams", TEAM, [], setting("on_duty", G)],
  ["Dienst an niemanden", TEAM, [], setting("on_duty", "")],
  ["Dienst ohne Grund", TEAM, [], setting("on_duty", "", " ")],
  ["zu viele Fragen an die KI", TEAM, [], setting("chat_per_day", "121")],
  ["unbekannter Dienst der KI", TEAM, [], setting("chat_provider", "irgendwer")],
  ["Einstellung, die es nicht gibt", TEAM, [], setting("farbe", "blau")],
];
