r"""Derive the share of the pensions whose early years fill the missing contribution year.

Decision C-3.9. If a full pension needs 45 instead of 44 contribution years, everybody lacks one
year. Contributions paid at the age of 18 to 20 («Jugendjahre») fill missing years (Art. 52b AHVV).
They are left over only for people without other gaps, the holders of a full pension. The share
:math:`v` of the sum of the old-age pensions that stays whole is

.. math::

    v = j\,\frac{q_{CH}\,S_{CH} + q_{A}\,S_{A}}{S_{CH} + S_{A}}

with

* :math:`q`, the share of full pensions (scale 44) in Switzerland and abroad, December 2022 (BSV,
  parameters ``pensions_scale_*``);
* :math:`j`, the share of the Swiss who were in the labour force at 18, 19 or 20 years: the highest
  of the three rates, mean over the nine periods 1991-1995 to 2021-2023 (BFS, SAKE). Whoever works
  in a year pays more than the minimum contribution, so the year counts whole. The highest rate is
  a lower limit for «in at least one of the three years»;
* :math:`S`, the sums of the old-age pensions of the base year of the model.

Usage::

    uv run python scripts/beitragsjahre.py    # prints the derivation and the effect of the levers
"""

from __future__ import annotations

from functools import cache

import openpyxl

from ahv_model import paths, web_export
from ahv_model.finance import indicators
from ahv_model.model import Results
from ahv_model.reference_age_effect import run_settings

RATES_FILE = "bfs_sake_erwerbsquoten_einzelalter/je-d-03.02.01.07.01.01.xlsx"
RATES_SHEET = "Erwerbsquoten"
RATES_BLOCK = "Schweizer/innen"
YOUTH_AGES = (18, 19, 20)
SCALES = ("scale_1_15", "scale_16_30", "scale_31_43", "scale_44")
START = 2030
PER_YEAR = 0.25
YEARS = (2030, 2040, 2050, 2070, 2100)


@cache
def youth_rates() -> dict[str, dict[int, float]]:
    """Participation rates of the Swiss at 18 to 20 years in percent, by period and age (BFS)."""
    workbook = openpyxl.load_workbook(
        paths.REPO_ROOT / "data" / "raw" / RATES_FILE, read_only=True, data_only=True
    )
    rows = list(workbook[RATES_SHEET].iter_rows(values_only=True))
    periods = [str(cell) for cell in rows[2][1:]]
    start = next(i for i, row in enumerate(rows) if row and row[0] == RATES_BLOCK)
    by_age = {
        int(str(row[0]).split()[0]): row[1:]
        for row in rows[start + 1 : start + 1 + 60]
        if row and row[0] and str(row[0]).split()[0].isdigit()
    }
    return {
        period: {age: float(str(by_age[age][i])) for age in YOUTH_AGES}
        for i, period in enumerate(periods)
    }


def youth_share() -> float:
    r""":math:`j`: the highest of the three rates, mean over the periods, as a share."""
    highest = [max(rates.values()) for rates in youth_rates().values()]
    return sum(highest) / len(highest) / 100


def full_pension_share(place: str) -> float:
    """Share of full pensions among the old-age pensions ``switzerland`` or ``abroad``."""
    parameters = web_export.inputs().parameter_set
    counts = [parameters[f"pensions_{scale}_{place}"].value or 0.0 for scale in SCALES]
    return counts[-1] / sum(counts)


def youth_fill_share() -> dict[str, float]:
    """The derivation of the parameter ``youth_years_fill_share``, with its parts."""
    base = run_settings({}).yearly
    start = int(base.index[0])
    inside = float(base["old_age_pensions_switzerland"][start])
    outside = float(base["old_age_pensions_abroad"][start])
    full_inside, full_outside = full_pension_share("switzerland"), full_pension_share("abroad")
    whole = (full_inside * inside + full_outside * outside) / (inside + outside)
    return {
        "youth_share": youth_share(),
        "full_switzerland": full_inside,
        "full_abroad": full_outside,
        "weight_switzerland": inside / (inside + outside),
        "share": youth_share() * whole,
    }


def staged(value: float) -> dict[str, object]:
    """A law that starts in :data:`START` and moves by :data:`PER_YEAR` a year."""
    return {"reform": {"value": value, "start": START, "per_year": PER_YEAR}}


def levers() -> dict[str, dict[str, object]]:
    """The runs of the table of the decision: settings by name."""
    required, earlier = staged(45.0), staged(1.0)
    return {
        "Basisfall": {},
        "A: Beitragsjahre zählen ein Jahr früher": {"contribution_years_earlier": earlier},
        "B: 45 Jahre für die volle Rente": {"full_pension_contribution_years": required},
        "B ohne Jugendjahre (obere Grenze)": {
            "full_pension_contribution_years": required,
            "youth_years_fill_share": 0.0,
        },
        "A und B": {
            "contribution_years_earlier": earlier,
            "full_pension_contribution_years": required,
        },
    }


def effect_rows() -> list[str]:
    """Rows of a Markdown table: fund and yearly effect of the levers at prices of 2025."""
    base = run_settings({}).yearly

    def row(name: str, results: Results) -> str:
        y = results.yearly
        used_up = [
            year for year in y.index if indicators.used_up(y[indicators.USED_UP_COLUMN][year])
        ]
        saved = [
            float(base["expenditure_2025_prices"][t] - y["expenditure_2025_prices"][t])
            for t in YEARS
        ]
        gain = y["contributions_2025_prices"] - base["contributions_2025_prices"]
        paid = float(gain[2040])
        savings = " / ".join(f"{value:.0f}" for value in saved)
        return (
            f"| {name} | {used_up[0] if used_up else 'nie'} | {y['fund_ratio'][2040]:.1f} "
            f"| {y['fund_ratio'][2070]:.1f} | {savings} | {paid:.0f} |"
        )

    return [row(name, run_settings(settings)) for name, settings in levers().items()]


def main() -> None:
    """Print the derivation and the effects."""
    for period, rates in youth_rates().items():
        print(period, {age: round(rate, 1) for age, rate in rates.items()})
    for name, value in youth_fill_share().items():
        print(f"{name}: {value:.4f}")
    print(
        "| Lauf | Geld aufgebraucht | Fonds 2040 | Fonds 2070 "
        f"| Ausgaben {YEARS} Mio. | Beiträge 2040 |"
    )
    print("\n".join(effect_rows()))


if __name__ == "__main__":
    main()
