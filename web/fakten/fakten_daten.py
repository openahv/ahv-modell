"""The numbers of the charts: read the descriptions, calculate their series and check them.

A description ``web/fakten/<name>.yaml`` says what a chart shows. Its series are official figures
from ``web/fakten/werte/`` or a simple ratio of them, written as an expression such as
``100 * ausgaben / bip``. Nothing here is a formula of the model.

Every sentence takes its numbers from the series (``{anteil@2025}``). A number that is typed all the
same, such as an age, stands under ``typed`` with what it is. What a sentence claims beyond its
numbers («so few as never before») stands under ``holds`` and is checked here, like the second
sources under ``checks``. A claim that does not hold any more stops the build.
"""

from __future__ import annotations

import ast
import math
import operator
import re
from collections import Counter
from collections.abc import Callable, Iterable, Iterator, Mapping
from dataclasses import dataclass, field, replace
from functools import cache
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    ValidationError,
    model_validator,
)

from ahv_model import paths
from ahv_model.reference import load_reference
from ahv_model.sources import SourceRegistry, load_sources
from ahv_model.yaml_io import read_yaml

FAKTEN_DIR = Path(__file__).resolve().parent
FOLDERS = {
    "": "web/fakten/werte",
    "modell": "web/fakten/modell",
    "reference": "validation/reference",
}
"""Where a table lies, by the folder before its name: official figures, our own calculations and
the reference values of the model."""
EVERYDAY_FILE = "alltagswoerter.yaml"
SHARED = {"quellen", "alltagswoerter"}
"""YAML files of this folder that describe no chart."""

MOST_CHARTS = 3
"""With this many charts a word of ``alltagswoerter.yaml`` may stand; more tell nothing apart."""

Name = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$")]
Key = Annotated[str, StringConstraints(pattern=r"^[a-z][a-z0-9_]*$")]
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class FactError(ValueError):
    """A chart would show or say something its sources do not say."""


class Strict(BaseModel):
    """A part of a description; a field it does not know is a typing error."""

    model_config = ConfigDict(extra="forbid", frozen=True)


# --------------------------------------------------------------------------------------
# The description of a chart
# --------------------------------------------------------------------------------------


class Origin(Strict):
    """Where an input of a series comes from: one quantity of one table."""

    table: str
    quantity: Key
    scenario: Literal["actual", "base", "low", "high"] = "actual"
    last: int | None = None
    """Years after this one are left out."""
    then: Origin | None = None
    """What continues the values after their last year, e.g. a scenario after the observed years."""

    def latest(self) -> Origin:
        """Where the last years come from."""
        return self.then.latest() if self.then else self


class Guide(Strict):
    """A value the chart marks with a line across, e.g. what the law asks for."""

    y: float
    text: Text


class SeriesText(Strict):
    """One series: how it is called and how it is calculated."""

    label: Text
    short: str = ""
    """Name on a narrow picture."""
    unit: Text
    """Word after the number; «Prozent» becomes the sign."""
    decimals: int = Field(ge=0, le=3)
    value: Text
    """Expression over the inputs, e.g. ``100 * ausgaben / bip`` or ``renten / renten[1980]``."""
    inputs: dict[Key, Origin] = Field(alias="from")
    kind: Literal["federal", "computed"] = "computed"
    """What follows after the last observed year: a scenario of the state or a calculation."""
    guide: Guide | None = None
    until: int | None = None
    """For steps: the last year the last value is known to hold."""

    def origins(self) -> Iterator[Origin]:
        """Every quantity the series needs, those of later years too."""
        for origin in self.inputs.values():
            yield origin
            if origin.then:
                yield origin.then


class Shown(Strict):
    """A series in the picture that is not a plain line."""

    series: Key
    role: Literal["main", "range", "quiet"] = "main"


class Mark(Strict):
    """A year the picture points out, with its value and, if needed, an explanation."""

    x: float
    text: str = ""
    of: Key | None = None
    """The series it belongs to; every one if not given."""


class Span(Strict):
    """The years a chart shows."""

    first: int = Field(alias="from")
    last: int = Field(alias="to")


class Content(Strict):
    """What the picture shows. The browser gets it in the form «Content» of the interface."""

    form: Literal["line", "step", "area", "stacked", "bar", "range"]
    title: Annotated[Text, StringConstraints(max_length=90)]
    statement: Annotated[Text, StringConstraints(max_length=340)]
    """Longer than it reads: a mark for a number counts with all its letters."""
    x: Span
    series: list[Key | Shown] = Field(min_length=1, max_length=6)
    marks: list[Mark] = Field(default_factory=list, max_length=6)


