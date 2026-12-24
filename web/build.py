"""Build the website of OpenAHV as static files in ``web/dist/``.

The website shows numbers, it computes none. This script

1. runs the model through :mod:`ahv_model.web_export` and writes the numbers with their sources
   and decisions to ``daten/`` (JSON for the pages, the whole yearly table of every run as CSV),
2. renders the pages of ``web/texts/<language>/pages/`` (Markdown with HTML blocks) into the frame
   ``web/templates/frame.html``; numbers in the texts are tokens such as ``[[q fund_ratio base
   2040]]`` that are filled from the export, so no number is typed by hand,
3. renders the decision catalog ``docs/entscheidungen/`` as pages with its fixed anchors and,
   if ``uv run ahv build-docs`` has written its tables and numbers, the chapters of the method
   report ``docs/methodenbericht/`` as pages «Methode» that the catalog links to,
4. packs the model itself (Python code, parameters, tables) for the computation in the browser
   and copies the Python runtime from ``web/vendor/pyodide/`` (``web/fetch_pyodide.py``),
5. adds the platform for experts if ``site.yaml`` says so (``web/plattform.py``).

Usage::

    uv run python web/build.py                         # -> web/dist/, some minutes
    uv run python web/build.py --seiten index ueber    # only these pages again, without the model
    uv run python web/serve.py                         # http://127.0.0.1:8137/

The result is self-contained: no file of the website is loaded from another server.
"""

from __future__ import annotations

import argparse
import functools
import hashlib
import html
import importlib.util
import json
import math
import re
import shutil
import subprocess
import sys
import unicodedata
import urllib.parse
import zipfile
from collections import Counter
from collections.abc import Callable, Iterable, Mapping
from dataclasses import dataclass, field, replace
from decimal import ROUND_HALF_UP, Decimal
from functools import cache
from importlib import metadata
from pathlib import Path
from types import ModuleType
from typing import Any

from latex2mathml.converter import convert as latex_to_mathml
from markdown_it import MarkdownIt

from ahv_model import (
    paths,
    reference_age_effect,
    web_assumptions,
    web_export,
    web_sheet,
    web_start,
)
from ahv_model.assumptions import PREFIX
from ahv_model.decisions import HEADING as DECISION_HEADING
from ahv_model.decisions import PAGE_NAME, PARTS, anchor, is_page, read_page
from ahv_model.finance import indicators
from ahv_model.parameters import Override
from ahv_model.yaml_io import read_yaml

WEB_DIR = Path(__file__).resolve().parent
DIST_DIR = WEB_DIR / "dist"
STATIC_DIR = WEB_DIR / "static"
TEMPLATES_DIR = WEB_DIR / "templates"
TEXTS_DIR = WEB_DIR / "texts"
VENDOR_DIR = WEB_DIR / "vendor" / "pyodide"
SITE_FILE = WEB_DIR / "site.yaml"
SLIDERS_FILE = WEB_DIR / "sliders.yaml"
DECISIONS_FILE = WEB_DIR / "decisions.yaml"
EXAMPLES_FILE = WEB_DIR / "examples.yaml"
LINKS_FILE = WEB_DIR / "links.yaml"
CONTINUATION_FILE = WEB_DIR / "weiterrechnen.yaml"
PIN_FILE = WEB_DIR / "pyodide.json"
CHART_SOURCES_FILE = WEB_DIR / "fakten" / "quellen.yaml"
CATALOG_DIR = paths.REPO_ROOT / "docs" / "entscheidungen"

CATALOG_FOLDER = "entscheide"
"""Folder of the catalog pages in the website."""

METHOD_FOLDER = "methode"
"""Folder of the pages of the method report in the website."""

FOLDERS = (CATALOG_FOLDER, METHOD_FOLDER)
"""Entries of the navigation that are a folder of pages with an ``index.html``."""

OFFICIAL = web_export.OFFICIAL
THOUSANDS = "’"
MINUS = "−"
NARROW_SPACE = " "


POINT_COLUMNS = {
    "mehrwertsteuer": "required_vat_points",
    "lohnprozent": "required_contribution_points",
}
"""Name of a point in the texts (``[[g mehrwertsteuer 2031]]``) -> column of the points that balance
the result of a year."""

NOT_FOUND = "404"
"""The page for an address that does not exist. The web server shows it under any folder, so its
links start at the root of the site; it stands in no menu and not in the search."""


class BuildError(ValueError):
    """Something in the texts or the configuration of the website does not fit the model."""


def web_script(name: str) -> ModuleType:
    """Another script of ``web/`` as a module, e.g. ``plattform`` (the folder is no package)."""
    key = f"web_{name.replace('/', '_')}"
    if key not in sys.modules:
        spec = importlib.util.spec_from_file_location(key, WEB_DIR / f"{name}.py")
        if spec is None or spec.loader is None:
            raise BuildError(f"web/{name}.py lässt sich nicht laden")
        module = importlib.util.module_from_spec(spec)
        sys.modules[key] = module
        spec.loader.exec_module(module)
    return sys.modules[key]


plattform = web_script("plattform")


# --------------------------------------------------------------------------------------
# Numbers as text (the same rules as ``static/js/format.js``)
# --------------------------------------------------------------------------------------

UNIT_FORMATS: dict[str, tuple[float, int]] = {
    "percent_of_expenditure": (1.0, 1),
    "chf_million": (1e-3, 1),
    "chf_million_2025_prices": (1e-3, 1),
    "persons": (1e-6, 2),
    "per_100": (1.0, 1),
    "persons_per_pension": (1.0, 2),
    "percentage_points": (1.0, 2),
    "chf_per_month": (1.0, 0),
}
"""Unit of a quantity -> (factor for the display, decimals). Millions of francs are shown in
billions, persons in millions; the factor changes the unit of the display, not the number."""


def format_number(value: float, decimals: int = 0) -> str:
    """A number in the Swiss notation of the project: 1’234,5 and a true minus sign.

    Rounds the exact value of the float half away from zero, as ``toFixed`` does in the browser,
    so the build and the pages write the same text for the same number.
    """
    rounded = Decimal(abs(value)).quantize(Decimal(1).scaleb(-decimals), rounding=ROUND_HALF_UP)
    text = f"{rounded:,f}".replace(",", THOUSANDS).replace(".", ",")
    return text if value >= 0 or rounded == 0 else MINUS + text


def format_quantity(value: float | None, unit: str, texts: dict[str, str]) -> str:
    """A value of a quantity with its unit, e.g. «35,8 %» or «30,9 Mrd. Fr.»."""
    if value is None:
        return texts["zahl.kein_wert"]
    factor, decimals = UNIT_FORMATS[unit]
    return texts[f"einheit.{unit}"].replace("{zahl}", format_number(value * factor, decimals))


def format_months(ratio: float) -> str:
    """A fund in percent of a year's expenditure as months of expenditure, e.g. «3½» or «13».

    Below ten in halves, above in whole months; the computation is no more exact than that.
    ``formatMonths`` in ``static/js/plattform/zahlen.js`` writes the same.
    """
    size = abs(ratio) * 0.12
    halves = math.floor(2 * size + 0.5) if size < 9.75 else 2 * math.floor(size + 0.5)
    whole, half = divmod(halves, 2)
    if halves == 0:
        return "0"
    number = (format_number(whole) if whole else "") + ("½" if half else "")
    return MINUS + number if ratio < 0 else number


def tenths(share: float, texts: dict[str, str]) -> str:
    """A share of the runs in tenths, as a reader says it: «rund 7» or «5 bis 6».

    The simulation is no measurement: earlier forecasts say nothing about the width of the fan
    around «tief» and «hoch», so a text gives no single percent (decision L-4.5). A share further
    than 0.4 tenths from the next whole tenth names both neighbours. ``formatTenths``
    in ``static/js/format.js`` writes the same for the fan of the calculator.
    """
    exact = 10 * share
    if exact < 0.6:
        return texts["faecher.zehntel_wenig"]
    if exact > 9.4:
        return texts["faecher.zehntel_fast"]
    nearest, below = math.floor(exact + 0.5), math.floor(exact)
    if abs(exact - nearest) <= 0.4:
        return texts["faecher.zehntel_rund"].format(zahl=nearest)
    return texts["faecher.zehntel_zwischen"].format(von=below, bis=below + 1)


# --------------------------------------------------------------------------------------
# Texts with tokens
# --------------------------------------------------------------------------------------

TOKEN = re.compile(r"\[\[([a-z]) ([^\]]+)\]\]")
DOUBLE_STOP = re.compile(r"(\.</button>)\.(?!\.)")


@dataclass(frozen=True)
class Site:
    """What the pages are rendered from."""

    data: dict[str, Any]
    texts: dict[str, str]
    config: dict[str, Any]
    stand: dict[str, Any]
    language: str
    prepared: list[dict[str, Any]] = field(default_factory=list)
    """The prepared examples once computed (:func:`examples`): three places of the site use them."""

    def decision_link(self, code: str, root: str, short: bool = False) -> str:
        """A link to a decision of the catalog, with the title from the catalog."""
        if code not in self.data["decisions"]:
            raise BuildError(f"Entscheid {code} steht nicht im Katalog")
        decision = self.data["decisions"][code]
        target = f"{root}{CATALOG_FOLDER}/{decision['page'][:-3]}.html#{decision['anchor']}"
        label = code if short else f"{code} {decision['title']}"
        return f'<a class="entscheid" href="{target}">{html.escape(label)}</a>'

    def number_button(self, label: str, where: str) -> str:
        """A number the reader can ask «Woher?»: a button that opens its sources and decisions."""
        hint = html.escape(self.texts["woher.knopf"])
        return (
            f'<button type="button" class="zahl" data-woher="{html.escape(where)}" '
            f'title="{hint}">{html.escape(label).replace(" ", NARROW_SPACE)}</button>'
        )

    def year_index(self, year: int) -> int:
        """Place of a year in the yearly lists of the export.

        A year outside the model stops the build: counted from the base year, a year before it
        would be a negative index and silently give the value of another year.
        """
        years = self.data["model"]["years"]
        if year not in years:
            raise BuildError(f"Jahr {year} liegt nicht im Modell ({years[0]} bis {years[-1]})")
        return years.index(year)

    def token(self, kind: str, argument: str, root: str) -> str:
        """The HTML for one token of a text (kinds: see ``web/README.md``)."""
        parts = argument.split()
        model = self.data["model"]
        if kind == "q":  # a quantity of a run in a year
            column, run_id, year = parts[0], parts[1], int(parts[2])
            value = self.data["runs"][run_id]["yearly"][column][self.year_index(year)]
            unit = self.data["quantities"][column]["unit"]
            label = format_quantity(value, unit, self.texts)
            if parts[3:] == ["monate"]:  # the same number in months of expenditure
                if unit != "percent_of_expenditure" or value is None:
                    raise BuildError(f"«{column}» lässt sich nicht in Monaten sagen")
                label = format_months(value)
            return self.number_button(label, f"q|{column}|{run_id}|{year}")
        if kind == "m":  # a landmark year of a run
            name, run_id = parts
            marks = self.data["runs"][run_id]["landmarks"]
            year = marks[name]
            if year is None and name.startswith("fund_used_up") and not money_lasts(marks):
                raise BuildError(
                    f"Lauf «{run_id}»: «nie aufgebraucht» gilt nur, solange Geld angelegt ist "
                    "(Entscheid D-2.1)"
                )
            if year is None:
                return html.escape(
                    self.texts["zahl.nie"].replace("{jahr}", str(model["last_year"]))
                )
            return self.number_button(str(year), f"m|{name}|{run_id}")
        if kind == "a":  # what the word «aufgebraucht» leaves out and what goes on (decision D-2.1)
            return self.used_up_number(parts)
        if kind == "v":  # first year in which a quantity misses its threshold against the BSV
            missed = self.data["bsv"]["missed"][parts[0]]
            if not missed:
                raise BuildError(f"«{parts[0]}» hält seine Schwelle gegen das BSV in jedem Jahr")
            return str(missed[0])
        if kind == "w":  # a number of the Monte Carlo simulation (decision L-4.6)
            return self.simulation_number(parts)
        if kind == "t":  # the real return from which on the pots of an example pay off
            return f"{format_number(100 * pot_threshold(parts[0]), 1)}{NARROW_SPACE}%"
        if kind == "e":  # what a prepared example saves per year (mean of some years)
            return self.example_saving(parts[0], int(parts[1]), int(parts[2]))
        if kind == "g":  # what one point of VAT or of contributions brings (decision D-3.2)
            return self.point_yield(parts[0], int(parts[1]))
        if kind == "p":  # the value of a parameter in a scenario and a year
            parameter_id, scenario, year = parts[0], parts[1], int(parts[2])
            entry = self.data["parameters"][parameter_id]
            values = entry["values"].get(scenario, entry["values"]["base"])
            value = values[self.year_index(year)] if isinstance(values, list) else values
            decimals = parts[3] if len(parts) > 3 else "2"
            if decimals.endswith("%"):  # a share, written in percent
                label = f"{format_number(100 * value, int(decimals[:-1]))}{NARROW_SPACE}%"
            else:
                label = format_number(value, int(decimals))
            return self.number_button(label, f"p|{parameter_id}")
        if (
            kind == "b"
        ):  # a number of the example «Referenzalter 66» («Reicht das?», decision C-1.4)
            return html.escape(example_numbers(self)[parts[0]]).replace(" ", NARROW_SPACE)
        if kind == "h":  # the official horizon of a parameter, optionally plus some years
            horizon = self.data["parameters"][parts[0]]["horizon"]
            return str(horizon + (int(parts[1]) if len(parts) > 1 else 0))
        if kind == "j":  # a year of the model
            return str(model[parts[0]])
        if kind == "n":  # a count
            return format_number(self.counts()[parts[0]])
        if kind == "d":  # a decision, with its title
            return self.decision_link(parts[0], root)
        if kind == "k":  # a decision, code only
            return self.decision_link(parts[0], root, short=True)
        if kind == "x":  # a fixed note of the model, in its own wording
            note = model[parts[0]]
            return html.escape(" ".join(note) if isinstance(note, list) else note)
        if kind == "s":  # a value of the build (version, commit, dates)
            return html.escape(str(self.stand[parts[0]]))
        if kind == "u":  # an address of the configuration
            return html.escape(str(self.config[parts[0]]))
        raise BuildError(f"Unbekanntes Zeichen «[[{kind} {argument}]]»")

    def used_up_number(self, parts: list[str]) -> str:
        """A number next to the year the money of the fund is used up (decision D-2.1).

        ``ohne_darlehen <run> <year>``: the fund without the loan to the IV in percent of the
        expenditure, the second column of the BSV; ``darlehen <run> <year>``: the loan itself;
        ``gedeckt <run>``: how much of the expenditure the running revenue covers in the first
        year that ends without money; ``tief <run>`` and ``tief_jahr <run>``: the lowest fund of
        the projection, with the loan, in percent of the expenditure, and its year. Plain text, no
        button: they are derived from two quantities or many years, and «Woher?» shows one number.
        """
        name, run_id = parts[0], parts[1]
        run = self.data["runs"][run_id]
        yearly = run["yearly"]
        if name in ("tief", "tief_jahr"):
            ratio = yearly["fund_ratio"]
            place = min(range(1, len(ratio)), key=lambda index: ratio[index])
            if name == "tief_jahr":
                return str(self.data["model"]["years"][place])
            label = format_quantity(ratio[place], "percent_of_expenditure", self.texts)
            return html.escape(label).replace(" ", NARROW_SPACE)
        if name == "gedeckt":
            first = run["landmarks"]["fund_used_up_first"]
            if first is None:
                raise BuildError(f"Lauf «{run_id}»: Das Geld im Fonds ist nie aufgebraucht")
            covered = 100 + yearly["pay_as_you_go_share"][self.year_index(first)]
            return f"{format_number(covered, 0)}{NARROW_SPACE}%"
        place = self.year_index(int(parts[2]))
        money = yearly["fund_excl_iv_debt"][place]
        if name == "darlehen":
            label = format_quantity(yearly["fund"][place] - money, "chf_million", self.texts)
        elif name == "ohne_darlehen":
            ratio = float(indicators.fund_ratio(money, yearly["expenditure"][place]))
            label = format_quantity(ratio, "percent_of_expenditure", self.texts)
        else:
            raise BuildError(f"Unbekannte Zahl zum Fonds «{' '.join(parts)}»")
        return html.escape(label).replace(" ", NARROW_SPACE)

    def simulation_number(self, parts: list[str]) -> str:
        """A number of the stored Monte Carlo simulation of an official scenario.

        ``leer <percentile> <run>``: the year the money of the fund is used up at the percentile
        10, 50 or 90; ``bis <year> <run>``: the share of runs in which that happens by a year;
        ``nie <run>``: the share of runs in which money stays invested to the end;
        ``unter <percent> <year> <run>``: the probability of a fund, with the loan to the IV, below
        0 or 50 percent of the expenditure in a year. ``zehntel`` in front of ``bis`` or ``nie``
        gives the share in tenths of the runs, «rund 7» or «5 bis 6» (:func:`tenths`).
        """
        in_tenths = parts[0] == "zehntel"
        parts = parts[1:] if in_tenths else parts
        scenario = self.data["stochastic"]["scenarios"][parts[-1]]
        if parts[0] in ("bis", "nie"):
            until = self.year_index(int(parts[1])) + 1 if parts[0] == "bis" else 0
            empty = scenario["empty"]
            share = sum(empty["by_year"][:until]) if until else empty["never"]
            if in_tenths:
                return tenths(share, self.texts)
            return f"{format_number(100 * share)}{NARROW_SPACE}%"
        if parts[0] == "leer":
            year = scenario["empty"]["percentiles"][parts[1]]
            if year is None:
                return html.escape(
                    self.texts["faecher.nach"].replace(
                        "{jahr}", str(self.data["model"]["last_year"])
                    )
                )
            return str(year)
        if parts[0] == "unter":
            share = scenario["below"][parts[1]][self.year_index(int(parts[2]))]
            return f"{format_number(share * 100, 0)}{NARROW_SPACE}%"
        raise BuildError(f"Unbekannte Zahl der Simulation «{' '.join(parts)}»")

    def example_saving(self, example_id: str, first: int, last: int) -> str:
        """Mean yearly saving of a prepared example in billion francs at current prices.

        The expenditure of its scenario minus that of the example, computed by the model
        (:func:`ahv_model.web_export.calculate`), over the years ``first`` to ``last``.
        """
        listed = read_yaml(EXAMPLES_FILE)["examples"]
        example = next(entry for entry in listed if entry["id"] == example_id)
        based_on = example["based_on"]
        settings = web_export.site_settings(example["values"])
        own = web_export.calculate(based_on, settings)["yearly"]["expenditure"]
        reference = self.data["runs"][based_on]["yearly"]["expenditure"]
        places = range(self.year_index(first), self.year_index(last) + 1)
        saving = sum(reference[place] - own[place] for place in places) / len(places)
        return format_quantity(saving, "chf_million", self.texts).replace(" ", NARROW_SPACE)

    def point_yield(self, name: str, year: int) -> str:
        """What one point brings the AHV in a year of the base case, at prices of 2025 (D-3.2).

        The model gives the points that balance the result of a year, so one point is worth that
        result divided by them. ``name`` is a key of :data:`POINT_COLUMNS`.
        """
        yearly = self.data["runs"][web_export.BASE]["yearly"]
        place = self.year_index(year)
        missing = -yearly["pay_as_you_go_result_2025_prices"][place]
        worth = missing / yearly[POINT_COLUMNS[name]][place]
        label = format_quantity(worth, "chf_million_2025_prices", self.texts)
        return html.escape(label).replace(" ", NARROW_SPACE)

    def counts(self) -> dict[str, int]:
        """Counts the texts may name."""
        parameters = self.data["parameters"].values()
        return {
            "parameters": len(self.data["parameters"]),
            "sliders": sum(1 for p in parameters if p["slider"] and p["slider"]["offered"]),
            "official": sum(1 for p in parameters if p["kind"] == "official"),
            "assumptions": sum(1 for p in parameters if p["kind"] != "official"),
            "tables": len(self.data["tables"]),
            "sources": len(self.data["sources"]),
            "decisions": len(self.data["decisions"]),
            "sliders_without_effect": len(self.data["sliders_without_effect"]),
            "scenario_files": len(self.data["runs"]) - len(OFFICIAL),
            "years": len(self.data["model"]["years"]),
        }

    def fill(self, text: str, root: str) -> str:
        """Replace every token of a text or a rendered page."""
        try:
            filled = TOKEN.sub(lambda m: self.token(m.group(1), m.group(2), root), text)
        except (KeyError, IndexError, ValueError) as error:
            raise BuildError(f"Zeichen nicht auflösbar ({error!r}) in: {text[:200]}") from error
        # A number whose unit ends with a full stop («60,4 Mrd. Fr.») closes a sentence by itself.
        return DOUBLE_STOP.sub(r"\1", filled)


