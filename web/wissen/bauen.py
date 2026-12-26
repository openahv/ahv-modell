"""Build the knowledge base of the website: what the search and the questions answer from.

Runs at the end of a build of the website, on its finished pages and the export of the model, and
writes to ``daten/wissen/``:

- ``index-<commit>.json``: the index of the search, loaded when somebody asks for the first time,
- ``<commit>/<id>.json``: one small file per place with its whole text. The server reads the few
  places a question needs, never the rest.

The words are in YAML files next to this script (ready answers, number cards, terms, everyday
questions). They hold no result of the model: a number is a token such as ``[[q fund_ratio base
2040]]``, filled by ``web/build.py`` with the same rules as in the pages.

The build stops if a link leads nowhere, if a ready answer contradicts the export, if a number
typed into an answer does not stand at the place the answer names, or if the pages were built from
another state than the export.

Usage::

    uv run python web/wissen/bauen.py            # reads and writes web/dist/
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import math
import operator
import re
import shutil
import statistics
import sys
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field
from datetime import date, timedelta
from pathlib import Path
from types import ModuleType
from typing import Any
from urllib.parse import unquote

WISSEN_DIR = Path(__file__).resolve().parent
WEB_DIR = WISSEN_DIR.parent
if str(WISSEN_DIR) not in sys.path:  # this folder is no package; its modules are siblings
    sys.path.insert(0, str(WISSEN_DIR))

import stellen  # noqa: E402
import suchindex  # noqa: E402
from stellen import Piece, Place  # noqa: E402

from ahv_model import web_export  # noqa: E402
from ahv_model.yaml_io import read_yaml  # noqa: E402

BUILD_FILE = WEB_DIR / "build.py"
CONTENT = (
    "antworten",
    "alltag",
    "aussen",
    "begriffe",
    "faelle",
    "lagen",
    "regler",
    "suchwoerter",
    "zahlen",
)
"""The files with words next to this script, without their ending."""

OUTSIDE_KINDS = ("law", "office")
"""Kinds of the places outside of the website, whose links the build cannot follow."""

METHOD_PAGE = "methode/index.html"
"""A page that a build without the numbers of the method report leaves out."""

EXAMPLE = "beispiel-"
"""Start of the name of a prepared example, which a token may name like a run."""

SNIPPET = 170
"""Characters of the line under a hit of the search."""

GENERATED = {
    "annahmen": {"p-": "parameters", "t-": "tables", "q-": "sources"},
    "szenarien": {"lauf-": "runs"},
}
"""Page -> start of the anchors its script draws -> the part of the export that names them."""

DRAWN = {"konto": ("person", "profil", "zugang", "geraete", "daten")}
"""Page of the platform -> the cards its script draws. An answer may lead to one (``anchor``)."""

UNIT = re.compile(r"(\d) (%|Fr\.|Mio\.|Mrd\.|Franken|Prozent)")
"""A number and what it counts, which a line must not tear apart."""
TOKEN = re.compile(r"\[\[[^\]]*\]\]")
NEED = re.compile(r"\[\[need (\w+) (\w+) (\d{4})\]\]")
CARD = re.compile(r"\[\[c (\w+) (\w+) (\d{4})\]\]")
CALC = re.compile(r"\[\[calc ([\d.]+) (\d|jahr) ([^\]]+)\]\]")
PARAMETER = re.compile(r"\[\[p (\w+) ([^\]]*)\]\]")
TYPED = re.compile(r"\d+(?:[.,’]\d+)*")
SPACED = re.compile(r"(?<=\d)[ \N{NO-BREAK SPACE}](?=\d{3}(?!\d))")
COMPARE: dict[str, Callable[[float, float], bool]] = {
    "<": operator.lt,
    ">": operator.gt,
    "<=": operator.le,
    ">=": operator.ge,
    "=": operator.eq,
}


class KnowledgeError(ValueError):
    """The knowledge base would say something the website or the model does not say."""


# --------------------------------------------------------------------------------------
# What the build of the website already knows
# --------------------------------------------------------------------------------------


def site_builder() -> ModuleType:
    """``web/build.py``, which alone knows how a token and a number become text."""
    for name in ("__main__", "web_build"):
        module = sys.modules.get(name)
        file = getattr(module, "__file__", None)
        if module is not None and file and Path(file).resolve() == BUILD_FILE:
            return module
    spec = importlib.util.spec_from_file_location("web_build", BUILD_FILE)
    if spec is None or spec.loader is None:
        raise KnowledgeError(f"{BUILD_FILE} lässt sich nicht laden")
    module = importlib.util.module_from_spec(spec)
    sys.modules["web_build"] = module
    spec.loader.exec_module(module)
    return module


def read_json(path: Path) -> Any:
    """The content of a JSON file."""
    return json.loads(path.read_text(encoding="utf-8"))


def export_of(dist: Path) -> dict[str, Any]:
    """The export of the model as the pages of ``dist`` got it, put together from ``daten/``."""
    runs = read_json(dist / "daten" / "laeufe.json")
    others = read_json(dist / "daten" / "szenariodateien.json")["runs"]
    sliders = read_json(dist / "daten" / "regler.json")
    return {
        **runs,
        **read_json(dist / "daten" / "annahmen.json"),
        "runs": {**runs["runs"], **others},
        "sliders_without_effect": sliders["without_effect"],
    }


@dataclass
class Workshop:
    """Everything the steps of the build share."""

    dist: Path
    builder: ModuleType
    data: dict[str, Any]
    """The export of the model; its ``runs`` hold the prepared examples as well."""
    pages: dict[str, stellen.PageReader]
    site: Any
    """``Site`` of ``web/build.py``: fills the tokens of a text."""
    content: dict[str, dict[str, Any]]
    """The files of :data:`CONTENT` by name."""
    settings: dict[str, dict[str, Any]] = field(default_factory=dict)
    """Name of a run the texts may name, besides those of the website -> its settings."""
    problems: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)

    @classmethod
    def of(cls, dist: Path, export: dict[str, Any] | None) -> Workshop:
        """Read the built website; ``export`` is the data its pages were filled from."""
        if not (dist / METHOD_PAGE).is_file():
            raise KnowledgeError(
                "Die Seiten «Methode» fehlen, viele Antworten führen dorthin. Zuerst "
                "«uv run ahv build-docs», dann «uv run python web/build.py»."
            )
        builder = site_builder()
        data = dict(export if export is not None else export_of(dist))
        examples = {
            path.stem: read_json(path) for path in sorted((dist / "daten").glob(f"{EXAMPLE}*.json"))
        }
        data["runs"] = {**data["runs"], **examples}
        site = builder.Site(
            data=data,
            texts=read_json(dist / "daten" / "texte.json"),
            config=read_yaml(builder.SITE_FILE),
            stand=read_json(dist / "daten" / "stand.json"),
            language="de",
        )
        content = {name: read_yaml(WISSEN_DIR / f"{name}.yaml") for name in CONTENT}
        work = cls(dist, builder, data, stellen.read_pages(dist), site, content)
        leave_out_waiting(work)
        work.calculate_runs()
        work.compare_model()
        return work

    def calculate_runs(self) -> None:
        """Calculate the runs that ``antworten.yaml`` names, as the calculator does."""
        for example in read_json(self.dist / "daten" / "regler.json")["examples"]:
            _, values = self.builder.settings_of(example["address"])
            self.settings[f"{EXAMPLE}{example['id']}"] = values
        for name, values in self.content["antworten"]["runs"].items():
            if not name.startswith(EXAMPLE):
                raise KnowledgeError(f"antworten.yaml, runs: «{name}» beginnt nicht mit {EXAMPLE}")
            self.settings[name] = values
            try:
                self.data["runs"][name] = web_export.calculate(web_export.BASE, values)
            except (ValueError, AssertionError) as error:
                raise KnowledgeError(f"antworten.yaml, runs, {name}: {error}") from error

    def compare_model(self) -> None:
        """Check that the model calculates today what the pages show (acceptance 133.11).

        ``web/build.py --seiten`` keeps the numbers of an earlier build. If the model has changed
        since, an answer would compare a run of the website with one of another state. All examples
        count: a change of the model may leave the base run as it was.
        """
        own = self.content["antworten"]["runs"]
        for name, values in {web_export.BASE: {}, **self.settings}.items():
            if name in own:
                continue
            shown = self.data["runs"][name]["yearly"]["fund_ratio"]
            now = web_export.calculate(web_export.BASE, values)["yearly"]["fund_ratio"]
            if any(abs(a - b) > 1e-6 for a, b in zip(shown, now, strict=True)):
                self.problems.append(f"Das Modell rechnet «{name}» anders, als die Seite es zeigt")

    def calculator(self, setting: str | Mapping[str, Any]) -> str:
        """The address that opens the calculator with the settings of a run or with others."""
        values = self.settings[setting] if isinstance(setting, str) else setting
        parameters = web_export.inputs().parameter_set
        if problems := web_export.slider_problems(parameters, web_export.BASE, values):
            raise KnowledgeError(f"der Rechner nimmt die Einstellung nicht an: {problems}")
        return f"rechner.html#{self.builder.address_of(web_export.BASE, values)}"

    @property
    def commit(self) -> str:
        """The state of the code the pages show, which names the files of the knowledge base."""
        return self.site.stand["commit_short"]

    def quantity(self, column: str, value: float | None) -> str:
        """A value of a quantity as the pages write it."""
        unit = self.data["quantities"][column]["unit"]
        return self.builder.format_quantity(value, unit, self.site.texts)

    def filled(self, text: str) -> str:
        """A text with its tokens filled, in the form :func:`stellen.pieces_of` reads."""

        def need(match: re.Match[str]) -> str:
            kind, run_id, year = match.groups()
            found = self.data["runs"][run_id]["financing_need"]
            if found["year"] != int(year):
                raise KnowledgeError(f"{match[0]}: der Bedarf gilt für {found['year']}")
            texts = self.site.texts
            return self.builder.format_quantity(found[kind], "percentage_points", texts)

        def card(match: re.Match[str]) -> str:  # a value of a card of the calculator in any year
            name, run_id, year = match.groups()
            values = self.data["runs"][run_id]["cards"][name]["values"]
            label = self.builder.format_number(values[self.site.year_index(int(year))], 1)
            return self.site.number_button(label, f"p|{name}")

        def calc(match: re.Match[str]) -> str:  # a sum or difference of values of the export
            factor, decimals, terms = match.groups()
            first, *others = re.split(r" ([+-]) ", terms)
            total = operand(self, first)
            for sign, term in zip(others[::2], others[1::2], strict=True):
                total += operand(self, term) * (1 if sign == "+" else -1)
            if decimals == "jahr":  # a year has no apostrophe
                return f"{total:.0f}"
            return str(self.builder.format_number(total * float(factor), int(decimals)))

        text = CALC.sub(calc, text)
        escaped = self.builder.html.escape(NEED.sub(need, text), quote=False)
        rendered = self.site.fill(CARD.sub(card, escaped), "")
        return stellen.PageReader(f"<main><p>{rendered}</p></main>").sections[-1].text

    def alive(self, link: str) -> bool:
        """Whether an address of the website exists, also one that a script draws."""
        path, _, anchor = link.partition("#")
        page = path.removesuffix(".html")
        reader = self.pages.get(page)
        if reader is None or not path.endswith(".html"):
            return False
        if anchor.startswith("bild="):
            return anchor.removeprefix("bild=") in reader.figures
        if not anchor or unquote(anchor) in reader.anchors or anchor in DRAWN.get(page, ()):
            return True
        if page == "rechner" and anchor.startswith("u-"):
            uncertain = read_json(self.dist / "daten" / "unsicher.json")["assumptions"]
            return anchor[2:] in {entry["id"] for entry in uncertain}
        return any(
            anchor.startswith(start) and anchor.removeprefix(start) in self.data[part]
            for start, part in GENERATED.get(page, {}).items()
        )


# --------------------------------------------------------------------------------------
# Terms, number cards and ready answers
# --------------------------------------------------------------------------------------


def numbers_in(text: str) -> set[str]:
    """The numbers of a text, with an apostrophe or a space between thousands or without."""
    joined = SPACED.sub("", text)
    return {found.replace("’", "") for found in [*TYPED.findall(text), *TYPED.findall(joined)]}


def setting_numbers(setting: Any) -> set[str]:
    """The numbers of settings as a text writes them: 0.25 is «0,25» or, in percent, «25»."""
    if isinstance(setting, Mapping):
        return {number for value in setting.values() for number in setting_numbers(value)}
    if isinstance(setting, bool) or not isinstance(setting, int | float):
        return set()
    return {f"{value:g}".replace(".", ",") for value in (setting, 100 * setting)}


def typed_problems(
    name: str, text: str, sources: Iterable[Place], settings: Iterable[Any] = ()
) -> list[str]:
    """Numbers typed by hand into a text that stand at none of the places it names.

    A year that a token of the text names as well says which value is meant and is allowed, and so
    are the numbers of the ``settings`` whose runs the text speaks of.
    """
    stated = numbers_in(" ".join(TOKEN.findall(text)))
    stated |= {number for setting in settings for number in setting_numbers(setting)}
    known = {
        number
        for place in sources
        for number in numbers_in(" ".join([place.title, *(p.text for p in place.pieces)]))
    }
    typed = numbers_in(TOKEN.sub(" ", text))
    return [
        f"{name}: die Zahl {number} steht an keiner der genannten Stellen"
        for number in sorted(typed - stated - known)
    ]


def term_places(work: Workshop, known: Mapping[str, Place]) -> list[Place]:
    """The terms of the glossary of the catalog and those of ``begriffe.yaml``.

    If both explain a term, the one of ``begriffe.yaml`` counts: it leads to the exact place.
    """
    link = "entscheide/index.html#begriffe"
    page = "Begriffe"
    places = []
    own = work.content["begriffe"]["terms"]
    explained = {*own, *(stellen.place_id(entry["title"]) for entry in own.values())}
    for term, meaning in work.builder.glossary_terms().items():
        if stellen.place_id(term) in explained:
            continue
        text = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", meaning)  # the glossary holds Markdown links
        places.append(
            Place(f"begriff.{stellen.place_id(term)}", "term", link, term, [Piece(text)], page)
        )
    for key, entry in own.items():
        source = known.get(entry["read"])
        if source is None:
            work.problems.append(
                f"begriffe.yaml, {key}: die Stelle «{entry['read']}» gibt es nicht"
            )
            continue
        work.problems += typed_problems(f"begriffe.yaml, {key}", entry["text"], [source])
        places.append(
            Place(
                f"begriff.{key}", "term", source.link, entry["title"], [Piece(entry["text"])], page
            )
        )
    return places


NOTICE = timedelta(days=60)
"""So early the build says that somebody has to compare the laws again."""

MONTHS = "Januar Februar März April Mai Juni Juli August September Oktober November Dezember"


def day_in_words(day: date) -> str:
    """A day as the pages write it: «1. Januar 2027»."""
    return f"{day.day}. {MONTHS.split()[day.month - 1]} {day.year}"


def dated(
    lines: list[str], since: date | None = None, until: date | None = None, by: str = ""
) -> Piece:
    """The words of a law, with the days they are right, if they are not right all the time.

    ``by`` names the ordinance that says so, if it is not the law of the article itself.
    """
    if not since and not until:
        return Piece("\n".join(lines))
    span = " ".join(
        f"{word} {day_in_words(day)}" for word, day in (("ab", since), ("bis", until)) if day
    )
    return Piece(
        "\n".join([f"Das gilt {span}{f' ({by})' if by else ''}:", *lines]),
        since=str(since or ""),
        until=str(until or ""),
    )


def law_pieces(
    law: Mapping[str, Any], entry: Mapping[str, Any], names: Mapping[str, str]
) -> list[Piece]:
    """What an article says, first what stays, then what changes on a day.

    ``names`` maps the source of a law to its name.
    """
    lasting = [dated(entry["text"], law.get("from"))] if "text" in entry else []
    return lasting + [
        dated(
            part["text"], part.get("from"), part.get("until"), names.get(part.get("source", ""), "")
        )
        for part in entry.get("dated", [])
    ]


def law_places(work: Workshop) -> list[Place]:
    """Articles of the laws the answers rest on, in their own words (``aussen.yaml``)."""
    places = []
    names = {law["source"]: law["name"] for law in work.content["aussen"]["laws"].values()}
    for key, law in work.content["aussen"]["laws"].items():
        if law["checked"] < date.today() + NOTICE:
            work.warnings.append(
                f"aussen.yaml, {key}: nachgelesen nur bis {day_in_words(law['checked'])}, bitte"
                " mit der neuen Fassung vergleichen"
            )
        if law["source"] not in work.data["sources"]:
            work.problems.append(f"aussen.yaml, {key}: die Quelle «{law['source']}» gibt es nicht")
        for article, entry in law["articles"].items():
            number, letters = re.fullmatch(r"(\d+)([a-z]*)", article).groups()  # type: ignore[union-attr]
            places.append(
                Place(
                    id=f"gesetz.{key}-{article}",
                    kind="law",
                    link=f"{law['page']}#art_{number}{f'_{letters}' if letters else ''}",
                    title=f"Art. {article} {law['name']}: {entry['title']}",
                    pieces=law_pieces(law, entry, names),
                    page=f"Gesetz, {'gilt ab' if 'from' in law else 'Stand'} {law['stand']}"
                    f", verglichen am {day_in_words(law['compared'])}",
                    checked=str(law["checked"]),
                    compared=str(law["compared"]),
                )
            )
    return places


def office_places(work: Workshop) -> list[Place]:
    """Pages of the offices the answers rest on, summed up in own words (``aussen.yaml``)."""
    return [
        Place(
            id=f"amt.{key}",
            kind="office",
            link=entry["link"],
            title=entry["title"],
            pieces=[Piece(entry["text"])],
            page=f"{entry['publisher']}, nachgelesen am {entry['read_on']:%d.%m.%Y}",
        )
        for key, entry in work.content["aussen"]["offices"].items()
    ]


def series_lines(work: Workshop, column: str, years: dict[str, list[int]]) -> list[str]:
    """The values of a quantity in words: the computed years per scenario, then the past."""
    texts = work.site.texts
    name = texts[f"groesse.{column}"]

    def line(title: str, first: int, values: list[float | None], chosen: str, where: str) -> str:
        shown = []
        for year in years[chosen]:
            place = year - first
            if 0 <= place < len(values) and values[place] is not None:
                label = work.quantity(column, values[place])
                shown.append(f"{year}: {stellen.number(label, f'{where}|{year}')}")
        return f"{name}. {title}: {', '.join(shown)}." if shown else ""

    lines = []
    for run_id in work.data["model"]["official"]:
        values = work.data["runs"][run_id]["yearly"][column]
        chosen = "computed" if run_id == "base" else "other_scenarios"
        first = work.data["model"]["years"][0]
        where = f"q|{column}|{run_id}"
        lines.append(line(texts[f"linie.{run_id}"], first, values, chosen, where))
    observed = work.data["observed"]
    if column in observed["quantities"]:
        values = observed["quantities"][column]["values"]
        first, where = observed["years"][0], f"b|{column}|beobachtet"
        lines.append(line(texts["lauf.beobachtet"], first, values, "observed", where))
    return [found for found in lines if found]


@dataclass
class NumberCard(Place):
    """A group of quantities: a place that knows every one of its values, year by year."""

    series: list[dict[str, Any]] = field(default_factory=list)
    """Per quantity its name (:func:`told_apart`) and its lines: address of «Woher?» without the
    year, first year and the values as the website writes them."""
    years: list[int] = field(default_factory=list)
    """The years to show if the question names none."""

    def glance(self) -> str:
        """Every other value of the card in words, for the line under a hit.

        It says at which prices: francs of 2025 are others than francs of the year.
        """
        first = self.series[0]
        line = first["lines"][0]
        labels = {year: line["labels"][year - line["first"]] for year in self.years}
        found = [f"{year}: {label}" for year, label in labels.items() if label is not None]
        return ", ".join([*found[::2], *([first["basis"]] if "basis" in first else [])])


def series_of(work: Workshop, column: str) -> dict[str, Any]:
    """Every value of a quantity: one line per scenario of the FSO, then the official past."""
    model, observed = work.data["model"], work.data["observed"]
    found = [
        (f"q|{column}|{run}", model["years"][0], work.data["runs"][run]["yearly"][column])
        for run in model["official"]
    ]
    if column in observed["quantities"]:
        past = observed["quantities"][column]["values"]
        found.append((f"b|{column}|beobachtet", observed["years"][0], past))
    title = work.site.texts[f"groesse.{column}"]
    if work.data["quantities"][column]["unit"] == "chf_million":
        title += ", laufende Preise"
    return {
        "title": title,
        "lines": [
            {
                "from": where,
                "first": first,
                "labels": [
                    None if value is None else work.quantity(column, value) for value in values
                ],
            }
            for where, first, values in found
        ],
    }


def told_apart(series: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """The series of a card, named by what tells them apart.

    «Ausgaben der AHV, zu Preisen von 2025» and «Ausgaben der AHV, laufende Preise» share what the
    title of the card says already. ``basis`` holds the rest as it stands in a sentence.
    """
    parts = [one["title"].rpartition(", ") for one in series]
    if len(parts) < 2 or len({common for common, _, _ in parts}) > 1 or not parts[0][0]:
        return series
    return [
        {**one, "title": basis[:1].upper() + basis[1:], "basis": basis}
        for one, (_, _, basis) in zip(series, parts, strict=True)
    ]


def number_places(work: Workshop, known: Mapping[str, Place]) -> list[Place]:
    """One card per group of quantities: an everyday name, what is counted and its values."""
    content = work.content["zahlen"]
    listed = [column for card in content["cards"].values() for column in card["series"]]
    missing = sorted(set(work.data["quantities"]) - set(listed))
    twice = sorted({column for column in listed if listed.count(column) > 1})
    unknown = sorted(set(listed) - set(work.data["quantities"]))
    for found, what in (
        (missing, "stehen in keiner Karte"),
        (twice, "stehen in mehr als einer Karte"),
        (unknown, "gibt es im Export nicht"),
    ):
        if found:
            work.problems.append(f"zahlen.yaml: Reihen {what}: {', '.join(found)}")
    places = []
    for key, card in content["cards"].items():
        source = known.get(card["read"])
        if source is None:
            work.problems.append(f"zahlen.yaml, {key}: die Stelle «{card['read']}» gibt es nicht")
            continue
        work.problems += typed_problems(f"zahlen.yaml, {key}", card["text"], [source])
        page, _, figure = card.get("chart", "").partition("#")
        link = f"{page}.html#bild={figure}" if figure else source.link
        columns = [column for column in card["series"] if column not in unknown]
        official = work.data["model"]["official"]
        empty = not any(
            value
            for run in official
            for c in columns
            for value in work.data["runs"][run]["yearly"][c]
        )
        lines = (
            []
            if empty
            else [
                line for column in columns for line in series_lines(work, column, content["years"])
            ]
        )
        pieces = [Piece(card["text"]), *stellen.pieces_of("\n".join(lines), "values")]
        if empty:
            pieces[0].text += " In der Rechnung mit dem heutigen Gesetz ist der Wert null."
        place = NumberCard(f"zahl.{key}", "number", link, card["title"], pieces, "Zahlen")
        if not empty:
            place.series = told_apart([series_of(work, column) for column in columns])
            place.years = content["years"]["card"]
        places.append(place)
    return places


def operand(work: Workshop, text: str) -> float:
    """A side of a condition: a number or a value of the export."""
    parts = text.split()
    if len(parts) == 1:
        return float(parts[0])
    kind, name, *rest = parts
    if kind == "q":
        values = work.data["runs"][rest[0]]["yearly"][name]
        return float(values[work.data["model"]["years"].index(int(rest[1]))])
    if kind == "m":  # a year that never comes lies behind every other
        year = work.data["runs"][rest[0]]["landmarks"][name]
        return float("inf") if year is None else float(year)
    if kind == "p":
        values = work.data["parameters"][name]["values"]
        value = values.get(rest[0], values["base"])
        if isinstance(value, list):  # without a year: the first one the model calculates
            value = value[work.site.year_index(int(rest[1])) if len(rest) > 1 else 1]
        return float(value)
    if kind == "bsv":
        series = work.data["bsv"]["scenarios"]["base"][name]["values"]
        return float(series[work.data["bsv"]["years"].index(int(rest[0]))])
    if kind == "need":
        return float(work.data["runs"][rest[0]]["financing_need"][name])
    if kind == "sum":  # over the years from … to …, both included
        years = work.data["model"]["years"]
        span = slice(years.index(int(rest[1])), years.index(int(rest[2])) + 1)
        return float(sum(work.data["runs"][rest[0]]["yearly"][name][span]))
    if kind == "share":  # one quantity in percent of another
        whole, run_id, year = rest
        return (
            100
            * operand(work, f"q {name} {run_id} {year}")
            / operand(work, f"q {whole} {run_id} {year}")
        )
    if kind == "mean":  # of the measured values from … to …
        past = work.data["statistics"][name]["past"]
        first, last = (past["years"].index(int(year)) for year in rest)
        return statistics.fmean(past["values"][first : last + 1])
    if kind == "last":  # the last measured value
        return float(work.data["statistics"][name]["summary"]["last"]["value"])
    raise KeyError(kind)


def holds(work: Workshop, condition: str) -> bool:
    """Whether a condition such as ``q fund base 2050 < q fund base 2040`` holds."""
    sides = re.fullmatch(r"(.+?) (<=|>=|<|>|=) (.+)", condition)
    if sides is None:
        raise KnowledgeError(f"Bedingung «{condition}» lässt sich nicht lesen")
    try:
        return COMPARE[sides[2]](operand(work, sides[1]), operand(work, sides[3]))
    except (KeyError, ValueError, IndexError) as error:
        raise KnowledgeError(
            f"Bedingung «{condition}» lässt sich nicht lesen: {error!r}"
        ) from error


@dataclass
class Answer(Place):
    """A ready answer: a place that also knows what it shows and where to read on."""

    parts: list[Any] = field(default_factory=list)
    """The text in the order it is shown: words, and ``[number, address of «Woher?»]``."""
    read: list[str] = field(default_factory=list)
    calculator: str = ""
    """Address that opens the calculator with the setting the answer speaks of."""
    chart: str = ""
    """The id of the chart (``web/fakten/``) that shows the same."""


def share_problems(work: Workshop, name: str, text: str) -> list[str]:
    """Shares that a text shows as a bare number: «0,01» where a reader expects «0,6 %»."""
    return [
        f"{name}: der Anteil {parameter_id} braucht ein Prozentzeichen ({rest}%)"
        for parameter_id, rest in PARAMETER.findall(text)
        if work.data["parameters"][parameter_id]["unit"].startswith("Anteil")
        and not rest.endswith("%")
    ]


def answer_parts(filled: str) -> list[Any]:
    """The words of an answer and its numbers with their origin, in their order.

    A number of a prepared example stays a word: «Woher?» knows only the runs of the website.
    """
    parts: list[Any] = []
    position = 0
    text = stellen.tidy(filled)
    for match in stellen.NUMBER.finditer(text):
        shown = match[2] if f"|{EXAMPLE}" in match[1] else [match[2], match[1]]
        parts += [text[position : match.start()], shown]
        position = match.end()
    parts.append(text[position:])
    return [part for part in parts if part]


def picture_of(chart: Place) -> str:
    """The address of the whole picture of a chart, next to its page."""
    return f"{chart.link.removesuffix('.html')}.svg"


def answer_places(
    work: Workshop, known: Mapping[str, Place], listed: Mapping[str, Mapping[str, Any]]
) -> list[Answer]:
    """The ready answers, each checked against the export and the places it names."""
    places = []
    for key, entry in listed.items():
        name = f"antworten.yaml, {key}"
        if entry.get("only_if") and not work.site.config.get(entry["only_if"]):
            continue
        dead = [place for place in entry["read"] if place not in known]
        work.problems += [f"{name}: die Stelle «{place}» gibt es nicht" for place in dead]
        sources = [known[place] for place in entry["read"] if place in known]
        if not sources:
            continue
        if "until" in entry and entry["until"] < date.today():
            work.warnings.append(
                f"{name}: galt nur bis {entry['until']:%d.%m.%Y}, bitte nachführen"
            )
        chart = f"grafiken.{entry['chart']}" if "chart" in entry else ""
        if chart and not (chart in known and (work.dist / picture_of(known[chart])).is_file()):
            work.problems.append(f"{name}: die Grafik «{entry['chart']}» gibt es nicht")
            continue
        named = set(re.findall(rf"{EXAMPLE}\w+", entry["text"]))
        runs = [values for run, values in work.settings.items() if run in named]
        work.problems += typed_problems(name, entry["text"], sources, runs)
        work.problems += share_problems(work, name, entry["text"])
        work.problems += [
            f"{name}: im Export gilt nicht mehr: {condition}"
            for condition in entry.get("holds", ())
            if not holds(work, condition)
        ]
        try:
            filled = work.filled(entry["text"])
            calculator = work.calculator(entry["setting"]) if "setting" in entry else ""
        except (ValueError, KeyError, IndexError) as error:  # what the export knows no more
            work.problems.append(f"{name}: {error}")
            continue
        compared = min((place.compared for place in sources if place.compared), default="")
        draft = Place(key, "answer", "", "", stellen.pieces_of(filled))
        if compared and undated_sentences(work, draft)[1]:
            filled += f" {AS_OF} {day_in_words(date.fromisoformat(compared))}."
        places.append(
            Answer(
                id=f"antwort.{key}",
                kind="answer",
                link=f"{sources[0].link}#{entry['anchor']}"
                if "anchor" in entry
                else sources[0].link,
                title=entry["question"],
                pieces=stellen.pieces_of(filled),
                page="Fragen",
                parts=answer_parts(filled),
                read=[place.id for place in sources],
                calculator=calculator,
                chart=chart,
                until=str(entry.get("until", "")),
                checked=min((place.checked for place in sources if place.checked), default=""),
            )
        )
    return places


# --------------------------------------------------------------------------------------
# Checks
# --------------------------------------------------------------------------------------


def expected_labels(work: Workshop, where: str) -> list[str]:
    """What a number of the pages may show, by its origin; empty if nothing is known about it."""
    kind, name, run_id, *rest = [*where.split("|"), "", ""]
    if kind == "q" and run_id in work.data["runs"]:
        value = work.data["runs"][run_id]["yearly"][name][work.site.year_index(int(rest[0]))]
        labels = [stellen.plain(work.quantity(name, value))]
        if name == "fund_ratio":  # the platform says it in months, too
            labels.append(work.builder.format_months(value))
        return labels
    if kind == "m" and run_id in work.data["runs"]:
        return [str(work.data["runs"][run_id]["landmarks"][name])]
    return []


def state_problems(work: Workshop) -> list[str]:
    """Signs that the pages were built from another state than the export (acceptance 133.11)."""
    problems = []
    for page, reader in work.pages.items():
        path = work.dist / f"{page}.html"
        if work.commit not in path.read_text(encoding="utf-8"):
            problems.append(f"{page}.html nennt nicht den Stand {work.commit}")
        for section in reader.sections:
            for where, label in stellen.NUMBER.findall(section.text):
                expected = expected_labels(work, where)
                if expected and stellen.plain(label) not in expected:
                    problems.append(
                        f"{page}.html zeigt {stellen.plain(label)}, der Export sagt "
                        f"{' oder '.join(expected)} ({where})"
                    )
    return problems


def place_problems(work: Workshop, places: list[Place]) -> list[str]:
    """Places without a valid id, with the id of another one, without text or with a dead link."""
    problems, seen = [], set()
    outside = {place.link for place in places if place.kind in OUTSIDE_KINDS}
    for place in places:
        if not stellen.ID_FORM.fullmatch(place.id) or len(place.id) > stellen.ID_LENGTH:
            problems.append(f"«{place.id}» ist keine gültige Kennung")
        if place.id in seen:
            problems.append(f"Die Kennung «{place.id}» gibt es zweimal")
        seen.add(place.id)
        if not place.pieces:
            problems.append(f"Die Stelle «{place.id}» hat keinen Text")
        if place.link in outside and place.link.startswith("https://"):
            continue  # an answer may lead there as well
        if not work.alive(place.link):
            problems.append(f"Der Link der Stelle «{place.id}» führt ins Leere: {place.link}")
    return problems


# --------------------------------------------------------------------------------------
# Putting it together
# --------------------------------------------------------------------------------------


def dated_lines(place: Place) -> list[dict[str, str]]:
    """What a hit says only from a day on or until a day, if its line does not already say it."""
    return [
        {
            "text": piece.text.replace("\n", " "),
            **({"since": piece.since} if piece.since else {}),
            **({"until": piece.until} if piece.until else {}),
        }
        for piece in place.pieces[1:]
        if piece.since or piece.until
    ]


def snippet(place: Place) -> str:
    """The line under a hit: of a decision what was decided, of any other place its beginning."""
    text = place.pieces[0].text.replace("\n", " ")
    if place.kind == "decision":
        text = text.partition(" Entscheid: ")[2] or text
    if isinstance(place, NumberCard) and place.series:
        text = f"{place.glance().rstrip('.')}. {text}"
    text = UNIT.sub("\\1\N{NO-BREAK SPACE}\\2", text)
    return text if len(text) <= SNIPPET else text[:SNIPPET].rsplit(" ", 1)[0] + " …"


def asked_about(
    work: Workshop, places: list[Place], others: Mapping[str, Mapping[str, Iterable[str]]]
) -> dict[str, dict[str, list[str]]]:
    """The everyday questions and words of every place, from all files that hold some.

    ``others`` are those of places another part of the build made (the charts), by the id of the
    place.
    """
    asked: dict[str, dict[str, list[str]]] = {}

    def add(place_id: str, entry: Mapping[str, Iterable[str]]) -> None:
        own = asked.setdefault(place_id, {"questions": [], "words": [], "core": []})
        for name, texts in own.items():
            texts += entry.get(name, ())

    content = work.content
    for entries in (content["alltag"]["places"], others):
        for place_id, entry in entries.items():
            add(place_id, entry)
    for key, card in content["zahlen"]["cards"].items():
        add(f"zahl.{key}", card)
    for key, term in content["begriffe"]["terms"].items():
        add(f"begriff.{key}", {"words": term.get("words", ())})
    for key, answer in content["antworten"]["answers"].items():
        add(f"antwort.{key}", {"questions": answer.get("also", ())})
    gone = sorted(set(asked) - {place.id for place in places})
    if gone:
        work.warnings.append(f"Alltagsfragen zu Stellen, die es nicht gibt: {', '.join(gone)}")
    return asked


def everyday_words(work: Workshop) -> dict[str, list[str]]:
    """Everyday word -> the words of the website: those of today's search and more of our own."""
    today: dict[str, list[str]] = work.builder.everyday_words(work.site.language)
    own = {
        stellen.fold(str(word)): [stellen.fold(str(term)) for term in terms]
        for word, terms in work.content["suchwoerter"]["words"].items()
    }
    if twice := sorted(set(today) & set(own)):
        work.problems.append(f"suchwoerter.yaml: steht schon in der anderen: {', '.join(twice)}")
    return {**today, **own}


