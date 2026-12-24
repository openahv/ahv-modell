// Der Ort für die nächtliche Kopie: ein Objektspeicher nach dem Standard S3 bei einem zweiten Anbieter in der Schweiz.
//
//   const place = storage();
//   await place.put("2027-03-01/0001.jwe", bytes, { lockedUntil });     ablegen, bis dahin kann es niemand löschen oder ersetzen
//   await place.get("2027-03-01/0001.jwe")                              Bytes, oder null
//   await place.folders()                                               ["2027-03-01", …]
//   await place.folders("liste/")                                       ["liste/2027-03-01", …]
//
// Löschen kann diese Datei absichtlich nicht. Das macht der Speicher selbst, sobald die Sperre um ist. Beginnt die Adresse mit «file:», ist es ein Ordner
// auf diesem Gerät, zum Üben und für Tests.

import { createHash } from "node:crypto";
import { outside } from "./abruf.js";
import { clock, secret } from "./index.js";

const encoder = new TextEncoder();
const hex = (buffer) => Array.from(new Uint8Array(buffer), (byte) => byte.toString(16).padStart(2, "0")).join("");
const sha256 = async (bytes) => hex(await crypto.subtle.digest("SHA-256", bytes));
async function hmac(key, text) {
  const imported = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", imported, encoder.encode(text)));
}
const escaped = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);

/**
 * Unterschreibt eine Anfrage nach «AWS Signature Version 4», wie es jeder Speicher nach S3 verlangt. Gegen die vier amtlichen Beispiele geprüft.
 * @returns {Promise<Record<string, string>>} alle Kopfzeilen samt Authorization
 */
export async function signedHeaders({ method, url, headers = {}, body = new Uint8Array(), id, key, region }) {
  const stamp = clock.now().replace(/[-:]|\.\d+/g, "");
  const day = stamp.slice(0, 8);
  const all = { ...headers, host: url.host, "x-amz-content-sha256": await sha256(body), "x-amz-date": stamp };
  const names = Object.keys(all).sort();
  const request = [
    method,
    url.pathname
      .split("/")
      .map((part) => escaped(decodeURIComponent(part)))
      .join("/"),
    [...url.searchParams]
      .map(([name, value]) => `${escaped(name)}=${escaped(value)}`)
      .sort()
      .join("&"),
    ...names.map((name) => `${name}:${String(all[name]).trim()}`),
    "",
    names.join(";"),
    all["x-amz-content-sha256"],
  ].join("\n");
  const scope = [day, region, "s3", "aws4_request"];
  let signing = encoder.encode(`AWS4${key}`);
  for (const part of scope) signing = await hmac(signing, part);
  const text = ["AWS4-HMAC-SHA256", stamp, scope.join("/"), await sha256(encoder.encode(request))].join("\n");
  const { host: _host, ...sent } = all; // setzt der Abruf selbst
  return {
    ...sent,
    Authorization: `AWS4-HMAC-SHA256 Credential=${id}/${scope.join("/")}, SignedHeaders=${names.join(";")}, Signature=${hex(await hmac(signing, text))}`,
  };
}

const md5 = (bytes) => createHash("md5").update(bytes).digest("base64"); // verlangt der Standard bei gesperrten Objekten, nicht zum Schutz
const regionOf = (host) => /^s3\.([a-z0-9-]+)\.|^sos-([a-z0-9-]+)\./.exec(host)?.slice(1).find(Boolean) ?? "us-east-1";