# --------------------------------------------------------------------------------------
# Markdown
# --------------------------------------------------------------------------------------

DISPLAY_MATH = re.compile(r"\$\$(.+?)\$\$", re.S)
INLINE_MATH = re.compile(r"\$([^$\n]+)\$")
HREF = re.compile(r'href="([^"]+)"')
TABLE = re.compile(r"<table>.*?</table>", re.S)
HEADING = re.compile(r"<h([1-6])>(.*?)</h\1>", re.S)
EXPLICIT_ID = re.compile(r"\s*\{#([\w.:-]+)\}$")
"""The ``id`` a heading of the method report names itself (``## Titel {#sec-name}``)."""


def with_heading_ids(rendered: str) -> str:
    """Give every heading without an ``id`` one made from its text, so links to it work.

    The rule is the one of GitHub, where the catalog is read as Markdown: lower case, spaces as
    hyphens, punctuation removed; a repeated heading gets ``-1``, ``-2`` and so on. A heading
    whose name an anchor of the page already carries (``<a id="…"></a>``) gets none: an ``id``
    stands once in a page. A heading that names its ``id`` itself (``{#sec-name}`` at its end, as
    in the method report) keeps that one.
    """
    seen: dict[str, int] = {}
    taken = set(re.findall(r'\sid="([^"]+)"', rendered))
    taken |= set(re.findall(r"\{#([\w.:-]+)\}</h[1-6]>", rendered))

    def add(match: re.Match[str]) -> str:
        explicit = EXPLICIT_ID.search(match.group(2))
        if explicit is not None:
            title = match.group(2)[: explicit.start()]
            return f'<h{match.group(1)} id="{explicit.group(1)}">{title}</h{match.group(1)}>'
        text = html.unescape(re.sub(r"<[^>]+>", "", match.group(2)))
        slug = re.sub(r"[^\w\- ]", "", text.strip().lower()).replace(" ", "-")
        count = seen.get(slug, 0)
        seen[slug] = count + 1
        identifier = slug if count == 0 else f"{slug}-{count}"
        if identifier in taken:  # an anchor of the page already has this name: no second one
            return match.group(0)
        return f'<h{match.group(1)} id="{identifier}">{match.group(2)}</h{match.group(1)}>'

    return HEADING.sub(add, rendered)


def render_markdown(source: str, math: bool, raw_html: bool = True) -> str:
    """Markdown as HTML; formulas between dollar signs become MathML (no script needed).

    With ``raw_html=False`` a tag in the text is shown as text, as the method report wants it
    (``from: markdown-raw_html`` in ``docs/_quarto.yml``: «<Name>» is a placeholder, no tag).
    """
    formulas: list[str] = []

    def keep(match: re.Match[str], display: str) -> str:
        formulas.append(latex_to_mathml(match.group(1).strip(), display=display))
        return f"MATHPLACEHOLDER{len(formulas) - 1}X"

    if math:
        source = DISPLAY_MATH.sub(lambda m: keep(m, "block"), source)
        source = INLINE_MATH.sub(lambda m: keep(m, "inline"), source)
    rendered = MarkdownIt("commonmark", {"html": raw_html}).enable("table").render(source)
    rendered = TABLE.sub(lambda m: f'<div class="tabellenrahmen">{m.group(0)}</div>', rendered)
    # A column set right in Markdown comes as a style attribute, which the CSP of the site blocks.
    rendered = rendered.replace(' style="text-align:right"', ' class="rechts"')
    rendered = with_heading_ids(rendered)
    return re.sub(r"MATHPLACEHOLDER(\d+)X", lambda m: formulas[int(m.group(1))], rendered)


def catalog_target(name: str) -> str:
    """File name of a catalog page in the website (``README.md`` is the index)."""
    return "index.html" if name == "README.md" else name[:-3] + ".html"


CATALOG_TEMPLATE = "vorlage.md"
"""The pattern for new decisions: a tool for whoever writes one, not a page for readers."""


def rewrite_catalog_links(rendered: str, repo_url: str, report: MethodReport | None = None) -> str:
    """Links between catalog pages stay inside the website, other files point to the repo.

    A link to a chapter of the method report leads to its page «Methode», if it was built.
    """

    def target(match: re.Match[str]) -> str:
        link = match.group(1)
        if re.match(r"^[a-z]+:|^#", link):
            return match.group(0)
        file, _, fragment = link.partition("#")
        suffix = f"#{fragment}" if fragment else ""
        if "/" not in file and file.endswith(".md") and file != CATALOG_TEMPLATE:
            if not (CATALOG_DIR / file).is_file():
                raise BuildError(f"Katalog: Verweis auf «{file}», die Datei fehlt")
            return f'href="{catalog_target(file)}{suffix}"'
        chapter = report.page_of(CATALOG_DIR / file) if report else None
        if chapter is not None:
            return f'href="../{METHOD_FOLDER}/{chapter.address(fragment)}"'
        path = (CATALOG_DIR / file).resolve().relative_to(paths.REPO_ROOT).as_posix()
        return f'href="{repo_url}/blob/main/{path}{suffix}" rel="noopener"'

    return HREF.sub(target, rendered)


def front_matter(source: str) -> tuple[dict[str, str], str]:
    """The head of a page file (``key: value`` lines between ``---``) and its body."""
    if not source.startswith("---\n"):
        raise BuildError("Seite ohne Kopf («---» in der ersten Zeile)")
    head, _, body = source[4:].partition("\n---\n")
    fields = dict(line.split(": ", 1) for line in head.splitlines() if line.strip())
    return fields, body


# --------------------------------------------------------------------------------------
# The switches «quellcode_oeffentlich» and «plattform»: texts in two wordings, no links to
# github.com while the source code is not public
# --------------------------------------------------------------------------------------

VARIANT_LINE = re.compile(r"([ \t]*)@(offen|zu|mit|ohne) ")
"""A line of a page text that holds for one setting of a switch: ``@offen …`` or ``@zu …`` for the
source code, ``@mit …`` or ``@ohne …`` for the platform. A line can carry one of each."""

PLATFORM_LINE = re.compile(r"(?m)^[ \t]*(?:@(?:offen|zu) )?@(?:mit|ohne) |^<!--/?plattform-->$")
"""What makes a page read differently with the platform."""

PLATFORM_BLOCK = re.compile(r"(?ms)^<!--plattform-->\n(.*?)^<!--/plattform-->\n")
"""Parts of the catalog that hold only with the platform: paragraphs of a decision, or a whole one.
GitHub shows them in any case."""

INDEX_ENTRY = re.compile(r"(?m)^\| \[[A-Z]-\d+\.\d+\]\(([^)#]+)#")
"""A row of the index of the catalog: the page of its decision."""

PLATFORM_MODULES = ("web_result.py",)
"""Modules of the model that the calculator does not need. With the platform, ``web/recht/bauen.py``
puts them into the website. The bundle of the model is the same with and without it."""

CLOSED_TEXTS = {
    "fuss.kontakt": "fuss.kontakt_zu",
    "rechner.selbsttest_schlecht": "rechner.selbsttest_schlecht_zu",
}
"""Texts of ``ui.yaml`` that have a second wording for as long as the source code is not public."""


def choose_variants(body: str, public: bool, platform: bool = False) -> str:
    """The body of a page for one setting of the switches.

    A line that starts with ``@offen `` stays if the source code is public, one that starts with
    ``@zu `` stays if it is not; ``@mit `` and ``@ohne `` do the same for the platform. The mark is
    removed and the indentation before it is kept.
    """
    kept = {"offen" if public else "zu", "mit" if platform else "ohne"}
    lines = []
    for line in body.split("\n"):
        while (mark := VARIANT_LINE.match(line)) and mark.group(2) in kept:
            line = mark.group(1) + line[mark.end() :]
        if mark is None:
            lines.append(line)
    return "\n".join(lines)


METHOD_LINK = re.compile(r'<a\b[^>]*href="(?:\.\./|/)?methode/[^"]*"[^>]*>(.*?)</a>', re.S)
"""A link to a page of the method report; the text of the link stays if the pages are not built."""


def without_github_links(page: str) -> str:
    """A page without its links to github.com: the text of each link stays, the link goes."""
    without: str = plattform.GITHUB_LINK.sub(r"\1", page)
    return without


# --------------------------------------------------------------------------------------
# Prepared examples for the calculator («Was wäre, wenn …?»)
# --------------------------------------------------------------------------------------

EXAMPLES_MARK = "<!--beispiele-->"
QUESTIONS_MARK = "<!--fragen-->"
"""Where a page shows the prepared examples (a line of its own in the page text)."""

EXAMPLE_VALUE = re.compile(
    r"\{(wert|basis|horizont|start|schritt|erreicht|rendite|schwelle):([a-z0-9_]+)\}"
)

EXAMPLE_LATE_YEAR = 2070
"""The second year of every card; the first is the last year the BSV computes. All cards show the
same two years, so no card shows the best or the worst year of its lever."""

TURN_POINTS = 1.0
"""Points of one yearly expenditure from which an effect counts when its sign is compared."""


def setting_number(setting: Any) -> float:
    """The number of a setting of an example: a reform's value, a support point or the number."""
    if isinstance(setting, dict):
        return float(setting["reform"]["value"] if "reform" in setting else setting["support"])
    return float(setting)


def reform_of(setting: Any, parameter_id: str) -> dict[str, Any]:
    """The reform of a setting; a text asks for its start or step only where there is one."""
    if not (isinstance(setting, dict) and "reform" in setting):
        raise BuildError(
            f"Der Text eines Beispiels nennt Start oder Schritt von {parameter_id}, "
            "aber der Wert ist keine Reform"
        )
    return setting["reform"]


def format_parameter(entry: dict[str, Any], value: float) -> str:
    """A value of a parameter as the pages write it: shares in percent, as many decimals as it has.

    The same rule as ``formatParameter`` in ``static/js/kern.js`` (at most four decimals).
    """
    share = entry["unit"].startswith(("Anteil", "Wahrscheinlichkeit"))
    shown = Decimal(repr(value * 100 if share else value)).quantize(Decimal("0.0001"))
    shown = shown.normalize() if shown != shown.to_integral() else shown.to_integral()
    decimals = max(0, -int(shown.as_tuple().exponent))
    text = format_number(float(shown), decimals)
    return f"{text}{NARROW_SPACE}%" if share else text


def base_value(site: Site, parameter_id: str, scenario: str) -> str:
    """The value of a parameter in a scenario from the first projection year on, or its range."""
    entry = site.data["parameters"][parameter_id]
    values = entry["values"].get(scenario, entry["values"]["base"])
    if not isinstance(values, list):
        return format_parameter(entry, values)
    projected = values[1:]
    low, high = min(projected), max(projected)
    if low == high:
        return format_parameter(entry, low)
    return site.texts["beispiel.spanne"].format(
        von=format_parameter(entry, low), bis=format_parameter(entry, high)
    )


def support_value(site: Site, parameter_id: str, scenario: str) -> str:
    """The value of a development in a scenario in the year of its support point (Q-2.12).

    An example says «88,55 by 2055»; beside it stands the scenario in 2055 and not its range up to
    2130, which made the scenario look higher than the example.
    """
    entry = site.data["parameters"][parameter_id]
    values = entry["values"].get(scenario, entry["values"]["base"])
    return format_parameter(entry, values[site.year_index(entry["slider"]["support_year"])])


def reached_year(site: Site, parameter_id: str, based_on: str, setting: Any) -> int:
    """The first year a reform has reached its value (decision Q-2.13, @eq-reform-uebergang)."""
    reform = reform_of(setting, parameter_id)
    entry = site.data["parameters"][parameter_id]
    values = entry["values"].get(based_on, entry["values"]["base"])
    own = float(values[1] if isinstance(values, list) else values)
    if reform.get("per_year") is None:
        return int(reform["start"])
    steps = math.ceil(abs(reform["value"] - own) / reform["per_year"] - 1e-9)
    return int(reform["start"]) + max(steps, 1) - 1


@cache
def pot_threshold(example_id: str) -> float:
    """The real return of the pots of an example from which on the AHV fund ends higher (D-5.2).

    Two places of the site name it, the card and the figure of the pot; the runs are done once.
    """
    listed = read_yaml(EXAMPLES_FILE)["examples"]
    example = next(entry for entry in listed if entry["id"] == example_id)
    settings = web_export.site_settings(example["values"])
    return web_export.pot_break_even_return(example["based_on"], settings)


def turning_year(own: list[float], official: list[float], years: list[int]) -> int | None:
    """The last year in which an effect on the fund has the opposite sign of its end, or ``None``.

    Effects smaller than :data:`TURN_POINTS` have no sign. A lever that first costs and pays off
    late has such a year; without it a card with two years would leave out how the story ends.
    """
    effects = [a - b for a, b in zip(own, official, strict=True)]
    end = effects[-1]
    if abs(end) < TURN_POINTS:
        return None
    opposite = [
        year
        for year, effect in zip(years, effects, strict=True)
        if abs(effect) >= TURN_POINTS and (effect > 0) != (end > 0)
    ]
    return opposite[-1] if opposite else None


def example_effect(
    site: Site, based_on: str, settings: dict[str, Any], year: int
) -> dict[str, str]:
    """What the saving of an example is made of in one year, at prices of 2025, as texts.

    The numbers of the sentence next to a card: pensions saved, contributions, the lower federal
    contribution, the net effect on the pay-as-you-go result and the deficit of the base case in the
    same year. Every number comes from a run of the model (decision C-1.4).
    """
    base = reference_age_effect.run_settings({}, based_on).yearly
    reform = reference_age_effect.run_settings(settings, based_on).yearly

    def change(column: str) -> float:
        return float(reform[column][year] - base[column][year])

    def amount(value: float) -> str:
        return format_quantity(value, "chf_million", site.texts)

    return {
        "jahr": str(year),
        "renten": amount(-change("expenditure_2025_prices")),
        "beitraege": amount(change("contributions_2025_prices")),
        "bund": amount(-change("federal_contribution_2025_prices")),
        "netto": amount(change("pay_as_you_go_result_2025_prices")),
        "defizit": amount(-float(base["pay_as_you_go_result_2025_prices"][year])),
    }


