"""The sheet «Womit das Modell rechnet»: every assumption of the base case over the years.

The page of the website and its CSV file are written from this one structure, so they cannot differ
(Entscheid G-3.6). Nothing here is computed again: the values are those of
:func:`web_export.site_data`
(which come from the resolved parameters and a run of the model), arranged in five parts:

1. ``key``: the most important assumptions, one row each, official series and its continuation as
   one row, with the measured past, the values in the years of :data:`SAMPLE_YEARS` and the pace.
2. ``law``: the law the model computes with (laws, not assumptions), each with its source location.
3. ``derived``: what the model computes from it; expressly no assumptions.
4. ``all``: every parameter once, in the sections of the parameter file, with type, who set it,
   source, decisions, the scenarios low and high and the range of the slider.
5. ``bsv``: the assumptions of the BSV 2026 to 2040 against those of the model, «gleich
   übernommen» or
   the deviation with its reason.
"""

from __future__ import annotations

import csv
import io
import re
from collections.abc import Mapping
from typing import Any

from ahv_model import paths
from ahv_model.parameters import BASE
from ahv_model.reference import load_reference

SAMPLE_YEARS = (2025, 2030, 2040, 2055, 2070, 2100, 2130)
"""The years in which the sheet states every value."""

KEY_ASSUMPTIONS = (
    ("development", "life_expectancy_at_birth_women"),
    ("development", "life_expectancy_at_birth_men"),
    ("development", "total_fertility_rate"),
    ("development", "immigration"),
    ("development", "emigration"),
    ("rate", "real_wage_growth"),
    ("rate", "inflation"),
    ("rate", "structural_factor_men"),
    ("rate", "structural_factor_women"),
    ("rate", "fund_real_return"),
)
"""The key assumptions of part 1: type and the official parameter (its continuation follows it)."""

LAWS = (
    "contribution_rate_employee",
    "contribution_rate_employer",
    "federal_contribution_rate",
    "vat_ahv_standard_rate_points",
    "vat_demography_points",
    "reference_age_men",
    "reference_age_women",
    "thirteenth_pension_twelfths",
    "pension_index_wage_weight",
    "pension_adjustment_interval_years",
    "maximum_pension_factor",
    "couple_pension_cap_factor",
    "credit_effect_factor",
)
"""The parameters of part 2: the law in numbers (contributions, federal contribution, value added
tax,
reference age, 13th pension, the rule of the mixed index and the limits of the pension formula)."""

DERIVED = (
    "minimum_pension",
    "population_total",
    "population_65_plus",
    "contributions",
    "expenditure",
)
"""The quantities of part 3: computed by the model, no assumptions."""

BSV_PARAMETERS = {
    "inflation": "inflation",
    "real_wage_growth": "real_wage_growth",
    "structural_factor_men": "structural_factor_men",
    "structural_factor_women": "structural_factor_women",
    "vat_real_growth": "vat_real_growth",
}
"""Quantity of the exogenous assumptions of the BSV (``bsv_exogene_annahmen_2026.csv``) -> the
parameter of the model that adopts it."""

BSV_SCALE = 100.0
"""The BSV states rates in percent, the model as shares."""

BSV_TOLERANCE = 0.05
"""Largest difference in percentage points that still counts as «gleich übernommen»: the BSV
publishes its rates with one decimal."""

TECHNICAL = "technical"

SOURCE_COLUMNS = {"publisher": "publisher", "at": "location", "retrieved": "retrieved"}
"""Part of a source -> its column in the CSV file; two sources stand there with a semicolon."""


def value_in(entry: Mapping[str, Any], scenario: str, year: int, base_year: int) -> float | None:
    """The value of a parameter in a scenario and a year (one number or one per model year)."""
    values = entry["values"].get(scenario, entry["values"]["base"])
    return values[year - base_year] if isinstance(values, list) else values


def course(
    parameters: Mapping[str, Any], parameter_id: str, scenario: str, years: list[int]
) -> list[float | None]:
    """The values of an assumption in every model year.

    An official series and the assumption that continues it count as one: the official
    series up to the horizon, the continuation after it.
    """
    entry = parameters[parameter_id]
    follow = parameters[entry["continued_by"]] if entry["continued_by"] else None
    return [
        value_in(
            follow if follow and entry["horizon"] and year > entry["horizon"] else entry,
            scenario,
            year,
            years[0],
        )
        for year in years
    ]


def kind_of(entry: Mapping[str, Any], base_year: int) -> str:
    """The type of a value for the reader.

    One of ``measured``, ``official``, ``law``, ``assumption`` or ``technical``. A law is an
    official value without horizon that has a reform slider.
    """
    if entry["kind"] == "calibration":
        return TECHNICAL
    if entry["kind"] == "assumption":
        return "assumption"
    if entry["horizon"] is not None and entry["horizon"] <= base_year:
        return "measured"
    slider = entry["slider"]
    return "law" if slider is not None and slider["reform"] else "official"