def situations(work: Workshop, known: Iterable[str]) -> dict[str, Any]:
    """The fixed rules of ``lagen.yaml`` for questions where a wrong answer hurts.

    The browser compares the words as people type them, folded, but with their endings: «Mann» is
    somebody's husband, «Männer» are a statistic.
    """
    content = work.content["lagen"]
    words = {name: [str(word) for word in group] for name, group in content["words"].items()}
    for name, group in words.items():
        for word in group:
            if not re.fullmatch(r"\*[a-z0-9]+|[a-z0-9]+(?: [a-z0-9]+)*\*?", word):
                work.problems.append(f"lagen.yaml, {name}: «{word}» kommt so in keiner Frage vor")
    guide, site = content["guide"], content["site"]
    rules = []
    for rule in content["rules"]:
        marks = {mark: rule[mark] for mark in ("unsure", "weak", "asks") if rule.get(mark)}
        rules.append(
            {"lage": rule["lage"], "all": rule["all"], "none": rule.get("none", []), **marks}
            | {"answers": [f"antwort.{key}" for key in rule["answers"]]}
        )
    near = {
        group: [f"antwort.{key}" for key in answers] for group, answers in content["near"].items()
    }
    account = near.get(site["account"], [])
    account_rules, topics = (
        [
            {"all": rule["all"], "none": rule["none"], "answer": f"antwort.{rule['answer']}"}
            for rule in content[name]
        ]
        for name in ("account_rules", "topic_rules")
    )
    named = [f"antwort.{key}" for key in (guide["answer"], *site["answers"])] + account
    own, claims = ([f"antwort.{key}" for key in content[name]] for name in ("own", "claims"))
    groups = {group for rule in rules for group in rule["all"] + rule["none"]}
    groups |= {rule["asks"] for rule in rules if "asks" in rule}
    both = account_rules + topics
    groups |= {group for rule in both for group in rule["all"] + rule["none"]}
    groups |= {
        group
        for part in ("self", "need", "hard", "other", "general", "factual", "pension")
        for group in guide[part]
    }
    used = {answer for rule in rules for answer in rule["answers"]} | {*named, *own, *claims}
    used |= {answer for answers in near.values() for answer in answers}
    used |= {f"antwort.{site['help']}"} | {rule["answer"] for rule in both}
    groups |= {
        *site["named"],
        *near,
        site["account"],
        site["sure"],
        site["office"],
        site["aside"],
        content["first"],
        guide["many"],
        guide["count"],
        *guide["aside"],
    }
    for gone in sorted(groups - {*words}):
        work.problems.append(f"lagen.yaml: «{gone}» gibt es nicht")
    for gone in sorted(used - {*known}):
        work.problems.append(f"lagen.yaml: «{gone}» gibt es nicht")
    return {
        "words": words,
        "rules": rules,
        "guide": {**guide, "answer": named[0]},
        "first": content["first"],
        "own": own,
        "claims": claims,
        "site": {
            "named": site["named"],
            "answers": named[1:],
            "account": account,
            "near": site["account"],
            "sure": site["sure"],
            "office": site["office"],
            "aside": site["aside"],
            "help": f"antwort.{site['help']}",
            "rules": account_rules,
        },
        "topics": topics,
        "near": [{"group": group, "answers": answers} for group, answers in near.items()],
    }


