// Der Anschluss, von dem eine Anfrage kommt. Ausserhalb dieser Datei gibt es nur seinen Prüfwert, der jeden Tag ein anderer ist.

import { clock, keyedHash } from "./index.js";

/** Ein Haushalt hat bei IPv6 Milliarden Adressen. Gezählt wird darum das Netz, also die ersten vier Gruppen. */
export function networkOf(address) {
  const plain = address
    .replace(/^::ffff:(?=\d+\.)/i, "")
    .replace(/%.*$/, "")
    .toLowerCase();
  if (!plain.includes(":")) return plain;
  const [head, tail] = plain.split("::");
  const start = head ? head.split(":") : [];
  const end = tail ? tail.split(":") : [];
  const groups = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":");
}

export const connectionKey = async (address) => (await keyedHash(`connection ${clock.day()}`, networkOf(address))).slice(0, 32);
