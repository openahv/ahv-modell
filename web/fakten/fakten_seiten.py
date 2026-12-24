"""The pages of the charts as HTML, their tables and the library. Only words and markup, no numbers.

Every sentence of the interface stands in ``web/texts/<language>/plattform/`` (``grafiken.yaml``,
``bau/grafiken.yaml``), every sentence about one chart in ``web/fakten/<name>.yaml``. A page works
without JavaScript: the picture stands in it, tables and files are plain links. The script of the
page only adds what needs a browser: reading off a year, pictures as PNG and copying.
"""

from __future__ import annotations

import re
from collections.abc import Iterable, Iterator, Mapping
from dataclasses import dataclass
from datetime import date
from html import escape
from pathlib import Path
from typing import Any

from fakten_daten import Chart, FactError, Origin, Sources, table_file, table_rows

GROUPS = (
    "wer-zahlt-wer-bezieht",
    "was-zahle-ich-ein",
    "was-bekomme-ich",
    "reicht-das-geld",
    "wie-viele-sind-wir",
    "wie-geht-es-weiter",
    "was-braucht-es",
)
"""The themes of the library in their order."""

REPO_URL = "https://github.com/openahv/ahv-modell/blob/main/"
"""Where the tables with the cell of every value stand."""


@dataclass(frozen=True)
class Texts:
    """The sentences of the interface."""

    entries: Mapping[str, str]

    def __call__(self, key: str, **values: object) -> str:
        """The sentence of a key with its values, escaped for HTML."""
        if key not in self.entries:
            raise FactError(f"der Text «{key}» fehlt in grafiken.yaml")
        return escape(fill(self.entries[key], values), quote=False)


def fill(sentence: str, values: Mapping[str, object]) -> str:
    """Put values into a sentence; two full stops in a row become one (as ``texte.js`` does)."""
    filled = re.sub(r"\{([a-z_]+)\}", lambda m: str(values.get(m[1], m[0])), sentence)
    return re.sub(r"\.\.(?!\.)", ".", filled)


def day(value: date) -> str:
    """``2026-12-03`` as «3.12.2026»."""
    return f"{value.day}.{value.month}.{value.year}"


def bare(link: str) -> str:
    """An address as it stands in a picture, without ``https://``."""
    return link.removeprefix("https://").removeprefix("www.").rstrip("/")


def kept(name: str) -> str:
    """The name of a source with the number of its table in one piece: «T 13.04.01.01»."""
    return re.sub(r"\b(T|AHV|VW|IV) (?=\d)", "\\1\u00a0", name)


def label_of(origin: Origin) -> str:
    """How the source calls a quantity."""
    rows = table_rows(origin.table)
    return next(str(row["label"]) for row in rows if row["quantity"] == origin.quantity)


def formula_of(value: str, labels: Mapping[str, str]) -> str:
    """An expression in words: «100 × Total Ausgaben ÷ Bruttoinlandprodukt»."""
    words = re.sub(
        r"([a-z][a-z0-9_]*)(?:\[(\d{4})\])?",
        lambda m: f"«{labels[m[1]]}»" + (f" im Jahr {m[2]}" if m[2] else ""),
        value,
    )
    return words.replace("*", "×").replace("/", "÷").replace("-", "−")