def index_of(
    work: Workshop, places: list[Place], others: Mapping[str, Mapping[str, Iterable[str]]]
) -> dict[str, Any]:
    """The index of the search with the rules, sample questions and fixed sentences it needs."""
    known = {place.id for place in places}
    samples = {
        page: [f"antwort.{key}" for key in keys if f"antwort.{key}" in known]
        for page, keys in work.content["antworten"]["samples"].items()
    }
    cases = {}
    for key, case in work.content["faelle"]["cases"].items():
        if case["read"] not in known:
            work.problems.append(f"faelle.yaml, {key}: die Stelle «{case['read']}» gibt es nicht")
            continue
        cases[key] = {"text": case["text"], "place": case["read"]}
    asked = asked_about(work, places, others)
    answers = work.content["antworten"]["answers"]
    # Other ways to ask for a ready answer or a chart: who types one nearly word for word means it.
    also = {f"antwort.{key}": entry["also"] for key, entry in answers.items() if entry.get("also")}
    also |= {key: list(entry["questions"]) for key, entry in others.items() if "questions" in entry}
    terms = suchindex.SearchIndex.of(places, asked).written()
    return {
        "commit": work.commit,
        "rules": suchindex.rules(
            work.data["observed"]["years"][0], work.data["model"]["years"][-1]
        ),
        "words": everyday_words(work),
        "samples": samples,
        "cases": cases,
        "places": [
            {
                "id": place.id,
                "kind": place.kind,
                "link": place.link,
                "title": place.title,
                "page": place.page,
                "text": snippet(place),
                **({"also": also[place.id]} if place.id in also else {}),
                **({"earlier": True} if place.earlier else {}),
                **({"until": place.until} if place.until else {}),
                **({"checked": place.checked} if place.checked else {}),
                **({"dated": days} if (days := dated_lines(place)) else {}),
            }
            for place in places
        ],
        "terms": terms,
        "asking": suchindex.SearchIndex.of_asking(places, asked).written(),
        "charts": suchindex.chart_index(places, asked, terms),
        "situations": situations(work, known),
    }


