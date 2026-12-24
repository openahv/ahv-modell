// Die Seite «Eigene Grafiken» (/grafik). Mit einem Code in der Adresse zeigt sie eine veröffentlichte Grafik (/grafik/K7M2QX).

import { startPage } from "../bausteine.js";
import { loadData } from "../daten.js";
import { editChart } from "./bearbeiten.js";
import { siteAddress } from "./mitnehmen.js";
import { emptyChart, offersOf } from "./regeln.js";
import { loadOffer } from "./stand.js";
import { openPublished, publishedFrom } from "./veroeffentlicht.js";
import { startBench, wordsFor } from "./werkbank.js";

const published = publishedFrom(location.pathname);
const page = await startPage("grafiken", { needs: published ? null : "member" });
if (page && published) await openPublished(published, { t: await wordsFor("chart"), place: page.place });
else if (page) {
  const [offer, { model }] = await Promise.all([loadOffer(), loadData("laeufe")]);
  const offers = offersOf(offer, { from: model.base_year, to: model.last_year });
  await startBench({
    ...page,
    kind: "chart",
    empty: emptyChart,
    show: (host, { t, draft, member, isWritable }) =>
      editChart(host, {
        t,
        offers,
        author: member.name,
        address: siteAddress("/grafiken"),
        isWritable,
        content: () => draft.content,
        title: () => draft.title,
        change: (edit, more) => draft.change((now) => edit(now.draft), more),
      }),
  });
}
