// Packt Text für die nächtliche Kopie. Das eingebaute CompressionStream packt etwas besser, rechnet aber siebenmal so lange, und in einem Lauf hat der
// Server nur fünf Sekunden Rechenzeit. Gemessen mit tests/messen/kopie.js.

import { gzipSync } from "node:zlib";

/** @param {Uint8Array} bytes @returns {Uint8Array} gzip, lesbar mit DecompressionStream und jedem anderen Programm */
export const pack = (bytes) => new Uint8Array(gzipSync(bytes, { level: 1 }));