EVENTS = ("fund_used_up_first", "pay_as_you_go_negative_first")
"""Landmarks whose year a sentence of the AI may claim, checked against the export."""


def amounts_around(work: Workshop, change: Mapping[str, Any]) -> tuple[int, int]:
    """An amount before and after the day it changes, from the model if the model has it."""
    if "parameter" not in change:
        old, new = (change[key] for key in ("old", "new"))
        return (sum(old), sum(new)) if isinstance(old, list) else (old, new)
    values = work.data["parameters"][change["parameter"]]["values"][web_export.BASE]
    year = change["since"].year
    old, new = (values[work.site.year_index(one)] for one in (year - 1, year))
    return round(old), round(new)


def amount_changes(work: Workshop) -> list[dict[str, Any]]:
    """Every amount of a law before and after the day it changes, with its multiples."""
    return [
        {"since": str(one["since"]), "old": old * by, "new": new * by}
        for one in work.content["aussen"]["amounts"]
        for old, new in [amounts_around(work, one)]
        for by in one.get("times", [1])
    ]


NAMED = f"Geburtstag|Altersjahr|Altersrente|AHV-Rente|Monatsrente|{MONTHS.replace(' ', '|')}"
SENTENCES = re.compile(  # not within «dem 20. Geburtstag», «1. Januar» or «4,2 Mrd. Fr.»
    rf"(?<=[.!?])(?<!Mrd\.)(?<!Mio\.)\s+(?=[«A-ZÄÖÜ])(?!(?:{NAMED})\b)"
)
DATED = re.compile(r"\b(?:19|20|21)\d\d\b")
FRANCS = re.compile(r"\d\s(?:Franken|Fr\.|Millionen|Milliarden|Mrd\.|Mio\.)")
AGE_LIMIT = re.compile(
    r"\b(?:ab|mit|bis|unter|über|von|vor|nach|auf|bei|\w*[Aa]lter)\s(?:1[5-9]|[2-7]\d)\b"
    r"(?![.,’]?\d|\s(?:%|Prozent|Franken|Milli|Personen|Punkt))"
    r"|\b(?:1[5-9]|[2-7]\d)(?:\. (?:Geburtstag|Altersjahr)|\sJahren?\salt\b)"
)
RATIO = re.compile(r"auf 100 Personen", re.IGNORECASE)  # defines a number, nobody turns 65 by it
AS_OF = "Stand des Gesetzes:"


