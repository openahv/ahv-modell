r"""Two external models of the AHV expenditure next to OpenAHV (chapter «Validierung»).

For 2024 the BSV lists two external models of the expenditure: the one of Demografik
(``demografik_2024_vergleichsmodell``) and the one of the KOF, ETH Zürich
(``kof_2024_parsimonious_model``). Both project the expenditure up to 2040 and nothing else, and
both take the same assumptions. The script gives OpenAHV these assumptions, so that only the
calculation differs:

* **Prices and wages** of the BSV of 16.9.2024 from 2024 on, the last value for the later years
  (``validation/reference/bsv_finanzperspektiven_2024.csv``).
* **Minimum pension** by the rule of the base case (Entscheid C-4.3). It meets every value that the
  BSV publishes with these assumptions, from 2025 to 2033 (:data:`BSV_MINIMUM_PENSION`).
* **Population**: the reference scenario 2020 of the BFS. Both studies move it to the persons
  observed in 2023, so only its growth counts. The runs from 2023 on do the same (Entscheid V-3.4).
* **Law**: the 13th old-age pension from 2026 as a flat twelfth, and no AHV 21: women draw from 64.
* **Trends**: Demografik keeps the new pensions and the factor of the cross-border commuters
  constant, so OpenAHV runs without its six trends. The KOF estimates trends of its own, so OpenAHV
  keeps those measured up to 2023 (Entscheid V-3.7).

The runs start in 2023 with the functions of test c (Entscheid V-4.1). The difference is

.. math::

    e = \frac{A^{\text{study}}(2040)}{A^{\text{OpenAHV}}(2040)} - 1

at the prices of 2023. The KOF names its expenditure at current prices. It is divided by the prices
of the same assumptions, not by the measured ones. A third run has AHV 21 and stands next to the
financial perspectives of the BSV of 16.9.2024.

The comparison says nothing about the revenue, the fund and the years after 2040.

Usage::

    uv run python scripts/externe_modelle.py
"""

from __future__ import annotations

import sys
from dataclasses import dataclass, replace
from functools import cache

import numpy as np
import pandas as pd

from ahv_model.formatting import format_number, format_signed
from ahv_model.hindcast import (
    C_VERSIONS,
    PRICE_INDEX_FILE,
    bsv_reference,
    c_expenditure,
    hindcast_inputs,
    load_plan,
    plan_run_of_test_c,
    trends_until,
    with_wages_of,
)
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference import load_reference

START = 2023
"""The last observed year of both studies: base year of the runs and price basis."""
LAST = 2040
"""The last year of both studies."""

DEMOGRAFIK = {
    2024: 50_322,
    2025: 52_318,
    2026: 57_345,
    2027: 59_674,
    2028: 60_438,
    2029: 62_829,
    2030: 63_522,
    2031: 66_056,
    2032: 66_590,
    2033: 68_995,
    2034: 69_339,
    2035: 71_805,
    2036: 71_949,
    2037: 74_227,
    2038: 74_188,
    2039: 76_311,
    2040: 76_170,
}
"""Demografik 2024 (Buchmann, Triolo), p. 16, table 6, column «Basismodell»: expenditure in million
francs at the prices of 2023. The assumptions are on p. 15."""

KOF_LAST = 91_000
"""KOF 2024, p. 26 («around 91 billion CHF») and figure 10, p. 27: expenditure 2040 in million
francs at current prices, rounded to a billion. The growth in the figure, 82.2 percent since 2023,
gives 91,014 million with the 49,953 million of the accounts of 2023."""

KOF_GROWTH = {"men": 0.970, "women": 0.779, "abroad": 0.704}
"""KOF 2024, p. 27, figure 10: growth of the old-age pensions from 2023 to 2040 at current prices,
men and women in Switzerland and abroad, with the 13th pension."""

KOF_START = {"men": 18, "women": 23}
"""KOF 2024, p. 27, figure 10: old-age pensions in Switzerland in 2023, billion francs. They weight
the two growth rates."""

