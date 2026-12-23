// VORLÄUFIG (131): findet nie einen Unterschied.

/**
 * Vergleicht einen Lauf im Rechner mit der Zahl, die zu einem veröffentlichten Vorschlag abgelegt ist, und zeigt einen Unterschied an. Der
 * Arbeitsplatz ruft es bei «Selbst weiterrechnen» auf.
 * @param {string} code Kennung des Vorschlags, zum Beispiel «K7M2QX»
 * @param {object} run Lauf mit der unveränderten Einstellung des Vorschlags (Form Run)
 * @returns {Promise<{ same: boolean, stored: object | null }>}
 */
export async function compareWithStored(_code, _run) {
  return { same: true, stored: null };
}