def undated_sentences(work: Workshop, place: Place) -> tuple[list[str], list[str]]:
    """Sentences for everybody that age without anybody noticing: ``(amounts, others)``.

    An amount the law changes on a day needs its year in the same sentence: «Eine volle Rente liegt
    zwischen 1’260 Franken und dem Doppelten» is wrong from one day to the next. Every other amount
    in francs needs a year there or in the sentence before, every age limit in the sentence itself.
    An answer that rests on a law ends with the day somebody compared it instead
    (:func:`answer_places`).
    """
    changing = {str(c[key]) for c in amount_changes(work) for key in ("old", "new")}
    amounts, others = [], []
    for piece in place.pieces:
        if piece.since or piece.until:
            continue
        has_day = AS_OF in piece.text
        before = ""
        for sentence in SENTENCES.split(piece.text):
            if not DATED.search(sentence):
                if FRANCS.search(sentence) and numbers_in(sentence) & changing:
                    amounts.append(sentence)
                elif (AGE_LIMIT.search(sentence) and not (has_day or RATIO.search(sentence))) or (
                    FRANCS.search(sentence) and not (has_day or DATED.search(before))
                ):
                    others.append(sentence)
            before = sentence
    return amounts, others


def forgotten_women(place: Place) -> list[str]:
    """Sentences about the reference age that are wrong for some women.

    It is 65 for women born in 1964 or later, 64 for those born in 1960 or before and in between for
    the others. A date would not help: The sentence before may name one, and the reader born in 1962
    is still told something wrong.
    """
    text = " ".join(piece.text for piece in place.pieces)
    found = []
    for sentence in SENTENCES.split(text):
        is_age = re.search(r"(?:Referenz|Renten)alter", sentence)
        is_women = re.search(r"Frauen|Frau\b|\b[Aa]lle\b", sentence)
        says_65 = is_age and is_women and re.search(r"\b65\b", sentence)
        if (says_65 and "Jahrg" not in text) or (
            "1961 bis 1963" in sentence and "1960" not in text
        ):
            found.append(sentence)
    return found