def example_enough(
    site: Site, based_on: str, settings: dict[str, Any], enough: dict[str, Any]
) -> dict[str, str]:
    """«Is it enough?» for an example with a higher reference age, as texts (decision C-1.4).

    The lowest value of the fund and the last year in which it lies below one yearly expenditure
    (Art. 107 para. 3 AHVG), and the fund in a year with three rates of the cut for early drawing:
    the law, the actuarially neutral rate and no cut.

    Raises
    ------
    BuildError
        If the sentence of the card would be wrong: the fund falls below zero with one of the three
        rates, or never lies below one yearly expenditure.
    """
    year, neutral = int(enough["year"]), float(enough["neutral_rate"])
    law = site.data["parameters"]["early_withdrawal_reduction_rate"]["values"]["base"]
    runs = {
        name: reference_age_effect.run_settings(settings, based_on, rate)
        for name, rate in (("gesetz", None), ("neutral", neutral), ("ohne", 0.0))
    }
    floors = {name: reference_age_effect.fund_floor(run) for name, run in runs.items()}
    floor = floors["gesetz"]
    if min(f.lowest for f in floors.values()) < 0 or floor.last_year_below is None:
        raise BuildError("Karte «Referenzalter»: Der Satz «Reicht das?» stimmt nicht mehr")

    def ratio(value: float) -> str:
        return format_quantity(value, "percent_of_expenditure", site.texts)

    # The yearly gain against the yearly gap of the base case, from the first full year to `year`.
    base = reference_age_effect.run_settings({}, based_on).yearly["pay_as_you_go_share"]
    share = runs["gesetz"].yearly["pay_as_you_go_share"]
    span = slice(reference_age_effect.STAGED_FULL, year)
    gain, gap = (share - base).loc[span], -base.loc[span]
    if min(gain.min(), gap.min()) <= 0:
        raise BuildError("Karte «Referenzalter»: Gewinn oder Lücke ist nicht in jedem Jahr positiv")
    return {
        "von": str(reference_age_effect.STAGED_FULL),
        "gewinn_von": format_number(float(gain.min()), 1),
        "gewinn_bis": format_number(float(gain.max()), 1),
        "luecke_von": format_number(float(gap.min()), 1),
        "luecke_bis": format_number(float(gap.max()), 1),
        "jahr": str(year),
        "bis": str(floor.last_year_below),
        "tief": ratio(floor.lowest),
        "tief_jahr": str(floor.lowest_year),
        "satz": f"{format_number(100 * law, 1)} %",
        "satz_neutral": f"{format_number(100 * neutral, 1)} %",
        **{name: ratio(float(run.yearly["fund_ratio"][year])) for name, run in runs.items()},
    }


def example_numbers(site: Site) -> dict[str, str]:
    """The numbers of «Is it enough?» of the example with a higher reference age, for a page."""
    example = next(entry for entry in read_yaml(EXAMPLES_FILE)["examples"] if "enough" in entry)
    settings = web_export.site_settings(example["values"])
    return example_enough(site, example["based_on"], settings, example["enough"])


def money_lasts(landmarks: dict[str, int | None]) -> bool:
    """Whether a run has money invested up to its last year: only then a page says «nie»."""
    return landmarks["fund_debt_interest_first"] is None


def used_up_words(site: Site, landmarks: dict[str, int | None]) -> str:
    """The year the money of the fund is used up, or the words for a run without one (D-2.1)."""
    year = landmarks["fund_used_up_first"]
    if year is not None:
        return str(year)
    if money_lasts(landmarks):
        return site.texts["zahl.nie"].replace("{jahr}", str(site.data["model"]["last_year"]))
    return site.texts["zahl.nichts_angelegt"].replace(
        "{jahr}", str(landmarks["fund_debt_interest_first"])
    )


def fund_words(
    site: Site, shown: list[int], run: dict[str, Any], official: dict[str, Any] | None = None
) -> dict[str, str]:
    """The fund of a run, and of its scenario, in the two years of a card, for its sentences."""
    words = {}
    for name, year in zip(("", "_spaet"), shown, strict=True):
        place = site.year_index(year)
        words[f"jahr{name}"] = str(year)
        for key, source in (("wert", run), ("basis", official)):
            if source is not None:
                value = source["yearly"]["fund_ratio"][place]
                label = format_quantity(value, "percent_of_expenditure", site.texts)
                words[f"{key}{name}"] = label.replace(" ", NARROW_SPACE)
    return words


def turn_sentence(site: Site, run: dict[str, Any], official: dict[str, Any]) -> str | None:
    """What becomes of an effect on the fund that changes its sign after the years of the card."""
    years = site.data["model"]["years"]
    own, reference = run["yearly"]["fund_ratio"], official["yearly"]["fund_ratio"]
    turn = turning_year(own, reference, years)
    if turn is None:
        return None
    key = "beispiel.dreht_hoeher" if own[-1] > reference[-1] else "beispiel.dreht_tiefer"
    ends = fund_words(site, [years[-1]] * 2, run, official)
    return site.texts[key].format(
        jahr=turn,
        folgejahr=turn + 1,
        ende=years[-1],
        **{name: ends[name] for name in ("wert", "basis")},
    )


def address_of(based_on: str, values: Mapping[str, Any]) -> str:
    """Scenario and settings as the part of an address after «rechner.html#».

    A number or the name of an assumption stands as it is, everything else as JSON (decision
    Q-2.13).
    """

    def written(setting: Any) -> str:
        if isinstance(setting, dict):
            return urllib.parse.quote(json.dumps(setting, separators=(",", ":")), safe="")
        return str(setting)

    scenario = [] if based_on == web_export.BASE else [f"s={based_on}"]
    return "&".join(scenario + [f"{key}={written(value)}" for key, value in values.items()])


NO_SETTING = frozenset({"v", "regler", "topf", "von", "bis", "bsv", "rueck"})
"""What an address may name besides settings and the scenario: its version, the card or the pot to
show, the period and the comparison series of the charts."""


def settings_of(address: str) -> tuple[str, dict[str, Any]]:
    """Scenario and settings that an address of the calculator names (the part after «#»)."""
    based_on, values = web_export.BASE, {}
    for key, text in urllib.parse.parse_qsl(address, strict_parsing=True):
        if key == "s":
            based_on = text
        elif key not in NO_SETTING:
            try:
                values[key] = json.loads(text)
            except json.JSONDecodeError:
                values[key] = text  # an uncertain assumption: the name of its value
    return based_on, web_export.site_settings(values)


def linked_settings() -> list[tuple[str, dict[str, Any]]]:
    """Scenario and settings of every link whose result the build computes in advance.

    Every uncertain assumption with each of its values, the runs with several of them together
    (decision L-3.6) and the links of ``links.yaml``. The prepared examples have their own files
    (:func:`examples`).
    """
    content = web_export.inputs().assumptions
    assumptions: list[dict[str, Any]] = [
        {PREFIX + key: name}
        for key, assumption in content.assumptions.items()
        for name in assumption.alternatives
    ]
    assumptions += [dict(content.settings(name)) for name in content.together]
    listed = [settings_of(link) for link in read_yaml(LINKS_FILE)["links"]]
    return [(web_export.BASE, values) for values in assumptions] + listed


def prepared_links(wanted: Iterable[tuple[str, dict[str, Any]]]) -> list[dict[str, Any]]:
    """The results of settings that links open, computed before anyone opens them.

    The browser loads the model for a while; until then the calculator shows these results
    (decision G-3.6, point 8).

    Parameters
    ----------
    wanted : Iterable[tuple[str, dict[str, Any]]]
        Scenario and settings (:func:`linked_settings`).

    Returns
    -------
    list[dict[str, Any]]
        ``address`` (after «#»), ``file`` (name in ``daten/`` without its ending) and ``run``
        (:func:`ahv_model.web_export.calculate`), each setting once.

    Raises
    ------
    BuildError
        If a link names something the model does not take, or the model stops its run.
    """
    entries: dict[str, dict[str, Any]] = {}
    for based_on, values in wanted:
        address = address_of(based_on, values)
        # the same setting gets the same file in every build, whatever its place in the list
        name = hashlib.sha256(json.dumps([based_on, values], sort_keys=True).encode()).hexdigest()
        if name in entries:
            continue
        try:
            result = web_export.calculate(based_on, values)
        except web_export.SliderError as error:
            raise BuildError(f"links.yaml: {address}: {error.problems}") from error
        except (ValueError, AssertionError) as error:
            raise BuildError(f"links.yaml: {address}: Das Modell bricht ab: {error}") from error
        entries[name] = {"address": address, "file": f"vorab-{name[:12]}", "run": result}
    return list(entries.values())


def examples(site: Site) -> list[dict[str, Any]]:
    """The prepared examples: slider values, texts and what the model computes for them.

    An example may carry a reform with a start year and a step (``{reform: {value, start,
    per_year}}``), an ``upper`` setting that is run next to it (the upper limit of an assumption)
    and an ``explain`` year for the sentence that says what the saving is made of; ``enough`` adds
    the answer to «Is it enough?».

    Raises
    ------
    BuildError
        If an example names a value the model does not accept as a slider, if the
        model stops its run, or if the texts and the examples do not name the same ones.
    """
    if site.prepared:
        return site.prepared
    listed = read_yaml(EXAMPLES_FILE)["examples"]
    texts = read_yaml(TEXTS_DIR / site.language / "beispiele.yaml")["examples"]
    if [example["id"] for example in listed] != list(texts):
        raise BuildError("examples.yaml und beispiele.yaml nennen nicht dieselben Beispiele")
    model = site.data["model"]
    result = []
    for example in listed:
        based_on, values = example["based_on"], example["values"]
        shown = [model["last_year_of_bsv_comparison"], EXAMPLE_LATE_YEAR]
        settings = web_export.site_settings(values)  # a development: support point (Q-2.12)
        try:
            run = web_export.calculate(based_on, settings)
            upper = example.get("upper")
            run_upper = (
                web_export.calculate(based_on, web_export.site_settings({**values, **upper}))
                if upper
                else None
            )
        except web_export.SliderError as error:
            raise BuildError(f"Beispiel {example['id']}: {error.problems}") from error
        except (ValueError, AssertionError) as error:
            raise BuildError(f"Beispiel {example['id']}: Das Modell bricht ab: {error}") from error
        official = site.data["runs"][based_on]

        def filled(
            match: re.Match[str],
            values: dict[str, Any] = values,
            based_on: str = based_on,
            example_id: str = example["id"],
        ) -> str:
            kind, parameter_id = match.groups()
            if kind == "basis":
                return base_value(site, parameter_id, based_on)
            if kind == "horizont":  # of the scenario, in the year the setting reaches its value
                return support_value(site, parameter_id, based_on)
            if kind == "start":
                return str(reform_of(values[parameter_id], parameter_id)["start"])
            if kind == "schritt":
                step = reform_of(values[parameter_id], parameter_id)["per_year"]
                return format_number(step * 12, 0)
            if kind == "erreicht":
                return str(reached_year(site, parameter_id, based_on, values[parameter_id]))
            if kind == "rendite":  # of a pot, real, after its costs
                share = web_export.default_pot_returns()[parameter_id]
                return f"{format_number(100 * share, 2)}{NARROW_SPACE}%"
            if kind == "schwelle":  # the return of the pots from which on the fund gains in the end
                return f"{format_number(100 * pot_threshold(example_id), 1)}{NARROW_SPACE}%"
            entry = site.data["parameters"][parameter_id]
            return format_parameter(entry, setting_number(values[parameter_id]))

        text = EXAMPLE_VALUE.sub(filled, texts[example["id"]]["text"])
        explain = example.get("explain")
        result.append(
            {
                "id": example["id"],
                "title": texts[example["id"]]["title"],
                "question": texts[example["id"]].get("frage"),
                "text": text,
                "address": f"rechner.html#{address_of(based_on, values)}",
                "run": run,
                "fund": fund_words(site, shown, run, official),
                "fund_upper": None if run_upper is None else fund_words(site, shown, run_upper),
                "turn": turn_sentence(site, run, official),
                "upper_text": None
                if not upper
                else {
                    key: format_parameter(site.data["parameters"][key], setting_number(value))
                    for key, value in upper.items()
                },
                "used_up": used_up_words(site, run["landmarks"]),
                "used_up_official": used_up_words(site, official["landmarks"]),
                "effect": None
                if not explain
                else example_effect(site, based_on, settings, int(explain["year"])),
                "enough": None
                if "enough" not in example
                else example_enough(site, based_on, settings, example["enough"]),
            }
        )
    site.prepared.extend(result)
    return result


def uncertain_assumptions(site: Site) -> dict[str, Any]:
    """The uncertain assumptions with their texts and the numbers of their runs (decision L-3.6).

    Raises
    ------
    BuildError
        If the texts and ``parameters/assumptions.yaml`` do not name the same ones.
    """
    content = web_assumptions.for_site()
    file = read_yaml(TEXTS_DIR / site.language / "unsicher.yaml")
    listed = web_export.inputs().assumptions
    overlaps = {a.overlap for a in listed.assumptions.values() if a.overlap}
    for names, written in (
        (set(listed.assumptions), set(file["annahmen"])),
        (overlaps, set(file["ueberschneidung"])),
        (set(listed.together), set(file["zusammen"])),
        *(
            (set(assumption.alternatives), set(file["annahmen"].get(key, {}).get("andere", ())))
            for key, assumption in listed.assumptions.items()
        ),
    ):
        if names != written:
            raise BuildError(f"unsicher.yaml: Kennungen passen nicht: {sorted(names ^ written)}")

    def filled(template: str, overrides: Mapping[str, Override] | None = None) -> str:
        def number(match: re.Match[str]) -> str:
            kind, parameter_id = match.groups()
            if kind == "basis":
                return base_value(site, parameter_id, web_export.BASE)
            value = overrides[parameter_id].value if kind == "wert" and overrides else None
            if value is None:
                raise BuildError(f"unsicher.yaml: «{match.group(0)}» hat keinen Wert")
            return format_parameter(site.data["parameters"][parameter_id], float(value))

        return EXAMPLE_VALUE.sub(number, template)

    def with_texts(entry: dict[str, Any]) -> dict[str, Any]:
        words, overrides = file["annahmen"][entry["id"]], listed.assumptions[entry["id"]]
        return {
            **entry,
            "title": words["titel"],
            "question": words["frage"],
            "base_text": filled(words["modell"]),
            "why": words["warum"],
            "who": words["klaeren"],
            "alternatives": [
                {
                    **alternative,
                    "text": filled(
                        words["andere"][alternative["id"]],
                        overrides.alternatives[alternative["id"]],
                    ),
                }
                for alternative in entry["alternatives"]
            ],
        }

    return {
        **content,
        "assumptions": [with_texts(entry) for entry in content["assumptions"]],
        "overlaps": file["ueberschneidung"],
        "together": [
            {
                **entry,
                "title": file["zusammen"][entry["id"]]["titel"],
                "text": file["zusammen"][entry["id"]]["text"],
            }
            for entry in content["together"]
        ],
    }


def questions_html(site: Site) -> str:
    """The question buttons at the top of the calculator: a prepared example each, as a link."""
    buttons = [
        f'<li><a class="knopf" href="{html.escape(example["address"])}">'
        f"{html.escape(example['question'])}</a></li>"
        for example in examples(site)
        if example["question"]
    ]
    return f'<ul class="fragen-knoepfe">{"".join(buttons)}</ul>'


def examples_html(site: Site) -> str:
    """The prepared examples as cards: what is set, what the model computes, a link to try it."""
    texts = site.texts
    cards = []
    for example in examples(site):
        fund = texts["beispiel.fonds"].format(**example["fund"])
        if example["turn"]:
            fund = f"{fund} {example['turn']}"
        same = example["used_up"] == example["used_up_official"]
        used_up = texts["beispiel.aufgebraucht_gleich" if same else "beispiel.aufgebraucht"].format(
            wert=example["used_up"], basis=example["used_up_official"]
        )
        extra = []
        if example["fund_upper"] is not None:
            upper = texts[f"beispiel.fonds_oben.{example['id']}"].format(
                **example["fund_upper"],
                **{
                    key: value.replace(" ", NARROW_SPACE)
                    for key, value in example["upper_text"].items()
                },
            )
            extra.append(f'<p class="beispiel-wirkung">{html.escape(upper)}</p>')
        if example["effect"] is not None:
            explanation = texts["beispiel.erklaerung"].format(**example["effect"])
            extra.append(
                f'<p class="beispiel-wirkung beispiel-erklaerung">{html.escape(explanation)}</p>'
            )
        if example["enough"] is not None:
            numbers = {
                key: value.replace(" ", NARROW_SPACE) for key, value in example["enough"].items()
            }
            for key in ("beispiel.reicht", "beispiel.kuerzung"):
                sentence = html.escape(texts[key].format(**numbers))
                extra.append(f'<p class="beispiel-wirkung">{sentence}</p>')
        # What only some readers want to know stands folded, so the cards stay equally short.
        summary = html.escape(texts["beispiel.genauer"])
        details = (
            f'<details class="technisch"><summary>{summary}</summary>{"".join(extra)}</details>'
            if extra
            else ""
        )
        cards.append(
            f'<li class="kachel beispiel" id="beispiel-{example["id"]}">'
            f"<h3>{html.escape(example['title'])}</h3>"
            f'<p class="kachel-zusatz">{html.escape(example["text"])}</p>'
            f'<p class="beispiel-wirkung">{html.escape(fund)}</p>'
            f'<p class="beispiel-wirkung">{html.escape(used_up)}</p>'
            f"{details}"
            f'<p><a class="knopf-leise" href="{html.escape(example["address"])}">'
            f"{html.escape(texts['beispiel.oeffnen'])}"
            f'<span class="nur-vorlesen">: {html.escape(example["title"])}</span></a></p></li>'
        )
    note = html.escape(texts["beispiel.hinweis"])
    return f'<ul class="kacheln beispiele">{"".join(cards)}</ul><p class="klein">{note}</p>'


# --------------------------------------------------------------------------------------
# Pages
# --------------------------------------------------------------------------------------

PLACEHOLDER = re.compile(r"\{\{([a-z_.]+)\}\}")


def render_frame(site: Site, frame: str, values: dict[str, str], root: str) -> str:
    """The frame of every page: ``{{name}}`` is a value of the page or a text of the catalogue."""

    def value(match: re.Match[str]) -> str:
        key = match.group(1)
        if key in values:
            return values[key]
        if key not in site.texts:
            raise BuildError(f"Rahmen: Text «{key}» fehlt im Katalog")
        return html.escape(site.texts[key])

    return site.fill(PLACEHOLDER.sub(value, frame), root)


