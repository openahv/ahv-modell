// Die Seite «Eigene Grafiken» (/grafik). Mit einem Code in der Adresse zeigt sie eine veröffentlichte Grafik (/grafik/K7M2QX).

import { startPage } from "../bausteine.js";
import { editChart } from "./bearbeiten.js";
import { siteAddress } from "./mitnehmen.js";
import { emptyChart } from "./regeln.js";
import { loadOffers } from "./stand.js";
import { openPublished, publishedFrom } from "./veroeffentlicht.js";
import { tellVisitors } from "./uebernehmen.js";
import { beginWith, startBench, wordsFor } from "./werkbank.js";

const published = publishedFrom(location.pathname);
const page = await startPage("grafiken", { needs: published ? null : "member" });
if (page && published)
  await beginWith(
    page.place,
    "chart",
    async () => {},
    (place, { t }) => openPublished(published, { t, place }),
  );
else if (page)
  await beginWith(page.place, "chart", loadOffers, (place, { more: offers }) =>
    startBench({
      ...page,
      place,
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
    }),
  );
else tellVisitors(document.querySelector("[data-platz]"), await wordsFor("chart"));
