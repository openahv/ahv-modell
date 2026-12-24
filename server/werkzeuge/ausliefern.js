// Liefert Seite und Server zusammen aus. Das tut nur ein Mensch mit dem Konto bei Cloudflare, nie eine KI.
//
//   npm run ausliefern -- --probe           nur prüfen und packen, lädt nichts hoch und braucht kein Konto
//   npm run ausliefern -- test --stufe 2    die geschützte Testumgebung, dort ist die Plattform immer an
//   npm run ausliefern                      die echte Seite, mit Schalter und Stufe aus web/site.yaml
//
// Schalter und Stufe gelten für die gebaute Seite und für den Server. Damit nie das eine offen ist und das andere zu, liest dieses Werkzeug beide
// an derselben Stelle und liefert nur aus, was dazu passt.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { parse } from "yaml";

const NOT_YET = /^0{8}-/; // Kennung einer Datenbank, die es noch nicht gibt
const PREVIEW = /^(?:attrappe|vorschau|beispiele)\b/; // der nachgestellte Server und die erfundenen Personen

/**
 * Was ausgeliefert würde und was dagegen spricht.
 * @param {{ target: "echt" | "test", stage?: string, site: object, page: string | null, scripts: string[], stand: object | null, head: string, changed: boolean, databases: { database_id: string }[], address: string }} facts
 *   site: web/site.yaml. page: die gebaute Startseite. scripts: was in js/plattform/ der gebauten Seite liegt. stand: daten/stand.json der gebauten Seite.
 *   head: Commit des Repos. address: unter welcher Adresse der Server antwortet, sie steht auch in seinen Mails
 * @returns {{ mode: string, stage: string, problems: string[], missing: string[] }} missing: was erst ein Konto braucht, eine Probe geht trotzdem
 */
export function planOf({ target, stage, site, page, scripts, stand, head, changed, databases, address }) {
  const mode = target === "test" ? "an" : site.plattform;
  const chosen = target === "test" ? (stage ?? "3") : String(site.plattform_stufe);
  const problems = [];
  if (target === "echt" && stage) problems.push("Die Stufe der echten Seite steht in web/site.yaml, nicht hier.");
  if (!["1", "2", "3"].includes(chosen)) problems.push(`Die Stufe ${chosen} gibt es nicht, nur 1, 2 oder 3.`);
  if (!["aus", "an"].includes(mode)) problems.push(`Ausliefern lässt sich nur «aus» oder «an», nicht «${mode}».`);
  if (page === null) problems.push("Es gibt noch keine gebaute Seite. Zuerst: uv run python web/build.py");
  else {
    const [, built = "aus", builtStage = ""] = /<body [^>]*data-plattform="([a-z]+)" data-stufe="(\d)"/.exec(page) ?? [];
    if (built !== mode || (mode === "an" && builtStage !== chosen))
      problems.push(
        `Die gebaute Seite steht auf «${built}» ${builtStage}, ausgeliefert würde «${mode}» ${mode === "an" ? chosen : ""}. Bitte neu bauen.`,
      );
    if (stand.commit !== head || stand.changed) problems.push("Die gebaute Seite ist älter als der Stand des Repos. Bitte neu bauen.");
    const foreign = mode === "aus" ? scripts : scripts.filter((name) => PREVIEW.test(name));
    if (foreign.length) problems.push(`In der gebauten Seite liegt, was dort nicht hingehört: ${foreign.slice(0, 3).join(", ")}. Bitte neu bauen.`);
  }
  if (changed) problems.push("Im Repo liegen Änderungen, die nicht festgehalten sind. Zuerst committen.");
  const named = new URL(site.site_url).host;
  if (target === "echt" && mode === "an" && named !== address)
    problems.push(`In den Bildern steht ${named} (site_url in web/site.yaml), in den Mails ${address} (OPENAHV_ADRESSEN in server/wrangler.jsonc).`);
  const missing = databases.some((entry) => NOT_YET.test(entry.database_id)) ? ["Die Kennungen der Datenbanken fehlen noch in wrangler.jsonc."] : [];
  return { mode, stage: chosen, problems, missing };
}

/** Die Angaben für `wrangler deploy`. */
export const argumentsFor = ({ target, mode, stage, probe }) => [
  "deploy",
  `--env=${target === "test" ? "test" : ""}`,
  "--strict",
  "--var",
  `OPENAHV_PLATTFORM:${mode}`,
  "--var",
  `OPENAHV_STUFE:${stage}`,
  ...(probe ? ["--dry-run", "--outdir", probe] : []),
];

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { probe: { type: "boolean", default: false }, stufe: { type: "string" } },
  });
  const target = positionals[0] ?? "echt";
  if (!["echt", "test"].includes(target) || positionals.length > 1) {
    console.error("Es gibt nur «test» und, ohne Angabe, die echte Seite.");
    return 1;
  }
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
  const read = (name) => (existsSync(join(root, name)) ? readFileSync(join(root, name), "utf8") : null);
  const scripts = join(root, "web/dist/js/plattform");
  const settings = JSON.parse(read("server/wrangler.jsonc").replace(/^\s*\/\/.*$/gm, ""));
  const stand = read("web/dist/daten/stand.json");
  const { vars, d1_databases: databases } = target === "test" ? settings.env.test : settings;
  const plan = planOf({
    target,
    stage: values.stufe,
    site: parse(read("web/site.yaml")),
    page: read("web/dist/index.html"),
    scripts: existsSync(scripts) ? readdirSync(scripts) : [],
    stand: stand && JSON.parse(stand),
    head: git("rev-parse", "HEAD"),
    changed: git("status", "--porcelain", "--untracked-files=no") !== "",
    databases,
    address: vars.OPENAHV_ADRESSEN.split(",")[0].trim(),
  });
  const against = values.probe ? plan.problems : [...plan.problems, ...plan.missing];
  if (against.length) {
    console.error(`Nicht ausgeliefert:\n- ${against.join("\n- ")}`);
    return 1;
  }
  const probe = values.probe ? mkdtempSync(join(tmpdir(), "openahv-probe-")) : null;
  console.log(
    `${probe ? "Probe" : "Ausliefern"}: ${target === "test" ? "Testumgebung" : "echte Seite"}, Plattform «${plan.mode}», Stufe ${plan.stage}`,
  );
  const tool = fileURLToPath(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url));
  const done = spawnSync(process.execPath, [tool, ...argumentsFor({ target, ...plan, probe })], {
    cwd: fileURLToPath(new URL("../", import.meta.url)),
    env: { ...process.env, WRANGLER_SEND_METRICS: "false" },
    stdio: "inherit",
  });
  return done.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = main();