class Break(Strict):
    """Something in the data a reader must know: a gap, an estimate, another way of counting."""

    first: int = Field(alias="from")
    last: int = Field(alias="to")
    kind: Literal["missing", "estimated", "preliminary", "odd", "changed", "event"]
    text: Text
    """Sentence on the page."""
    short: str = ""
    """A few words in the picture, at the place itself."""
    of: Key | None = None
    """The series it belongs to; the first one if not given."""


class About(Strict):
    """The sentences around the picture."""

    measure: Text
    reading: Annotated[Text, StringConstraints(max_length=260)]
    misreading: Annotated[Text, StringConstraints(max_length=400)]
    note: Annotated[str, StringConstraints(max_length=120)] = ""
    """One sentence on the data that must stand in the picture."""
    breaks: list[Break] = Field(default_factory=list)
    sources: list[str] = Field(min_length=1)
    words: list[Text] = Field(min_length=4)
    """Everyday words for the search."""
    questions: list[Text] = Field(min_length=2)
    """Other ways to ask the same, for the search."""
    see_also: list[Name] = Field(min_length=2, max_length=4)


class Check(Strict):
    """A value in a second source. ``of`` is an input or a series."""

    of: Key
    year: int
    value: float
    within: float
    """Largest difference in percent."""
    source: Text
    why: str = ""
    """Why the two differ, if they differ by more than one percent."""


class Fact(Strict):
    """A whole description."""

    name: Name
    group: Name
    rank: int
    content: Content
    series: dict[Key, SeriesText]
    extra: dict[Key, SeriesText] = Field(default_factory=dict)
    """Further columns of the table that the picture does not show."""
    numbers: dict[Key, dict[str, Any]] = Field(default_factory=dict)
    """Numbers for the sentences that are counted, e.g. ``{count: ergebnis, below: 0}``."""
    holds: list[dict[str, Any]] = Field(default_factory=list)
    """What the sentences claim, e.g. ``{lowest: ziffer, in: 2025}``."""
    typed: dict[str, Text] = Field(default_factory=dict)
    """Numbers in the sentences that are no year and come from no series, each with what it is."""
    about: About
    checks: list[Check] = Field(default_factory=list)
    proof: str = ""
    """How a calculation of the model was tested, where no office publishes the same."""

    @model_validator(mode="after")
    def _names_exist(self) -> Fact:
        shown = {entry if isinstance(entry, str) else entry.series for entry in self.content.series}
        if unknown := shown - set(self.series):
            raise ValueError(f"das Bild nennt unbekannte Reihen: {', '.join(sorted(unknown))}")
        if unused := set(self.series) - shown:
            raise ValueError(f"nicht im Bild und darum unter «extra»: {', '.join(sorted(unused))}")
        if twice := set(self.series) & set(self.extra):
            raise ValueError(f"zweimal da: {', '.join(sorted(twice))}")
        return self


# --------------------------------------------------------------------------------------
# Tables and expressions
# --------------------------------------------------------------------------------------

Yearly = dict[float, float]
"""Year -> value. A step may begin within a year: 1975.5 is 1 July 1975."""


@dataclass(frozen=True)
class Column:
    """One quantity of one table with where each value stands."""

    values: Yearly
    places: dict[float, tuple[str, str]]
    """Year -> (id of the source, place in it)."""
    unit: str


def table_file(name: str) -> str:
    """Where a table lies in the repository, e.g. ``web/fakten/werte/bip.csv`` for ``bip``."""
    folder, _, file = name.rpartition("/")
    if folder not in FOLDERS:
        raise FactError(f"die Tabelle «{name}» gibt es nicht")
    return f"{FOLDERS[folder]}/{file}.csv"


@cache
def table_rows(name: str) -> tuple[Mapping[str, Any], ...]:
    """All rows of a table."""
    path = paths.REPO_ROOT / table_file(name)
    if not path.is_file():
        raise FactError(f"die Tabelle «{name}» gibt es nicht")
    return tuple(load_reference(path).to_dict("records"))  # type: ignore[arg-type]


