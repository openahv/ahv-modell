// Was sich an einer Domain ablesen lässt: Gehört sie zu einem Anbieter privater Postfächer? Sieht sie einer bekannten täuschend ähnlich?
// Entscheiden tut ein Mensch. Diese Datei zeigt nur, worauf er schauen soll, und merkt sich, was er schon angesehen hat.

import { db } from "../plattform/index.js";

// Bei diesen bekommt jede und jeder ein Postfach. Die Endung ist egal, «gmx.ch» und «gmx.net» sind dasselbe.
const PRIVATE_NAMES = new Set(
  `gmail googlemail outlook hotmail live msn yahoo ymail rocketmail icloud gmx protonmail proton tutanota tuta aol yandex zoho posteo fastmail hushmail
  bluewin bluemail hispeed sunrise swissonline quickline besonet netplus vtxmail vtxnet tele2 freesurf green bluenet solnet cybernet
  t-online freenet arcor kabelmail vodafone wanadoo laposte libero tiscali virgilio alice mailbox mailinator guerrillamail 10minutemail trashmail
  yopmail temp-mail tempmail sharklasers dispostable maildrop getnada mailnesia moakt einrot`.split(/\s+/),
);
const PRIVATE_DOMAINS = new Set(
  "web.de mail.com mail.ru mail.de email.com me.com mac.com pm.me ik.me ikmail.com etik.com hey.com qq.com 163.com inbox.lv orange.fr free.fr sfr.fr".split(
    " ",
  ),
);

// Bekannte Adressen, die sich jemand mit einer ähnlichen ausleihen könnte
const FAMILIAR = `admin.ch parl.ch bundesrat.ch bsv.admin.ch ahv-iv.ch zas.admin.ch compenswiss.ch snb.ch finma.ch
  ethz.ch epfl.ch uzh.ch unibe.ch unibas.ch unisg.ch unilu.ch unifr.ch unige.ch unil.ch unine.ch usi.ch zhaw.ch fhnw.ch bfh.ch hslu.ch ost.ch hes-so.ch supsi.ch kof.ethz.ch
  avenir-suisse.ch economiesuisse.ch sgv-usam.ch arbeitgeber.ch sgb.ch travailsuisse.ch unia.ch syna.ch kaufmaennischer-verband.ch vpod.ch
  svp.ch sp-ps.ch fdp.ch die-mitte.ch gruene.ch grunliberale.ch evppev.ch edu-schweiz.ch
  asip.ch vorsorgeforum.ch prosenectute.ch caritas.ch sozialalliance.ch sodk.ch kdk.ch
  srf.ch nzz.ch tagesanzeiger.ch tamedia.ch ringier.ch rts.ch rsi.ch swissinfo.ch watson.ch republik.ch woz.ch
  swisslife.ch axa.ch zurich.ch helvetia.ch baloise.ch mobiliar.ch vita.ch pax.ch ubs.com raiffeisen.ch zkb.ch migros.ch coop.ch swisscom.ch sbb.ch post.ch`
  .split(/\s+/)
  .filter(Boolean);

const TWO_PART = /\.(?:co|ac|gov|org|com|net|edu)\.[a-z]{2}$/; // «uni.ac.uk» hat drei Teile, nicht zwei

/** Der Teil, den man kauft: aus «www.ivw.unisg.ch» wird «unisg.ch». */
export function rootOf(host) {
  const labels = host.toLowerCase().split(".");
  return labels.slice(TWO_PART.test(host.toLowerCase()) ? -3 : -2).join(".");
}

/** Bekommt dort jede und jeder ein Postfach? */
export function isPrivateMail(domain) {
  const root = rootOf(domain);
  return PRIVATE_DOMAINS.has(root) || PRIVATE_NAMES.has(root.split(".")[0]);
}

/** Wie viele Zeichen muss man ändern, damit aus a b wird? Zwei vertauschte zählen als eines. */
export function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i += 1) {
    rows[i] = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1);
    }
  }
  return rows[a.length][b.length];
}

/**
 * Eine bekannte Domain, der diese täuschend ähnlich sieht, oder null: «unisg.com», «uni-sg.ch», «un1sg.ch», «ethz-zuerich.ch», «xn--…».
 * @param {string[]} [confirmed] Domains, die das Team schon angesehen hat
 */
export function lookalikeOf(host, confirmed = []) {
  const root = rootOf(host);
  const known = [...new Set([...FAMILIAR.map(rootOf), ...confirmed.map(rootOf)])];
  if (known.includes(root)) return null;
  const label = root.split(".")[0];
  const plain = label.replace(/-/g, "");
  for (const other of known) {
    const name = other.split(".")[0];
    const near = name.length >= 8 ? 2 : name.length >= 4 ? 1 : 0;
    if (plain === name.replace(/-/g, "") || (near > 0 && distance(plain, name.replace(/-/g, "")) <= near)) return other;
    if (label.split("-").includes(name)) return other; // «uzh-mail.ch»
    if (`.${host}.`.includes(`.${other}.`)) return other; // «uzh.ch.beispiel.com»
  }
  return null;
}

/** Eine Domain mit fremden Buchstaben, geschrieben als «xn--…». Dahinter kann ein kyrillisches «а» stehen. */
export const hasForeignLetters = (host) => host.split(".").some((label) => label.startsWith("xn--"));

/**
 * Zu welcher Domain gehört die Organisation hinter einem Beleg? Ein Postfach zählt nur bei genau derselben Domain, denn bei «student.beispiel.ch» bekommen
 * andere eines als bei «beispiel.ch». Bei einer Seite genügt der gekaufte Teil.
 */
export const organisationDomain = ({ method, proof_domain }) => (method === "org_email" ? proof_domain : rootOf(proof_domain));

/** Hat das Team diese Domain schon angesehen? */
export const knownOrganisation = (proof) =>
  db.one("SELECT domain, organisation AS name, audience, staff_page, checked_at FROM org_domain WHERE domain = ?", organisationDomain(proof));
