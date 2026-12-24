// Baustein «meldungen»: Rückmeldungen und Meldungen von allen, mit und ohne Konto. Er gehört 134. Was ein Baustein abgeben kann, steht in
// ../rahmen/bausteine.js.
//
// Eine Meldung kommt an (eingang.js), wird zum Gespräch (gespraech.js), erscheint beim Team als Fall (faelle.js), bekommt einen Entscheid
// (entscheide.js) und vielleicht eine Zeile in der öffentlichen Liste (daraus.js). Was von selbst geschieht, steht in aufgaben.js.

import "./aufgaben.js";
import "./vorsorge.js";
import { confirmTicketEmail } from "./bestaetigen.js";
import { listOutcomes } from "./daraus.js";
import { createTicket } from "./eingang.js";
import { answerTicket, listTickets, readTicket, readTicketStates, withdrawTicket } from "./gespraech.js";

export { caseOf, cases } from "./faelle.js";
export { exportFor, noticesFor } from "./gespraech.js";
export { mails } from "./mails.js";

/** Aufrufe aus der Schnittstelle. Der Name ist die operationId, die Funktion bekommt { path, query, body, member, … }. */
export const routes = { createTicket, listTickets, readTicketStates, readTicket, answerTicket, withdrawTicket, listOutcomes, confirmTicketEmail };
