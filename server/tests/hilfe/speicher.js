// Ein nachgestellter Objektspeicher nach S3, mit Fassungen und Sperre. Er prüft jede Unterschrift selbst, mit den Werkzeugen von Node statt mit unserem
// Code. Benutzt wird er über setOutside() oder, für die Laufzeit von Cloudflare, als kleiner Server auf diesem Gerät.

import { createHash, createHmac } from "node:crypto";
import { createServer } from "node:http";

const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const hmac = (key, text) => createHmac("sha256", key).update(text).digest();
const encoded = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (sign) => `%${sign.charCodeAt(0).toString(16).toUpperCase()}`);

/** `leaky`: ein schlechter Speicher, bei dem sich Gesperrtes trotzdem löschen lässt. `made`: Gibt es den Eimer schon? */
export function fakeS3({
  id = "kennung",
  key = crypto.randomUUID(),
  bucket = "openahv-sicherung",
  now = () => new Date().toISOString(),
  leaky = false,
  made = true,
} = {}) {
  const versions = []; // { key, id, at, body, lockedUntil, marker }
  const settings = { made };
  const seen = [];
  const refuse = (status, code) => new Response(`<Error><Code>${code}</Code></Error>`, { status });

  function signatureOk(method, url, headers, body) {
    const [, given, scope, names, signature] =
      /^AWS4-HMAC-SHA256 Credential=([^/]+)\/([^,]+), SignedHeaders=([^,]+), Signature=([0-9a-f]{64})$/.exec(headers.get("authorization") ?? "") ??
      [];
    if (given !== id || headers.get("x-amz-content-sha256") !== sha256(body)) return false;
    const [day, region, service, end] = scope.split("/");
    const sent = names.split(";");
    if (!["host", "x-amz-content-sha256", "x-amz-date"].every((name) => sent.includes(name))) return false;
    const canonical = [
      method,
      url.pathname,
      [...url.searchParams]
        .map(([name, value]) => `${encoded(name)}=${encoded(value)}`)
        .sort()
        .join("&"),
      ...sent.map((name) => `${name}:${name === "host" ? url.host : headers.get(name)}`),
      "",
      names,
      sha256(body),
    ].join("\n");
    const signing = [day, region, service, end].reduce((secret, part) => hmac(secret, part), `AWS4${key}`);
    const text = ["AWS4-HMAC-SHA256", headers.get("x-amz-date"), scope, sha256(canonical)].join("\n");
    return hmac(signing, text).toString("hex") === signature;
  }

  async function answer(address, { method = "GET", headers = {}, body = "" } = {}) {
    const url = new URL(address);
    const bytes = Buffer.from(body ?? "");
    const sent = new Headers(headers);
    seen.push({ method, path: url.pathname + url.search });
    if (!signatureOk(method, url, sent, bytes)) return refuse(403, "SignatureDoesNotMatch");
    if (!url.pathname.startsWith(`/${bucket}`)) return refuse(404, "NoSuchBucket");
    const name = decodeURIComponent(url.pathname.slice(bucket.length + 2));
    const query = url.searchParams;
    if (method === "PUT" && name === "" && !url.search) {
      if (settings.made) return refuse(409, "BucketAlreadyOwnedByYou");
      if (sent.get("x-amz-bucket-object-lock-enabled") !== "true") return refuse(400, "InvalidRequest");
      settings.made = true;
      return new Response("");
    }
    if (!settings.made) return refuse(404, "NoSuchBucket");
    if (method === "PUT") {
      if (sent.get("content-md5") !== createHash("md5").update(bytes).digest("base64")) return refuse(400, "BadDigest");
      for (const setting of ["object-lock", "lifecycle"])
        if (query.has(setting)) {
          settings[setting] = bytes.toString();
          return new Response("");
        }
      if (query.has("retention")) {
        const wanted = /<RetainUntilDate>([^<]+)</.exec(bytes.toString())[1];
        const found = versions.find((entry) => entry.key === name && entry.id === query.get("versionId"));
        if (!leaky && wanted < found.lockedUntil) return refuse(403, "AccessDenied");
        found.lockedUntil = wanted;
        return new Response("");
      }
      if (sent.get("x-amz-object-lock-mode") !== "COMPLIANCE") return refuse(400, "InvalidRequest");
      versions.push({
        key: name,
        id: `v${versions.length + 1}`,
        at: now(),
        body: bytes,
        lockedUntil: sent.get("x-amz-object-lock-retain-until-date"),
      });
      return new Response("", { status: 200 });
    }
    if (method === "DELETE") {
      if (!query.has("versionId")) {
        versions.push({ key: name, id: `v${versions.length + 1}`, at: now(), marker: true });
        return new Response(null, { status: 204 });
      }
      const at = versions.findIndex((entry) => entry.key === name && entry.id === query.get("versionId"));
      if (!leaky && versions[at]?.lockedUntil > now()) return refuse(403, "AccessDenied");
      versions.splice(at, 1);
      return new Response(null, { status: 204 });
    }
    if (query.has("versions")) {
      const found = versions.filter((entry) => entry.key.startsWith(query.get("prefix") ?? ""));
      if (!settings.oldestFirst) found.reverse(); // S3 nennt die neuste Fassung zuerst, verlassen darf sich darauf niemand
      const list = query.has("delimiter")
        ? [...new Set(found.map((entry) => entry.key.slice(0, entry.key.indexOf("/", (query.get("prefix") ?? "").length) + 1)))].map(
            (folder) => `<CommonPrefixes><Prefix>${folder}</Prefix></CommonPrefixes>`,
          )
        : found.map(({ key: found, id: version, at, marker }) =>
            marker
              ? `<DeleteMarker><Key>${found}</Key><VersionId>${version}</VersionId></DeleteMarker>`
              : `<Version><Key>${found}</Key><VersionId>${version}</VersionId><LastModified>${at}</LastModified></Version>`,
          );
      return new Response(`<ListVersionsResult><IsTruncated>false</IsTruncated>${list.join("")}</ListVersionsResult>`);
    }
    const version = versions.find((entry) => entry.key === name && entry.id === query.get("versionId"));
    return version?.body ? new Response(version.body) : refuse(404, "NoSuchKey");
  }

  return {
    answer,
    versions,
    settings,
    seen,
    /** Was in die Umgebung des Servers gehört. */
    secrets: { OPENAHV_ABLAGE: `https://s3.gva2.speicher.test/${bucket}`, OPENAHV_ABLAGE_KENNUNG: id, OPENAHV_ABLAGE_SCHLUESSEL: key },
  };
}

/** Derselbe Speicher als kleiner Server auf diesem Gerät. */
export async function startStorage(options) {
  const place = fakeS3(options);
  const server = createServer(async (incoming, outgoing) => {
    const parts = [];
    for await (const part of incoming) parts.push(part);
    const { method, url, headers } = incoming;
    const answer = await place.answer(`http://${headers.host}${url}`, { method, headers, body: Buffer.concat(parts) });
    outgoing.writeHead(answer.status).end(Buffer.from(await answer.arrayBuffer()));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = new URL(place.secrets.OPENAHV_ABLAGE).pathname;
  return {
    ...place,
    secrets: { ...place.secrets, OPENAHV_ABLAGE: `http://127.0.0.1:${server.address().port}${address}` },
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
