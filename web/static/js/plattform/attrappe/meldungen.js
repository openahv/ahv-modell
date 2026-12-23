// Nachgestellt: melden, Rückmeldung geben, Antworten lesen. Gehört dem Baustein «meldungen» (134).

import { inDays, list, newCode, newId, now, Refusal } from "../attrappe.js";

export function seed(state) {
  state.tickets = [
    {
      owner: "beispiel-g",
      secret: "beispiel-geheimnis-eins",
      code: "M4XR7N",
      kind: "feedback",
      subject: "grafik:zahlende-je-rente",
      body: "Das Wort «Prozent» in der Grafik ist verwirrend.",
      context: { page: "grafiken" },
      state: "closed",
      due_at: "2027-05-27T09:00:00.000Z",
      result: "fixed",
      outcome: "Die Grafik sagt jetzt «von 100 Franken».",
      created_at: "2027-05-20T09:00:00.000Z",
      messages: [{ author: "team", body: "Danke, das stimmt. Die Grafik sagt jetzt «von 100 Franken».", created_at: "2027-05-24T09:00:00.000Z" }],
    },
    {
      owner: null,
      secret: "beispiel-geheimnis-zwei",
      code: "T8WK3C",
      kind: "wrong_number",
      subject: "vorschlag:K7M2QX/2",
      body: "Die Mehrwertsteuer im Text passt nicht zur Zahl in der Tabelle.",
      context: { page: "vorschlag" },
      state: "new",
      due_at: "2027-06-04T09:00:00.000Z",
      result: null,
      outcome: "",
      created_at: "2027-05-31T16:20:00.000Z",
      messages: [],
    },
  ];
  state.outcomes = [
    {
      code: "M4XR7N",
      spot: "Grafik «Wie viele Personen zahlen für eine Altersrente ein?»",
      outcome: "Die Grafik sagt jetzt «von 100 Franken» statt «Prozent».",
      result: "fixed",
      month: "2027-05",
      version: null,
      decision: null,
    },
    {
      code: "B7QD2F",
      spot: "Fragen, «Verschwinden die Renten?»",
      outcome: "Der Satz erklärt neu, was «gedeckt» heisst.",
      result: "explained",
      month: "2027-04",
      version: null,
      decision: null,
    },
  ];
}

const view = ({ owner: _owner, secret: _secret, key: _key, seen: _seen, ...ticket }) => ticket;

/** Die Meldung, die man lesen darf: mit dem Schlüssel vom Absenden oder als angemeldete Person. */
function readable(state, member, code, secret) {
  const ticket = state.tickets.find((entry) => entry.code === code);
  if (!ticket || !(ticket.secret === secret || (member && (ticket.owner === member.id || member.role === "team")))) throw new Refusal("not_found");
  return ticket;
}

export const handlers = {
  listOutcomes: ({ state }) => list(state.outcomes),
  listTickets: ({ state, member }) => list(state.tickets.filter((entry) => entry.owner === member.id).map(view)),
  createTicket({ state, member, body }) {
    const known = state.tickets.find((entry) => entry.key === body.client_key);
    const urgent = ["threat", "private_data", "insult", "unlawful", "security"].includes(body.kind);
    const ticket = known ?? {
      owner: member?.id ?? null,
      key: body.client_key,
      secret: newId() + newId(),
      code: newCode(),
      kind: body.kind,
      subject: body.subject ?? "",
      body: body.body,
      context: body.context,
      state: "new",
      due_at: inDays(urgent ? 1 : 7),
      result: null,
      outcome: "",
      created_at: now(),
      messages: [],
    };
    if (!known) state.tickets.push(ticket);
    return { code: ticket.code, secret: ticket.secret, due_at: ticket.due_at };
  },
  readTicketStates: ({ state, body }) =>
    list(
      body.items.flatMap(({ code, secret }) =>
        state.tickets
          .filter((entry) => entry.code === code && entry.secret === secret)
          .map((entry) => ({
            code,
            state: entry.state,
            new_answer: entry.messages.filter((message) => message.author === "team").length > (entry.seen ?? 0),
          })),
      ),
    ),
  readTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    ticket.seen = ticket.messages.filter((message) => message.author === "team").length;
    return view(ticket);
  },
  answerTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    ticket.messages.push({ author: "sender", body: body.body, created_at: now() });
    ticket.state = "in_progress";
    return view(ticket);
  },
  confirmTicketEmail: () => null,
  withdrawTicket({ state, member, path, body }) {
    const ticket = readable(state, member, path.code, body.secret);
    state.tickets = state.tickets.filter((entry) => entry !== ticket);
  },
};
