// Zufall für Kennungen, Codes und geheime Links. Immer aus der sicheren Quelle des Systems, nie Math.random().

const PLAIN = "0123456789abcdefghjkmnpqrstvwxyz"; // 32 Zeichen, je 5 Bit
const CODE = "23456789ABCDEFGHJKMNPQRSTVWXYZ"; // ohne 0, O, 1, I, L, U, die man am Telefon verwechselt

const bytes = (count) => crypto.getRandomValues(new Uint8Array(count));

// Zahl von 0 bis unter `limit`, alle gleich wahrscheinlich: Was über das letzte ganze Vielfache hinausgeht, wird neu gezogen.
function below(limit) {
  const top = Math.floor(2 ** 32 / limit) * limit;
  for (;;) {
    const value = crypto.getRandomValues(new Uint32Array(1))[0];
    if (value < top) return value % limit;
  }
}

export const random = {
  /** Kennung mit 130 Bit für Konto, Dokument, Notiz. 26 Zeichen, dieselbe Form wie im Browser. */
  id: () => Array.from(bytes(26), (byte) => PLAIN[byte & 31]).join(""),
  /** Sechs Zeichen für eine öffentliche Adresse, zum Beispiel K7M2QX. Kein Geheimnis. Der Aufrufer zieht neu, wenn es sie schon gibt. */
  code: () => Array.from({ length: 6 }, () => CODE[below(CODE.length)]).join(""),
  /** Geheimer Text mit 192 Bit für Links und Sitzungen. 32 Zeichen, geht in jede Adresse. */
  token: () =>
    btoa(String.fromCharCode(...bytes(24)))
      .replaceAll("+", "-")
      .replaceAll("/", "_"),
  /** Ziffern, zum Beispiel sechs für den Code in einer Mail. */
  digits: (count) => Array.from({ length: count }, () => below(10)).join(""),
  /** Ganze Zahl von `from` bis und mit `to`. */
  int: (from, to) => from + below(to - from + 1),
};
