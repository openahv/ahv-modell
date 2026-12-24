// Die Seite «Vorträge» (/folien). Mit einem Code in der Adresse zeigt sie einen veröffentlichten Vortrag (/folien/K7M2QX).

import { startPage } from "../bausteine.js";
import { editDeck } from "./folien.js";
import { emptyDeck } from "./regeln.js";
import { loadOffers } from "./stand.js";
import { openPublished, publishedFrom } from "./veroeffentlicht.js";
import { beginWith, startBench } from "./werkbank.js";

const published = publishedFrom(location.pathname);
const page = await startPage("grafiken", { needs: published ? null : "member" });
if (page && published)
  await beginWith(
    page.place,
    "deck",
    async () => {},
    (place, { t }) => openPublished(published, { t, place }),
  );
else if (page)
  await beginWith(page.place, "deck", loadOffers, (place, { more: offers }) =>
    startBench({ ...page, place, kind: "deck", empty: emptyDeck, show: (host, setup) => editDeck(host, { ...setup, offers }) }),
  );
