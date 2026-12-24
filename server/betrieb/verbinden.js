// Verbindet einen Befehl mit den Datenbanken: auf diesem Laptop, in der Testumgebung oder auf der echten Seite. Danach läuft derselbe Code wie auf dem
// Server. Zur Testumgebung und zur echten Seite kommt nur, wer sich vorher mit «npx wrangler login» angemeldet hat.

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflareEnvironment } from "../src/plattform/cloudflare.js";
import { nodeEnvironment } from "../src/plattform/node.js";

const SERVER = fileURLToPath(new URL("../", import.meta.url));
const LOCAL = join(SERVER, ".lokal"); // hier legt auch «npm run dev» alles ab
const LOCAL_HOST = "localhost:8140";

/** Die Einstellungen einer Umgebung aus wrangler.jsonc. */
export function settingsOf(where) {
  const all = JSON.parse(readFileSync(join(SERVER, "wrangler.jsonc"), "utf8").replace(/^\s*\/\/.*$/gm, ""));
  return where === "test" ? all.env.test : all;
}

/**
 * @param {"lokal" | "test" | "echt"} where
 * @returns {Promise<{ environment: object, folder: string | null, close: () => Promise<void> }>} folder: wo auf diesem Laptop alles liegt
 */
export async function connect(where) {
  if (where === "lokal") {
    const site = fileURLToPath(new URL("../../web/dist", import.meta.url));
    const environment = nodeEnvironment({ site, stage: 3, platform: "on", host: LOCAL_HOST, fresh: false, memory: false });
    return { environment, folder: LOCAL, close: async () => {} };
  }
  const { d1_databases, vars } = settingsOf(where);
  if (d1_databases.some((entry) => /^0{8}-/.test(entry.database_id))) throw new Error("In wrangler.jsonc fehlen noch die Kennungen der Datenbanken");
  const { getPlatformProxy } = await import("wrangler");
  const folder = mkdtempSync(join(tmpdir(), "openahv-befehl-"));
  const configPath = join(folder, "wrangler.json");
  const databases = d1_databases.map(({ migrations_dir: _dir, ...entry }) => ({ ...entry, remote: true }));
  writeFileSync(configPath, JSON.stringify({ name: "openahv-befehl", compatibility_date: "2026-12-01", vars, d1_databases: databases }));
  const { env, dispose } = await getPlatformProxy({ configPath, persist: false });
  return {
    environment: cloudflareEnvironment({ ...env, OPENAHV_PLATTFORM: "an", FILES: null, BRAKE: null }),
    folder: null,
    async close() {
      await dispose();
      rmSync(folder, { recursive: true, force: true });
    },
  };
}