def column_of(origin: Origin) -> Column:
    """The values of an input, continued by ``then`` after its last year."""
    rows = [
        row
        for row in table_rows(origin.table)
        if row["quantity"] == origin.quantity
        and row["scenario"] == origin.scenario
        and (origin.last is None or row["year"] <= origin.last)
    ]
    if not rows:
        raise FactError(f"«{origin.quantity}» ({origin.scenario}) fehlt in «{origin.table}»")
    values: Yearly = {}
    places: dict[float, tuple[str, str]] = {}
    for row in rows:
        month = int(row.get("month") or 1)
        year = row["year"] + (month - 1) / 12
        key = int(year) if month == 1 else year
        values[key] = row["value"]
        places[key] = (row["source_id"], row["at"])
    if origin.then:
        later, last = column_of(origin.then), max(values)
        for year, value in later.values.items():
            if year > last:
                values[year], places[year] = value, later.places[year]
    return Column(values, places, rows[0]["unit"])


OPERATORS: dict[type[ast.operator], Callable[[float, float], float]] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
}


def evaluate(expression: str, inputs: Mapping[str, Yearly]) -> Yearly:
    """Calculate an expression for every year in which all its inputs have a value.

    Allowed are ``+ - * /``, brackets, numbers, the names of the inputs and one fixed year of an
    input: ``renten[1980]``.
    """

    def value_of(node: ast.expr, year: float) -> float:
        if isinstance(node, ast.BinOp) and type(node.op) in OPERATORS:
            return OPERATORS[type(node.op)](value_of(node.left, year), value_of(node.right, year))
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, ast.USub):
            return -value_of(node.operand, year)
        if isinstance(node, ast.Constant) and isinstance(node.value, int | float):
            return float(node.value)
        if isinstance(node, ast.Name) and node.id in inputs:
            return inputs[node.id][year]
        if (
            isinstance(node, ast.Subscript)
            and isinstance(node.value, ast.Name)
            and isinstance(node.slice, ast.Constant)
            and node.value.id in inputs
        ):
            fixed = node.slice.value
            if not isinstance(fixed, int) or fixed not in inputs[node.value.id]:
                raise FactError(f"«{expression}»: das Jahr {fixed} fehlt")
            return inputs[node.value.id][fixed]
        raise FactError(f"«{expression}»: diese Rechnung ist nicht vorgesehen")

    try:
        tree = ast.parse(expression, mode="eval").body
    except SyntaxError as error:
        raise FactError(f"«{expression}» ist keine Rechnung") from error
    # Only a name that stands alone needs a value in the year itself. A fixed year has its own.
    fixed_names = {id(node.value) for node in ast.walk(tree) if isinstance(node, ast.Subscript)}
    moving = {
        node.id
        for node in ast.walk(tree)
        if isinstance(node, ast.Name) and id(node) not in fixed_names
    }
    if unknown := moving - set(inputs):
        raise FactError(f"«{expression}»: unbekannt ist {', '.join(sorted(unknown))}")
    if not moving:
        raise FactError(f"«{expression}» hängt von keinem Jahr ab")
    years = sorted(set.intersection(*(set(inputs[name]) for name in moving)))
    return {year: value_of(tree, year) for year in years}


# --------------------------------------------------------------------------------------
# A chart with its numbers
# --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class Series:
    """A calculated series."""

    text: SeriesText
    values: Yearly
    inputs: dict[str, Column]
    measured_to: float | None
    """Last observed year of all inputs together; for steps the last year known to hold."""

    def at(self, year: float, steps: bool = False) -> float:
        """The value in a year; for steps the last one before it still holds."""
        if year in self.values:
            return self.values[year]
        earlier = [x for x in self.values if x <= year]
        if not steps or not earlier:
            raise FactError(f"«{self.text.label}» hat im Jahr {year:g} keinen Wert")
        return self.values[max(earlier)]


@dataclass(frozen=True)
class Chart:
    """A description with everything calculated and checked."""

    fact: Fact
    series: dict[str, Series]
    numbers: dict[str, int] = field(default_factory=dict)
    borrowed: tuple[tuple[Series, float], ...] = ()
    """Series of other charts whose value a sentence quotes, each with the year."""

    @property
    def steps(self) -> bool:
        """Whether a value holds until the next one."""
        return self.fact.content.form == "step"

    def shown(self) -> list[tuple[str, str]]:
        """The series of the picture as (id, role), in the order of the description."""
        return [
            (entry, "main") if isinstance(entry, str) else (entry.series, entry.role)
            for entry in self.fact.content.series
        ]


def last_measured(origin: Origin) -> float:
    """The last year in which an input was observed."""
    return max(column_of(origin.model_copy(update={"then": None})).values)