KOF_MEN_65 = 0.4424
"""KOF 2024, p. 14: growth of the men aged 65 and over from 2023 to 2040, reference scenario."""

BSV_MINIMUM_PENSION = {2025: 1260, 2027: 1295, 2029: 1330, 2031: 1370, 2033: 1410}
"""BSV, tables of 16.9.2024 (``bsv_fp_2024_korrektur``), PDF page 2, line «Minimalrente in
Franken»: francs per month from the year of the adjustment on."""


def with_the_assumptions_of_the_studies(*, ahv21: bool, trends: bool) -> ResolvedParameters:
    """The parameters of a run from 2023 on with the assumptions of the studies (module docstring).

    Parameters
    ----------
    ahv21 : bool
        ``False`` for the law of the studies: the women of every cohort draw from the reference age
        of the cohort 1960 (64), without the measures for the transition generation.
    trends : bool
        ``False`` holds the new pensions and the ratios of the pensions abroad at the value of 2023.

    Returns
    -------
    ResolvedParameters
        The parameters of the run, 2023 to 2040.
    """
    plan = replace(load_plan(), index_from="last_ordinance")
    plan_run = plan_run_of_test_c(plan)
    if not ahv21:
        reforms = tuple(reform for reform in plan.reforms if reform != "ahv21")
        plan_run = replace(plan_run, law_then=reforms)
    parameters = with_wages_of(
        hindcast_inputs(plan_run, plan, "then"), C_VERSIONS["corrected"], START + 1
    )
    values = dict(parameters.values)
    if not ahv21:
        values["reference_age_women"] = values["reference_age_women_cohort_1960"].copy()
        values["transition_new_pension_factor"] = np.ones(len(parameters.years))
    if not trends:
        for name in trends_until(START):
            values[name] = np.zeros(len(parameters.years))
    return replace(parameters, values=values)


@cache
def expenditure(*, ahv21: bool, trends: bool) -> dict[int, float]:
    """Expenditure by year, million francs at the prices of 2023, with a flat 13th pension."""
    parameters = with_the_assumptions_of_the_studies(ahv21=ahv21, trends=trends)
    values = c_expenditure(parameters, START, flat=True)
    return {int(year): float(value) for year, value in zip(parameters.years, values, strict=True)}


@cache
def yearly_of_the_kof_run() -> pd.DataFrame:
    """The yearly results of the run next to the KOF, at current prices."""
    return run(with_the_assumptions_of_the_studies(ahv21=False, trends=True), "actual").yearly


@dataclass(frozen=True)
class Comparison:
    """A published expenditure of 2040 and that of OpenAHV with the same assumptions.

    Attributes
    ----------
    name : str
        The study.
    published : float
        Million francs at the prices of 2023.
    model : float
        The same of OpenAHV.
    """

    name: str
    published: float
    model: float

    @property
    def gap(self) -> float:
        """The published value against OpenAHV, as a share."""
        return self.published / self.model - 1


def bsv_of_the_same_day() -> dict[int, float]:
    """Expenditure of the financial perspectives of 16.9.2024, million francs, prices of 2023."""
    frame = bsv_reference()
    version = frame["vintage"].astype(str) == C_VERSIONS["corrected"]
    rows = frame[version & (frame["quantity"] == "expenditure")]
    return {int(year): float(x) for year, x in zip(rows["year"], rows["value"], strict=True)}


def comparisons() -> dict[str, Comparison]:
    """The two studies, and the BSV of the same day with AHV 21, next to OpenAHV in 2040."""
    prices = yearly_of_the_kof_run()["price_index"].to_dict()
    return {
        "demografik": Comparison(
            "Demografik, ohne AHV 21 und ohne Trends",
            DEMOGRAFIK[LAST],
            expenditure(ahv21=False, trends=False)[LAST],
        ),
        "kof": Comparison(
            "KOF, ohne AHV 21",
            KOF_LAST * prices[START] / prices[LAST],
            expenditure(ahv21=False, trends=True)[LAST],
        ),
        "bsv": Comparison(
            "BSV vom 16.9.2024, mit AHV 21",
            bsv_of_the_same_day()[LAST],
            expenditure(ahv21=True, trends=True)[LAST],
        ),
    }


