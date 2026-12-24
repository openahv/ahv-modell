// Meldungen für Tests. Jede kommt von einem eigenen Anschluss, sonst verlangte die sechste eine Rechenaufgabe.

import assert from "node:assert/strict";
import { random } from "../../src/plattform/index.js";
import { addMember, signIn } from "./anmeldung.js";

let last = 0;
const nextAddress = () => {
  last = (last + 1) % 60_000;
  return `10.1.${last >> 8}.${last & 255}`;
};

/** Der Inhalt einer Meldung, wie ihn das Formular schickt. */
export const report = (more = {}) => ({
  client_key: random.id(),
  kind: "wrong_number",
  subject: "zahl:fonds", // was dieselbe Zahl betrifft, ist ein Fall
  body: "Der Stand des Fonds für 2030 stimmt nicht.",
  context: {},
  ...more,
});

/** Sendet eine Meldung und gibt { code, secret, due_at } zurück. */
export async function send(server, more = {}, options = {}) {
  const answer = await server.call("POST", "/tickets", report(more), { address: nextAddress(), ...options });
  assert.equal(answer.status, 201, answer.text);
  return answer.body;
}

/** Was die Person mit ihrem Link sieht. */
export async function read(server, { code, secret }, status = 200) {
  const answer = await server.call("POST", `/tickets/${code}/read`, { secret }, { address: nextAddress() });
  assert.equal(answer.status, status, answer.text);
  return answer.body;
}

export const write = (server, { code, secret }, body) =>
  server.call("POST", `/tickets/${code}/messages`, { secret, body }, { address: nextAddress() });

/** Eine Person im Team mit dem, was sie im Eingang tut. */
export async function teamMember(server, id = "team") {
  await addMember(id, { role: "team" });
  const cookie = await signIn(id);
  const call = (method, path, body = null) => server.call(method, path, body, { cookie });
  const look = async (code) => {
    const answer = await call("GET", `/admin/tickets/${code}`);
    assert.equal(answer.status, 200, answer.text);
    return answer.body;
  };
  return {
    id,
    cookie,
    call,
    look,
    inbox: async () => (await call("GET", "/admin/inbox")).body,
    /** Schaut den Fall an und entscheidet, wie es ein Mensch tut. */
    async decide(code, decision) {
      const { details } = await look(code);
      return call("POST", `/admin/tickets/${code}`, { seen: details.seen, ...decision });
    },
  };
}
