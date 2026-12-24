// Was sonst ein Mensch in der Hand hält: ein Gerät mit Passkey, eine App mit Codes und ein Browser, der sich Cookies merkt. Alles nachgestellt, mit
// echter Unterschrift, damit die Bibliothek genau das prüft, was sie im Betrieb prüft.

import { createHash, createHmac, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { HOST, ORIGIN } from "./server.js";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest();
const text = (bytes) => Buffer.from(bytes).toString("base64url");

// Die drei Bausteine von CBOR, die ein Gerät zum Einrichten braucht
const cborBytes = (bytes) =>
  Buffer.concat([
    bytes.length < 24
      ? Buffer.from([0x40 | bytes.length])
      : bytes.length < 256
        ? Buffer.from([0x58, bytes.length])
        : Buffer.from([0x59, bytes.length >> 8, bytes.length & 255]),
    bytes,
  ]);
const cborText = (word) => Buffer.concat([Buffer.from([0x60 | word.length]), Buffer.from(word)]);

const PRESENT = 0x01; // jemand hat das Gerät berührt
const VERIFIED = 0x04; // mit Finger, Gesicht oder PIN
const SYNCED = 0x18;

/** Ein Gerät, das Passkeys erzeugt. Jedes hat einen eigenen Schlüssel. */
export function newDevice() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const { x, y } = publicKey.export({ format: "jwk" });
  const id = randomBytes(32);
  let counter = 0;
  const key = Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21]),
    cborBytes(Buffer.from(x, "base64url")),
    Buffer.from([0x22]),
    cborBytes(Buffer.from(y, "base64url")),
  ]);
  const head = (host, pin, more = 0) => {
    const count = Buffer.alloc(4);
    count.writeUInt32BE(counter);
    return Buffer.concat([sha256(host), Buffer.from([PRESENT | SYNCED | (pin ? VERIFIED : 0) | more]), count]);
  };
  const said = (type, challenge, origin) => Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
  const answer = (response) => ({
    id: text(id),
    rawId: text(id),
    type: "public-key",
    authenticatorAttachment: "platform",
    clientExtensionResults: {},
    response,
  });
  return {
    id: text(id),
    /** Antwort auf startPasskey. `origin` ist die Seite, auf der die Person steht, `pin: false` ein Gerät, das nicht nach Finger oder PIN fragt. */
    register(options, { origin = ORIGIN, host = HOST, pin = true } = {}) {
      const data = Buffer.concat([head(host, pin, 0x40), Buffer.alloc(16, 7), Buffer.from([0, id.length]), id, key]);
      const attestation = Buffer.concat([
        Buffer.from([0xa3]),
        cborText("fmt"),
        cborText("none"),
        cborText("attStmt"),
        Buffer.from([0xa0]),
        cborText("authData"),
        cborBytes(data),
      ]);
      const client = said("webauthn.create", options.challenge, origin);
      return answer({ clientDataJSON: text(client), attestationObject: text(attestation), transports: ["internal"] });
    },
    /** Antwort auf startPasskeySignIn. */
    signIn(options, { origin = ORIGIN, host = HOST, pin = true } = {}) {
      counter += 1;
      const client = said("webauthn.get", options.challenge, origin);
      const data = head(host, pin);
      const signature = sign("sha256", Buffer.concat([data, sha256(client)]), privateKey);
      return answer({ clientDataJSON: text(client), authenticatorData: text(data), signature: text(signature) });
    },
  };
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** Der Code, den eine App jetzt zeigt. `ahead` ist eine Zahl von halben Minuten. Die Bibliothek rechnet mit der echten Uhr, darum tut es die App auch. */
export function appCode(secret, ahead = 0) {
  const bits = [...secret].map((sign) => BASE32.indexOf(sign).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((byte) => Number.parseInt(byte, 2)));
  const count = Buffer.alloc(8);
  count.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000) + ahead));
  const digest = createHmac("sha1", key).update(count).digest();
  return String((digest.readUInt32BE(digest[19] & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** Wartet, falls die halbe Minute gleich um ist. Sonst wäre ein Code von vorhin manchmal schon zu alt, bis er ankommt. */
export async function steady() {
  const left = 30_000 - (Date.now() % 30_000);
  if (left < 3000) await new Promise((resolve) => setTimeout(resolve, left + 10));
}

/**
 * Ein Browser: merkt sich Cookies und schickt sie mit. `address` ist sein Anschluss.
 * @param {Awaited<ReturnType<typeof import("./server.js").newServer>>} server
 */
export function newBrowser(
  server,
  { address = "203.0.113.7", name = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0" } = {},
) {
  const jar = new Map();
  const browser = {
    jar,
    address,
    cookie: () => [...jar].map(([key, value]) => `${key}=${value}`).join("; ") || null,
    async call(method, path, body = null, options = {}) {
      const answer = await server.call(method, path, body, {
        address: browser.address,
        cookie: browser.cookie(),
        ...options,
        headers: { "User-Agent": name, ...options.headers },
      });
      for (const line of answer.headers.getSetCookie()) {
        const [pair, ...rest] = line.split("; ");
        const cut = pair.indexOf("=");
        if (rest.some((part) => part === "Max-Age=0")) jar.delete(pair.slice(0, cut));
        else jar.set(pair.slice(0, cut), pair.slice(cut + 1));
      }
      await server.settle();
      return answer;
    },
    /** Fenster zu und wieder auf: Cookies ohne Dauer sind weg. Hier nur für den Vergleich, ein echter Browser entscheidet das selbst. */
    clear: () => jar.clear(),
  };
  return browser;
}