def gaps_by_year() -> dict[int, tuple[float, float]]:
    """Demografik and the BSV against OpenAHV with the same assumptions, by year from 2024 on."""
    without, with_reform = (
        expenditure(ahv21=False, trends=False),
        expenditure(ahv21=True, trends=True),
    )
    bsv = bsv_of_the_same_day()
    return {
        year: (DEMOGRAFIK[year] / without[year] - 1, bsv[year] / with_reform[year] - 1)
        for year in DEMOGRAFIK
    }


def effect_of_ahv21() -> float:
    """What AHV 21 changes in the expenditure of 2040, million francs at the prices of 2023."""
    return expenditure(ahv21=True, trends=True)[LAST] - expenditure(ahv21=False, trends=True)[LAST]


def growth_of_the_pensions() -> dict[str, tuple[float, float]]:
    """Growth of the old-age pensions from 2023 to 2040 at current prices: OpenAHV and KOF.

    Shares for ``switzerland`` and ``abroad``. The 13th pension counts as a flat twelfth, as in the
    study.
    """
    yearly = yearly_of_the_kof_run()

    def model(place: str) -> float:
        pensions = yearly[f"old_age_pensions_{place}"].to_dict()
        return 13 / 12 * pensions[LAST] / pensions[START] - 1

    both = sum(KOF_START[sex] * KOF_GROWTH[sex] for sex in KOF_START) / sum(KOF_START.values())
    return {
        "switzerland": (model("switzerland"), both),
        "abroad": (model("abroad"), KOF_GROWTH["abroad"]),
    }


def against_the_base_case() -> dict[str, float]:
    """The two studies as published against the base case of today in 2040, as shares.

    The measured prices move the base case from the prices of 2025 to those of 2023.
    """
    frame = load_reference(PRICE_INDEX_FILE)
    prices = dict(zip(frame["year"], frame["value"].astype(float), strict=True))
    base = run(load_inputs("base")).yearly["expenditure_2025_prices"].to_dict()[LAST]
    base *= prices[START] / prices[2025]
    rows = comparisons()
    return {name: rows[name].published / base - 1 for name in ("demografik", "kof")}


def report() -> str:
    """The comparison as text, in German."""

    def percent(share: float) -> str:
        return format_signed(100 * share, 1)

    lines = [
        f"Ausgaben {LAST} in Mio. Franken zu Preisen von {START}",
        "",
        "| Rechnung | veröffentlicht | OpenAHV mit denselben Annahmen | Abstand in Prozent |",
        "|---|---:|---:|---:|",
    ]
    for row in comparisons().values():
        published, model = format_number(row.published), format_number(row.model)
        lines.append(f"| {row.name} | {published} | {model} | {percent(row.gap)} |")
    base, growth = against_the_base_case(), growth_of_the_pensions()
    lines += [
        "",
        f"Gegen den heutigen Basisfall: Demografik {percent(base['demografik'])}, "
        f"KOF {percent(base['kof'])} Prozent",
        f"AHV 21 in OpenAHV: {format_signed(effect_of_ahv21())} Mio. Franken",
        f"Altersrenten {START} bis {LAST} zu laufenden Preisen, in Prozent (OpenAHV, KOF): "
        f"Schweiz {', '.join(percent(x) for x in growth['switzerland'])}, "
        f"Ausland {', '.join(percent(x) for x in growth['abroad'])}",
        "",
        "| Jahr | Demografik | BSV vom 16.9.2024 |",
        "|---|---:|---:|",
    ]
    for year, (demografik, bsv) in gaps_by_year().items():
        lines.append(f"| {year} | {percent(demografik)} | {percent(bsv)} |")
    return "\n".join(lines)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # pyright: ignore[reportAttributeAccessIssue]
    print(report())