def states(location: str | None, value: float) -> bool:
    """Whether a location names a number, written as the sources write it: «4,35», «1260»."""
    number = re.escape(f"{round(value, 6):.10g}".replace(".", ","))
    return re.search(rf"(?<![\d,.]){number}(?![\d]|,\d)", location or "") is not None


def shown_sources(entry: Mapping[str, Any], base_year: int) -> list[Mapping[str, Any]]:
    """The sources of the values the sheet shows, which begin in the base year.

    The first source, except where the path of a parameter begins earlier, for the
    back-calculation: there the sources go by year, and the first one is for a value of the past
    («4,2 Prozent, gültig 2015 bis 2019» beside 4,35 percent). Then it is the last source that
    states the value of the base year; if none does, the newest one of an official value and the
    first one of an assumption. A measured series with an official continuation has two sources,
    of the measurement and of the continuation.
    """
    references = [ref for ref in entry["sources"] if BASE in ref["for"]] or entry["sources"]
    start = entry["path_start"]
    if start is None or start >= base_year:
        return references[:1]
    if entry["horizon"] is not None and entry["horizon"] > base_year:
        return [references[0], references[-1]]
    value = value_in(entry, BASE, base_year, base_year)
    shown = None if value is None else value * (100 if entry["unit"].startswith("Anteil") else 1)
    stating = [ref for ref in references if shown is not None and states(ref["at"], shown)]
    if stating:
        return stating[-1:]
    return references[-1:] if entry["kind"] == "official" else references[:1]


def source_line(
    entry: Mapping[str, Any], sources: Mapping[str, Any], base_year: int
) -> dict[str, Any]:
    """Publisher, location and date of retrieval of the source of a value (:func:`shown_sources`).

    ``then`` holds the same for the official continuation of a measured series, with ``from``, its
    first year; else ``None``.
    """
    lines = [
        {
            "publisher": sources[reference["id"]]["publisher"],
            "at": reference["at"],
            "retrieved": sources[reference["id"]]["retrieved"],
            "title": sources[reference["id"]]["title"],
        }
        for reference in shown_sources(entry, base_year)
    ]
    if not lines:
        return {"publisher": None, "at": None, "retrieved": None, "title": None, "then": None}
    then = {**lines[1], "from": base_year + 1} if len(lines) > 1 else None
    return {**lines[0], "then": then}


def sample(values: list[float | None], years: list[int]) -> dict[str, float | None]:
    """The values of a course in the years of :data:`SAMPLE_YEARS`."""
    return {str(year): values[years.index(year)] for year in SAMPLE_YEARS}