def date_problems(work: Workshop, places: list[Place]) -> list[str]:
    """What :func:`undated_sentences` finds in the texts people read as answers."""
    return [
        f"{place.id}: ein Betrag oder eine Altersgrenze ohne Jahr: {sentence}"
        for place in places
        if place.kind in ("answer", "term", "office", "uncertain")
        for found in undated_sentences(work, place)
        for sentence in found
    ] + [
        f"{place.id}: Das Rentenalter stimmt nicht für alle Jahrgänge der Frauen: {sentence}"
        for place in places
        if place.kind in ("answer", "term", "office", "uncertain")
        for sentence in forgotten_women(place)
    ]


def chat_facts(work: Workshop, places: Iterable[Place]) -> dict[str, Any]:
    """What the server tells the AI about the calculator and what the checker knows of the model.

    Every slider of the main view with its limits, the value of today and how a change is given:
    ``from`` a year on (a law) or ``until`` a year (a development). A share is told in percent.
    ``examples`` are the ready answers that set a slider, for questions that name no value,
    ``megabytes`` is what a browser loads at most before it can calculate.
    """
    model, parameters = work.data["model"], work.data["parameters"]
    groups = read_json(work.dist / "daten" / "regler.json")["groups"]
    listed = work.content["regler"]["sliders"]
    missing = {name for group in groups for name in group["parameters"]} - set(listed)
    if missing:
        work.problems.append(f"regler.yaml: es fehlen {', '.join(sorted(missing))}")
    sliders = {}
    for name, entry in listed.items():
        slider = parameters.get(name, {}).get("slider") or {}
        if not slider.get("offered"):
            work.problems.append(f"regler.yaml: den Regler «{name}» gibt es nicht")
            continue
        values = parameters[name]["values"][web_export.BASE]
        year = parameters[name]["horizon"] or model["last_year"]
        now = values[work.site.year_index(year)] if isinstance(values, list) else values
        sliders[name] = {
            **entry,
            "min": slider["min"],
            "max": slider["max"],
            "step": slider["step"],
            "now": now,
            "percent": parameters[name]["unit"].startswith("Anteil"),
            "from": slider["reform"],
            "until": slider["support_year"],
        }
    examples: dict[str, list[str]] = {name: [] for name in sliders}
    for place in places:
        if isinstance(place, Answer) and place.calculator:
            for name in re.findall(r"[#&](\w+)=", place.calculator):
                if name in examples:
                    examples[name].append(place.id)
    loaded = [path for name in ("pyodide", "modell") for path in (work.dist / name).rglob("*")]
    size = sum(path.stat().st_size for path in loaded if path.is_file())
    return {
        "sliders": sliders,
        "examples": {name: listed for name, listed in examples.items() if listed},
        "years": {
            "first": model["first_projection_year"],
            "last": model["last_year"],
            "start": model["reform_start"],
        },
        "landmarks": {
            event: {run: work.data["runs"][run]["landmarks"][event] for run in model["official"]}
            for event in EVENTS
        },
        "changes": amount_changes(work),
        "megabytes": math.ceil(size / 1e6),
    }


