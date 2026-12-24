// Fünfzig Muster, mit denen Angreifer Schadcode in Texte schmuggeln, in jedem freien Feld des Profils. Der Server gibt sie unverändert zurück oder lehnt
// sie ab. Auf der Seite entsteht daraus nie ein Element, ein Attribut oder ein Link, den es mit gewöhnlichem Text nicht auch gäbe.

import assert from "node:assert/strict";
import { test } from "node:test";
import { addMember, signIn } from "../hilfe/anmeldung.js";
import { openPage } from "../hilfe/seite.js";
import { newServer } from "../hilfe/server.js";

const RUN = "alert(1)";
const FAR = "https://fremd.test/x";
const PATTERNS = [
  `<script>${RUN}</script>`,
  `<script src="${FAR}"></script>`,
  `</script><script>${RUN}</script>`,
  `"><script>${RUN}</script>`,
  `'><script>${RUN}</script>`,
  `<ScRiPt>${RUN}</sCrIpT>`,
  `<scr<script>ipt>${RUN}</scr</script>ipt>`,
  `<img src=x onerror=${RUN}>`,
  `<img src="${FAR}">`,
  `<img/src/onerror=${RUN}>`,
  `"><img src=x onerror=${RUN}>`,
  `<svg onload=${RUN}>`,
  `<svg><script>${RUN}</script></svg>`,
  `<svg><animate onbegin=${RUN} attributeName=x>`,
  `<svg><use href="${FAR}#x"></svg>`,
  `<math><mtext></form><form><mglyph><style></math><img src onerror=${RUN}>`,
  `<body onload=${RUN}>`,
  `<iframe src="javascript:${RUN}"></iframe>`,
  `<iframe srcdoc="<script>${RUN}</script>"></iframe>`,
  `<object data="${FAR}"></object>`,
  `<embed src="${FAR}">`,
  `<link rel="stylesheet" href="${FAR}">`,
  `<meta http-equiv="refresh" content="0;url=${FAR}">`,
  `<base href="${FAR}">`,
  `<form action="${FAR}"><button>Weiter</button></form>`,
  `<input autofocus onfocus=${RUN}>`,
  `<details open ontoggle=${RUN}>`,
  `<video><source onerror=${RUN}></video>`,
  `<audio src=x onerror=${RUN}>`,
  `<marquee onstart=${RUN}>`,
  `<a href="javascript:${RUN}">Profil</a>`,
  `<a href="data:text/html,<script>${RUN}</script>">x</a>`,
  `javascript:${RUN}`,
  `JaVaScRiPt:${RUN}`,
  `data:text/html;base64,PHNjcmlwdD4=`,
  `vbscript:msgbox(1)`,
  `[Profil](javascript:${RUN})`,
  `![Bild](${FAR})`,
  `<style>@import "${FAR}";</style>`,
  `<div style="background:url(${FAR})">x</div>`,
  `" onmouseover="${RUN}`,
  `' autofocus onfocus='${RUN}`,
  "` onclick=`alert(1)`",
  `&lt;script&gt;${RUN}&lt;/script&gt;`,
  `&#60;script&#62;${RUN}&#60;/script&#62;`,
  `<!--><script>${RUN}</script-->`,
  `<![CDATA[<script>${RUN}</script>]]>`,
  "{{constructor.constructor('alert(1)')()}}",
  ["$", "{alert(1)}"].join(""),
  `<noscript><p title="</noscript><img src=x onerror=${RUN}>">`,
];
const textsOf = (text) => ({
  headline: text,
  speaks_for: text,
  about: text,
  interests: [{ group: "job", organisation: text, role: text }],
});

test("es sind fünfzig, und keines steht zweimal da", () => assert.equal(new Set(PATTERNS).size, 50));

test("der Server gibt jedes Muster genau so zurück, wie es kam", async () => {
  const server = await newServer();
  await addMember("p1");
  const cookie = await signIn("p1");
  let { body } = await server.call("GET", "/profile", null, { cookie });
  const display_name = "Beispielperson Eins";
  for (const pattern of PATTERNS) {
    const saved = await server.call("PUT", "/profile", { display_name, revision: body.revision, ...textsOf(pattern) }, { cookie });
    assert.equal(saved.status, 200, `${pattern}: ${saved.text}`);
    ({ body } = await server.call("GET", "/profile", null, { cookie }));
    const now = { ...body, ...body.pending };
    assert.deepEqual([now.headline, now.about, now.interests[0].organisation, now.interests[0].role], [pattern, pattern, pattern, pattern]);
    assert.equal(now.speaks_for, pattern);
    // Als Name geht keines davon, und als Webseite nur eine Adresse mit https
    const more = { revision: body.revision, ...textsOf("x") };
    assert.equal((await server.call("PUT", "/profile", { ...more, display_name: pattern }, { cookie })).status, 422, pattern);
    assert.equal((await server.call("PUT", "/profile", { ...more, display_name, website: pattern }, { cookie })).status, 422, pattern);
  }
});

test("auf der Seite bleibt jedes Muster Text", async () => {
  const { call } = await import("../../../web/static/js/plattform/api.js");
  /** Der Bau der Seite ohne ihren Text: jedes Element mit den Namen seiner Attribute. */
  const shape = () =>
    [...document.querySelectorAll("body *")].map((node) => `${node.localName} ${[...node.attributes].map((entry) => entry.name).sort()}`).join("\n");
  const show = async (text) => {
    const { display_name, revision } = await call("GET", "/profile");
    await call("PUT", "/profile", { display_name, revision, ...textsOf(text) });
    const page = await openPage("konto", { who: "beispiel-f", keep: true });
    assert.ok(page.text().includes(text.replace(/\s+/g, " ")), `${text} steht nicht da`);
    return shape();
  };
  await openPage("konto", { who: "beispiel-f" });
  const harmless = await show("Tätigkeit");
  for (const pattern of PATTERNS) {
    assert.ok((await show(pattern)) === harmless, `${pattern} verändert den Bau der Seite`);
    for (const link of document.querySelectorAll("main a[href]"))
      assert.match(link.getAttribute("href"), /^(?:\/|#|https:\/\/(?!fremd)|mailto:)/, pattern);
  }
});
