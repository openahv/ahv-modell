// Richtet den Speicher für die Kopien ein und prüft auf dem echten Konto, ob seine Sperre wirklich hält. Versprochen ist viel, darum probiert dieser
// Befehl selbst zu löschen und die Sperre zu verkürzen. Beides muss scheitern.

import { createHash } from "node:crypto";
import { LOCKED_DAYS } from "../src/kern/sicherung.js";
import { s3Storage } from "../src/plattform/ablage.js";
import { clock, random, secret } from "../src/plattform/index.js";
import { Refused } from "./abbruch.js";

const xml = (text) => new TextEncoder().encode(text.replace(/\n\s*/g, ""));
const withMd5 = (body) => ({ body, headers: { "content-md5": createHash("md5").update(body).digest("base64") } });

// Nach der Sperre markiert der Speicher eine Kopie als gelöscht, einen Tag später ist sie ganz weg. Er rundet beide Male auf ganze Tage auf.
const LIFECYCLE = `<LifecycleConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/">
  <Rule><ID>kopien</ID><Filter><Prefix></Prefix></Filter><Status>Enabled</Status>
    <Expiration><Days>${LOCKED_DAYS}</Days></Expiration>
    <NoncurrentVersionExpiration><NoncurrentDays>1</NoncurrentDays></NoncurrentVersionExpiration></Rule>
  <Rule><ID>marken</ID><Filter><Prefix></Prefix></Filter><Status>Enabled</Status>
    <Expiration><ExpiredObjectDeleteMarker>true</ExpiredObjectDeleteMarker></Expiration></Rule>
</LifecycleConfiguration>`;
const LOCK = `<ObjectLockConfiguration xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><ObjectLockEnabled>Enabled</ObjectLockEnabled>
  <Rule><DefaultRetention><Mode>COMPLIANCE</Mode><Days>${LOCKED_DAYS}</Days></DefaultRetention></Rule></ObjectLockConfiguration>`;

const fieldOf = (text, name) => new RegExp(`<${name}>([^<]*)</${name}>`).exec(text)?.[1] ?? "";

export const commands = {
  "ablage-einrichten": {
    needs: ["OPENAHV_ABLAGE", "OPENAHV_ABLAGE_KENNUNG", "OPENAHV_ABLAGE_SCHLUESSEL"],
    offline: true,
    what: "legt den Speicher für die Kopien an, mit Sperre, und prüft, ob sie hält. Zweimal ausführen schadet nicht",
    async run({ say }) {
      const address = secret("OPENAHV_ABLAGE");
      if (!address.startsWith("https://")) throw new Refused("OPENAHV_ABLAGE ist keine Adresse mit https://");
      const place = s3Storage({ address, id: secret("OPENAHV_ABLAGE_KENNUNG"), key: secret("OPENAHV_ABLAGE_SCHLUESSEL") });
      const made = await place.send("PUT", "", { headers: { "x-amz-bucket-object-lock-enabled": "true" }, expected: [409] });
      say(made.status === 409 ? "Den Speicher gibt es schon." : "Speicher angelegt, mit Sperre.");
      await place.send("PUT", "/?object-lock", withMd5(xml(LOCK)));
      await place.send("PUT", "/?lifecycle", withMd5(xml(LIFECYCLE)));
      say(`Eingestellt: ${LOCKED_DAYS} Tage gesperrt, danach löscht der Speicher selbst.`);

      const name = `probe/${random.id()}`;
      const body = new TextEncoder().encode("Probe");
      await place.put(name, body, { lockedUntil: clock.plus({ days: 1 }) });
      const version = fieldOf(await (await place.send("GET", `/?versions&prefix=${encodeURIComponent(name)}`)).text(), "VersionId");
      if (!version) throw new Refused("Der Speicher führt keine Fassungen. Ohne sie hält auch die Sperre nicht.");
      const at = `versionId=${encodeURIComponent(version)}`;
      const shorter = `<Retention xmlns="http://s3.amazonaws.com/doc/2006-03-01/"><Mode>COMPLIANCE</Mode><RetainUntilDate>${clock.plus({ minutes: 1 })}</RetainUntilDate></Retention>`;
      const refused = { expected: [400, 403, 409] };
      const attempts = {
        "Löschen trotz Sperre": () => place.send("DELETE", `/${name}?${at}`, refused),
        "Sperre verkürzen": () => place.send("PUT", `/${name}?retention&${at}`, { ...withMd5(xml(shorter)), ...refused }),
      };
      for (const [what, attempt] of Object.entries(attempts)) {
        if ((await attempt()).ok) throw new Refused(`${what}: Es ging, und das darf nicht sein. Diesen Speicher bitte nicht benutzen.`);
        say(`${what}: abgelehnt, so soll es sein.`);
      }
      if (new TextDecoder().decode((await place.get(name)) ?? new Uint8Array()) !== "Probe")
        throw new Refused("Die Probe kam nicht unverändert zurück.");
      say("Lesen: unverändert. Der Speicher ist bereit.");
    },
  },
};