def series_of(text: SeriesText) -> Series:
    """Calculate one series."""
    inputs = {name: column_of(origin) for name, origin in text.inputs.items()}
    values = evaluate(text.value, {name: column.values for name, column in inputs.items()})
    if not values or not all(math.isfinite(value) for value in values.values()):
        raise FactError(f"«{text.label}» hat keine brauchbaren Werte")
    observed = [origin for origin in text.inputs.values() if origin.scenario == "actual"]
    measured = min(last_measured(o) for o in observed) if len(observed) == len(inputs) else None
    if measured is not None and text.until is not None:
        measured = max(measured, text.until)  # the last step is known to hold until then
    return Series(text, values, inputs, measured)


def count_years(rule: Mapping[str, Any], chart: Chart) -> int:
    """A number that is counted: ``{count: ergebnis, below: 0, from: 1948, to: 2025}``."""
    allowed = {"count", "below", "above", "from", "to"}
    if set(rule) - allowed or rule.get("count") not in chart.series:
        raise FactError(f"unbekannte Zählung {dict(rule)}")
    low, high = rule.get("above", -math.inf), rule.get("below", math.inf)
    return sum(low < value < high for _, value in within(rule, chart.series[rule["count"]]))


def within(rule: Mapping[str, Any], series: Series) -> Iterator[tuple[float, float]]:
    """The values of a series in the years a rule names."""
    first, last = rule.get("from", -math.inf), rule.get("to", math.inf)
    return ((year, value) for year, value in series.values.items() if first <= year <= last)


def does_hold(rule: Mapping[str, Any], chart: Chart) -> bool:
    """Whether a claim of the sentences is true.

    ``{lowest: a, in: 2025}`` and ``{highest: a, in: 2029, from: 2026, to: 2045}``: the year of the
    extreme. ``{above: a, than: b, from: 2020}``: every year; instead of a series ``than`` may be a
    number, and ``below`` works the same way. ``{last: a, below: 0, in: 2019}``: the last year under
    a value, ``first``: the first one. ``{rises: a, from: 2041, to: 2055}``: higher at the end,
    ``falls``: lower. ``{steady: a, from: 2017}``: always the same. ``{ratio: a, to_series: b,
    is: 2, from: 1969}``: always that many times as high.
    """
    kind = next(iter(rule))
    if rule[kind] not in chart.series:
        raise FactError(f"unbekannte Reihe in {dict(rule)}")
    series = chart.series[rule[kind]]
    found = list(within(rule, series))
    if not found:
        raise FactError(f"keine Jahre für {dict(rule)}")
    if kind in ("lowest", "highest"):
        extreme = (min if kind == "lowest" else max)(found, key=lambda entry: entry[1])
        return extreme[0] == rule["in"]
    if kind in ("above", "below"):
        sign = 1 if kind == "above" else -1
        than = rule["than"]
        limits = (
            chart.series[than].values
            if isinstance(than, str)
            else {year: float(than) for year, _ in found}
        )
        return all(sign * value > sign * limits[year] for year, value in found)
    if kind == "ratio":
        other = chart.series[rule["to_series"]].values
        return all(math.isclose(value, rule["is"] * other[year]) for year, value in found)
    if kind in ("first", "last"):
        under = [year for year, value in found if value < rule["below"]]
        return bool(under) and under[0 if kind == "first" else -1] == rule["in"]
    if kind == "steady":
        return all(math.isclose(value, found[0][1], rel_tol=0.001) for _, value in found)
    if kind in ("rises", "falls"):
        return (found[-1][1] > found[0][1]) == (kind == "rises")
    raise FactError(f"unbekannte Bedingung {dict(rule)}")


NUMBER = re.compile(r"\d+(?:[’']\d{3})*(?:,\d+)?")
"""A number as the sentences write it: 1948, 4,35 or 107’593."""


def sentences_of(fact: Fact) -> Iterator[str]:
    """Every sentence of a description that a reader sees as a statement about numbers."""
    yield from (fact.content.title, fact.content.statement)
    yield from (mark.text for mark in fact.content.marks)
    about = fact.about
    yield from (about.measure, about.reading, about.misreading, about.note)
    for entry in about.breaks:
        yield from (entry.text, entry.short)
    yield from (text.guide.text for text in fact.series.values() if text.guide)