/** @param {{ address: string, id: string, key: string }} access address: «https://s3.gva2.infomaniak.cloud/openahv-sicherung» */
export function s3Storage({ address, id, key }) {
  const base = address.replace(/\/+$/, "");
  /** Eine unterschriebene Anfrage. Wirft, wenn der Speicher Nein sagt, ausser bei einem Status aus `expected`. */
  async function send(method, path, { headers = {}, body, expected = [] } = {}) {
    const url = new URL(`${base}${path}`);
    let answer;
    for (let attempt = 1; ; attempt += 1) {
      const signed = await signedHeaders({ method, url, headers, body, id, key, region: regionOf(url.host) });
      try {
        // Leitet er weiter, zählt das unten als Nein. «error» kennt die Laufzeit von Cloudflare nicht
        answer = await outside(url.href, { method, headers: signed, body, redirect: "manual", signal: AbortSignal.timeout(60_000) });
        if (answer.status < 500 || attempt === 3) break;
      } catch (error) {
        if (attempt === 3) throw error;
      }
    }
    if (!answer.ok && !expected.includes(answer.status)) {
      const reason = /<Code>(\w+)<\/Code>/.exec(await answer.text())?.[1] ?? "";
      throw new Error(`Der Speicher sagt Nein: ${method} ${answer.status} ${reason}`);
    }
    return answer;
  }
  const field = (xml, name) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml)?.[1] ?? "";
  /** Alle Seiten der Liste mit allen Fassungen, auch jenen, die jemand als gelöscht markiert hat. */
  async function* pages(filter) {
    for (let marker = ""; ; ) {
      const text = await (await send("GET", `/?versions${filter}${marker}`)).text();
      yield text;
      if (field(text, "IsTruncated") !== "true") return;
      const [key, version] = [field(text, "NextKeyMarker"), field(text, "NextVersionIdMarker")];
      marker = `&key-marker=${escaped(key)}${version ? `&version-id-marker=${escaped(version)}` : ""}`;
    }
  }
  return {
    send,
    async put(name, bytes, { lockedUntil }) {
      const headers = { "content-md5": md5(bytes), "x-amz-object-lock-mode": "COMPLIANCE", "x-amz-object-lock-retain-until-date": lockedUntil };
      await send("PUT", `/${name}`, { headers, body: bytes });
    },
    /**
     * Holt immer die erste Fassung. Wer unseren Schlüssel hätte, könnte zwar nichts löschen, aber eine zweite Fassung darüberlegen oder das Objekt als
     * gelöscht markieren. Beides ändert hier nichts.
     */
    async get(name) {
      let first = null;
      for await (const text of pages(`&prefix=${escaped(name)}`))
        for (const [, version] of text.matchAll(/<Version>([\s\S]*?)<\/Version>/g))
          if (field(version, "Key") === name && (!first || field(version, "LastModified") < field(first, "LastModified"))) first = version;
      if (!first) return null;
      return new Uint8Array(await (await send("GET", `/${name}?versionId=${escaped(field(first, "VersionId"))}`)).arrayBuffer());
    },
    async folders(within = "") {
      const found = new Set();
      for await (const text of pages(`&delimiter=%2F${within && `&prefix=${escaped(within)}`}`))
        for (const [, name] of text.matchAll(/<CommonPrefixes>\s*<Prefix>([\w.:/-]+)\/<\/Prefix>/g)) found.add(name);
      return [...found].sort();
    },
  };
}

/** Ein Ordner auf diesem Gerät. Was da ist, ersetzt niemand, wie beim gesperrten Speicher. */
export function folderStorage(address) {
  const files = import("node:fs/promises");
  const at = (name) => new URL(name, address.endsWith("/") ? address : `${address}/`);
  return {
    async put(name, bytes) {
      const { mkdir, writeFile } = await files;
      await mkdir(new URL(".", at(name)), { recursive: true });
      await writeFile(at(name), bytes, { flag: "wx" });
    },
    async get(name) {
      const { readFile } = await files;
      return readFile(at(name)).then(
        (bytes) => new Uint8Array(bytes),
        () => null,
      );
    },
    async folders(within = "") {
      const { readdir } = await files;
      const entries = await readdir(at(within || "."), { withFileTypes: true }).catch(() => []);
      return entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => within + entry.name)
        .sort();
    },
  };
}

/** Der Speicher aus den Einstellungen dieser Umgebung. «keine» heisst: Hier gibt es absichtlich keinen, zum Beispiel in der Testumgebung. */
export function storage() {
  const address = secret("OPENAHV_ABLAGE");
  if (address === "keine") throw new Error("Hier gibt es keinen Speicher für Kopien");
  if (address.startsWith("file:")) return folderStorage(address);
  return s3Storage({ address, id: secret("OPENAHV_ABLAGE_KENNUNG"), key: secret("OPENAHV_ABLAGE_SCHLUESSEL") });
}
