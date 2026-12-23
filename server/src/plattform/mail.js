// Mails verschicken. Die Form des Aufrufs steht fest, den echten Versand baut der Baustein «konten».
//
//   await mail.send({ to: "a@beispiel.test", template: "code", data: { code: "123456" } });
//
// Eine Vorlage ist reiner Text, ohne Bild und ohne Zählung. In Tests und auf dem Laptop landet die Mail in einem Postfach im Speicher.

/** Nachgestellter Versand: `box` enthält alles, was hinausgegangen wäre. `fail` lässt den nächsten Versand scheitern. */
export function fakeMail() {
  const box = [];
  const fake = {
    box,
    fail: null,
    async send({ to, template, data = {} }) {
      if (typeof to !== "string" || !to.includes("@")) throw new TypeError("Mail ohne Adresse");
      if (typeof template !== "string" || !template) throw new TypeError("Mail ohne Vorlage");
      if (fake.fail) throw fake.fail;
      box.push({ to, template, data });
    },
  };
  return fake;
}
