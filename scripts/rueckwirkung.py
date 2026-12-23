r"""Feedback of three levers on wages, jobs and prices, put into the model (decision L-1.4).

The model has no feedback: a lever changes neither wages nor prices. In 2026 the BSV had the
feedback of three measures estimated (``bak_2026_finanzierungsoptionen``). The study gives, for the
years 2030 to 2040, how far a measure moves the level of a quantity in percent:

* VAT 1 point higher (table 2-4, p. 10),
* contributions 0.75 points higher (table 3-3, p. 23), scaled here to 1 point,
* reference age 1 year higher (table 5-3, p. 38).

The script runs each lever from 2030 on without and with these numbers. The real wage and the price
level change ``real_wage_growth`` and ``inflation``, so the pension adjustment follows by its rule.
The jobs change the contributions through the factor ``contribution_calibration``. For the
reference age the jobs are left out, because the model already lets people work longer (Entscheid
B-2.2). After 2040 the deviation of 2040 stays.

The pensions of these runs are not rounded to 5 francs a month: one step of the rounding moves the
fund of a single year as much as the feedback.

Usage::

    uv run python scripts/rueckwirkung.py
"""

from __future__ import annotations

import sys
from dataclasses import dataclass, replace
from functools import cache

import numpy as np

from ahv_model.formatting import format_signed
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters

START = 2030
"""First year of every lever, as in the study."""
STUDY_YEARS = np.arange(START, 2041)
"""The years of the tables."""
YEARS = (2040, 2070)
"""The years decision L-1.4 shows."""


@dataclass(frozen=True)
class Lever:
    """A lever and its feedback in the study.

    Attributes
    ----------
    name : str
        The lever, in German.
    added : dict
        Parameter -> what the lever adds from :data:`START` on, in the unit of the parameter.
    scale : float
        Size of the lever over that of the measure in the study.
    wages, jobs, prices : tuple of float
        Deviation of the real wage, of the full-time jobs and of the price level from the level
        without the measure, percent, 2030 to 2040.
    """

    name: str
    added: dict[str, float]
    scale: float
    wages: tuple[float, ...]
    jobs: tuple[float, ...]
    prices: tuple[float, ...]


LEVERS = {
    "contributions": Lever(
        "Lohnbeiträge 1 Punkt höher",
        {"contribution_rate_employee": 0.005, "contribution_rate_employer": 0.005},
        1 / 0.75,
        (-0.06, -0.34, -0.48, -0.47, -0.43, -0.41, -0.40, -0.40, -0.39, -0.39, -0.39),
        (-0.04, -0.09, -0.12, -0.10, -0.09, -0.08, -0.08, -0.08, -0.07, -0.07, -0.07),
        (-0.01, -0.03, -0.07, -0.08, -0.09, -0.09, -0.10, -0.11, -0.12, -0.12, -0.13),
    ),
    "vat": Lever(
        "Mehrwertsteuer 1 Punkt höher",
        {"vat_ahv_standard_rate_points": 1.0},
        1.0,
        (-0.35, -0.33, -0.31, -0.26, -0.17, -0.11, -0.08, -0.07, -0.06, -0.05, -0.04),
        (-0.05, -0.10, -0.11, -0.09, -0.07, -0.05, -0.04, -0.03, -0.03, -0.02, -0.02),
        (0.53, 0.61, 0.70, 0.78, 0.80, 0.83, 0.85, 0.86, 0.87, 0.88, 0.89),
    ),
    "reference_age": Lever(
        "Referenzalter 1 Jahr höher",
        {"reference_age_men": 1.0, "reference_age_women": 1.0},
        1.0,
        (-0.46, -0.30, -0.21, -0.16, -0.13, -0.11, -0.09, -0.07, -0.05, -0.03, -0.02),
        (0.0,) * len(STUDY_YEARS),
        (-0.08, -0.09, -0.09, -0.11, -0.13, -0.15, -0.18, -0.20, -0.23, -0.26, -0.29),
    ),
}
"""The levers; the numbers are lines «Reallohn», «Erwerbstätigkeit (VZÄ)» and «Preisniveau (LIK)»
of the tables."""


