// Startseite: drei ausgeloste Vorschläge ab Stufe 3. Kommt nach drei Sekunden nichts, bleibt der Abschnitt weg, und niemand merkt etwas (W-35).

import { ApiError } from "./api.js";
import { announce, errorText } from "./bausteine.js";
import { showCards } from "./vorschlaege/karten.js";

const section = document.getElementById("p-cards");
const place = document.getElementById("p-cards-place");

let busy = false;
async function draw(lot = null) {
  if (busy) return; // ein zweiter Klick brächte auch nur irgendein Los
  busy = true;
  const count = await showCards(place, { count: 3, lot }).finally(() => {
    busy = false;
  });
  if (count) section.hidden = false;
  else if (!section.hidden) announce(errorText(new ApiError("offline"))); // die Karten von vorhin bleiben stehen
}

document.getElementById("p-cards-again").addEventListener("click", () => draw(1 + (crypto.getRandomValues(new Uint16Array(1))[0] % 9999)));
draw();
