// Liest wrangler.jsonc ohne fremdes Paket. Kommentare stehen dort nur auf eigenen Zeilen.

import { readFileSync } from "node:fs";

export const readConfig = () =>
  JSON.parse(
    readFileSync(new URL("../../wrangler.jsonc", import.meta.url), "utf8")
      .split("\n")
      .filter((line) => !/^\s*\/\//.test(line))
      .join("\n"),
  );
