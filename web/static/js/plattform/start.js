// Startseite: drei ausgeloste Vorschläge ab Stufe 3. Kommt nach drei Sekunden nichts, bleibt der Abschnitt weg, und niemand merkt etwas (W-35).

import { showCards } from "./vorschlaege/karten.js";

const section = document.getElementById("p-cards");
const place = document.getElementById("p-cards-place");

const show = async (options = {}) => {
  section.hidden = (await showCards(place, { count: 3, ...options })) === 0;
};

document.getElementById("p-cards-again").addEventListener("click", () => show({ lot: 1 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9999) }));
show();