def navigation(site: Site, current: str, root: str) -> str:
    """The main navigation; the current page is marked for screen readers and by style."""
    items = []
    for page in site.config["navigation"]:
        target = f"{page}/index.html" if page in FOLDERS else f"{page}.html"
        here = ' aria-current="page"' if page == current else ""
        label = html.escape(site.texts[f"nav.{page}"])
        items.append(f'<li><a href="{root}{target}"{here}>{label}</a></li>')
    return "\n".join(items)


def root_of(target: str) -> str:
    """The way from a page to the root of the site, as the start of an address."""
    return "/" if target == f"{NOT_FOUND}.html" else "../" * target.count("/")


def write_page(
    site: Site,
    dist: Path,
    target: str,
    content: str,
    fields: dict[str, str],
    current: str,
) -> None:
    """Write one page into the frame."""
    root = root_of(target)
    frame = (TEMPLATES_DIR / "frame.html").read_text(encoding="utf-8")
    frame = choose_variants(frame, site.config["quellcode_oeffentlich"])
    script = fields.get("script", "seite")
    values = {
        "lang": site.language,
        "root": root,
        "page": current,
        "title": html.escape(fields["title"]),
        "description": html.escape(fields.get("description", site.texts["seite.beschreibung"])),
        "navigation": navigation(site, current, root),
        "content": content,
        "script": script,
    }
    path = dist / target
    path.parent.mkdir(parents=True, exist_ok=True)
    page = render_frame(site, frame, values, root)
    if not site.config["quellcode_oeffentlich"]:
        page = without_github_links(page)
    if METHOD_FOLDER not in site.config["navigation"]:  # no method pages: no links to them
        page = METHOD_LINK.sub(r"\1", page)
    path.write_text(page, encoding="utf-8", newline="\n")


ORIGINS_MARK = "<!--herkunft-->"
"""Where a page explains the four origins of the numbers (a line of its own in the page text)."""


def origins_block(site: Site) -> str:
    """The box «Woher die Zahlen stammen» (``texts/<language>/herkunft.md``, HTML with tokens).

    It stands once in every page that shows it, the same wording everywhere; the years come from the
    export through the tokens of the text.
    """
    source = (TEXTS_DIR / site.language / "herkunft.md").read_text(encoding="utf-8")
    block = "\n".join(line for line in source.splitlines() if not line.startswith("<!--#"))
    return choose_variants(block.strip(), site.config["quellcode_oeffentlich"])


CHANGELOG_FILE = paths.REPO_ROOT / "CHANGELOG.md"
CHANGES_MARK = "<!--aenderungen-->"
"""Where the page «Änderungen» shows the change log (a line of its own in the page text)."""

CHANGELOG_LINK = re.compile(r"\]\(docs/entscheidungen/([^)#]+)\.md(#[^)]*)?\)")
CHANGELOG_FILE_LINK = re.compile(r"\]\((?!https?:|#)([^)\s]+)\)")


def changes_html(repo_url: str, all_label: str) -> str:
    """The change log of the repository (``CHANGELOG.md``) as one section per version.

    The newest version is open; what is not yet part of a version stands folded above it. Of every
    version the page shows what matters most, the text before its first heading; all the rest is
    folded under ``all_label``. Links to decisions lead to the pages of the catalog; the text is the
    one of the file, so the page cannot differ from it.
    """
    source = CHANGELOG_FILE.read_text(encoding="utf-8")
    versions = re.split(r"(?m)^## ", source)[1:]
    newest = next(place for place, text in enumerate(versions) if re.match(r"\[\d", text))
    blocks = []
    for position, text in enumerate(versions):
        title, _, body = text.partition("\n")
        body = CHANGELOG_LINK.sub(
            lambda m: f"]({CATALOG_FOLDER}/{m.group(1)}.html{m.group(2) or ''})", body
        )
        body = CHANGELOG_FILE_LINK.sub(
            lambda m: (
                m.group(0)
                if m.group(1).startswith(f"{CATALOG_FOLDER}/")
                else f"]({repo_url}/blob/main/{m.group(1)})"
            ),
            body,
        )
        intro, heading, details = body.partition("\n### ")
        parts = [render_markdown(part, math=False) for part in (intro, f"{heading}{details}")]
        first, rest = (re.sub(r'<h([1-6]) id="[^"]*">', r"<h\1>", part) for part in parts)
        summary = f"<summary>{html.escape(all_label)}</summary>"
        folded = f'<details class="technisch">{summary}{rest}</details>' if heading else ""
        rendered = first + folded
        label = html.escape(re.sub(r"[\[\]]", "", title))
        opened = " open" if position == newest else ""
        blocks.append(
            f'<details class="aenderung"{opened}><summary>{label}</summary>{rendered}</details>'
        )
    return "\n".join(blocks)


HEADING_2 = re.compile(r"(<h2\b[^>]*>.*?</h2>)", re.S)


def fold_sections(content: str, first: bool = True) -> str:
    """Every section of a page (a heading of level 2 with its text) as a closed block.

    The first section stays open (unless ``first`` is false); the text before the first heading
    stays as it is. A link to a place inside a closed section opens it (``static/js/kopf.js``).
    """
    parts = HEADING_2.split(content)
    folded = [parts[0]]
    for position, (heading, text) in enumerate(zip(parts[1::2], parts[2::2], strict=True)):
        opened = " open" if first and position == 0 else ""
        folded.append(
            f'<details class="abschnitt"{opened}><summary>{heading}</summary>{text}</details>'
        )
    return "".join(folded)


GLOSSARY_SKIP = re.compile(
    r"(<(?:a|button|abbr|code|h[1-6]|summary|math|script|style|svg)\b.*?</(?:a|button|abbr|code|h[1-6]|summary|math|script|style|svg)>|<[^>]+>)",
    re.S,
)


def glossary_terms() -> dict[str, str]:
    """Term -> meaning of the glossary of the catalog (``**Term:** meaning``), plain text."""
    index = (CATALOG_DIR / "README.md").read_text(encoding="utf-8")
    section = re.search(r"(?ms)^## Begriffe und Abkürzungen\n(.*?)^## ", index)
    if section is None:
        raise BuildError("Katalog: Abschnitt «Begriffe und Abkürzungen» fehlt im Index")
    return {
        plain_text(term): plain_text(meaning) for term, meaning in TERM.findall(section.group(1))
    }


def with_glossary(content: str, terms: dict[str, str]) -> str:
    """Wrap the first occurrence of each glossary term of a page in an explanation at the word.

    The explanation shows when the reader hovers over the word or focuses it (the CSS reads
    ``data-erklaerung``); words in headings, links, buttons and code stay as they are.
    """
    used: set[str] = set()

    def wrap(part: str) -> str:
        if part.startswith("<"):
            return part
        for term, meaning in terms.items():
            if term in used or len(term) < 3:
                continue
            match = re.search(rf"(?<![\w-]){re.escape(term)}(?![\w-])", part)
            if match:
                used.add(term)
                tip = html.escape(f"{term}: {meaning}", quote=True)
                part = (
                    part[: match.start()]
                    + '<abbr class="begriff" tabindex="0" '
                    + f'data-erklaerung="{tip}">{match.group(0)}</abbr>'
                    + part[match.end() :]
                )
        return part

    return "".join(wrap(piece) for piece in GLOSSARY_SKIP.split(content))


def page_content(site: Site, fields: dict[str, str], body: str, page: str) -> str:
    """The text of a page as HTML, with its numbers, examples and folded sections."""
    if body.count(ORIGINS_MARK) > 1:
        raise BuildError(f"{page}.md: «{ORIGINS_MARK}» steht mehr als einmal")
    body = body.replace(ORIGINS_MARK, origins_block(site))
    content = site.fill(render_markdown(body, math=False), root_of(f"{page}.html"))
    if EXAMPLES_MARK in content:
        content = content.replace(EXAMPLES_MARK, examples_html(site))
    if QUESTIONS_MARK in content:
        content = content.replace(QUESTIONS_MARK, questions_html(site))
    if CHANGES_MARK in content:
        changes = changes_html(str(site.config["repo_url"]), site.texts["aenderungen.einzelheiten"])
        content = content.replace(CHANGES_MARK, changes)
    if fields.get("abschnitte") == "zu":
        content = fold_sections(content)
    if fields.get("begriffe") == "ja":
        content = with_glossary(content, glossary_terms())
    return content


def wordings(source: str, dist: Path) -> list[tuple[bool, Path]]:
    """Whether to write a page without and with the platform, and into which folder.

    The second wording waits next to ``dist`` until ``web/plattform.py`` takes it.
    """
    today, other = (False, dist), (True, plattform.store(dist) / "mit")
    return [today, other] if PLATFORM_LINE.search(source) else [today]


def build_pages(site: Site, dist: Path, names: Iterable[str] = ()) -> None:
    """Render the pages of ``texts/<language>/pages/``: every one, or only the ones named."""
    public = site.config["quellcode_oeffentlich"]
    folder_of_texts = TEXTS_DIR / site.language / "pages"
    sources = [folder_of_texts / f"{name}.md" for name in names]
    if missing := [path.stem for path in sources if not path.is_file()]:
        raise BuildError(f"Seiten, die es nicht gibt: {', '.join(missing)}")
    for source in sources or sorted(folder_of_texts.glob("*.md")):
        fields, body = front_matter(source.read_text(encoding="utf-8"))
        # A page that no longer has a second wording must not keep the one of an earlier build.
        (plattform.store(dist) / "mit" / f"{source.stem}.html").unlink(missing_ok=True)
        for platform, folder in wordings(body, dist):
            content = page_content(
                site, fields, choose_variants(body, public, platform), source.stem
            )
            write_page(site, folder, f"{source.stem}.html", content, fields, source.stem)


def catalog_topics() -> list[Path]:
    """The topic pages of the catalog in its own order: parts G, Q, A, B, C, D, L, V, then topic."""
    order = list(PARTS)
    pages = [path for path in CATALOG_DIR.glob("*.md") if PAGE_NAME.match(path.name)]

    def place(path: Path) -> tuple[int, int]:
        match = PAGE_NAME.match(path.name)
        assert match is not None
        return order.index(match.group(1)), int(match.group(2))

    return sorted(pages, key=place)


def page_title(source: Path) -> str:
    """The title of a catalog page (its first heading), without Markdown marks."""
    heading = re.search(r"^# (.+)$", source.read_text(encoding="utf-8"), re.M)
    if heading is None:
        raise BuildError(f"Katalog: {source.name} ohne Titel")
    return re.sub(r"[`*]", "", heading.group(1))


def trail(site: Site, steps: list[str], current: str) -> str:
    """Where a page stands, as a trail of steps (HTML) that ends with the page itself."""
    steps = [*steps, f'<span aria-current="page">{html.escape(current)}</span>']
    label = html.escape(site.texts["katalog.pfad"])
    return (
        f'<nav class="pfad" aria-label="{label}"><ol><li>'
        + "</li><li>".join(steps)
        + "</li></ol></nav>"
    )


def contents_list(site: Site, items: list[str]) -> str:
    """What stands on a page, as links (``<li>`` elements); empty if there is nothing."""
    if not items:
        return ""
    label = html.escape(site.texts["katalog.inhalt"])
    return (
        f'<nav class="katalog-inhalt" aria-label="{label}">'
        f'<p class="katalog-inhalt-titel">{label}</p><ul>{"".join(items)}</ul></nav>'
    )


def neighbour_links(site: Site, label_key: str, pages: list[tuple[str, str] | None]) -> str:
    """Links to the previous and the next page: (address, title) of each, or ``None``."""
    links = []
    steps = (("katalog.zurueck", "zurueck"), ("katalog.weiter", "weiter"))
    for page, (key, style) in zip(pages, steps, strict=True):
        if page is not None:
            links.append(
                f'<a class="{style}" href="{page[0]}">'
                f'<span class="klein">{html.escape(site.texts[key])}</span>'
                f"<strong>{html.escape(page[1])}</strong></a>"
            )
    label = html.escape(site.texts[label_key])
    return f'<nav class="katalog-nachbarn" aria-label="{label}">' + "".join(links) + "</nav>"


def catalog_path(site: Site, source: Path) -> str:
    """Where a catalog page stands: «Entscheide › D Finanzen › D-2 Fonds und Anlageergebnis»."""
    steps = [f'<a href="index.html">{html.escape(site.texts["nav.entscheide"])}</a>']
    topic = PAGE_NAME.match(source.name)
    if topic is not None:
        part = topic.group(1)
        steps.append(html.escape(f"{part} {PARTS[part]}"))
    return trail(site, steps, page_title(source))


def platform_decisions() -> set[str]:
    """Codes of the decisions that hold only with the platform (:data:`PLATFORM_BLOCK`)."""
    texts = [source.read_text(encoding="utf-8") for source in catalog_topics()]
    lines = [
        line
        for text in texts
        for part in PLATFORM_BLOCK.findall(text)
        for line in part.splitlines()
    ]
    return {heading.group(1) for line in lines if (heading := DECISION_HEADING.match(line))}


def catalog_contents(site: Site, source: Path, text: str) -> str:
    """The decisions of a topic page as links to their fixed anchors; empty for other pages.

    ``text`` is the page in the wording that is being built, without or with the platform.
    """
    decisions = read_page(source, paths.REPO_ROOT)[0] if is_page(source) else []
    shown = [
        (anchor(one.code), html.escape(one.code), html.escape(one.title))
        for one in decisions
        if f'<a id="{anchor(one.code)}"></a>' in text
    ]
    return contents_list(
        site,
        [
            f'<li><a href="#{place}"><span class="kuerzel">{code}</span> '
            f'<span class="titel">{title}</span></a></li>'
            for place, code, title in shown
        ],
    )


def catalog_neighbours(site: Site, source: Path, topics: list[Path]) -> str:
    """Links to the previous and the next topic page, in the order of the catalog."""
    if source not in topics:
        return ""
    place = topics.index(source)
    pages = [
        (catalog_target(topics[place + step].name), page_title(topics[place + step]))
        if 0 <= place + step < len(topics)
        else None
        for step in (-1, 1)
    ]
    return neighbour_links(site, "katalog.nachbarn", pages)


def catalog_overview(site: Site, topics: list[Path], text: str) -> str:
    """The index of the catalog for readers of the website: every part with its topic pages.

    ``text`` is the index in the wording that is being built; its rows say how many decisions a page
    holds.
    """
    counts = Counter(INDEX_ENTRY.findall(text))
    parts = []

    def number(topic: Path) -> str:
        count = str(counts[topic.name])
        return html.escape(site.texts["katalog.anzahl"].replace("{zahl}", count))

    for part, name in PARTS.items():
        items = "".join(
            f'<li><a href="{catalog_target(topic.name)}">{html.escape(page_title(topic))}</a> '
            f'<span class="klein">{number(topic)}</span></li>'
            for topic in topics
            if topic.name.startswith(f"{part}-")
        )
        parts.append(
            f'<section class="katalog-teil"><h3 id="teil-{part.lower()}">'
            f"{html.escape(f'{part} {name}')}</h3><ul>{items}</ul></section>"
        )
    title = html.escape(site.texts["katalog.uebersicht"])
    return (
        f'<section class="katalog-uebersicht" aria-labelledby="katalog-uebersicht">'
        f'<h2 id="katalog-uebersicht">{title}</h2>'
        f'<div class="katalog-teile">{"".join(parts)}</div></section>'
    )


def build_catalog(site: Site, dist: Path, report: MethodReport | None = None) -> None:
    """Render the decision catalog with its fixed anchors (``<a id="c-2-1"></a>``).

    Every page says where it stands in the catalog; a topic page lists its decisions and links
    to the previous and the next topic. The index starts with an overview of all parts. With the
    pages of the method report, its equations (``@eq-…``) and chapters («Kapitel «…»») named in
    the catalog become links to them.

    Raises
    ------
    BuildError
        If the catalog names an equation or a chapter the method report does not have.
    """
    topics = catalog_topics()
    problems: list[str] = []
    for source in sorted(CATALOG_DIR.glob("*.md")):
        if source.name == CATALOG_TEMPLATE:
            continue
        text = source.read_text(encoding="utf-8")
        fields = {"title": page_title(source), "script": "seite"}
        target = f"{CATALOG_FOLDER}/{catalog_target(source.name)}"
        for platform, folder in wordings(text, dist):
            chosen = PLATFORM_BLOCK.sub(r"\1" if platform else "", text)
            # The log counts the references of the catalog once, not once per wording.
            links = replace(report, linked=Counter()) if report and platform else report
            content = catalog_page(site, source, chosen, topics, links, problems)
            write_page(site, folder, target, content, fields, CATALOG_FOLDER)
    if problems:
        raise BuildError(
            "Katalog: Verweise ohne Ziel im Methodenbericht:\n  " + "\n  ".join(problems)
        )


def catalog_page(
    site: Site,
    source: Path,
    text: str,
    topics: list[Path],
    report: MethodReport | None,
    problems: list[str],
) -> str:
    """One page of the decision catalog as HTML."""
    rendered = rewrite_catalog_links(
        render_markdown(text, math=True), site.config["repo_url"], report
    )
    if report is not None:
        here = f"{CATALOG_FOLDER}/{catalog_target(source.name)}"
        rendered = report.link_references(rendered, here, site.texts, problems)
    if source.name == "README.md":
        # The overview follows the introduction of the index (its first heading and text).
        # Its sections are folded: the long tables open where a reader wants them.
        head, mark, rest = rendered.partition("<h2")
        overview = catalog_overview(site, topics, text)
        rendered = head + overview + fold_sections(mark + rest, first=False)
    return document(
        site,
        catalog_path(site, source) if source.name != "README.md" else "",
        catalog_contents(site, source, text),
        rendered + catalog_neighbours(site, source, topics),
        source,
        "katalog",
    )