def without_rounding() -> ResolvedParameters:
    """The parameters of the base case with a minimum pension to the hundredth of a franc."""
    parameters = load_inputs("base")
    rounding = np.full(len(parameters.years), 0.01)
    return replace(parameters, values={**parameters.values, "minimum_pension_rounding": rounding})


def with_lever(parameters: ResolvedParameters, lever: Lever) -> ResolvedParameters:
    """The parameters with the lever from :data:`START` on."""
    later = parameters.years >= START
    values = {name: parameters[name] + added * later for name, added in lever.added.items()}
    return replace(parameters, values={**parameters.values, **values})


def with_feedback(parameters: ResolvedParameters, lever: Lever) -> ResolvedParameters:
    r"""The parameters with the feedback of the study.

    With the deviation :math:`\delta(t)` of a level a growth rate :math:`g(t)` becomes
    :math:`(1 + g(t))\,(1 + \delta(t)) / (1 + \delta(t - 1)) - 1`.
    """

    def deviation(percent: tuple[float, ...], years: np.ndarray) -> np.ndarray:
        path = np.interp(years, np.append(START - 1, STUDY_YEARS), np.append(0.0, percent))
        return lever.scale * path / 100

    def growth(name: str, percent: tuple[float, ...]) -> np.ndarray:
        now, before = (deviation(percent, parameters.years - lag) for lag in (0, 1))
        return (1 + parameters[name]) * (1 + now) / (1 + before) - 1

    values = {
        "real_wage_growth": growth("real_wage_growth", lever.wages),
        "inflation": growth("inflation", lever.prices),
        "contribution_calibration": parameters["contribution_calibration"]
        * (1 + deviation(lever.jobs, parameters.years)),
    }
    return replace(parameters, values={**parameters.values, **values})


@cache
def effects() -> dict[str, dict[int, tuple[float, float]]]:
    """Effect of each lever on the fund, without and with feedback.

    Returns
    -------
    dict
        Id of the lever -> year of :data:`YEARS` -> two differences to the base case in percentage
        points of a year's expenditure.
    """
    base = without_rounding()

    def fund(parameters: ResolvedParameters) -> dict[int, float]:
        ratio = run(parameters).yearly["fund_ratio"].to_dict()
        return {year: ratio[year] for year in YEARS}

    start = fund(base)
    table = {}
    for name, lever in LEVERS.items():
        alone = with_lever(base, lever)
        without, with_study = fund(alone), fund(with_feedback(alone, lever))
        table[name] = {
            year: (without[year] - start[year], with_study[year] - start[year]) for year in YEARS
        }
    return table


def share(lever: str, year: int) -> float:
    """The feedback as a share of the effect of the lever."""
    without, with_study = effects()[lever][year]
    return with_study / without - 1


def more_contributions() -> float:
    """What the reference age adds to the contributions of 2040 in the model, as a share."""
    base = without_rounding()
    more = run(with_lever(base, LEVERS["reference_age"])).yearly["contributions"].to_dict()
    return more[2040] / run(base).yearly["contributions"].to_dict()[2040] - 1


def report() -> str:
    """The table of decision L-1.4, in German."""
    head = " | ".join(f"Fonds {year} ohne und mit | Anteil {year}" for year in YEARS)
    lines = [f"| Hebel ab {START} | {head} |", "|---" + "|---:" * 2 * len(YEARS) + "|"]
    for name, lever in LEVERS.items():
        cells = [lever.name]
        for year in YEARS:
            without, with_study = effects()[name][year]
            cells.append(f"{format_signed(without, 1)} und {format_signed(with_study, 1)}")
            cells.append(f"{format_signed(100 * share(name, year), 1)} %")
        lines.append("| " + " | ".join(cells) + " |")
    lines += [
        "",
        "Mehr Beiträge 2040 durch das Referenzalter im Modell: "
        f"{format_signed(100 * more_contributions(), 2)} %, reale Lohnsumme in der Studie +0,90 %",
    ]
    return "\n".join(lines)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")  # pyright: ignore[reportAttributeAccessIssue]
    print(report())
