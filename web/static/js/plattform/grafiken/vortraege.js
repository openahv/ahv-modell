// Die Seite «Vorträge» (/folien). Mit einem Code in der Adresse zeigt sie einen veröffentlichten Vortrag (/folien/K7M2QX). Mit «#vorschlaege=…» fragt sie, in
// welchen Vortrag diese Vorschläge sollen.

import { el, startPage } from "../bausteine.js";
import { editDeck } from "./folien.js";
import { emptyDeck } from "./regeln.js";
import { loadOffers } from "./stand.js";
import { addSlide, chooseDeck, forUnconfirmed, proposalSlide, tellVisitors, wantedFrom } from "./uebernehmen.js";
import { openPublished, publishedFrom } from "./veroeffentlicht.js";
import { beginWith, startBench, wordsFor } from "./werkbank.js";

const published = publishedFrom(location.pathname);
const page = await startPage("grafiken", { needs: published ? null : "member" });

/** Die eigenen Vorträge. @param {string[]} wanted Vorschläge, die in einen davon sollen */
async function showOwn(place, { t, more: offers }, wanted) {
  const { member } = page;
  let waiting = null; // die Folie, die noch in den gewählten Vortrag kommt
  // Einem gesperrten Konto gibt der Server keinen Vortrag heraus. Dann sagt es die Liste
  if (wanted.length && member.can.includes("save")) {
    const host = el("div", {});
    place.append(host);
    const target = await chooseDeck(host, { t, wanted });
    waiting = { target, slide: proposalSlide(t, wanted, offers) };
    history.replaceState(null, "", `#${target}`); // Wer neu lädt oder zurückgeht, soll die Folie nicht ein zweites Mal bekommen
  }
  const about = forUnconfirmed(t, member);
  const bench = el("div", {});
  place.replaceChildren(...[about, bench].filter(Boolean));
  await startBench({
    ...page,
    place: bench,
    kind: "deck",
    empty: emptyDeck,
    show(host, setup) {
      const { draft, isWritable } = setup;
      let first = null;
      if (waiting && ["neu", draft.id].includes(waiting.target) && isWritable()) first = addSlide(t, draft, waiting.slide);
      waiting = null;
      return editDeck(host, { ...setup, offers, first });
    },
  });
}

if (page && published)
  await beginWith(
    page.place,
    "deck",
    async () => {},
    (place, { t }) => openPublished(published, { t, place }),
  );
else if (page) await beginWith(page.place, "deck", loadOffers, (place, loaded) => showOwn(place, loaded, wantedFrom(location.hash)));
else tellVisitors(document.querySelector("[data-platz]"), await wordsFor("deck"));