@dataclass(frozen=True)
class View:
    """One chart with its drawn pictures, ready to be written as a page."""

    chart: Chart
    task: Mapping[str, Any]
    drawn: Mapping[str, Any]
    sources: Sources
    t: Texts

    @property
    def name(self) -> str:
        """The address of the chart."""
        return self.chart.fact.name

    @property
    def title(self) -> str:
        """The question the chart answers."""
        return self.chart.fact.content.title

    def badges(self, *, short: bool = False) -> str:
        """What kind of statement the picture is; ``short`` leaves the years out."""
        return "".join(
            f'<span class="p-badge p-badge-{kind}">'
            f"{self.t(f'etikett.{kind}') if short else escape(text, quote=False)}</span>"
            for kind, text in self.drawn["badges"]
        )

    def data(self) -> dict[str, Any]:
        """What the browser needs to draw this chart anywhere."""
        return {
            "name": self.name,
            "group": self.chart.fact.group,
            "content": self.drawn["content"],
            "values": self.task["values"],
            "about": self.drawn["about"],
            "sources": self.task["source_texts"],
            "as_of": self.task["as_of"],
            "computed": self.task["computed"],
            "address": self.task["address"],
        }

    def entry(self) -> dict[str, Any]:
        """The chart in the list of all charts."""
        return {
            "name": self.name,
            "group": self.chart.fact.group,
            "kinds": [kind for kind, _ in self.drawn["badges"]],
            "title": self.title,
            "statement": self.drawn["content"]["statement"],
            "measure": self.drawn["about"]["measure"],
            "see_also": list(self.chart.fact.about.see_also),
            "series": [
                {"id": entry["id"], "label": entry["label"], "unit": entry["unit"]}
                for entry in self.task["values"]["series"].values()
            ],
        }

    # ---- table ---------------------------------------------------------------------------

    def table(self) -> str:
        """The same numbers on the page, the newest year first."""
        head = "".join(f'<th scope="col">{escape(text)}</th>' for text in self.drawn["headings"])
        rows = []
        for year, *cells in self.drawn["rows"]:
            shown = "".join(
                f"<td>{self.t('tabelle.keine_zahl') if cell is None else escape(cell)}</td>"
                for cell in cells
            )
            rows.append(f'<tr><th scope="row">{escape(year)}</th>{shown}</tr>')
        label = self.t("tabelle.name", frage=self.title).replace('"', "&quot;")
        return (
            f'<div class="gf-scroll" role="region" tabindex="0" aria-label="{label}">'
            f"<table><thead><tr>{head}</tr></thead><tbody>{''.join(rows)}</tbody></table></div>"
        )

    # ---- page ----------------------------------------------------------------------------

    def plot(self) -> str:
        """The drawing in two widths; the style sheet shows the one that fits."""
        parts = []
        for width in ("wide", "narrow"):
            drawing = self.drawn["plots"][width]
            names = [
                f'<li><i class="gf-dot gf-c-{entry["colour"].removeprefix("#")}"></i>'
                f"{escape(entry['label'])}</li>"
                for entry in drawing["legend"]
            ]
            names += [f'<li><i class="gf-rule"></i>{escape(text)}</li>' for text in drawing["left"]]
            legend = f'<ul class="gf-legend">{"".join(names)}</ul>' if names else ""
            parts.append(f'<div class="gf-{width}">{legend}{drawing["svg"]}</div>')
        return "".join(parts)

    def spelled_out(self, names: Iterable[str]) -> Iterator[str]:
        """Write the whole name of an office where it comes up for the first time."""
        new = ["BFS", "BSV"]
        for name in names:
            for office in [one for one in new if re.search(rf"\b{one}\b", name)]:
                name = re.sub(rf"\b{office}\b", self.t(f"amt.{office}"), name, count=1)
                new.remove(office)
            yield name

    def source_line(self) -> str:
        """The sources under the picture, each with its link."""
        named = [self.sources.texts[key] for key in self.chart.fact.about.sources]
        names = self.spelled_out(one.name for one in named)
        links = ". ".join(
            f'<a href="{escape(one.link)}" rel="noopener">{escape(kept(name), quote=False)}</a>'
            for one, name in zip(named, names, strict=True)
        )
        key = "bild.quellen" if len(named) > 1 else "bild.quelle"
        line = self.t(key, quellen="\0").replace("\0", links)
        note = self.drawn["about"]["note"]
        days = [("bild.abgerufen", self.task["as_of"]), ("bild.gerechnet", self.task["computed"])]
        dated = [self.t(key, datum=found) for key, found in days if found]
        return " ".join([f"{line}.", *dated, escape(note)]).strip()

    def reading(self) -> str:
        """How to read the chart and what is easily got wrong."""
        about = self.drawn["about"]
        kinds = {kind for kind, _ in self.drawn["badges"]}
        behind = "computed" if "computed" in kinds else "federal" if "federal" in kinds else "fact"
        if kinds == {"computed"}:
            behind = "model"
        blocks = [
            ("seite.lesen", f"<p>{escape(about['reading'], quote=False)}</p>"),
            ("seite.falsch", f"<p>{escape(about['misreading'], quote=False)}</p>"),
        ]
        if about["breaks"]:
            items = "".join(f"<li>{escape(b['text'], quote=False)}</li>" for b in about["breaks"])
            blocks.append(("seite.brueche", f"<ul>{items}</ul>"))
        blocks.append(("seite.wer", f"<p>{self.t(f'seite.wer_{behind}')}</p>"))
        return "".join(f"<div><h2>{self.t(key)}</h2>{body}</div>" for key, body in blocks)

    def calculation(self) -> str:
        """How the series are calculated from the figures of the sources."""
        lines = []
        for name, _ in self.chart.shown():
            text = self.chart.series[name].text
            if text.value.strip() in text.inputs:
                continue
            labels = {key: label_of(origin) for key, origin in text.inputs.items()}
            formula = escape(formula_of(text.value, labels), quote=False)
            lines.append(f"<li>{escape(text.label, quote=False)} = {formula}</li>")
        if not lines:
            return f"<p>{self.t('herkunft.unveraendert')}</p>"
        return f"<p>{self.t('herkunft.gerechnet')}</p><ul>{''.join(lines)}</ul>"

    def places(self, source: str) -> list[str]:
        """Where the newest value of every quantity of a source stands."""
        newest: dict[tuple[str, str], tuple[float, str]] = {}  # by its name and by the scenario
        for series in self.chart.series.values():
            for key, column in series.inputs.items():
                found = series.text.inputs[key]
                name = (label_of(found), found.latest().scenario)
                for year, (origin, place) in column.places.items():
                    if origin == source and year >= newest.get(name, (0, ""))[0]:
                        newest[name] = (year, place)
        for series, year in self.chart.borrowed:
            for key, column in series.inputs.items():
                origin, place = column.places.get(year, ("", ""))
                name = (label_of(series.text.inputs[key]), "actual")
                if origin == source and year >= newest.get(name, (0, ""))[0]:
                    newest[name] = (year, place)
        lines = [
            self.t("herkunft.stelle", was=label, jahr=f"{int(year)}", ort=place)
            for (label, _), (year, place) in newest.items()
        ]
        return list(dict.fromkeys(lines))

    def permission(self) -> str:
        """What a reader may do with the numbers, each permission once and in its own words."""
        named: dict[str, list[str]] = {}
        for key in self.chart.fact.about.sources:
            text = self.sources.texts[key]
            named.setdefault(text.permission, []).append(kept(text.name))
        parts = []
        for key, names in named.items():
            one = self.sources.permissions[key]
            which = self.t("herkunft.gilt_fuer", quellen=" und ".join(names))
            parts.append(
                f"<p>{f'{which} ' if len(named) > 1 else ''}{escape(one.plain, quote=False)}</p>"
            )
            parts += [
                f"<blockquote data-ohne-suche><p>«{escape(said.wording, quote=False)}»</p>"
                f'<p><a href="{escape(said.link)}" rel="noopener">'
                f"{escape(said.origin, quote=False)}</a></p></blockquote>"
                for said in (one, one.against)
                if said
            ]
        return "".join(parts)

    def origin(self) -> str:
        """Sources with file and place, the permission and the second sources."""
        items = []
        for key in self.chart.fact.about.sources:
            text = self.sources.texts[key]
            places = "".join(f"<li>{place}</li>" for place in self.places(key))
            if text.own:
                title, read = text.own, self.t("bild.gerechnet", datum=self.task["computed"])
            else:
                entry = self.sources.registry[key]
                title, day_read = entry.title, entry.retrieved
                read = self.t("herkunft.abgerufen", datum=day(day_read)) if day_read else ""
            items.append(
                f'<li><h3><a href="{escape(text.link)}" rel="noopener">'
                f"{escape(text.name, quote=False)}</a></h3>"
                f"<p>{escape(title, quote=False)}. {read}</p>"
                f"<ul>{places}</ul></li>"
            )
        second = sorted({check.source for check in self.chart.fact.checks})
        listed = "".join(f"<li>{escape(name, quote=False)}</li>" for name in second)
        tables = sorted(
            {
                origin.table
                for series in (*self.chart.series.values(), *(s for s, _ in self.chart.borrowed))
                for origin in series.text.origins()
            }
        )
        files = ", ".join(
            f'<a href="{REPO_URL}{table_file(table)}" rel="noopener">{Path(table).name}.csv</a>'
            for table in tables
        )
        count, proof = len(self.chart.fact.checks), self.chart.fact.proof
        tested = f"<p>{escape(proof, quote=False)}</p>" if proof else ""
        if count:
            tested += f"<p>{self.t('herkunft.verglichen', anzahl=count)}</p><ul>{listed}</ul>"
        return (
            f"{self.calculation()}"
            f'<ul class="gf-sources">{"".join(items)}</ul>'
            f"<h3>{self.t('herkunft.erlaubnis')}</h3>{self.permission()}"
            f"<h3>{self.t('herkunft.geprueft' if proof else 'herkunft.zweite')}</h3>{tested}"
            f"<p>{self.t('herkunft.jede_zahl')} {files}</p>"
        )

    def take(self) -> str:
        """Everything to take along; the buttons appear once the script of the page runs."""
        address = f"/grafiken/{self.name}"

        def button(action: str, key: str) -> str:
            return (
                f'<button type="button" class="knopf-leise" data-nehmen="{action}" hidden>'
                f"{self.t(key)}</button>"
            )

        def link(ending: str, key: str) -> str:
            file = f"openahv-{self.name}{ending}"
            return (
                f'<a class="knopf-leise" href="{address}{ending}" download="{file}">'
                f"{self.t(key)}</a>"
            )

        return (
            f"<h2>{self.t('nehmen.titel')}</h2>"
            f"{button('wide', 'nehmen.bild_quer')}{button('square', 'nehmen.bild_quadrat')}"
            f"{link('.svg', 'nehmen.vektor')}{link('.csv', 'nehmen.tabelle')}"
            f"{button('cite', 'nehmen.zitat')}{button('link', 'nehmen.link')}"
            f"{button('embed', 'nehmen.einbetten')}"
            f'<p class="p-hint">{self.t("nehmen.erlaubnis")}</p>'
        )

    def page(self, known: Mapping[str, View]) -> str:
        """The content of the page of this chart.

        The search and the AI read this page too (``web/wissen/stellen.py``). What says nothing
        about the subject is marked ``data-ohne-suche``, so the statement comes first for them.
        """
        t, content = self.t, self.drawn["content"]
        others = [known[name] for name in self.chart.fact.about.see_also]
        further = "".join(
            f'<li><a href="/grafiken/{other.name}">{escape(other.title, quote=False)}</a></li>'
            for other in others
        )
        see_also = f"<h2>{t('seite.weiter')}</h2><ul>{further}</ul>" if further else ""
        return (
            f'<p class="gf-back" data-ohne-suche><a href="/grafiken">{t("seite.alle")}</a></p>\n'
            f'<div class="gf-page" data-fakt="{self.name}">\n<div class="gf-main">\n'
            f'<figure class="gf-figure" data-anker="fakt:{self.name}">'
            f'<div class="gf-head" data-ohne-suche>{self.badges()}'
            f"<span>{t(f'thema.{self.chart.fact.group}')}</span></div>"
            f"<figcaption><h1>{escape(self.title, quote=False)}</h1>"
            f'<p class="gf-answer">{escape(content["statement"], quote=False)}</p>'
            f'<p class="gf-measure">{escape(self.drawn["about"]["measure"], quote=False)}</p>'
            f'</figcaption><div class="gf-plot" data-bild>{self.plot()}</div>'
            f'<p class="gf-source">{self.source_line()}</p>'
            f'<p class="gf-tools" data-werkzeuge></p></figure>\n'
            f'<div class="gf-read">{self.reading()}</div>\n'
            f'<details class="gf-numbers"><summary>{t("seite.tabelle")}</summary>'
            f"{self.table()}</details>\n"
            f'<details class="gf-origin"><summary>{t("seite.herkunft")}</summary>'
            f"{self.origin()}</details>\n</div>\n"
            f'<aside class="gf-take" aria-label="{t("nehmen.titel")}" data-ohne-suche>'
            f"{self.take()}{see_also}</aside>\n</div>\n"
        )

    def card(self) -> str:
        """The chart as a card of the library, with its whole answer: half of it can mislead."""
        kinds = " ".join(kind for kind, _ in self.drawn["badges"])
        answer = self.drawn["content"]["statement"]
        words = escape(" ".join(self.chart.fact.about.words))  # if the search does not load
        return (
            f'<li class="gf-card" data-fakt="{self.name}" data-arten="{kinds}"'
            f' data-woerter="{words}">'
            f'<h3><a href="/grafiken/{self.name}">{escape(self.title, quote=False)}</a></h3>'
            f'<div class="gf-mini">{self.drawn["card"]}</div>'
            f"<p>{escape(answer, quote=False)}</p>"
            f'<div class="gf-card-foot">{self.badges(short=True)}</div></li>'
        )


def library(views: list[View], t: Texts) -> str:
    """The content of the page with every chart, by theme."""
    themes = [group for group in GROUPS if any(v.chart.fact.group == group for v in views)]
    if unknown := {view.chart.fact.group for view in views} - set(GROUPS):
        raise FactError(f"diese Themen gibt es nicht: {', '.join(sorted(unknown))}")
    links = "".join(
        f'<li><a href="#thema-{group}">{t(f"thema.{group}")}</a></li>' for group in themes
    )
    sections = "".join(
        f'<section class="gf-theme" id="thema-{group}"><h2>{t(f"thema.{group}")}</h2>'
        f'<ul class="gf-cards">'
        f"{''.join(view.card() for view in views if view.chart.fact.group == group)}"
        f"</ul></section>\n"
        for group in themes
    )
    return (
        f"<h1>{t('bibliothek.titel')}</h1>\n"
        f'<p class="vorspann">{t("bibliothek.einleitung")}</p>\n'
        f'<div data-suche></div>\n<nav class="gf-themes" aria-label="{t("bibliothek.themen")}">'
        f"<ul>{links}</ul></nav>\n<div data-liste>\n{sections}</div>\n"
        '<div class="gf-shelf" data-merkliste hidden></div>\n'
    )