def document(site: Site, path: str, contents: str, body: str, source: Path, style: str) -> str:
    """A page of the catalog or the method report: where it stands, its contents, its text.

    The text ends with a link to the file in the repo it is rendered from.
    """
    origin = repo_path(source)
    note = site.texts["katalog.quelltext"].replace("{datei}", origin)
    return (
        path + f'<div class="katalog-raster{" mit-inhalt" if contents else ""}">{contents}'
        f'<div class="{style}">{body}'
        f'<p class="katalog-quelle"><a href="{site.config["repo_url"]}/blob/main/{origin}" '
        f'rel="noopener">{html.escape(note)}</a></p></div></div>'
    )


def repo_path(path: Path) -> str:
    """A path as the repo names it (``docs/…``); a file outside the repo by its full path."""
    resolved, root = path.resolve(), paths.REPO_ROOT.resolve()
    return (resolved.relative_to(root) if resolved.is_relative_to(root) else resolved).as_posix()


# --------------------------------------------------------------------------------------
# The method report: the chapters of the Quarto book in docs/ as pages «Methode»
# --------------------------------------------------------------------------------------

DOCS_DIR = paths.REPO_ROOT / "docs"
QUARTO_FILE = DOCS_DIR / "_quarto.yml"
VARIABLES_FILE = DOCS_DIR / "_variables.yml"
"""The numbers of the text, written by ``uv run ahv build-docs`` (not in the repo)."""
GENERATED_DIR = DOCS_DIR / "_generated"
"""Tables and charts of the text, written by ``uv run ahv build-docs`` (not in the repo)."""

PREFACE_PAGE = "vorwort"
"""Page of the preface ``index.qmd``: the page ``methode/index.html`` lists the chapters."""

CALLOUTS = {
    "callout-note": "hinweis",
    "callout-tip": "hinweis",
    "callout-important": "hinweis wichtig",
    "callout-warning": "hinweis wichtig",
    "callout-caution": "hinweis wichtig",
}
"""Class of a Quarto callout -> class of the note in the style of the site."""

SHORTCODE = re.compile(r"\{\{<\s*(\w+)\s+([^\s>]+)\s*>\}\}")
RAW_BLOCK = re.compile(r"(?ms)^```\{=(\w+)\}\n(.*?)^```[ \t]*$")
FENCED_CODE = re.compile(r"(?ms)^[ \t]*```(?!\{).*?^[ \t]*```[ \t]*$")
INLINE_CODE = re.compile(r"`[^`\n]+`")
LABELLED_EQUATION = re.compile(r"\$\$([^$]+)\$\$[ \t]*\{#(eq-[\w-]*\w)\}")
DIV_START = re.compile(r"(?m)^:::+[ \t]*\{([^}\n]*)\}[ \t]*$")
DIV_END = re.compile(r"(?m)^:::+[ \t]*$")
HEADING_ATTRIBUTES = re.compile(r"(?m)^(#{1,6} .*?)[ \t]*\{([^}\n]*)\}[ \t]*$")
DEFINITION = r"[^\s|:#][^\n]*\n: [^\n]+"
DEFINITION_LIST = re.compile(rf"(?m)^{DEFINITION}(?:\n\n{DEFINITION})*$")
DEFINITION_ENTRY = re.compile(r"(?m)^([^\n]+)\n: ([^\n]+)$")
ATTRIBUTE = re.compile(r'#([\w.:-]+)|\.([\w-]+)|(\w+)="([^"]*)"')
BLOCK_MARK = re.compile(r"<p>QUARTOBLOCK(\d+)X</p>\n?")
INLINE_MARK = re.compile(r"QUARTOINLINE(\d+)X")
SUBHEADING = re.compile(r'<h([2-6]) id="([^"]+)">(.*?)</h\1>', re.S)
ANCHOR_ELEMENT = re.compile(r"(<a\b[^>]*>.*?</a>)", re.S)

UNSUPPORTED = {
    "Shortcode": re.compile(r"\{\{<"),
    "Attribut": re.compile(r"\{[#.][^}\n]*\}"),
    "Block «:::»": re.compile(r"(?m)^[ \t]*:::"),
    "Codezelle oder Rohblock": re.compile(r"(?m)^[ \t]*```\{"),
    "Fussnote": re.compile(r"\[\^|\^\["),
    "Span mit Attributen": re.compile(r"\]\{"),
    "Definition oder Tabellentitel": re.compile(r"(?m)^[ \t]*: "),
    "Querverweis": re.compile(r"@(?:tbl|fig|lst|thm|lem|cor|def|exm|exr|sol|rem)-"),
}
"""Quarto syntax this build does not render: a file of the report with it stops the build."""

CHART_FIGURES = {"benefits-expenditure": ("abb.fluesse.titel", "bsv=1&bild=fluesse")}
"""Chart of the report (the ``id`` of its Plotly element) -> the text key of the title and the
address (after the ``#``) of the figure of the website that shows the same thing, on ``index.html``.
The expenditure of the model next to the BSV is the flows figure with the BSV overlay. The other
charts have no such figure (contributions, demography, sensitivities, errors by horizon)."""

SITE_LINK = "site:"
"""Start of the address of a link from a chapter to a page of the website outside «Methode». The
links of a chapter are rewritten as links to files of the repo; ``method_report`` turns this one
into the path from the folder of the pages «Methode» after that."""

LEFT_IN_PAGE = ("{{<", "{#", ":::", "@eq-", "@sec-", "QUARTOBLOCK", "QUARTOINLINE")
"""Text that must not be left in a rendered chapter."""

# How the catalog names the method report (it is written in German only).
EQUATION_REFERENCE = r"(?:<code>)?@(eq-[\w-]*\w)(?:</code>)?"
SECTION_REFERENCE = re.compile(r"(?:<code>)?@(sec-[\w-]*\w)(?:</code>)?")
LIST_JOIN = r"(?:,\s*|\s+(?:und|sowie)\s+)"
CHAPTER_REFERENCE = re.compile(
    r"(?P<kapitel>Kapitel\s+«(?P<chapter>[^«»<]+)»)"
    r"(?:(?P<between>,\s+)(?P<abschnitt>Abschnitt\s+«(?P<section>[^«»<]+)»))?"
)
CHAPTER_MENTION = re.compile(r"Kapitel\s+«")

CHAPTER_ALIASES = {
    # gepruefte-punkte.md names «Grenzen des Modells» by the short title the preface links it with.
    "Grenzen": "grenzen",
}
"""Title by which the catalog names a chapter -> page of the chapter, besides its full title
and its title without the letter of the module («Leistungen» for «C Leistungen»)."""

UNLINKED_REFERENCES: dict[str, str] = {}
"""References of the catalog that stay text, as «<page>: Kapitel «…»» or «<page>: Abschnitt «…»»
-> why. Empty: every chapter and section the catalog names exists in the report."""


def method_ready() -> bool:
    """Whether ``uv run ahv build-docs`` has written the numbers and tables of the report."""
    return VARIABLES_FILE.is_file() and GENERATED_DIR.is_dir()


def set_aside(blocks: list[str], content: str) -> str:
    """Keep a piece of HTML for after the Markdown; its mark is a paragraph of its own."""
    blocks.append(content)
    return f"\n\nQUARTOBLOCK{len(blocks) - 1}X\n\n"


def outside_code(text: str, change: Callable[[str], str]) -> str:
    """Apply a change to the text outside the fenced code blocks."""
    pieces, last = [], 0
    for match in FENCED_CODE.finditer(text):
        pieces += [change(text[last : match.start()]), match.group(0)]
        last = match.end()
    return "".join([*pieces, change(text[last:])])


def attributes(text: str, origin: str) -> tuple[list[str], list[str], dict[str, str]]:
    """The ids, classes and named values of a Pandoc attribute (``#id .class key="value"``).

    Raises
    ------
    BuildError
        If the attribute holds anything else.
    """
    ids, classes, values = [], [], {}
    for match in ATTRIBUTE.finditer(text):
        if match.group(1):
            ids.append(match.group(1))
        elif match.group(2):
            classes.append(match.group(2))
        else:
            values[match.group(3)] = match.group(4)
    if ATTRIBUTE.sub("", text).strip():
        raise BuildError(f"Methode: {origin}: Attribut «{{{text}}}» nicht lesbar")
    return ids, classes, values


def inline_markdown(text: str) -> str:
    """One line of Markdown as HTML, without its paragraph."""
    rendered = render_markdown(text, math=True, raw_html=False).strip()
    return rendered.removeprefix("<p>").removesuffix("</p>")


def quarto_head(text: str, origin: str) -> str:
    """The text of a file without its YAML head; a title in the head becomes the first heading.

    Raises
    ------
    BuildError
        If the head holds more than a title.
    """
    if not text.startswith("---\n"):
        return text
    fields, body = front_matter(text)
    if set(fields) - {"title"}:
        raise BuildError(f"Methode: {origin}: Kopf mit «{', '.join(fields)}» nicht unterstützt")
    title = fields.get("title", "").strip().strip("\"'")
    return f"# {title}\n\n{body}" if title else body


def quarto_shortcodes(
    text: str, origin: str, variables: dict[str, Any], texts: dict[str, str], missing: list[str]
) -> str:
    """Insert the generated files (``{{< generated x.md >}}``) and numbers (``{{< var a.b >}}``).

    Files and numbers come from the last run of ``uv run ahv build-docs``, which may be older than
    the text. As in Quarto, a missing one does not stop the build: the page says that it is
    missing, and ``missing`` collects it for the closing message of the build.

    Raises
    ------
    BuildError
        For any other shortcode.
    """
    # The index of all decisions at the end of a chapter: today's website has no page for these.
    hidden = tuple(f"| [{code}](" for code in platform_decisions())

    def generated(match: re.Match[str]) -> str:
        if match.group(1) != "generated":
            return match.group(0)
        path = GENERATED_DIR / match.group(2)
        if "/" not in match.group(2) and path.is_file():
            table = path.read_text(encoding="utf-8").strip("\n").splitlines()
            return "\n".join(line for line in table if not line.startswith(hidden))
        missing.append(f"{origin}: docs/_generated/{match.group(2)}")
        return f"**{texts['methode.tabelle_fehlt']}**"

    def variable(match: re.Match[str]) -> str:
        if match.group(1) != "var":
            raise BuildError(f"Methode: {origin}: Shortcode «{match.group(0)}» nicht unterstützt")
        value: Any = variables
        for key in match.group(2).split("."):
            if not isinstance(value, dict) or key not in value:
                missing.append(f"{origin}: {match.group(2)} (docs/_variables.yml)")
                return f"**{texts['methode.zahl_fehlt']}**"
            value = value[key]
        return str(value)

    return SHORTCODE.sub(variable, SHORTCODE.sub(generated, text))


def quarto_raw_blocks(text: str, origin: str, blocks: list[str], texts: dict[str, str]) -> str:
    """A chart of the report (Plotly in a raw HTML block) becomes a note.

    The chart loads its program from another server; no file of the website does.

    Raises
    ------
    BuildError
        For any other raw block.
    """

    def raw(match: re.Match[str]) -> str:
        if match.group(1) == "html" and "plotly-graph-div" in match.group(2):
            note = html.escape(texts["methode.grafik"])
            figure = re.search(r'id="([^"]+)" class="plotly-graph-div"', match.group(2))
            same = CHART_FIGURES.get(figure.group(1)) if figure else None
            if same is not None:
                title_key, address = same
                title = html.escape(texts[title_key])
                link = f'<a href="{SITE_LINK}index.html#{html.escape(address)}">«{title}»</a>'
                sentence = html.escape(texts["methode.grafik_website"]).replace("{abbildung}", link)
                note += f" {sentence}"
            return set_aside(blocks, f'<p class="hinweis methode-grafik">{note}</p>')
        raise BuildError(f"Methode: {origin}: Rohblock «{{={match.group(1)}}}» nicht unterstützt")

    return RAW_BLOCK.sub(raw, text)


def quarto_equations(text: str, origin: str, blocks: list[str]) -> tuple[str, dict[str, int]]:
    """Labelled equations (``$$ … $$ {#eq-name}``) as MathML with their ``id`` and number.

    The equations of a chapter are numbered from 1 in their order; others get no number.
    """
    numbers: dict[str, int] = {}

    def equation(match: re.Match[str]) -> str:
        label = match.group(2)
        if label in numbers:
            raise BuildError(f"Methode: {origin}: Gleichung «{label}» steht zweimal")
        numbers[label] = len(numbers) + 1
        formula = latex_to_mathml(match.group(1).strip(), display="block")
        blocks.append(
            f'<span class="gleichung" id="{label}">{formula}'
            f'<span class="gleichung-nummer">({numbers[label]})</span></span>'
        )
        return f"QUARTOINLINE{len(blocks) - 1}X"

    return LABELLED_EQUATION.sub(equation, text), numbers


def quarto_divs(text: str, origin: str, blocks: list[str]) -> str:
    """Fenced divs (``::: {.callout-note title="…"}`` to ``:::``) as notes of the site.

    Raises
    ------
    BuildError
        For a div that is not a callout.
    """

    def start(match: re.Match[str]) -> str:
        ids, classes, values = attributes(match.group(1), origin)
        if ids or len(classes) != 1 or classes[0] not in CALLOUTS or set(values) - {"title"}:
            raise BuildError(f"Methode: {origin}: Block «{match.group(0)}» nicht unterstützt")
        title = values.get("title")
        head = f"<p><strong>{html.escape(title)}</strong></p>" if title else ""
        return set_aside(blocks, f'<div class="{CALLOUTS[classes[0]]}">{head}')

    return DIV_END.sub(lambda _: set_aside(blocks, "</div>"), DIV_START.sub(start, text))


def quarto_headings(text: str, origin: str) -> str:
    """Attributes of headings: the ``id`` stays (``{#sec-name}``), «unnumbered» is dropped.

    The site numbers no headings. ``with_heading_ids`` gives the heading its ``id``.

    Raises
    ------
    BuildError
        For any other attribute of a heading.
    """

    def heading(match: re.Match[str]) -> str:
        ids, classes, values = attributes(match.group(2), origin)
        if len(ids) > 1 or set(classes) - {"unnumbered"} or values:
            raise BuildError(f"Methode: {origin}: Überschrift «{match.group(0)}» nicht unterstützt")
        return f"{match.group(1)} {{#{ids[0]}}}" if ids else match.group(1)

    return HEADING_ATTRIBUTES.sub(heading, text)


def quarto_definitions(text: str, blocks: list[str]) -> str:
    """Definition lists (a term, on the next line ``: meaning``) as ``<dl>``."""

    def definition_list(match: re.Match[str]) -> str:
        items = "".join(
            f"<dt>{inline_markdown(term)}</dt><dd>{inline_markdown(meaning)}</dd>"
            for term, meaning in DEFINITION_ENTRY.findall(match.group(0))
        )
        return set_aside(blocks, f"<dl>{items}</dl>")

    return DEFINITION_LIST.sub(definition_list, text)


def check_quarto(text: str, origin: str) -> None:
    """Stop the build if Quarto syntax is left that the site would show as it stands.

    Code, formulas and the ``id`` of headings are no such syntax.

    Raises
    ------
    BuildError
        Naming the file and the construct.
    """
    text = INLINE_CODE.sub("code", FENCED_CODE.sub("", text))
    text = INLINE_MATH.sub("x", DISPLAY_MATH.sub("x", text))
    text = re.sub(r"(?m)^(#{1,6} .*?) \{#[\w.:-]+\}$", r"\1", text)
    for construct, pattern in UNSUPPORTED.items():
        found = pattern.search(text)
        if found is not None:
            line = text[: found.start()].rsplit("\n", 1)[-1] + text[found.start() :].split("\n")[0]
            raise BuildError(f"Methode: {origin}: {construct} nicht unterstützt: «{line[:120]}»")


def quarto_markdown(
    source: Path, variables: dict[str, Any], texts: dict[str, str], missing: list[str]
) -> tuple[str, list[str], dict[str, int]]:
    """A file of the report as Markdown, with the HTML it set aside and its equations.

    The subset of Quarto the report uses: a YAML head, shortcodes ``var`` and ``generated``, raw
    HTML blocks of charts, labelled equations, callouts, attributes of headings, definition lists.
    """
    origin = repo_path(source)
    blocks: list[str] = []
    text = quarto_head(source.read_text(encoding="utf-8"), origin)
    text = quarto_shortcodes(text, origin, variables, texts, missing)
    text = quarto_raw_blocks(text, origin, blocks, texts)
    text, equations = quarto_equations(text, origin, blocks)

    def blocks_of(part: str) -> str:
        part = quarto_headings(quarto_divs(part, origin, blocks), origin)
        return quarto_definitions(part, blocks)

    text = outside_code(text, blocks_of)
    if sum(block.startswith("<div") for block in blocks) != blocks.count("</div>"):
        raise BuildError(f"Methode: {origin}: ein Block «:::» ist nicht geschlossen")
    check_quarto(text, origin)
    return text, blocks, equations


@dataclass(frozen=True)
class Chapter:
    """A chapter of the method report as a page of the website (``methode/<name>.html``)."""

    source: Path
    name: str
    part: str
    title: str
    html: str
    equations: dict[str, int]

    @functools.cached_property
    def ids(self) -> set[str]:
        """Every ``id`` of the page."""
        return set(re.findall(r'\sid="([^"]+)"', self.html))

    @functools.cached_property
    def sections(self) -> list[tuple[int, str, str]]:
        """Every heading below the title: (level, ``id``, text)."""
        return [
            (int(level), identifier, plain_text(title))
            for level, identifier, title in SUBHEADING.findall(self.html)
        ]

    def address(self, fragment: str = "") -> str:
        """The file of the page, with an anchor in it.

        Raises
        ------
        BuildError
            If the page has no such anchor.
        """
        if fragment and fragment not in self.ids:
            raise BuildError(f"Methode: {self.name}.html hat keinen Anker «{fragment}»")
        return f"{self.name}.html" + (f"#{fragment}" if fragment else "")

    def sections_named(self, title: str) -> list[str]:
        """The ``id`` of the headings with this title or, if none, that begin with it."""
        exact = [identifier for _, identifier, text in self.sections if text == title]
        return exact or [
            identifier
            for _, identifier, text in self.sections
            if text.startswith(title) and not text[len(title)].isalnum()
        ]


