r"""Growth of the labour volume over the base year from two employment statistics (decision C-5.8).

The contributions of the base year follow the mean of the labour volume at both ends of the year.
The end of the year before comes from a measurement of the BFS: the full-time jobs in Switzerland by
sex. The end of a year lies between the fourth quarter and the first one of the next year:

.. math::

    N_s(t) = \tfrac{1}{2}\,\bigl(N_s(t, \text{Q4}) + N_s(t + 1, \text{Q1})\bigr), \qquad
    g_s(t) = \frac{N_s(t)}{N_s(t - 1)} - 1

Two statistics count them: the employment statistics (ETS) and the job statistics (BESTA). The
model takes the ETS (parameters ``labour_volume_growth_start_men`` and ``..._women``); the other one
is the alternative of the decision.

Usage::

    uv run python scripts/erwerbsvolumen_vorjahr.py   # prints both for every start year
"""

from __future__ import annotations

import sys

import pandas as pd

from ahv_model import paths
from ahv_model.reference import raw_file
from ahv_model.sources import load_sources

ETS = "bfs_ets_erwerbstaetige_vzae"
BESTA = "bfs_besta_vollzeitstellen_geschlecht"
START_YEARS = (2015, 2017, 2019, 2021, 2023, 2025)
"""The base year and the start years of the back-calculation (decision V-2.1)."""
DECIMALS = 6


def full_time_jobs(source_id: str) -> pd.DataFrame:
    """Full-time jobs by quarter (``2025-Q4``) and sex (``men``, ``women``), original file."""
    path = raw_file(load_sources(paths.SOURCES_FILE), source_id, paths.REPO_ROOT)
    table = pd.read_csv(path, encoding="utf-8-sig", dtype=str)
    if source_id == ETS:
        cells = (table["INDICATORS_HRCHY"] == "P") & (table["UNIT_MES"] == "UM_2")
        quarter, sex, value = "PERIOD", "GENDER_DE", "VALUE"
        names = {"Männer": "men", "Frauen": "women"}
    else:
        cells = (table["NOGA"] == "B-S") & (table["OCCUPATION_RATE"] == "8")
        quarter, sex, value = "TIME_PERIOD", "SEX", "OBS_VALUE"
        names = {"1": "men", "2": "women"}
    chosen = table[cells & (table["FREQ"] == "Q") & table[sex].isin(list(names))]
    jobs = chosen.assign(sex=chosen[sex].map(names), jobs=chosen[value].astype(float))
    return jobs.pivot(index=quarter, columns="sex", values="jobs")


def growth(source_id: str, year: int) -> dict[str, float]:
    """:math:`g_s(t)` by sex as a share, rounded like the parameters."""
    jobs = full_time_jobs(source_id)

    def end_of(y: int, sex: str) -> float:
        return float(jobs[sex][f"{y}-Q4"] + jobs[sex][f"{y + 1}-Q1"]) / 2

    return {
        sex: round(end_of(year, sex) / end_of(year - 1, sex) - 1, DECIMALS)
        for sex in ("men", "women")
    }


def main() -> int:
    """Print the growth of both statistics for every start year."""
    sys.stdout.reconfigure(encoding="utf-8")  # pyright: ignore[reportAttributeAccessIssue]
    print("Wachstum der Vollzeitstellen im Lauf des Startjahrs, Prozent: Männer, Frauen")
    for source_id, name in ((ETS, "Erwerbstätigenstatistik"), (BESTA, "Beschäftigungsstatistik")):
        for year in START_YEARS:
            value = growth(source_id, year)
            print(f"{name} {year}: {100 * value['men']:.4f}, {100 * value['women']:.4f}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
