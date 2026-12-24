// Die Seite «Vorträge» (/folien). Mit einem Code in der Adresse zeigt sie einen veröffentlichten Vortrag (/folien/K7M2QX).

import { startPage } from "../bausteine.js";
import { loadData } from "../daten.js";
import { editDeck } from "./folien.js";
import { emptyDeck, offersOf } from "./regeln.js";
import { loadOffer } from "./stand.js";
import { openPublished, publishedFrom } from "./veroeffentlicht.js";
import { startBench, wordsFor } from "./werkbank.js";

const published = publishedFrom(location.pathname);
const page = await startPage("grafiken", { needs: published ? null : "member" });
if (page && published) await openPublished(published, { t: await wordsFor("deck"), place: page.place });
else if (page) {
  const [offer, { model }] = await Promise.all([loadOffer(), loadData("laeufe")]);
  const offers = offersOf(offer, { from: model.base_year, to: model.last_year });
  await startBench({ ...page, kind: "deck", empty: emptyDeck, show: (host, setup) => editDeck(host, { ...setup, offers }) });
}