def render_chapter(
    source: Path, part: str, variables: dict[str, Any], texts: dict[str, str], missing: list[str]
) -> Chapter:
    """A file of the method report as the HTML of its page, its links not yet rewritten."""
    origin = repo_path(source)
    text, blocks, equations = quarto_markdown(source, variables, texts, missing)
    rendered = render_markdown(text, math=True, raw_html=False)
    rendered = BLOCK_MARK.sub(lambda match: blocks[int(match.group(1))], rendered)
    rendered = INLINE_MARK.sub(lambda match: blocks[int(match.group(1))], rendered)
    title = re.search(r"<h1[^>]*>(.*?)</h1>", rendered, re.S)
    if title is None:
        raise BuildError(f"Methode: {origin}: ohne Titel (Überschrift «# …»)")
    return Chapter(
        source=source.resolve(),
        name=PREFACE_PAGE if source.stem == "index" else source.stem,
        part=part,
        title=plain_text(title.group(1)),
        html=rendered,
        equations=equations,
    )


def report_files(texts: dict[str, str]) -> list[tuple[Path, str]]:
    """The files of the report in the order of ``docs/_quarto.yml``, each with its part."""
    book = read_yaml(QUARTO_FILE)["book"]
    files = []
    for entry in book["chapters"]:
        if isinstance(entry, str):
            files.append((DOCS_DIR / entry, ""))
        else:
            files += [(DOCS_DIR / chapter, str(entry["part"])) for chapter in entry["chapters"]]
    appendix = texts["methode.anhang"]
    return files + [(DOCS_DIR / name, appendix) for name in book.get("appendices", [])]


@dataclass
class MethodReport:
    """The chapters of the method report and how many references of the catalog link to them."""

    chapters: list[Chapter]
    missing: list[str] = field(default_factory=list)
    """Numbers and tables of ``uv run ahv build-docs`` the text names but its last run lacks."""
    linked: Counter[str] = field(default_factory=Counter)

    def page_of(self, path: Path) -> Chapter | None:
        """The chapter rendered from a file, if it is one."""
        resolved = path.resolve()
        return next((chapter for chapter in self.chapters if chapter.source == resolved), None)

    def chapter_named(self, title: str) -> Chapter | None:
        """The chapter with this title, without the letter of its module, or an alias."""
        for chapter in self.chapters:
            if title in (chapter.title, re.sub(r"^[A-Z] ", "", chapter.title)):
                return chapter
        alias = CHAPTER_ALIASES.get(title)
        return next((chapter for chapter in self.chapters if chapter.name == alias), None)

    def href(self, chapter: Chapter, fragment: str, here: str) -> str:
        """Address of a chapter (and an anchor in it) from the page ``here`` of the site."""
        if here == f"{METHOD_FOLDER}/{chapter.name}.html" and fragment:
            return f"#{chapter.address(fragment).partition('#')[2]}"
        folder = "" if here.startswith(f"{METHOD_FOLDER}/") else f"../{METHOD_FOLDER}/"
        return folder + chapter.address(fragment)

    def equation_link(self, label: str, here: str, problems: list[str]) -> str:
        """A link to a labelled equation, its number as the text («(3)»)."""
        found = [chapter for chapter in self.chapters if label in chapter.equations]
        if not found:
            problems.append(f"{here}: Gleichung «@{label}» steht in keinem Kapitel")
            return f"@{label}"
        self.linked["gleichung"] += 1
        number = found[0].equations[label]
        return f'<a href="{self.href(found[0], label, here)}">({number})</a>'

    def link_equations(
        self, text: str, here: str, texts: dict[str, str], problems: list[str]
    ) -> str:
        """``@eq-name`` as links. A list of them without the word «Gleichung» before it gets it."""
        words = "|".join(
            re.escape(texts[key]) for key in ("methode.gleichungen", "methode.gleichung")
        )
        run = re.compile(
            rf"((?:{words})\s+)?{EQUATION_REFERENCE}(?:{LIST_JOIN}{EQUATION_REFERENCE})*"
        )

        def linked(match: re.Match[str]) -> str:
            references = match.group(0)[len(match.group(1) or "") :]
            count = len(re.findall(EQUATION_REFERENCE, references))
            references = re.sub(
                EQUATION_REFERENCE,
                lambda m: self.equation_link(m.group(1), here, problems),
                references,
            )
            if match.group(1):
                return match.group(1) + references
            word = texts["methode.gleichung"] if count == 1 else texts["methode.gleichungen"]
            return f"{html.escape(word)} {references}"

        return run.sub(linked, text)

    def link_sections(self, text: str, here: str, problems: list[str]) -> str:
        """``@sec-name`` as links with the title of the section."""

        def linked(match: re.Match[str]) -> str:
            for chapter in self.chapters:
                for _, identifier, title in chapter.sections:
                    if identifier == match.group(1):
                        self.linked["abschnitt"] += 1
                        target = self.href(chapter, identifier, here)
                        return f'<a href="{target}">{html.escape(title)}</a>'
            problems.append(f"{here}: Abschnitt «@{match.group(1)}» steht in keinem Kapitel")
            return match.group(0)

        return SECTION_REFERENCE.sub(linked, text)

    def link_chapters(self, text: str, here: str, problems: list[str]) -> str:
        """«Kapitel «Titel»» as a link to the chapter, «, Abschnitt «Titel»» to its section."""

        def linked(match: re.Match[str]) -> str:
            name = re.sub(r"\s+", " ", html.unescape(match["chapter"]))
            chapter = self.chapter_named(name)
            if chapter is None:
                if f"{here}: Kapitel «{name}»" not in UNLINKED_REFERENCES:
                    problems.append(f"{here}: Kapitel «{name}» gibt es im Methodenbericht nicht")
                return match.group(0)
            self.linked["kapitel"] += 1
            link = f'<a href="{self.href(chapter, "", here)}">{match["kapitel"]}</a>'
            if match["section"] is None:
                return link
            section = re.sub(r"\s+", " ", html.unescape(match["section"]))
            found = chapter.sections_named(section)
            if not found and f"{here}: Abschnitt «{section}»" not in UNLINKED_REFERENCES:
                problems.append(f"{here}: Abschnitt «{section}» fehlt im Kapitel «{name}»")
            if len(found) != 1:
                self.linked["abschnitt_mehrdeutig" if found else "abschnitt_fehlt"] += 1
                return link + match["between"] + match["abschnitt"]
            self.linked["abschnitt"] += 1
            target = self.href(chapter, found[0], here)
            return f'{link}{match["between"]}<a href="{target}">{match["abschnitt"]}</a>'

        readable = {match.start() for match in CHAPTER_REFERENCE.finditer(text)}
        problems += [
            f"{here}: Verweis «{text[mention.start() : mention.start() + 60]}…» nicht lesbar"
            for mention in CHAPTER_MENTION.finditer(text)
            if mention.start() not in readable
        ]
        return CHAPTER_REFERENCE.sub(linked, text)

    def link_references(
        self,
        rendered: str,
        here: str,
        texts: dict[str, str],
        problems: list[str],
        chapters: bool = True,
    ) -> str:
        """The references of a page to the report as links (never inside a link).

        Parameters
        ----------
        rendered : str
            HTML of the page.
        here : str
            Address of the page in the site («entscheide/D-2-….html»).
        texts : dict[str, str]
            Text catalogue of the site.
        problems : list[str]
            Where to write the references without a target.
        chapters : bool
            Whether «Kapitel «…»» becomes a link too (on the catalog pages).
        """

        def change(piece: str) -> str:
            piece = self.link_equations(piece, here, texts, problems)
            piece = self.link_sections(piece, here, problems)
            return self.link_chapters(piece, here, problems) if chapters else piece

        pieces = ANCHOR_ELEMENT.split(rendered)
        return "".join(
            piece if position % 2 else change(piece) for position, piece in enumerate(pieces)
        )


def rewrite_method_links(chapter: Chapter, report: MethodReport, repo_url: str) -> str:
    """Links of a chapter: to chapters and decisions inside the site, to other files in the repo.

    Raises
    ------
    BuildError
        If a link leads to a file or an anchor that does not exist.
    """

    def target(match: re.Match[str]) -> str:
        link = html.unescape(match.group(1))
        if re.match(r"^[a-z]+:", link):
            return match.group(0)
        file, _, fragment = link.partition("#")
        suffix = f"#{fragment}" if fragment else ""
        if not file:
            return f'href="#{chapter.address(fragment).partition("#")[2]}"'
        path = (chapter.source.parent / file).resolve()
        other = report.page_of(path)
        if other is not None:
            return f'href="{other.address(fragment)}"'
        if path.parent == CATALOG_DIR.resolve() and path.suffix == ".md" and path.is_file():
            return f'href="../{CATALOG_FOLDER}/{catalog_target(path.name)}{suffix}"'
        if not path.exists():
            raise BuildError(f"Methode: {chapter.name}: Verweis auf «{file}», die Datei fehlt")
        return f'href="{repo_url}/blob/main/{repo_path(path)}{suffix}" rel="noopener"'

    return HREF.sub(target, chapter.html)


def method_report(texts: dict[str, str], repo_url: str, draft: bool = False) -> MethodReport | None:
    """The chapters of the method report, rendered and linked.

    ``None`` if ``uv run ahv build-docs`` has not written the numbers and tables of the report:
    the website build does not run it (it takes minutes).

    Parameters
    ----------
    texts : dict[str, str]
        Text catalogue of the site.
    repo_url : str
        Address of the repo on GitHub.
    draft : bool
        Whether a number or a table the last run of ``uv run ahv build-docs`` lacks is
        marked in the text instead of stopping the build.

    Raises
    ------
    BuildError
        If the report uses syntax the build does not render, a label stands twice,
        a reference or a link leads nowhere, or (unless ``draft``) a number or table is missing.
    """
    if not method_ready():
        return None
    variables = read_yaml(VARIABLES_FILE)
    missing: list[str] = []
    chapters = [
        render_chapter(path, part, variables, texts, missing) for path, part in report_files(texts)
    ]
    if missing and not draft:
        raise BuildError(
            "Methode: Zahlen oder Tabellen des Berichts fehlen im letzten Lauf von "
            "«uv run ahv build-docs». Zuerst «uv run ahv build-docs» ausführen "
            "(nur für einen Entwurf: web/build.py --entwurf).\n  " + "\n  ".join(missing)
        )
    labels = [label for chapter in chapters for label in chapter.equations]
    labels += [i for chapter in chapters for _, i, _ in chapter.sections if i.startswith("sec-")]
    twice = sorted({label for label in labels if labels.count(label) > 1})
    if twice:
        raise BuildError(f"Methode: Marken stehen in mehr als einem Kapitel: {', '.join(twice)}")
    report = MethodReport(chapters)
    problems: list[str] = []
    linked = []
    for chapter in chapters:
        here = f"{METHOD_FOLDER}/{chapter.address()}"
        rendered = rewrite_method_links(chapter, report, repo_url)
        rendered = rendered.replace(f'href="{SITE_LINK}', 'href="../')
        rendered = report.link_references(rendered, here, texts, problems, chapters=False)
        problems += [f"{here}: «{left}» ist geblieben" for left in LEFT_IN_PAGE if left in rendered]
        linked.append(replace(chapter, html=rendered))
    if problems:
        raise BuildError("Methode: Verweise ohne Ziel:\n  " + "\n  ".join(problems))
    return MethodReport(linked, missing)


def method_index(site: Site, report: MethodReport) -> str:
    """The first page «Methode»: what the report is, then its chapters in their parts."""
    groups: list[tuple[str, list[Chapter]]] = []
    for chapter in report.chapters:
        if groups and groups[-1][0] == chapter.part:
            groups[-1][1].append(chapter)
        else:
            groups.append((chapter.part, [chapter]))
    items = []
    for part, chapters in groups:
        links = "".join(
            f'<li><a href="{chapter.address()}">{html.escape(chapter.title)}</a></li>'
            for chapter in chapters
        )
        name = f'<span class="methode-teil">{html.escape(part)}</span>'
        items.append(f"<li>{name}<ul>{links}</ul></li>" if part else links)
    texts = site.texts
    return (
        f'<div class="katalog methode"><h1>{html.escape(texts["methode.titel"])}</h1>'
        f'<p class="vorspann">{html.escape(texts["methode.einleitung"])}</p>'
        f'<p class="klein">{html.escape(texts["methode.stand"])}</p>'
        f'<ul class="methode-kapitel">{"".join(items)}</ul></div>'
    )


def build_method(site: Site, dist: Path, report: MethodReport) -> None:
    """Write the pages «Methode»: the list of chapters and one page per chapter.

    Every chapter says where it stands, lists its sections and links to the previous and the
    next chapter, as the pages of the catalog do.
    """
    index = f"{METHOD_FOLDER}/index.html"
    fields = {"title": site.texts["methode.titel"], "script": "seite"}
    write_page(site, dist, index, method_index(site, report), fields, METHOD_FOLDER)
    chapters = report.chapters
    for place, chapter in enumerate(chapters):
        steps = [f'<a href="index.html">{html.escape(site.texts["nav.methode"])}</a>']
        steps += [html.escape(chapter.part)] if chapter.part else []
        contents = [
            f'<li><a href="#{identifier}">{html.escape(title)}</a></li>'
            for level, identifier, title in chapter.sections
            if level == 2
        ]
        neighbours = [
            (chapters[place + step].address(), chapters[place + step].title)
            if 0 <= place + step < len(chapters)
            else None
            for step in (-1, 1)
        ]
        content = document(
            site,
            trail(site, steps, chapter.title),
            contents_list(site, contents),
            chapter.html + neighbour_links(site, "methode.nachbarn", neighbours),
            chapter.source,
            "katalog methode",
        )
        fields = {"title": chapter.title, "script": "seite"}
        write_page(
            site, dist, f"{METHOD_FOLDER}/{chapter.address()}", content, fields, METHOD_FOLDER
        )


# --------------------------------------------------------------------------------------
# Finding things: the search over the whole site and the groups of the parameters
# --------------------------------------------------------------------------------------

SEARCH_KINDS = {
    "seite": "suche.art.seite",
    "entscheid": "suche.art.entscheid",
    "methode": "suche.art.methode",
    "annahme": "suche.art.annahme",
    "tabelle": "suche.art.tabelle",
    "quelle": "suche.art.quelle",
    "lauf": "suche.art.lauf",
    "begriff": "suche.art.begriff",
}
"""Kind of a search entry -> key of its heading in the text catalogue, in the order shown."""

TAG = re.compile(r"<[^>]+>")
SECTION = re.compile(r'<h2[^>]*\bid="([^"]+)"[^>]*>(.*?)</h2>', re.S)
DECISION_SECTION = re.compile(r"(?m)^## (\S+) .*$")
TERM = re.compile(r"\*\*([^*:]+):\*\*\s*([^*]+?)(?=\s*\*\*[^*:]+:\*\*|\n\n|\n- |\Z)", re.S)
FILE_SECTION = re.compile(r"(?m)^  # =+\n  # (.+)\n(?:  # .*\n)*?  # =+$")
PARAMETER_ID = re.compile(r"(?m)^  ([a-z][a-z0-9_]*):\s*$")


def plain_text(markup: str) -> str:
    """The text of a piece of HTML or Markdown on one line, without tags and marks."""
    text = html.unescape(TAG.sub(" ", markup))
    return re.sub(r"\s+", " ", re.sub(r"[`*]", "", text)).strip()


def fold(text: str) -> str:
    """Lower case without accents and umlaut dots: the form in which the search compares.

    ``static/js/suchlogik.js`` folds what the reader types in the same way.
    """
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(char for char in decomposed if unicodedata.category(char) != "Mn")


def short(text: str, length: int = 170) -> str:
    """The beginning of a text up to a word boundary, for the line under a search result."""
    if len(text) <= length:
        return text
    return text[:length].rsplit(" ", 1)[0] + " …"


def search_entry(
    kind: str, title: str, address: str, snippet: str, words: str = ""
) -> dict[str, str]:
    """One entry of the search index: kind, title, address, line of text, folded words."""
    return {
        "a": kind,
        "t": title,
        "u": address,
        "s": short(snippet),
        "k": fold(f"{title} {snippet} {words}"),
    }


def section_entries(kind: str, name: str, address: str, main: str) -> list[dict[str, str]]:
    """A page and each of its sections (a heading of level 2 with its text) as search entries."""
    entries = [search_entry(kind, name, address, plain_text(main)[:400])]
    sections = list(SECTION.finditer(main))
    for position, section in enumerate(sections):
        stop = sections[position + 1].start() if position + 1 < len(sections) else len(main)
        body = plain_text(main[section.end() : stop])
        title = f"{name}: {plain_text(section.group(2))}"
        entries.append(search_entry(kind, title, f"{address}#{section.group(1)}", body[:1500]))
    return entries


def page_entries(site: Site, dist: Path) -> list[dict[str, str]]:
    """Every section of the pages of the website (a heading of level 2 with its text)."""
    listed = {page: site.texts[f"nav.{page}"] for page in site.config["navigation"]}
    for source in sorted((TEXTS_DIR / site.language / "pages").glob("*.md")):
        if source.stem not in listed and source.stem != NOT_FOUND:  # «Daten» is in no menu
            listed[source.stem] = str(front_matter(source.read_text(encoding="utf-8"))[0]["title"])
    entries = []
    for page, name in listed.items():
        if page in FOLDERS:
            continue
        built = (dist / f"{page}.html").read_text(encoding="utf-8")
        main = built[built.index("<main") : built.index("</main>")]
        entries += section_entries("seite", name, f"{page}.html", main)
    return entries