def typed_problems(fact: Fact) -> Iterator[str]:
    """Numbers that somebody typed without saying what they are. Years are free."""
    found: set[str] = set()
    for sentence in sentences_of(fact):
        # «{alt@2029/1000|0}’000» is one number from the series, rounded to thousands.
        plain = re.sub(r"\{[^}]*\}(?:’000)*", " ", sentence)
        found |= set(NUMBER.findall(plain))
    years = {number for number in found if re.fullmatch(r"1[89]\d\d|20\d\d", number)}
    if loose := found - years - set(fact.typed):
        yield f"getippte Zahlen ohne Angabe unter «typed»: {', '.join(sorted(loose))}"
    if unused := set(fact.typed) - found:
        yield f"unter «typed», aber in keinem Satz: {', '.join(sorted(unused))}"


def check_problems(chart: Chart) -> Iterator[str]:
    """What a second source says differently, and claims that are not true."""
    for check in chart.fact.checks:
        columns = [s.inputs[check.of].values for s in chart.series.values() if check.of in s.inputs]
        values = chart.series[check.of].values if check.of in chart.series else None
        values = values or (columns[0] if columns else None)
        if values is None or check.year not in values:
            yield f"Prüfwert «{check.of}» {check.year}: diese Zahl gibt es nicht"
            continue
        difference = abs(values[check.year] - check.value) / abs(check.value) * 100
        if difference > check.within:
            yield (
                f"Prüfwert «{check.of}» {check.year}: {values[check.year]:g} statt {check.value:g} "
                f"({check.source}), Abweichung {difference:.2f} Prozent"
            )
        if check.within > 1 and not check.why:
            yield f"Prüfwert «{check.of}» {check.year}: der Grund der Abweichung fehlt (why)"
    if len(chart.fact.checks) < 3 and not chart.fact.proof:
        yield "mindestens drei Prüfwerte aus einer zweiten Quelle"
    yield from typed_problems(chart.fact)
    for rule in chart.fact.holds:
        if not does_hold(rule, chart):
            yield f"stimmt nicht mehr: {dict(rule)}"


BORROWED = re.compile(r"\{([a-z0-9-]+)/([a-z][a-z0-9_]*)@([\d.]+)")
"""A mark that quotes another chart: ``{zahlende-je-rente/verhaeltnis@2025}``."""


def with_borrowed(chart: Chart, charts: Mapping[str, Chart]) -> Chart:
    """The chart with the numbers its sentences quote from other charts."""
    found = []
    for name, series, year in BORROWED.findall(" ".join(sentences_of(chart.fact))):
        if name not in charts or series not in charts[name].series:
            raise FactError(f"diese Reihe gibt es nicht: «{name}/{series}»")
        found.append((charts[name].series[series], float(year)))
    return replace(chart, borrowed=tuple(found))


def chart_of(fact: Fact) -> Chart:
    """Calculate everything a description needs."""
    texts = {**fact.series, **fact.extra}
    chart = Chart(fact, {name: series_of(text) for name, text in texts.items()})
    numbers = {name: count_years(rule, chart) for name, rule in fact.numbers.items()}
    return Chart(fact, chart.series, numbers)


def load_facts(folder: Path = FAKTEN_DIR) -> dict[str, Chart]:
    """Every chart of a folder with its numbers, in the order of their ranks.

    Raises
    ------
    FactError
        With every problem of every description, one per line.
    """
    problems: list[str] = []
    charts: dict[str, Chart] = {}
    for path in sorted(folder.glob("*.yaml")):
        if path.stem in SHARED:
            continue
        try:
            raw = read_yaml(path)
            if "name" in raw:
                raise FactError("der Name steht schon im Dateinamen, «name» gehört nicht hinein")
            fact = Fact.model_validate({"name": path.stem, **raw})
            chart = chart_of(fact)
            found = list(check_problems(chart))
        except ValidationError as error:
            for one in error.errors():
                where = ".".join(str(part) for part in one["loc"])
                problems.append(f"{path.name}: {where}: {one['msg']}")
            continue
        except FactError as error:
            problems.append(f"{path.name}: {error}")
            continue
        except (KeyError, TypeError) as error:
            problems.append(f"{path.name}: unter «holds» oder «numbers» fehlt etwas: {error}")
            continue
        problems += [f"{path.name}: {problem}" for problem in found]
        charts[fact.name] = chart
    names = set(charts)
    for name, chart in charts.items():
        try:
            charts[name] = with_borrowed(chart, charts)
        except FactError as error:
            problems.append(f"{name}.yaml: {error}")
        for other in chart.fact.about.see_also:
            if other == name:
                problems.append(f"{name}.yaml: verweist auf sich selbst")
    ranks = [chart.fact.rank for chart in charts.values()]
    if len(set(ranks)) != len(ranks):
        problems.append("zwei Grafiken haben denselben Rang")
    if problems:
        raise FactError("Faktengrafiken:\n  " + "\n  ".join(problems))
    assert names == set(charts)
    return dict(sorted(charts.items(), key=lambda entry: entry[1].fact.rank))


