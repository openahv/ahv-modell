// Die Seite «Vorträge» (/folien). Mit einem Code in der Adresse zeigt sie einen veröffentlichten Vortrag (/folien/K7M2QX).

import { startPage } from "../bausteine.js";
import { editDeck } from "./folien.js";
import { emptyDeck } from "./regeln.js";
import { loadOffers } from "./stand.js";
import { openPublished, publishedFrom } from "./veroeffentlicht.js";
import { startBench, wordsFor } from "./werkbank.js";

const published = publishedFrom(location.pathname);
const page = await startPage("grafiken", { needs: published ? null : "member" });
if (page && published) await openPublished(published, { t: await wordsFor("deck"), place: page.place });
else if (page) {
  const offers = await loadOffers();
  await startBench({ ...page, kind: "deck", empty: emptyDeck, show: (host, setup) => editDeck(host, { ...setup, offers }) });
}