def method_entries(report: MethodReport | None) -> list[dict[str, str]]:
    """Every chapter of the method report and each of its sections; none without the pages."""
    if report is None:
        return []
    return [
        entry
        for chapter in report.chapters
        for entry in section_entries(
            "methode", chapter.title, f"{METHOD_FOLDER}/{chapter.address()}", chapter.html
        )
    ]


def decision_entries(site: Site) -> list[dict[str, str]]:
    """Every decision of the catalog with its question and the sentence of the decision."""
    entries = []
    for source in catalog_topics():
        parts = DECISION_SECTION.split(PLATFORM_BLOCK.sub("", source.read_text(encoding="utf-8")))
        for code, body in zip(parts[1::2], parts[2::2], strict=True):
            entry = site.data["decisions"][code]
            question = re.search(r"\*\*Frage:\*\*\s*(.+?)\n\n", body, re.S)
            decided = re.search(r"\*\*Entscheid:\*\*\s*(.+?)\n\n", body, re.S)
            entries.append(
                search_entry(
                    "entscheid",
                    f"{code} {entry['title']}",
                    f"{CATALOG_FOLDER}/{catalog_target(source.name)}#{entry['anchor']}",
                    plain_text(question.group(1)) if question else "",
                    plain_text(decided.group(1)) if decided else "",
                )
            )
    return entries


def glossary_entries() -> list[dict[str, str]]:
    """The terms and abbreviations the index of the catalog explains (``**Term:** meaning``)."""
    index = (CATALOG_DIR / "README.md").read_text(encoding="utf-8")
    section = re.search(r"(?ms)^## Begriffe und Abkürzungen\n(.*?)^## ", index)
    if section is None:
        raise BuildError("Katalog: Abschnitt «Begriffe und Abkürzungen» fehlt im Index")
    address = f"{CATALOG_FOLDER}/index.html#begriffe"
    return [
        search_entry("begriff", plain_text(term), address, plain_text(meaning))
        for term, meaning in TERM.findall(section.group(1))
    ]


def uncertain_entries(site: Site) -> list[dict[str, str]]:
    """The uncertain assumptions (decision L-3.6), each with the address of its card."""
    file = read_yaml(TEXTS_DIR / site.language / "unsicher.yaml")
    section = site.texts["unsicher.titel"]
    return [
        search_entry(
            "annahme",
            f"{section}: {words['titel']}",
            f"rechner.html#u-{key}",
            words["frage"],
            # the reason and the other values as well, without the placeholders of their numbers
            EXAMPLE_VALUE.sub("", " ".join([words["warum"], *words["andere"].values()])),
        )
        for key, words in file["annahmen"].items()
    ]


def data_entries(site: Site) -> list[dict[str, str]]:
    """Parameters, tables, sources and additional parameter sets, from the export of the model."""
    data = site.data
    entries = []
    for key, entry in data["parameters"].items():
        words = f"{key} {entry['unit']} {' '.join(entry['decisions'])}"
        entries.append(
            search_entry(
                "annahme", entry["label"], f"annahmen.html#p-{key}", entry["description"], words
            )
        )
    for key, entry in data["tables"].items():
        entries.append(
            search_entry(
                "tabelle", entry["label"], f"annahmen.html#t-{key}", entry["description"], key
            )
        )
    for key, entry in data["sources"].items():
        entries.append(
            search_entry(
                "quelle", entry["title"], f"annahmen.html#q-{key}", entry["publisher"], key
            )
        )
    for key, entry in data["runs"].items():
        if key not in OFFICIAL:
            entries.append(
                search_entry(
                    "lauf", entry["label"], f"szenarien.html#lauf-{key}", entry["description"], key
                )
            )
    return entries


def everyday_words(language: str) -> dict[str, list[str]]:
    """Everyday word -> the terms under which the website and the model file the matter."""
    words = read_yaml(TEXTS_DIR / language / "suchwoerter.yaml")["words"]
    return {fold(str(word)): [fold(str(term)) for term in terms] for word, terms in words.items()}


def with_everyday_words(
    entries: list[dict[str, str]], words: dict[str, list[str]]
) -> list[dict[str, str]]:
    """Add every everyday word to the entries that contain one of its terms.

    A reader who types «Rentenalter» then finds what the law and the model call «Referenzalter».
    """
    for entry in entries:
        found = [word for word, terms in words.items() if any(term in entry["k"] for term in terms)]
        if found:
            entry["k"] = f"{entry['k']} {' '.join(found)}"
    return entries


def search_index(site: Site, dist: Path, report: MethodReport | None = None) -> dict[str, Any]:
    """The search index of the built website: one entry per place a reader may look for."""
    entries = [
        *page_entries(site, dist),
        *decision_entries(site),
        *method_entries(report),
        *data_entries(site),
        *uncertain_entries(site),
        *glossary_entries(),
    ]
    words = everyday_words(site.language)
    return {
        "kinds": {kind: site.texts[key] for kind, key in SEARCH_KINDS.items()},
        "words": words,
        "entries": with_everyday_words(entries, words),
    }


def parameter_sections(parameters: dict[str, Any]) -> list[dict[str, Any]]:
    """The parameters in the sections of the parameter file, in its order.

    ``parameters/base.yaml`` groups its parameters under comment headings between two lines of
    ``=``; the first line between them is the title. The page «Womit das Modell rechnet» shows the
    same groups. A heading names the module and
    the decisions for readers of the file («Modul C: … (Entscheide C-4.1 bis C-4.5)»); the page
    shows its subject only.

    Raises
    ------
    BuildError
        If a parameter stands before the first heading, so it had no group.
    """
    text = paths.BASE_PARAMETERS_FILE.read_text(encoding="utf-8")
    headings = [(match.start(), match.group(1)) for match in FILE_SECTION.finditer(text)]
    sections: list[dict[str, Any]] = []
    place = -1
    for match in PARAMETER_ID.finditer(text):
        if match.group(1) not in parameters:
            continue
        while place + 1 < len(headings) and headings[place + 1][0] < match.start():
            place += 1
            title = re.sub(r"^Modul [A-D]: ", "", headings[place][1])
            title = re.sub(r" \((?:Modul [A-D], )?Entscheide? [^)]*\)$", "", title)
            sections.append({"title": title, "parameters": []})
        if not sections:
            raise BuildError(f"base.yaml: «{match.group(1)}» steht vor der ersten Überschrift")
        sections[-1]["parameters"].append(match.group(1))
    return [section for section in sections if section["parameters"]]


def write_finding_aids(site: Site, dist: Path, report: MethodReport | None = None) -> None:
    """Write the search index and the groups of the parameters to ``daten/``.

    ``gruppen.json`` also carries the everyday words, so the filter of the page «Annahmen und
    Quellen» finds the same as the search without loading its index.
    """
    folder = dist / "daten"
    sections = parameter_sections(site.data["parameters"])
    grouped = [key for section in sections for key in section["parameters"]]
    if sorted(grouped) != sorted(site.data["parameters"]):
        raise BuildError("base.yaml: nicht jeder Parameter steht genau einmal in einem Abschnitt")
    files = {
        "suche.json": search_index(site, dist, report),
        "gruppen.json": {
            "parameter_sections": sections,
            "everyday_words": everyday_words(site.language),
        },
    }
    for name, content in files.items():
        (folder / name).write_text(to_json(content), encoding="utf-8", newline="\n")


# --------------------------------------------------------------------------------------
# Data, model bundle, runtime
# --------------------------------------------------------------------------------------


def git(*arguments: str) -> str:
    """Output of a git command in the repository, empty if git or the repository is missing."""
    try:
        done = subprocess.run(
            ["git", *arguments],
            cwd=paths.REPO_ROOT,
            capture_output=True,
            text=True,
            check=False,
        )
    except OSError:
        return ""
    return done.stdout.strip() if done.returncode == 0 else ""


def swiss_date(iso: str) -> str:
    """``2026-12-03`` -> ``03.12.2026``."""
    year, month, day = iso.split("-")
    return f"{day}.{month}.{year}"


def sources_of_charts_only() -> set[str]:
    """Sources that only the charts of the platform use (``charts_only``).

    The list on the website says what the model rests on, so they stay out of it. Every chart names
    its own sources.
    """
    listed = read_yaml(CHART_SOURCES_FILE)["sources"]
    return {name for name, entry in listed.items() if entry.get("charts_only")}


def stand_of(data: dict[str, Any]) -> dict[str, Any]:
    """Version of the model, state of the code and newest retrieval date of the sources."""
    commit = git("rev-parse", "HEAD")
    retrieved = max(s["retrieved"] for s in data["sources"].values() if s["retrieved"])
    commit_date = git("show", "-s", "--format=%cs", "HEAD")
    return {
        "version": metadata.version("ahv-model"),
        "commit": commit or "unbekannt",
        "commit_short": commit[:10] or "unbekannt",
        "commit_date": swiss_date(commit_date) if commit_date else "unbekannt",
        "changed": bool(git("status", "--porcelain", "--", "src", "parameters", "data")),
        "sources_until": swiss_date(retrieved),
        "runtime": json.loads(PIN_FILE.read_text(encoding="utf-8"))["version"],
        "runtime_available": bool(runtime_files()),
        "runtime_mb": round(sum(path.stat().st_size for path in runtime_files()) / 1e6),
    }


def to_json(content: Any) -> str:
    """JSON as the export writes it (unrounded numbers, no NaN)."""
    return web_export.to_json(content) + "\n"


def check_sliders(data: dict[str, Any], sliders: dict[str, Any]) -> None:
    """The selection of sliders names only parameters with a slider the website offers, each once.

    Entscheid Q-2.10 (Regler und Reglerbereiche).
    """
    seen: set[str] = set()
    for group in sliders["groups"]:
        for parameter_id in group["parameters"]:
            parameter = data["parameters"].get(parameter_id)
            if parameter is None or parameter["slider"] is None:
                raise BuildError(f"sliders.yaml: «{parameter_id}» ist kein Parameter mit Regler")
            if not parameter["slider"]["offered"]:
                raise BuildError(f"sliders.yaml: «{parameter_id}» bietet die Webseite nicht an")
            if parameter_id in seen:
                raise BuildError(f"sliders.yaml: «{parameter_id}» steht doppelt")
            seen.add(parameter_id)
    for lever, setting in sliders.get("settings", {}).items():
        if lever not in seen:
            raise BuildError(f"sliders.yaml: der Hebel «{lever}» steht in keiner Gruppe")
        for parameter_id in setting["parameters"]:
            parameter = data["parameters"].get(parameter_id)
            if parameter is None or parameter["slider"] is None:
                raise BuildError(f"sliders.yaml: «{parameter_id}» ist kein Parameter mit Regler")


def write_data(site: Site, dist: Path, runs: list[web_export.SiteRun]) -> None:
    """The files of ``daten/``: numbers for the pages and the whole yearly table of every run."""
    folder = dist / "daten"
    folder.mkdir(parents=True, exist_ok=True)
    data = site.data
    sheet = web_sheet.assumption_sheet(data, parameter_sections(data["parameters"]))
    official = {name: run for name, run in data["runs"].items() if name in OFFICIAL}
    others = {name: run for name, run in data["runs"].items() if name not in OFFICIAL}
    # Results as the model in the browser would return them: the website shows them at once, before
    # the model has loaded.
    ready = [
        {
            "address": example["address"].partition("#")[2],
            "file": f"beispiel-{example['id']}",
            "run": example["run"],
        }
        for example in examples(site)
    ] + prepared_links(linked_settings())
    files = {
        "laeufe.json": {
            "schema_version": data["schema_version"],
            "model": data["model"],
            "quantities": data["quantities"],
            "runs": official,
            "observed": data["observed"],
            "back_calculation": data["back_calculation"],
            "bsv": data["bsv"],
            "bandwidth": data["bandwidth"],
            "stochastic": data["stochastic"],
        },
        "szenariodateien.json": {"runs": others},
        "annahmen.json": {
            key: data[key]
            for key in (
                "parameters",
                "tables",
                "sources",
                "decisions",
                "parts",
                "cards",
                "statistics",
            )
        },
        "annahmenblatt.json": sheet,
        "texte.json": site.texts,
        "regler.json": {
            **read_yaml(SLIDERS_FILE),
            "without_effect": data["sliders_without_effect"],
            "real_returns": web_export.default_pot_returns(),
            "measured_start": web_export.measured_start_levels(),
            "examples": [
                {"id": example["id"], "address": example["address"].partition("#")[2]}
                for example in examples(site)
            ],
            "prepared": [{"address": one["address"], "file": one["file"]} for one in ready],
        },
        "stand.json": site.stand,
        "unsicher.json": uncertain_assumptions(site),
        "seite.json": {  # every address but our own, which only the platform needs
            **{k: v for k, v in site.config.items() if k.endswith("_url") and k != "site_url"},
            "quellcode_oeffentlich": site.config["quellcode_oeffentlich"],
        },
    }
    check_sliders(data, files["regler.json"])
    files |= {f"{one['file']}.json": one["run"] for one in ready}
    for name, content in files.items():
        (folder / name).write_text(to_json(content), encoding="utf-8", newline="\n")
    (folder / "annahmenblatt.csv").write_text(
        web_sheet.sheet_csv(sheet), encoding=web_export.CSV_ENCODING, newline="\n"
    )
    web_export.write_yearly_tables(folder, runs)
    web_export.write_past_tables(folder, data["observed"], data["back_calculation"])
    web_export.write_bsv_table(folder, data["bsv"])
    web_export.write_bandwidth_table(folder)


def model_files() -> list[Path]:
    """The files the model needs for a run in the browser: its code and what it reads."""
    data = web_export.inputs()
    package = paths.REPO_ROOT / "src" / "ahv_model"
    files = [
        path
        for path in sorted(package.rglob("*"))
        if path.suffix in (".py", ".yaml") and path.name not in PLATFORM_MODULES
    ]
    files += [paths.BASE_PARAMETERS_FILE, paths.ASSUMPTIONS_FILE, paths.SOURCES_FILE]
    files += [paths.REPO_ROOT / table.file for table in data.parameter_set.tables.values()]
    return files


def write_model_bundle(dist: Path) -> Path:
    """Pack the model for the browser: the same files as in the repository, unchanged.

    The archive keeps the paths of the repository, so the code finds parameters and tables as on
    a computer. Fixed file dates make the archive the same for the same content.
    """
    target = dist / "modell" / "ahv-modell.zip"
    target.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
        for path in model_files():
            info = zipfile.ZipInfo(
                path.relative_to(paths.REPO_ROOT).as_posix(), date_time=(2025, 1, 1, 0, 0, 0)
            )
            info.compress_type = zipfile.ZIP_DEFLATED
            archive.writestr(info, path.read_bytes())
    return target


def write_prepared(dist: Path) -> None:
    """What the build has read and checked, so the browser need not do it again (``web_start``)."""
    files = model_files()
    yaml_files = [path for path in files if path.suffix == ".yaml"]
    table_files = [path for path in files if path.suffix == ".csv"]
    content = web_start.prepared(yaml_files, table_files, web_export.inputs().sources)
    (dist / "modell" / web_start.FILE_NAME).write_bytes(content)


def runtime_checksums() -> dict[str, str]:
    """File name -> SHA-256 of every pinned file of the Python runtime; empty if not fetched.

    The core files with the checksums of ``web/pyodide.json`` and the packages the model imports
    with everything they depend on, with the checksums of the lock file of the runtime (itself a
    core file).
    """
    pin = json.loads(PIN_FILE.read_text(encoding="utf-8"))
    lock_file = VENDOR_DIR / "pyodide-lock.json"
    if not lock_file.is_file():
        return {}
    lock = json.loads(lock_file.read_text(encoding="utf-8"))
    by_name = {entry["name"].lower(): entry for entry in lock["packages"].values()}
    checksums: dict[str, str] = dict(pin["core"])
    waiting = [name.lower() for name in pin["packages"]]
    while waiting:
        entry = by_name[waiting.pop()]
        if entry["file_name"] not in checksums:
            checksums[entry["file_name"]] = entry["sha256"]
            waiting.extend(name.lower() for name in entry["depends"])
    return checksums


def runtime_files() -> list[Path]:
    """The pinned files of the Python runtime in ``web/vendor/pyodide/``; empty if not fetched."""
    files = [VENDOR_DIR / name for name in sorted(runtime_checksums())]
    return files if all(path.is_file() for path in files) else []


def copy_runtime(dist: Path) -> bool:
    """Copy the Python runtime into the website; False if it was not fetched.

    Every file is checked against its pinned checksum once more, so a file that changed in
    ``web/vendor/pyodide/`` after ``web/fetch_pyodide.py`` fetched it never reaches the website.

    Raises
    ------
    BuildError
        If a file does not have its pinned checksum.
    """
    files = runtime_files()
    checksums = runtime_checksums()
    (dist / "pyodide").mkdir(exist_ok=True)
    for path in files:
        content = path.read_bytes()
        if hashlib.sha256(content).hexdigest() != checksums[path.name]:
            raise BuildError(
                f"Laufzeit: {path.name} hat nicht die Prüfsumme aus web/pyodide.json. Datei in "
                f"{VENDOR_DIR} löschen und mit web/fetch_pyodide.py neu holen."
            )
        (dist / "pyodide" / path.name).write_bytes(content)
    return bool(files)


