// Zwei unterschriebene Zettel. Der Tagespass zählt die Fragen eines Browsers, ohne Cookie und ohne dass wir ihn wiedererkennen: eine Zufallszahl für
// einen Tag, die nur im offenen Fenster liegt. Die Erlaubnis verbindet die zwei Aufrufe einer Frage: Antworten gibt es nur zu genau der Frage, die
// eben eingeordnet wurde, einmal und fünf Minuten lang.

import { clock, db, hash, keyedHash, random, sameText } from "../plattform/index.js";

const MINUTES = 5;

const signed = async (purpose, text) => `${text}.${(await keyedHash(purpose, text)).slice(0, 40)}`;
async function opened(purpose, text) {
  const cut = String(text).lastIndexOf(".");
  const [content, signature] = [text.slice(0, cut), text.slice(cut + 1)];
  return cut > 0 && sameText(signature, (await keyedHash(purpose, content)).slice(0, 40)) ? content : null;
}

/** Ein neuer Tagespass. */
export const newDayPass = () => signed("chat day pass", `${clock.day()}.${random.token().slice(0, 22)}`);

/** Unter welchem Namen die Fragen dieses Browsers zählen, oder null, wenn der Pass fehlt, von gestern ist oder nicht von uns. */
export async function browserOf(pass) {
  const content = pass ? await opened("chat day pass", pass) : null;
  return content?.startsWith(`${clock.day()}.`) ? content.slice(11) : null;
}

// Geht eine frühere Frage mit, gehört sie dazu. Sonst liesse sich nachträglich etwas anderes unterschieben.
const about = async ({ question, previous_questions: earlier = [] }) => (await hash(JSON.stringify([question, earlier]))).slice(0, 32);

/** Die Erlaubnis für den zweiten Aufruf. language: in welcher Sprache die Antwort kommt */
export async function newPermit(asked, { language }) {
  const until = clock.plus({ minutes: MINUTES });
  return signed("chat permit", [Date.parse(until), language, await about(asked), random.token().slice(0, 16)].join("~"));
}

/**
 * Löst eine Erlaubnis ein. Jede gilt einmal.
 * @returns {Promise<{ language: string } | null>}
 */
export async function usePermit(permit, asked) {
  const content = await opened("chat permit", permit);
  if (!content) return null;
  const [until, language, wanted, number] = content.split("~");
  if (Number(until) < Date.parse(clock.now()) || wanted !== (await about(asked))) return null;
  const used = await db.value(
    "INSERT INTO counter (name, period, value) VALUES (?, ?, 1) ON CONFLICT (name, period) DO UPDATE SET value = value + 1 RETURNING value",
    `chat:erlaubnis:${number}`,
    new Date(Number(until)).toISOString().slice(0, 16),
  );
  return used === 1 ? { language } : null;
}