# --------------------------------------------------------------------------------------
# Sources
# --------------------------------------------------------------------------------------


class Quote(Strict):
    """The words of an office and where they stand."""

    wording: Text
    origin: Text = Field(alias="from")
    link: Text


class Permission(Quote):
    """What a reader may do with the numbers of a source, in plain words and in the original."""

    plain: Text
    against: Quote | None = None
    """What the publisher itself still writes, if it allows less. A reader must know both."""


class SourceText(Strict):
    """How a source is called in a picture and what its publisher allows."""

    name: Text
    link: Text
    permission: Key
    shown: str = ""
    """Address in the picture if the link itself is too long to type."""
    own: str = ""
    """What our own model is. It has no entry in ``data/sources.yaml``, because it is no source."""
    charts_only: bool = False
    """The model does not use it: it stays out of the list of sources on the website."""


@dataclass(frozen=True)
class Sources:
    """The register of the repository and the short names for the pictures."""

    registry: SourceRegistry
    texts: dict[str, SourceText]
    permissions: dict[str, Permission]


def load_everyday_words(names: Iterable[str], folder: Path = FAKTEN_DIR) -> dict[str, list[str]]:
    """What people type when they look for a chart: its words in ``alltagswoerter.yaml``.

    Raises
    ------
    FactError
        If a chart has none, or if a word tells nothing apart.
    """
    texts: Mapping[str, str] = read_yaml(folder / EVERYDAY_FILE)
    found = {name: [word.strip() for word in text.split(",")] for name, text in texts.items()}
    charts = set(names)
    problems = [f"{name}: diese Grafik gibt es nicht" for name in sorted(set(found) - charts)]
    problems += [f"{name}: hat keine Wörter" for name in sorted(charts - set(found))]
    spread: Counter[str] = Counter()
    for name, words in found.items():
        own = Counter(word.lower() for word in words)
        spread.update(own.keys())
        problems += [f"{name}: «{word}» steht {n}-mal da" for word, n in own.items() if n > 1]
        problems += [f"{name}: ein Komma zu viel" for word in own if not word]
    problems += [
        f"«{word}» steht bei {count} Grafiken und unterscheidet sie nicht"
        for word, count in sorted(spread.items())
        if count > MOST_CHARTS
    ]
    if problems:
        raise FactError(f"{EVERYDAY_FILE}:\n  " + "\n  ".join(problems))
    return found


def load_source_texts(folder: Path = FAKTEN_DIR) -> Sources:
    """Read ``quellen.yaml`` together with ``data/sources.yaml``."""
    raw = read_yaml(folder / "quellen.yaml")
    registry = load_sources(paths.SOURCES_FILE)
    texts = {key: SourceText.model_validate(entry) for key, entry in raw["sources"].items()}
    permissions = {k: Permission.model_validate(entry) for k, entry in raw["permissions"].items()}
    for key, text in texts.items():
        if key not in registry and not text.own:
            raise FactError(f"quellen.yaml: «{key}» steht nicht in data/sources.yaml")
        if text.permission not in permissions:
            raise FactError(f"quellen.yaml: die Erlaubnis «{text.permission}» gibt es nicht")
    return Sources(registry, texts, permissions)


def source_problems(chart: Chart, sources: Sources) -> Iterator[str]:
    """Whether a chart names exactly the sources its numbers come from."""
    used = {
        place[0]
        for series in chart.series.values()
        for column in series.inputs.values()
        for place in column.places.values()
    }
    used |= {
        column.places[year][0]
        for series, year in chart.borrowed
        for column in series.inputs.values()
        if year in column.places
    }
    named = set(chart.fact.about.sources)
    if used - named:
        yield f"Quelle nicht genannt: {', '.join(sorted(used - named))}"
    if named - used:
        yield f"Quelle ohne Zahl in der Grafik: {', '.join(sorted(named - used))}"
    if unknown := named - set(sources.texts):
        yield f"Quelle fehlt in quellen.yaml: {', '.join(sorted(unknown))}"
