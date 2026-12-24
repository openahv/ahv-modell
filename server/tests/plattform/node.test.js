// Die Brücke zwischen node:http und Request und Response, mit einem echten Netz auf diesem Gerät.

import assert from "node:assert/strict";
import { createServer, request as send } from "node:http";
import { test } from "node:test";
import { listener } from "../../src/plattform/node.js";

const pause = (time) => new Promise((resolve) => setTimeout(resolve, time));
// Wartet, bis es stimmt, höchstens fünf Sekunden. Auf einem ausgelasteten Gerät dauert alles länger.
async function until(check) {
  for (let round = 0; round < 500 && !check(); round += 1) await pause(10);
}

/** Startet einen Server mit dieser Antwort. `ask()` schickt eine Anfrage und gibt Status, Kopf und Text, `leave()` geht weg, sobald `when()` stimmt. */
async function serverWith(context, handle) {
  const host = { name: "" };
  const server = createServer((incoming, outgoing) => listener(host.name, handle)(incoming, outgoing));
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  host.name = `localhost:${port}`;
  context.after(() => server.close());
  const open = (path, { method = "GET", body = null, headers = {} } = {}) => {
    const client = send({ port, host: "127.0.0.1", path, method, headers: { Host: host.name, ...headers }, agent: false });
    client.end(body);
    return client;
  };
  return {
    host,
    ask: (path, options) =>
      new Promise((resolve, reject) => {
        const client = open(path, options);
        client.on("error", reject);
        client.on("response", async (response) => {
          let text = "";
          for await (const piece of response) text += piece;
          resolve({ status: response.statusCode, headers: response.headers, text });
        });
      }),
    async leave(path, when) {
      let received = "";
      const client = open(path);
      client.on("error", () => {});
      client.on("response", (response) => {
        response.on("error", () => {});
        response.on("data", (piece) => {
          received += piece;
        });
      });
      await until(() => when(received));
      client.destroy();
    },
  };
}

test("Anfrage und Antwort kommen ganz an, auch zwei Cookies und der Inhalt", async (context) => {
  let seen = null;
  const server = await serverWith(context, async (request, address) => {
    seen = { signal: request.signal, address, url: request.url, own: request.headers.get("X-Eigen") };
    const headers = new Headers({ "Content-Type": "text/plain" });
    for (const cookie of ["a=1", "b=2"]) headers.append("Set-Cookie", cookie);
    return new Response(`${request.method} ${await request.text()}`, { status: 201, headers });
  });
  const answer = await server.ask("/api/x?y=1", { method: "POST", body: "Inhalt", headers: { "X-Eigen": "ja" } });
  assert.deepEqual([answer.status, answer.text, answer.headers["set-cookie"]], [201, "POST Inhalt", ["a=1", "b=2"]]);
  assert.deepEqual([seen.url, seen.own, seen.address], [`http://${server.host.name}/api/x?y=1`, "ja", "127.0.0.1"]);
  await pause(30);
  assert.equal(seen.signal.aborted, false, "wer alles bekommen hat, ist nicht weggegangen");
  assert.equal((await server.ask("/", { headers: { Host: "fremd.example" } })).status, 421);
});

test("wer weggeht, bevor die Antwort beginnt, bricht die Arbeit ab, und eine späte Antwort läuft nicht ins Leere", async (context) => {
  const report = context.mock.method(console, "error", () => {});
  let signal = null;
  let cancelled = false;
  const server = await serverWith(context, async (request) => {
    signal = request.signal;
    await until(() => signal.aborted);
    return new Response(
      new ReadableStream({
        pull: (stream) => pause(5).then(() => stream.enqueue(new Uint8Array(10))),
        cancel() {
          cancelled = true;
        },
      }),
    );
  });
  await server.leave("/", () => signal !== null);
  await until(() => cancelled);
  assert.deepEqual([signal.aborted, cancelled, report.mock.callCount()], [true, true, 0]);
});

test("wer mitten in der Antwort weggeht, hält den Strom an", async (context) => {
  const report = context.mock.method(console, "error", () => {});
  let sent = 0;
  let cancelled = false;
  const server = await serverWith(
    context,
    async () =>
      new Response(
        new ReadableStream({
          async pull(stream) {
            await pause(5);
            sent += 1;
            stream.enqueue(new TextEncoder().encode("weiter "));
          },
          cancel() {
            cancelled = true;
          },
        }),
      ),
  );
  await server.leave("/", (received) => received.includes("weiter weiter"));
  await until(() => cancelled);
  await pause(20); // ein Stück darf noch unterwegs gewesen sein
  const before = sent;
  await pause(60);
  assert.deepEqual([cancelled, sent, report.mock.callCount()], [true, before, 0]);
});

test("ein Fehler fällt auf dem Laptop auf", async (context) => {
  const report = context.mock.method(console, "error", () => {});
  const server = await serverWith(context, async () => {
    throw new Error("kaputt");
  });
  const answer = await server.ask("/");
  assert.equal(answer.status, 500);
  assert.match(answer.text, /kaputt/);
  assert.equal(report.mock.callCount(), 1);
});