def translate_packages(dist: Path) -> bool:
    """Ship the bytecode of the packages and of the model, so the calculator starts faster.

    Bytecode fits one version of Python only, so ``web/translate_packages.py`` runs with the version
    of the runtime; ``uv`` provides it. Without ``uv`` or without that version the website works
    the same, only slower to start; the log of the build says so.
    """
    uv = shutil.which("uv")
    if uv is None:
        return False
    lock = json.loads((VENDOR_DIR / "pyodide-lock.json").read_text(encoding="utf-8"))
    version = ".".join(lock["info"]["python"].split(".")[:2])
    try:
        subprocess.run(
            [uv, "python", "install", version], check=True, capture_output=True, timeout=300
        )
        find = [uv, "python", "find", "--no-project", version]
        python = subprocess.run(find, check=True, capture_output=True, text=True, timeout=60)
        script = [
            str(WEB_DIR / "translate_packages.py"),
            str(dist / "pyodide"),
            str(dist / "modell"),
        ]
        subprocess.run([python.stdout.strip(), "-I", *script], check=True, timeout=300)
    except (OSError, subprocess.SubprocessError) as error:
        print(f"Hinweis: Pakete nicht übersetzt, der Rechner startet langsamer ({error})")
        return False
    return (dist / "modell" / "uebersetzt.zip").is_file()


def filled_texts(site: Site) -> dict[str, str]:
    """The texts of the catalogue that hold tokens, with their numbers as plain text.

    The scripts show these texts as they are, so a token of ``ui.yaml`` becomes words and no
    button. Its number comes from the same runs as those of the pages.
    """
    return {
        key: html.unescape(TAG.sub("", site.fill(value, root="")))
        for key, value in site.texts.items()
        if TOKEN.search(value)
    }


def load_texts(language: str, public: bool = True) -> dict[str, str]:
    """The text catalogue of the website in one language (``texts/<language>/ui.yaml``).

    A text with a second wording (``CLOSED_TEXTS``) is read in the wording for the setting of
    the switch ``quellcode_oeffentlich`` (``public``); the other wording is dropped.
    """
    texts = read_yaml(TEXTS_DIR / language / "ui.yaml")
    if not all(isinstance(key, str) and isinstance(value, str) for key, value in texts.items()):
        raise BuildError("ui.yaml: jeder Eintrag ist «schlüssel: Text»")
    for key, closed in CLOSED_TEXTS.items():
        wording = texts.pop(closed)
        if not public:
            texts[key] = wording
    return texts


def continuation(data: dict[str, Any]) -> dict[str, Any]:
    """The infobox «Womit das Modell weiterrechnet»: the assumptions after the official horizons.

    ``weiterrechnen.yaml`` only chooses and orders parameters; label, unit, values per scenario and
    decisions come from the export of the parameter file (decisions L-1.5 and Q-2.6). A group starts
    in the year after the horizon of its official parameter.

    Returns
    -------
    dict[str, Any]
        ``decisions`` (codes the box names by hand), ``groups`` (``id``, ``horizon``, ``from``,
        ``decisions`` its text names by hand, ``items``: ``id``, ``label``, ``unit``, ``values``
        per scenario, ``decisions``) and
        ``links`` (code -> address of the decision in the catalog, from the root of the site).

    Raises
    ------
    BuildError
        If an entry is not an assumption with a slider and one value per scenario, or a group
        names a parameter without a horizon.
    """
    config = read_yaml(CONTINUATION_FILE)
    parameters = data["parameters"]
    groups = []
    codes: list[str] = list(config["entscheide"])
    for group in config["groups"]:
        horizon = parameters[group["horizont"]]["horizon"]
        if horizon is None:
            raise BuildError(f"weiterrechnen.yaml: «{group['horizont']}» hat keinen Horizont")
        items = []
        for parameter_id in group["parameter"]:
            entry = parameters.get(parameter_id)
            if entry is None or entry["kind"] == "official" or entry["slider"] is None:
                raise BuildError(
                    f"weiterrechnen.yaml: «{parameter_id}» ist keine Annahme mit Regler"
                )
            if any(isinstance(value, list) for value in entry["values"].values()):
                raise BuildError(f"weiterrechnen.yaml: «{parameter_id}» hat einen Zeitpfad")
            items.append(
                {
                    "id": parameter_id,
                    "label": entry["label"],
                    "unit": entry["unit"],
                    "values": entry["values"],
                    "decisions": entry["decisions"],
                }
            )
            codes += entry["decisions"]
        named = list(group.get("entscheide", []))
        codes += named
        groups.append(
            {
                "id": group["id"],
                "horizon": horizon,
                "from": horizon + 1,
                "decisions": named,
                "items": items,
            }
        )
    links = {}
    for code in dict.fromkeys(codes):
        decision = data["decisions"][code]
        links[code] = f"{CATALOG_FOLDER}/{decision['page'][:-3]}.html#{decision['anchor']}"
    return {"decisions": list(config["entscheide"]), "groups": groups, "links": links}


def named_decisions(language: str) -> dict[str, list[str]]:
    """The decisions the website names by hand, each with the places that name it.

    By hand means: typed into a text of the website (tokens ``[[d …]]`` and ``[[k …]]``) or into
    the list of quantities of the export. The decisions of a parameter, a table or a scenario file
    are not typed here; they come from the parameter files with every build.
    """
    places: dict[str, list[str]] = {}
    for quantity in web_export.QUANTITIES:
        for code in quantity.decisions:
            places.setdefault(code, []).append(f"Grösse {quantity.column}")
    places.setdefault(web_export.SLIDER_DECISION, []).append("Lauf der Regler")
    for code in web_export.OBSERVED_DECISIONS:
        places.setdefault(code, []).append("beobachtete Werte")
    for code in web_export.BACK_CALCULATION_DECISIONS:
        places.setdefault(code, []).append("Rückrechnung")
    for code in web_export.BSV_DECISIONS:
        places.setdefault(code, []).append("Finanzperspektiven des BSV")
    box = read_yaml(CONTINUATION_FILE)
    for code in [*box["entscheide"], *(c for g in box["groups"] for c in g.get("entscheide", []))]:
        places.setdefault(code, []).append(CONTINUATION_FILE.name)
    texts = [path for path in sorted((TEXTS_DIR / language).rglob("*")) if path.is_file()]
    for path in [*texts, *sorted(TEMPLATES_DIR.glob("*.html"))]:
        for kind, argument in TOKEN.findall(path.read_text(encoding="utf-8")):
            if kind in ("d", "k"):
                place = path.relative_to(WEB_DIR).as_posix()
                places.setdefault(argument.split()[0], []).append(place)
    return places


def named_decision_problems(titles: dict[str, str], language: str) -> list[str]:
    """Where a decision the website names by hand is not the decision the website means.

    ``web/decisions.yaml`` holds, for every code named by hand, the title of the decision that is
    meant. When the catalog is renumbered, a code still exists but stands for another decision;
    its title then differs from the one written down. The build stops then, instead of pointing a
    number to another decision than the one that explains it.

    Parameters
    ----------
    titles : dict[str, str]
        Code of every decision of the catalog -> its title.
    language : str
        Language of the texts that are searched for codes.
    """
    meant = read_yaml(DECISIONS_FILE)["decisions"]
    named = named_decisions(language)
    problems = []
    for code, places in sorted(named.items()):
        where = ", ".join(sorted(set(places)))
        if code not in titles:
            problems.append(f"{code} steht nicht im Katalog (genannt in: {where})")
        elif code not in meant:
            problems.append(f"{code} fehlt in web/decisions.yaml (genannt in: {where})")
        elif meant[code] != titles[code]:
            problems.append(
                f"{code} heisst im Katalog «{titles[code]}», die Seite meint «{meant[code]}» "
                f"(genannt in: {where})"
            )
    problems += [
        f"{code} steht in web/decisions.yaml, die Seite nennt ihn aber nirgends"
        for code in sorted(set(meant) - set(named))
    ]
    return problems


def build(
    dist: Path = DIST_DIR,
    language: str | None = None,
    draft: bool = False,
    source_public: bool | None = None,
) -> dict[str, Any]:
    """Build the whole website into ``dist`` and return what was built (for the log and tests).

    Parameters
    ----------
    dist : Path
        Folder to build into (it is emptied first).
    language : str, optional
        Language of the texts; ``language`` of ``site.yaml`` if not given.
    draft : bool
        Mark a missing number or table of the method report instead of stopping.
    source_public : bool, optional
        Overrides the switch ``quellcode_oeffentlich`` of ``site.yaml`` (for tests).

    Raises
    ------
    BuildError
        If a page does not fit the catalog or the method report, or (unless ``draft``)
        the report names a number or table that ``uv run ahv build-docs`` did not write.
    """
    config = read_yaml(SITE_FILE)
    if source_public is not None:
        config["quellcode_oeffentlich"] = source_public
    if not isinstance(config["quellcode_oeffentlich"], bool):
        raise BuildError("site.yaml: «quellcode_oeffentlich» ist true oder false")
    language = language or str(config["language"])
    titles = {code: entry["title"] for code, entry in web_export.catalog_entries().items()}
    problems = named_decision_problems(titles, language)
    if problems:
        raise BuildError(
            "Entscheide der Seite passen nicht zum Katalog:\n  " + "\n  ".join(problems)
        )
    state = read_state(config)
    for folder in (dist, plattform.store(dist)):
        if folder.exists():
            shutil.rmtree(folder)
    dist.mkdir(parents=True)
    runs = web_export.site_runs()
    data = web_export.site_data(runs)
    for code in platform_decisions():
        del data["decisions"][code]
    for source in sources_of_charts_only():
        del data["sources"][source]
    model = data["model"]
    horizons = {p["horizon"] for p in data["parameters"].values() if p["horizon"]}
    # The official horizons after the base year (BSV, BFS): the charts mark these zones.
    model["horizons"] = sorted(h for h in horizons if h > model["base_year"])
    # What the model computes with after these horizons: the infobox under the charts.
    model["continuation"] = continuation(data)
    # A slider on a time path applies from the year after the base year (decision Q-2.10), and a
    # reform starts at the earliest in that year (decision Q-2.13).
    model["first_projection_year"] = model["years"][1]
    # The start year the calculator proposes for a reform (decision Q-2.13, point 6).
    model["reform_start"] = web_export.REFORM_START
    # The charts start at the earliest year with official observed values, if the reader wants.
    model["first_observed_year"] = data["observed"]["years"][0]
    # Sliders that change no number of the website when moved alone: the calculator marks them.
    data["sliders_without_effect"] = list(web_export.sliders_without_effect())
    texts = load_texts(language, config["quellcode_oeffentlich"])
    report = method_report(texts, str(config["repo_url"]), draft)
    if report is None:  # no pages «Methode»: no entry in the navigation, no links to them
        config["navigation"] = [page for page in config["navigation"] if page != METHOD_FOLDER]
    stand = stand_of(data)
    # Built from files of the model that differ from the commit: the foot of every page says so.
    stand["changed_note"] = texts["fuss.geaendert"] if stand["changed"] else ""
    site = Site(data=data, texts=texts, config=config, stand=stand, language=language)
    texts.update(filled_texts(site))
    copy_static(dist)
    bundle = write_model_bundle(dist)
    write_prepared(dist)
    runtime = copy_runtime(dist)
    stand["bytecode"] = runtime and translate_packages(dist)
    write_data(site, dist, runs)
    build_pages(site, dist)
    if report is not None:
        build_method(site, dist, report)
    build_catalog(site, dist, report)
    write_finding_aids(site, dist, report)
    added = add_platform(site, dist, state)
    return {
        "dist": dist,
        "pages": len(list(dist.rglob("*.html"))),
        "runs": len(runs),
        "bundle_mb": bundle.stat().st_size / 1e6,
        "runtime": runtime,
        "stand": site.stand,
        "method": method_summary(report),
        "platform": added,
    }


def copy_static(dist: Path) -> None:
    """Scripts, style sheets and pictures, without those of the platform."""
    without = shutil.ignore_patterns(plattform.FOLDER)
    shutil.copytree(STATIC_DIR, dist, dirs_exist_ok=True, ignore=without)


def site_of(dist: Path) -> Site:
    """What a whole build rendered its pages from, read back from ``daten/``.

    Enough to render pages again after a change of their text, without a run of the model (only
    the prepared examples are computed again where a page shows them).
    """

    def read(name: str) -> dict[str, Any]:
        content: dict[str, Any] = json.loads(
            (dist / "daten" / f"{name}.json").read_text(encoding="utf-8")
        )
        return content

    runs, config = read("laeufe"), read_yaml(SITE_FILE)
    config["quellcode_oeffentlich"] = read("seite")["quellcode_oeffentlich"]
    if not (dist / METHOD_FOLDER).is_dir():
        config["navigation"] = [page for page in config["navigation"] if page != METHOD_FOLDER]
    data = {
        **runs,
        **read("annahmen"),
        "runs": {**runs["runs"], **read("szenariodateien")["runs"]},
        "sliders_without_effect": read("regler")["without_effect"],
    }
    language = str(config["language"])
    return Site(
        data=data, texts=read("texte"), config=config, stand=read("stand"), language=language
    )


def rebuild_pages(names: list[str], dist: Path = DIST_DIR) -> list[str]:
    """Write some pages again with the numbers of the last whole build, and copy the scripts.

    For work on a page or a script: seconds instead of minutes. A change of ``ui.yaml``, of the
    model or of a decision needs the whole build.

    Raises
    ------
    BuildError
        If there is no whole build in ``dist`` or no page of one of the names.
    """
    if not (dist / "daten" / "stand.json").is_file():
        raise BuildError("Zuerst die ganze Seite bauen: uv run python web/build.py")
    site = site_of(dist)
    copy_static(dist)
    if names:
        build_pages(site, dist, names)
    return add_platform(site, dist, read_state(site.config))


def read_state(config: dict[str, Any]) -> Any:
    """The switch ``plattform`` with its stage (``web/plattform.py``)."""
    try:
        return plattform.read_state(config)
    except plattform.PlatformError as error:
        raise BuildError(str(error)) from error


def add_platform(site: Site, dist: Path, state: Any) -> list[str]:
    """The platform on top of the finished website.

    With ``plattform: aus`` nothing at all comes in, and what an earlier build of the same folder
    left goes out. Charts (``web/fakten/``) and the way of a proposal into law (``web/recht/``)
    come before the pages of the platform, the knowledge base (``web/wissen/``) after them, because
    it reads every finished page. It also gets the everyday questions and words of the charts, so
    the search finds them. A part that does not exist yet is left out.
    """

    def run(name: str, *more: Any) -> Any:
        if state.mode == "aus" or not (WEB_DIR / name / "bauen.py").is_file():
            return None
        try:
            return web_script(f"{name}/bauen").build(dist, site.data, *more)
        except BuildError:
            raise
        except ValueError as error:  # every part has its own error, and all of them are one
            raise BuildError(f"web/{name}/bauen.py: {error}") from error

    plattform.remove_parts(dist)
    asked = run("fakten")
    run("recht")
    try:
        names: list[str] = plattform.build(
            dist, state, site.language, lambda text: site.fill(text, "/")
        )
    except plattform.PlatformError as error:
        raise BuildError(str(error)) from error
    run("wissen", asked)
    return names


def method_summary(report: MethodReport | None) -> dict[str, Any] | None:
    """What the pages «Methode» hold and how many references of the catalog link to them."""
    if report is None:
        return None
    return {
        "chapters": len(report.chapters),
        "equations": sum(len(chapter.equations) for chapter in report.chapters),
        "catalog_links": dict(report.linked),
        "missing": report.missing,
    }


def main() -> int:
    """Build the website and say what was built."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument(
        "--dist", type=Path, default=DIST_DIR, help="Zielordner (Standard: web/dist)"
    )
    parser.add_argument(
        "--entwurf",
        action="store_true",
        help="Fehlt eine Zahl oder Tabelle des Methodenberichts, nur markieren statt abbrechen",
    )
    parser.add_argument(
        "--seiten",
        nargs="*",
        metavar="NAME",
        help="Nur diese Seiten aus texts/<sprache>/pages/ neu schreiben, mit den Zahlen des "
        "letzten ganzen Baus, dazu Skripte und Stile. Ohne Namen nur Skripte und Stile",
    )
    arguments = parser.parse_args()
    try:
        if arguments.seiten is not None:
            rebuild_pages(arguments.seiten, arguments.dist)
            written = ", ".join([*arguments.seiten, "Skripte und Stile"])
            print(f"Neu geschrieben: {written} -> {arguments.dist}")
            return 0
        result = build(arguments.dist, draft=arguments.entwurf)
    except BuildError as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    print(
        f"Gebaut: {result['pages']} Seiten, {result['runs']} Läufe, Modellpaket "
        f"{result['bundle_mb']:.1f} MB, Stand {result['stand']['commit_short']} -> {result['dist']}"
    )
    method = result["method"]
    if method is not None:
        links = ", ".join(
            f"{kind} {count}" for kind, count in sorted(method["catalog_links"].items())
        )
        print(
            f"Methode: {method['chapters']} Kapitel, {method['equations']} Gleichungen; "
            f"Verweise des Katalogs: {links}"
        )
        if method["missing"]:
            print(
                f"Entwurf: {len(method['missing'])} Zahlen oder Tabellen des Methodenberichts "
                "fehlen im letzten Lauf von «uv run ahv build-docs»; die Seiten sagen es an der "
                "Stelle. Für den Bau ohne Entwurf: uv run ahv build-docs"
            )
    if result["platform"]:
        print(f"Plattform: {len(result['platform'])} Seiten dazu")
    if not result["runtime"]:
        print(
            "Hinweis: Die Laufzeit fürs Rechnen im Browser fehlt (web/vendor/pyodide). "
            "Holen mit: uv run python web/fetch_pyodide.py"
        )
    if method is None:
        print(
            "Hinweis: Die Seiten «Methode» fehlen, weil docs/_variables.yml fehlt; der Katalog "
            "verweist ohne Links auf den Methodenbericht. Erzeugen mit: uv run ahv build-docs "
            "(dauert einige Minuten), dann die Seite neu bauen."
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
