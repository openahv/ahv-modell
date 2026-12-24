// Passwörter und Ersatzcodes schützen, mit Argon2id. Die Rechnung macht die Bibliothek argon2id (von den Leuten hinter OpenPGP.js). Hier steht nur,
// wie teuer sie ist, wie das Ergebnis als Text aussieht und wie Cloudflare und Node dieselbe Datei laden.
//
// Ein Versuch kostet rund 100 Millisekunden und 19 MiB. Wer die Datenbank stiehlt, kommt damit auch mit vielen Rechnern kaum voran.

import setupWasm from "argon2id/lib/setup.js";
import { sameText } from "./pruefwert.js";

/** OWASP verlangt für Argon2id mindestens 19 MiB und 2 Durchläufe. Teurer geht jederzeit, die Kosten stehen in jedem Prüfwert. */
export const COST = { memorySize: 19_456, passes: 2, parallelism: 1 };
const MOST = { memorySize: 65_536, passes: 10, parallelism: 4 }; // Mehr rechnet der Server nie, auch wenn es so in der Datenbank steht
const LENGTH = { salt: 16, tag: 32 };

const ready = async (module, imports) => ({ instance: await WebAssembly.instantiate(module, imports) });

// Cloudflare übersetzt WebAssembly schon beim Ausliefern und verbietet es danach. Node liest die Datei.
const onCloudflare = globalThis.navigator?.userAgent === "Cloudflare-Workers";
const loaders = onCloudflare
  ? [
      async (imports) => ready((await import("argon2id/dist/simd.wasm")).default, imports),
      async (imports) => ready((await import("argon2id/dist/no-simd.wasm")).default, imports),
    ]
  : ["simd", "no-simd"].map((name) => async (imports) => {
      const { readFile } = await import("node:fs/promises");
      return WebAssembly.instantiate(await readFile(new URL(import.meta.resolve(`argon2id/dist/${name}.wasm`))), imports);
    });

let argon2id = null;
async function derive(password, salt, cost) {
  argon2id ??= await setupWasm(...loaders); // Kommen zwei Anfragen zugleich, laden beide selbst. Auf eine fremde Anfrage zu warten verbietet Cloudflare
  // Dasselbe Zeichen lässt sich auf zwei Arten schreiben, zum Beispiel ein «é» auf dem Mac und auf dem Handy. Danach ist es eines.
  return argon2id({ ...cost, password: new TextEncoder().encode(password.normalize("NFKC")), salt, tagLength: LENGTH.tag });
}

const toText = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/=+$/, "");
const toBytes = (text) => Uint8Array.from(atob(text), (sign) => sign.charCodeAt(0));

/** Prüfwert eines Passworts: `$argon2id$v=19$m=19456,t=2,p=1$<Salz>$<Prüfwert>`. Dieses Format lesen auch andere Programme. */
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(LENGTH.salt));
  const tag = await derive(password, salt, COST);
  return `$argon2id$v=19$m=${COST.memorySize},t=${COST.passes},p=${COST.parallelism}$${toText(salt)}$${toText(tag)}`;
}

/** Stimmt das Passwort? Ein Prüfwert in einer anderen Form stimmt nie. */
export async function verifyPassword(hash, password) {
  const [, m, t, p, salt, tag] = /^\$argon2id\$v=19\$m=(\d{1,6}),t=(\d{1,2}),p=(\d)\$([\w+/]{11,86})\$([\w+/]{43})$/.exec(hash ?? "") ?? [];
  if (!tag) return false;
  const cost = { memorySize: Number(m), passes: Number(t), parallelism: Number(p) };
  if (Object.entries(MOST).some(([name, most]) => cost[name] < 1 || cost[name] > most)) return false;
  return sameText(toText(await derive(password, toBytes(salt), cost)), tag);
}
