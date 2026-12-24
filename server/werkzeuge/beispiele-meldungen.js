// Dieselben erfundenen Meldungen wie in der Vorschau, für den Server auf dem Laptop und für Tests.

import { secretOf } from "../src/meldungen/zugang.js";
import { caseKey, deleteOn, dueAt, sameWords } from "../../web/static/js/plattform/hilfe/arten.js";
import { TICKETS } from "../../web/static/js/plattform/attrappe/beispiele-meldungen.js";
import { clock, hash, random } from "../src/plattform/index.js";

const ago = (days) => clock.plus({ hours: -days * 24 });

/** Die Schritte, die alle Beispiele anlegen. Die Personen dazu müssen schon da sein. */
export async function ticketSteps() {
  const steps = [];
  for (const example of TICKETS) {
    const { kind, subject, body, at, closed_at: closed = null, wants_reply = true, messages = [] } = example;
    const id = random.id();
    const last = ago(messages.at(-1)?.at ?? at);
    steps.push([
      `INSERT INTO ticket (id, code, secret_hash, client_key, kind, subject, context, body, wants_reply, member_id, reply_email, state, due_at, case_key, decided_by,
         github_issue, fixed_version, result, outcome, outcome_public, created_at, updated_at, read_at, closed_at, delete_on)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      example.code,
      await hash(await secretOf(id)),
      random.id(),
      kind,
      subject,
      JSON.stringify(example.context ?? {}),
      body,
      wants_reply,
      example.owner ?? null,
      example.reply_email ?? null,
      closed === null ? (example.state ?? "new") : "closed",
      dueAt(kind, ago(at)),
      caseKey({ kind, subject, wants_reply }, (await hash(sameWords(body))).slice(0, 32)),
      closed === null ? null : "beispiel-team",
      example.github_issue ?? null,
      example.fixed_version ?? null,
      example.result ?? null,
      example.outcome ?? "",
      example.outcome_public ?? false,
      ago(at),
      last,
      example.read ? last : null,
      closed === null ? null : ago(closed),
      closed === null ? null : deleteOn(kind, ago(closed)),
    ]);
    for (const message of messages)
      steps.push([
        "INSERT INTO ticket_message (id, ticket_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)",
        random.id(),
        id,
        message.author,
        message.body,
        ago(message.at),
      ]);
  }
  return steps;
}