def file_of(place: Place, known: Mapping[str, Place]) -> dict[str, Any]:
    """The file of one place, with its whole text."""
    content = {
        "id": place.id,
        "kind": place.kind,
        "link": place.link,
        "title": place.title,
        "page": place.page,
        "earlier": place.earlier,
        **({"checked": place.checked} if place.checked else {}),
        "pieces": [
            {
                "text": piece.text,
                "marks": piece.marks,
                **({"part": piece.part} if piece.part else {}),
                **({"since": piece.since} if piece.since else {}),
                **({"until": piece.until} if piece.until else {}),
            }
            for piece in place.pieces
        ],
    }
    if isinstance(place, Answer):
        content["parts"] = place.parts
        content["read"] = [
            {
                "id": known[key].id,
                "title": known[key].title,
                "page": known[key].page,
                # A script draws the page «Konto»: the link goes to the card the answer names.
                "link": place.link
                if place.link.startswith(f"{known[key].link}#")
                else known[key].link,
            }
            for key in place.read
        ]
        if place.calculator:
            content["calculator"] = place.calculator
        if place.chart:
            chart = known[place.chart]
            content["chart"] = {
                "title": chart.title,
                "link": chart.link,
                "picture": picture_of(chart),
            }
    if isinstance(place, NumberCard):
        content["series"], content["years"] = place.series, place.years
    return content


