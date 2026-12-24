"""The pages of the charts as HTML, their tables and the library. Only words and markup, no numbers.

Every sentence of the interface stands in ``web/texts/<language>/plattform/grafiken.yaml``, every
sentence about one chart in ``web/fakten/<name>.yaml``. A page works without JavaScript: the picture
stands in it, tables and files are plain links. The script of the page only adds what needs a
browser: reading off a year, pictures as PNG and copying.
"""

from __future__ import annotations

import re
from collections.abc import Mapping
from dataclasses import dataclass
from html import escape
from typing import Any

from fakten_daten import Chart, FactError, Origin, Sources, table_rows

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

VALUES_URL = "https://github.com/openahv/ahv-modell/blob/main/web/fakten/werte/"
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


def bare(link: str) -> str:
    """An address as it stands in a picture, without ``https://``."""
    return link.removeprefix("https://").removeprefix("www.").rstrip("/")


def label_of(origin: Origin) -> str:
    """How the source calls a quantity."""
    rows = table_rows(origin.table)
    return next(str(row["label"]) for row in rows if row["quantity"] == origin.quantity)


def first_sentence(text: str) -> str:
    """The first sentence of an answer, for a card."""
    return re.split(r"(?<=[^\W\d_]{2}\.) (?=[A-ZÄÖÜ0-9])|(?<=\d\.) (?=[A-ZÄÖÜ])", text)[0]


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

    def badges(self) -> str:
        """What kind of statement the picture is."""
        return "".join(
            f'<span class="p-badge p-badge-{kind}">{escape(text, quote=False)}</span>'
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

    def headings(self) -> list[str]:
        """Names of the columns of the table, with their unit."""
        columns = [self.task["values"]["series"][key] for key in self.task["columns"]]
        year = self.t("tabelle.ab" if self.chart.steps else "tabelle.jahr")
        return [year, *(f"{entry['label']} ({entry['unit']})" for entry in columns)]

    def table_file(self, inputs: list[tuple[str, dict[float, float]]]) -> str:
        """The numbers as CSV for Excel in Switzerland: semicolons, decimal points, then the source.

        The first line holds the names and every following one a year, so other programs read it as
        well. What belongs to the picture stands below, after an empty line.
        """
        columns = [self.task["values"]["series"][key] for key in self.task["columns"]]
        data = [dict(zip(entry["x"], entry["y"], strict=True)) for entry in columns]
        data += [values for _, values in inputs]
        years = sorted({year for entry in data for year in entry})
        rows = [[*self.headings(), *(label for label, _ in inputs)]]
        for year in years:
            cells = [f"{entry[year]:.10g}" if year in entry else "" for entry in data]
            rows.append([year_text(year), *cells])
        about, content = self.drawn["about"], self.drawn["content"]
        kinds = ", ".join(text for _, text in self.drawn["badges"])
        rows += [[]]
        rows += [
            [self.t("tabelle.frage"), content["title"]],
            [self.t("tabelle.gezeigt"), about["measure"]],
            [self.t("tabelle.art"), kinds],
            *([self.t("tabelle.quelle"), text] for text in self.task["source_texts"]),
            [self.t("tabelle.stand"), self.task["as_of"]],
            *([self.t("tabelle.hinweis"), entry["text"]] for entry in about["breaks"]),
            [self.t("tabelle.erlaubnis"), self.t("bild.erlaubnis_lang")],
            [self.t("tabelle.adresse"), f"https://{self.task['address']}"],
        ]
        return "".join(";".join(cell_text(cell) for cell in row) + "\r\n" for row in rows)

    def table(self) -> str:
        """The same numbers on the page, the newest year first."""
        head = "".join(f'<th scope="col">{escape(text)}</th>' for text in self.headings())
        rows = []
        for year, *cells in self.drawn["rows"]:
            shown = "".join(
                f"<td>{self.t('tabelle.keine_zahl') if cell is None else escape(cell)}</td>"
                for cell in cells
            )
            rows.append(f'<tr><th scope="row">{year_text(year)}</th>{shown}</tr>')
        label = self.t("tabelle.name", frage=self.title)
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

    def source_line(self) -> str:
        """The sources under the picture, each with its link."""
        named = [self.sources.texts[key] for key in self.chart.fact.about.sources]
        links = ". ".join(
            f'<a href="{escape(one.link)}" rel="noopener">{escape(one.name, quote=False)}</a>'
            for one in named
        )
        key = "bild.quellen" if len(named) > 1 else "bild.quelle"
        line = self.t(key, quellen="\0").replace("\0", links)
        note = self.drawn["about"]["note"]
        return f"{line}. {self.t('bild.stand', datum=self.task['as_of'])} {escape(note)}".strip()

    def reading(self) -> str:
        """How to read the chart and what is easily got wrong."""
        about = self.drawn["about"]
        kinds = {kind for kind, _ in self.drawn["badges"]}
        behind = "computed" if "computed" in kinds else "federal" if "federal" in kinds else "fact"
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
        found: dict[tuple[str, str], str] = {}
        for series in self.chart.series.values():
            for key, column in series.inputs.items():
                own = [year for year, place in column.places.items() if place[0] == source]
                if not own:
                    continue
                label = label_of(series.text.inputs[key])
                year = max(own)
                found[(label, source)] = self.t(
                    "herkunft.stelle", was=label, jahr=year_text(year), ort=column.places[year][1]
                )
        return list(found.values())

    def origin(self) -> str:
        """Sources with file, place and the permission in its own words."""
        items = []
        for key in self.chart.fact.about.sources:
            text, entry = self.sources.texts[key], self.sources.registry[key]
            permission = self.sources.permissions[text.permission]
            places = "".join(f"<li>{place}</li>" for place in self.places(key))
            day = entry.retrieved.strftime("%d.%m.%Y") if entry.retrieved else ""
            items.append(
                f'<li><h3><a href="{escape(text.link)}" rel="noopener">'
                f"{escape(text.name, quote=False)}</a></h3>"
                f"<p>{escape(entry.title, quote=False)}. {self.t('herkunft.geholt', datum=day)}</p>"
                f"<ul>{places}</ul>"
                f"<p>{escape(permission.plain, quote=False)}</p>"
                f"<blockquote><p>«{escape(permission.wording, quote=False)}»</p>"
                f'<p><a href="{escape(permission.link)}" rel="noopener">'
                f"{escape(permission.origin, quote=False)}</a></p></blockquote></li>"
            )
        second = sorted({check.source for check in self.chart.fact.checks})
        listed = "".join(f"<li>{escape(name, quote=False)}</li>" for name in second)
        tables = sorted(
            {
                origin.table
                for series in self.chart.series.values()
                for origin in series.text.inputs.values()
                if "/" not in origin.table
            }
        )
        files = ", ".join(
            f'<a href="{VALUES_URL}{table}.csv" rel="noopener">{table}.csv</a>' for table in tables
        )
        count = len(self.chart.fact.checks)
        return (
            f"{self.calculation()}"
            f'<ul class="gf-sources">{"".join(items)}</ul>'
            f"<h3>{self.t('herkunft.zweite')}</h3>"
            f"<p>{self.t('herkunft.verglichen', anzahl=count)}</p><ul>{listed}</ul>"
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
        """The content of the page of this chart."""
        t, content = self.t, self.drawn["content"]
        others = [known[name] for name in self.chart.fact.about.see_also if name in known]
        further = "".join(
            f'<li><a href="/grafiken/{other.name}">{escape(other.title, quote=False)}</a></li>'
            for other in others
        )
        see_also = f"<h2>{t('seite.weiter')}</h2><ul>{further}</ul>" if further else ""
        return (
            f'<p class="gf-back"><a href="/grafiken">{t("seite.alle")}</a></p>\n'
            f'<div class="gf-page" data-fakt="{self.name}">\n<div class="gf-main">\n'
            f'<figure class="gf-figure" data-anker="fakt:{self.name}">'
            f'<div class="gf-head">{self.badges()}'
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
            f'<aside class="gf-take" aria-label="{t("nehmen.titel")}">{self.take()}{see_also}'
            f"</aside>\n</div>\n"
        )

    def card(self) -> str:
        """The chart as a card of the library."""
        kinds = " ".join(kind for kind, _ in self.drawn["badges"])
        answer = first_sentence(self.drawn["content"]["statement"])
        return (
            f'<li class="gf-card" data-fakt="{self.name}" data-arten="{kinds}">'
            f'<h3><a href="/grafiken/{self.name}">{escape(self.title, quote=False)}</a></h3>'
            f'<div class="gf-mini">{self.drawn["card"]}</div>'
            f"<p>{escape(answer, quote=False)}</p>"
            f'<div class="gf-card-foot">{self.badges()}</div></li>'
        )


def year_text(year: float) -> str:
    """A year as it stands in a table; a step within a year gets its month."""
    whole = int(year)
    if year == whole:
        return str(whole)
    months = (
        *("Januar", "Februar", "März", "April", "Mai", "Juni"),
        *("Juli", "August", "September", "Oktober", "November", "Dezember"),
    )
    return f"{months[round((year - whole) * 12)]} {whole}"


def cell_text(cell: str) -> str:
    """One cell of a CSV file; what Excel could take for a formula loses its first sign."""
    cell = cell.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
    if re.fullmatch(r"-?\d+(\.\d+)?", cell):
        return cell
    cell = cell.lstrip("=+@\t\r")
    return '"' + cell.replace('"', '""') + '"' if re.search(r'[;"\n]', cell) else cell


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
        f"<ul>{links}</ul></nav>\n<div data-liste>\n{sections}</div>\n<div data-merkliste></div>\n"
    )
