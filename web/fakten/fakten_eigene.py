"""Series that people may put into charts of their own.

``web/fakten/eigene.yaml`` gives every series of a fact chart a name that says enough beside the
series of other charts, and the axis it belongs on. The build writes ``daten/fakten/reihen.json``
from it: what the workshop offers. No number stands there, only names, units and years.
"""

from __future__ import annotations

from collections.abc import Mapping
from functools import cache
from typing import Any

from fakten_daten import FAKTEN_DIR, Chart, FactError, Strict, Text
from pydantic import Field, ValidationError

from ahv_model.yaml_io import read_yaml

OWN_FILE = FAKTEN_DIR / "eigene.yaml"
MONEY = "Franken"


class Name(Strict):
    """How a series is called beside series of other charts."""

    name: str = Field(min_length=1, max_length=80)
    short: str = Field(default="", max_length=26)
    axis: str = ""


class Size(Name):
    """A quantity the model calculates: a column of the yearly table."""

    column: Text
    times: float = Field(gt=0)
    """For another unit only, e.g. billions instead of millions."""
    unit: Text
    decimals: int = Field(ge=0, le=3)


class Own(Strict):
    """The whole file."""

    never: list[str] = Field(alias="not")
    series: dict[str, dict[str, Name]]
    model: dict[str, Size]


@cache
def load_own() -> Own:
    """Load the names, checked."""
    try:
        return Own.model_validate(read_yaml(OWN_FILE))
    except ValidationError as error:
        raise FactError(f"{OWN_FILE.name}: {error}") from error


def own_problems(charts: Mapping[str, Chart]) -> list[str]:
    """What does not fit: a series without a name, a name without a series, money without prices."""
    own = load_own()
    shown = {name: [key for key, _ in chart.shown()] for name, chart in charts.items()}
    problems = [f"die Grafik «{name}» gibt es nicht" for name in own.never if name not in shown]
    wanted = {name: keys for name, keys in shown.items() if name not in own.never}
    for name in sorted(wanted.keys() | own.series.keys()):
        keys, named = set(wanted.get(name, [])), set(own.series.get(name, {}))
        problems += [f"{name}/{key}: der Name für eigene Grafiken fehlt" for key in keys - named]
        problems += [f"{name}/{key}: diese Reihe zeigt niemand" for key in named - keys]
    entries = [
        (f"{name}/{key}", one, charts[name].series[key].text.unit)
        for name, named in own.series.items()
        for key, one in named.items()
        if key in shown.get(name, [])
    ]
    entries += [(f"model/{key}", size, size.unit) for key, size in own.model.items()]
    # Francs of another year are another unit. Whoever adds a series has to say which it is.
    problems += [
        f"{place}: «axis» sagt nicht, zu welchen Preisen"
        for place, one, unit in entries
        if MONEY in unit and not one.axis.startswith(f"{unit} von ")
    ]
    return [f"{OWN_FILE.name}: {problem}" for problem in problems]


def own_name(chart: Chart, key: str) -> dict[str, str]:
    """The fields of a series that only charts of people need. Empty if nobody may use it."""
    one = load_own().series.get(chart.fact.name, {}).get(key)
    if one is None or chart.fact.name in load_own().never:
        return {}
    axis = one.axis or chart.series[key].text.unit
    return {"alone": one.name, "alone_short": one.short, "axis": axis}


def offered(charts: Mapping[str, Chart], groups: Mapping[str, str]) -> dict[str, Any]:
    """What ``daten/fakten/reihen.json`` holds: every series somebody may choose."""
    facts = []
    for name, chart in charts.items():
        series = []
        for key, _ in chart.shown():
            if not (fields := own_name(chart, key)):
                continue
            years = list(chart.series[key].values)
            measured = chart.series[key].measured_to
            series.append(
                {
                    "id": key,
                    **fields,
                    "from": int(years[0]),
                    "to": int(chart.series[key].text.until or years[-1]),
                    "measured_to": measured,
                }
            )
        fact = chart.fact
        entry = {"name": name, "title": fact.content.title, "group": groups[fact.group]}
        facts.append({**entry, "form": fact.content.form, "series": series})
    model = [
        {
            "id": key,
            "column": size.column,
            "times": size.times,
            "alone": size.name,
            "alone_short": size.short,
            "axis": size.axis or size.unit,
            "unit": size.unit,
            "decimals": size.decimals,
        }
        for key, size in load_own().model.items()
    ]
    return {"facts": facts, "model": model}