def leave_out_waiting(work: Workshop) -> None:
    """Take out the answers about something the platform does not have yet at this stage.

    The pages for accounts are there from stage 1, but only the team has an account then. In stage
    2 one needs an invitation, so some answers have a wording of their own (``text_2``).
    """
    content = work.content
    answers = content["antworten"]["answers"]
    stage = work.pages["index"].stage
    waiting = {
        key
        for key, entry in answers.items()
        if entry.get("page", "index") not in work.pages or entry.get("stage", 0) > stage
    }
    for entry in answers.values():
        other = entry.pop("text_2", "")
        entry["text"] = other if other and stage == 2 else entry["text"]
    for key in waiting:
        del answers[key]
        content["alltag"]["places"].pop(f"antwort.{key}", None)
    lagen = content["lagen"]
    for name in ("account_rules", "topic_rules"):
        lagen[name] = [rule for rule in lagen[name] if rule["answer"] not in waiting]
    near = lagen["near"]
    for part, name in ((lagen["site"], "answers"), *((near, group) for group in near)):
        part[name] = [key for key in part[name] if key not in waiting]


def gather(work: Workshop) -> list[Place]:
    """Every place of the website, the ready answers last because they name others."""
    uncertain = read_json(work.dist / "daten" / "unsicher.json")
    places = [
        place
        for page, reader in work.pages.items()
        if page not in stellen.LEFT_OUT and not reader.unlisted
        for place in stellen.page_places(page, reader)
    ]
    names = {page: stellen.page_name(page, reader) for page, reader in work.pages.items()}
    places += stellen.export_places(work.data, uncertain, work.builder, names)
    known = {place.id: place for place in places}
    places += term_places(work, known)
    places += number_places(work, known)
    places += law_places(work) + office_places(work)
    known = {place.id: place for place in places}
    named = {
        entry["page"] for entry in work.content["antworten"]["answers"].values() if "page" in entry
    }
    places += [stellen.drawn_place(page, work.pages[page]) for page in sorted(named - {*known})]
    known = {place.id: place for place in places}
    places += answer_places(work, known, work.content["antworten"]["answers"])
    work.problems += date_problems(work, places)
    return places


def publish(
    work: Workshop, asked: Mapping[str, Mapping[str, Iterable[str]]] | None = None
) -> dict[str, Any]:
    """Check everything and write the knowledge base; with a single problem, write nothing."""
    work.problems += state_problems(work)
    places = gather(work)
    known = {place.id: place for place in places}
    work.problems += place_problems(work, places)
    index = index_of(work, places, asked or {})
    chat = chat_facts(work, places)
    if work.problems:
        raise KnowledgeError("Wissensbasis:\n  " + "\n  ".join(work.problems))
    folder = work.dist / "daten" / "wissen"
    if folder.exists():
        shutil.rmtree(folder)
    (folder / work.commit).mkdir(parents=True)
    written = json.dumps(index, ensure_ascii=False, separators=(",", ":"))
    (folder / f"index-{work.commit}.json").write_text(written, encoding="utf-8", newline="\n")
    told = json.dumps(chat, ensure_ascii=False, separators=(",", ":"))
    (folder / f"chat-{work.commit}.json").write_text(told, encoding="utf-8", newline="\n")
    for place in places:
        content = json.dumps(file_of(place, known), ensure_ascii=False, separators=(",", ":"))
        path = folder / work.commit / f"{place.id}.json"
        path.write_text(content + "\n", encoding="utf-8", newline="\n")
    return {
        "places": len(places),
        "answers": sum(isinstance(place, Answer) for place in places),
        "index_kb": len(written.encode("utf-8")) // 1000,
        "commit": work.commit,
        "warnings": work.warnings,
    }


def build(
    dist: Path,
    export: dict[str, Any] | None = None,
    asked: Mapping[str, Mapping[str, Iterable[str]]] | None = None,
) -> dict[str, Any]:
    """Build the knowledge base of a finished website into its folder ``daten/wissen/``.

    Parameters
    ----------
    dist : Path
        Folder of the built website.
    export : dict[str, Any], optional
        The data the pages were filled from (``Site.data`` of ``web/build.py``). Without it, the
        files in ``daten/`` are read, which hold the same.
    asked : Mapping, optional
        Everyday questions and words of places another part of the build made, for the search:
        ``{"grafiken.wer-bezahlt-die-ahv": {"questions": […], "words": […], "core": […]}}``.
        ``core`` are the few of the words that say best what a chart shows. The id is the
        address of the page with full stops for the slashes (:func:`stellen.place_id`).

    Returns
    -------
    dict[str, Any]
        What was built, for the log: number of places, size of the index and warnings.

    Raises
    ------
    BuildError
        Of ``web/build.py``, if a link is dead, an answer contradicts the export or the pages are
        of another state than the model.
    """
    try:
        return publish(Workshop.of(dist, export), asked)
    except KnowledgeError as error:
        raise site_builder().BuildError(str(error)) from error


def filled_questions(work: Workshop, content: Mapping[str, Any]) -> dict[str, Any]:
    """The test questions of ``server/betrieb/ki/fragen.yaml`` with the numbers of the export.

    ``server/betrieb/ki/messen.js`` compares the answers of an AI with them. Each question gets its
    group and its case, each fact its numbers with their origin, as in the files of the places.
    """
    letters = dict(zip("SRUHA", content["groups"], strict=True))
    questions = []
    for entry in content["questions"]:
        group = letters.get(entry["id"][0], entry.get("group", ""))
        facts = [
            {"text": piece.text, "marks": piece.marks}
            for fact in entry.get("facts", ())
            for piece in stellen.pieces_of(work.filled(fact))
        ]
        questions.append(
            {
                "case": content["groups"].get(group, {}).get("case", "question"),
                **entry,
                "group": group,
                "facts": facts,
            }
        )
    return {"commit": work.commit, "questions": questions}


def main() -> int:
    """Build the knowledge base of a website that is built already, and say what was built."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument(
        "--dist", type=Path, default=WEB_DIR / "dist", help="Ordner der gebauten Seite"
    )
    parser.add_argument(
        "--pruefsatz",
        type=Path,
        metavar="DATEI",
        help="Nichts bauen, nur die Prüffragen der KI mit den Zahlen dieser Seite schreiben",
    )
    parser.add_argument(
        "--fragen",
        type=Path,
        default=WEB_DIR.parent / "server" / "betrieb" / "ki" / "fragen.yaml",
        help="Die Prüffragen dazu",
    )
    arguments = parser.parse_args()
    if not (arguments.dist / "daten" / "stand.json").is_file():
        print(f"Fehler: in {arguments.dist} liegt keine gebaute Seite", file=sys.stderr)
        return 1
    if arguments.pruefsatz:
        filled = filled_questions(Workshop.of(arguments.dist, None), read_yaml(arguments.fragen))
        arguments.pruefsatz.parent.mkdir(parents=True, exist_ok=True)
        text = json.dumps(filled, ensure_ascii=False, indent=1)
        arguments.pruefsatz.write_text(text, encoding="utf-8", newline="\n")
        print(f"{len(filled['questions'])} Prüffragen -> {arguments.pruefsatz}")
        return 0
    try:
        result = build(arguments.dist)
    except site_builder().BuildError as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    print(
        f"Wissensbasis: {result['places']} Stellen, davon {result['answers']} fertige Antworten, "
        f"Suchindex {result['index_kb']} kB, Stand {result['commit']}"
    )
    for warning in result["warnings"]:
        print(f"Hinweis: {warning}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