def key_rows(data: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Part 1: the key assumptions with their course, pace and the measured past."""
    years: list[int] = data["model"]["years"]
    parameters = data["parameters"]
    rows = []
    for kind, parameter_id in KEY_ASSUMPTIONS:
        entry = parameters[parameter_id]
        card = data["cards"].get(parameter_id)
        courses = {
            scenario: (
                data["runs"][scenario]["cards"][parameter_id]["values"]
                if card
                else course(parameters, parameter_id, scenario, years)
            )
            for scenario in data["model"]["official"]
        }
        row: dict[str, Any] = {
            "id": parameter_id,
            "continued_by": entry["continued_by"],
            "label": entry["label"],
            "unit": entry["unit"],
            "type": kind,
            "values": sample(courses["base"], years),
            "course": courses,
            "horizon": entry["horizon"],
            "pace": data["runs"]["base"]["cards"][parameter_id]["pace"] if card else None,
            "past": card["past"] if card else None,
            "source": source_line(entry, data["sources"], years[0]),
            "decisions": entry["decisions"],
        }
        rows.append(row)
    return rows


def law_rows(data: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Part 2: the law the model computes with."""
    years: list[int] = data["model"]["years"]
    return [
        {
            "id": parameter_id,
            "label": data["parameters"][parameter_id]["label"],
            "unit": data["parameters"][parameter_id]["unit"],
            "values": sample(course(data["parameters"], parameter_id, "base", years), years),
            "source": source_line(data["parameters"][parameter_id], data["sources"], years[0]),
            "decisions": data["parameters"][parameter_id]["decisions"],
        }
        for parameter_id in LAWS
    ]


def derived_rows(data: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Part 3: what the model computes from the assumptions, in the base case."""
    years: list[int] = data["model"]["years"]
    yearly = data["runs"]["base"]["yearly"]
    return [
        {
            "id": column,
            "unit": data["quantities"][column]["unit"],
            "values": sample(yearly[column], years),
            "decisions": data["quantities"][column]["decisions"],
        }
        for column in DERIVED
    ]


def all_rows(data: Mapping[str, Any], sections: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Part 4: every parameter exactly once, in the order of the parameter file."""
    years: list[int] = data["model"]["years"]
    base_year = years[0]
    parameters = data["parameters"]
    rows = []
    for section in sections:
        for parameter_id in section["parameters"]:
            entry = parameters[parameter_id]
            last = entry["horizon"] if entry["horizon"] else years[-1]
            slider = entry["slider"]
            rows.append(
                {
                    "id": parameter_id,
                    "section": section["title"],
                    "label": entry["label"],
                    "unit": entry["unit"],
                    "type": kind_of(entry, base_year),
                    "set_by": entry["set_by"],
                    "values": sample(
                        course(parameters, parameter_id, "base", years)
                        if entry["continued_by"]
                        else [value_in(entry, "base", y, base_year) for y in years],
                        years,
                    ),
                    "horizon": entry["horizon"],
                    "low": value_in(entry, "low", min(last, years[-1]), base_year),
                    "high": value_in(entry, "high", min(last, years[-1]), base_year),
                    "slider": (
                        {"min": slider["min"], "max": slider["max"]}
                        if slider and slider["offered"]
                        else None
                    ),
                    "source": source_line(entry, data["sources"], base_year),
                    "decisions": entry["decisions"],
                }
            )
    return rows


def bsv_rows(data: Mapping[str, Any]) -> list[dict[str, Any]]:
    """Part 5: the assumptions of the BSV 2026 to 2040 against those of the model.

    A parameter counts as adopted unchanged if it differs from the BSV in no year by more than
    :data:`BSV_TOLERANCE` percentage points. Otherwise the row gives the largest deviation and the
    reason the parameter itself states.
    """
    reference = load_reference(paths.REFERENCE_DIR / "bsv_exogene_annahmen_2026.csv")
    reference = reference[reference["scenario"] == "base"]
    years: list[int] = data["model"]["years"]
    rows = []
    for quantity, parameter_id in BSV_PARAMETERS.items():
        lines = reference[reference["quantity"] == quantity]
        if lines.empty:
            continue
        entry = data["parameters"][parameter_id]
        model = course(data["parameters"], parameter_id, "base", years)
        gaps = []
        for _, line in lines.iterrows():
            stated = float(line["value"])
            period = str(line["period"])
            if period:  # a mean over the years of the period, as the BSV states it
                first, last = (int(part) for part in period.split("-"))
                span = [float(model[years.index(year)] or 0.0) for year in range(first, last + 1)]
                gaps.append(abs(sum(span) / len(span) * BSV_SCALE - stated))
            else:
                year = int(line["year"])
                gaps.append(abs(float(model[years.index(year)] or 0.0) * BSV_SCALE - stated))
        gap = max(gaps)
        rows.append(
            {
                "id": parameter_id,
                "label": entry["label"],
                "from": int(lines["year"].min()),
                "to": int(lines["year"].max()),
                "same": gap <= BSV_TOLERANCE,
                "largest_gap_points": gap,
                "reason": entry["rationale"],
                "decisions": entry["decisions"],
                "source": str(lines["source_id"].iloc[0]),
            }
        )
    return rows


def assumption_sheet(data: Mapping[str, Any], sections: list[dict[str, Any]]) -> dict[str, Any]:
    """The whole sheet: the five parts and the years in which the values are stated.

    Parameters
    ----------
    data : Mapping[str, Any]
        :func:`web_export.site_data` (``cards`` and the runs included).
    sections : list[dict[str, Any]]
        The sections of the parameter file in its order (``title``, ``parameters``).
    """
    return {
        "years": list(SAMPLE_YEARS),
        "key": key_rows(data),
        "law": law_rows(data),
        "derived": derived_rows(data),
        "all": all_rows(data, sections),
        "bsv": bsv_rows(data),
    }


def sheet_csv(sheet: Mapping[str, Any]) -> str:
    """Part 4 as a table (CSV, UTF-8): one line per parameter, values unrounded, in model units."""
    stream = io.StringIO()
    writer = csv.writer(stream, lineterminator="\n")
    years = sheet["years"]
    writer.writerow(
        [
            "id",
            "section",
            "label",
            "unit",
            "type",
            "set_by",
            *[f"value_{year}" for year in years],
            "low",
            "high",
            "slider_min",
            "slider_max",
            *SOURCE_COLUMNS.values(),
            "decisions",
        ]
    )
    for row in sheet["all"]:
        slider = row["slider"] or {"min": "", "max": ""}
        both = [line for line in (row["source"], row["source"]["then"]) if line is not None]
        writer.writerow(
            [
                row["id"],
                row["section"],
                row["label"],
                row["unit"],
                row["type"],
                row["set_by"] or "",
                *[
                    repr(row["values"][str(year)]) if row["values"][str(year)] is not None else ""
                    for year in years
                ],
                repr(row["low"]) if row["low"] is not None else "",
                repr(row["high"]) if row["high"] is not None else "",
                slider["min"],
                slider["max"],
                *["; ".join(line[key] or "" for line in both) for key in SOURCE_COLUMNS],
                " ".join(row["decisions"]),
            ]
        )
    return stream.getvalue()
