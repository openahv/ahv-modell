r"""Side calculations of the test against the past (chapter «Validierung» of the method report).

The chapter judges the runs of the test plan (:mod:`ahv_model.hindcast`). Some of its sentences say
how much a choice outside the plan would change the result: other values of the rule of the minimum
pension, calibration factors measured in the start year, the levers of test c (check c1), values
with the knowledge of 2026, a rate of return derived from the versions of the BSV, one more year
of run, and the check K5 of the calibration factors over the rolling runs. This script computes
them and writes ``validation/vergangenheit_nebenrechnungen.yaml``; ``uv run ahv build-docs`` takes
the numbers of the chapter from there (variables ``hindcast.side_…`` and the table of the levers).
Every entry says how it is computed.

All runs use the mechanics of the run of the plan (``Plan.index_from == "start_year"``), because
the verdicts of the chapter stand for it (Entscheid V-3.12). Errors are those of test b
(@eq-fehler): forecast minus actual, divided by the actual value (the fund by the actual
expenditure), at the prices of the version. A change of an error is in percentage points.

Without an argument the script writes the file; with ``--check`` it only compares and returns exit
code 1 if the file differs.

Usage::

    uv run python scripts/vergangenheit_nebenrechnungen.py          # write the file
    uv run python scripts/vergangenheit_nebenrechnungen.py --check  # only compare
"""

from __future__ import annotations

import argparse
import io
import sys
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass, replace

import numpy as np
import pandas as pd

import ahv_model.benefits.pension_level as pension_level
from ahv_model import paths
from ahv_model.back_calculation import (
    CALIBRATION_BAND,
    OLD_ACCOUNTING,
    accounting_of,
    accounts,
    back_calculation_inputs,
    calibration_ratios,
    check_calibration,
    contribution_ratios,
    rolling_pensions,
    without_calibration,
)
from ahv_model.hindcast import (
    RESIDENCE_CUBE,
    Change,
    Plan,
    PlanRun,
    ThresholdResult,
    bsv_forecast,
    bsv_reference,
    check_threshold,
    errors_of_test_b,
    expenditure_with_flat_thirteenth,
    hindcast_inputs,
    load_plan,
    plan_run_of_test_c,
    scenario_file,
)
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ParameterKind, ResolvedParameters
from ahv_model.px import read_px
from ahv_model.reference import raw_file
from ahv_model.sources import load_sources
from ahv_model.yaml_io import read_yaml

TARGET = paths.REPO_ROOT / "validation" / "vergangenheit_nebenrechnungen.yaml"
DECIMALS = 6
"""Decimals of the values in the file (shares and factors); enough for two decimals of percent."""
PERTURBATION = 0.1
"""Relative change of a value with the knowledge of 2026 for its sensitivity: plus 10 percent."""
SPOUSE_YEARS = 10
"""Years of the measured decline of the spouse supplements, as in the base case (2015–2025)."""
DRIFT_YEARS = (2030, 2040)
"""First and last year of the growth of the expenditure per old-age pensioner in test c."""
LEVER_YEARS = (2030, 2035, 2040)
"""Years in which the table of the levers of test c shows their effect."""


@dataclass(frozen=True)
class Entry:
    """One number of the chapter.

    Attributes
    ----------
    id : str
        Name of the variable (``hindcast.side_<id>``).
    value : float
        The number: a share (0.01 = 1 percent or 1 percentage point), a factor, a count
        or a year, as ``unit`` says.
    unit : str
        ``share``, ``factor``, ``count`` or ``year``.
    how : str
        How it is computed, in German (stands in the file next to the value).
    """

    id: str
    value: float
    unit: str
    how: str


# --------------------------------------------------------------------------------------
# Runs with changed parameters
# --------------------------------------------------------------------------------------


def with_values(parameters: ResolvedParameters, values: dict[str, float]) -> ResolvedParameters:
    """The parameters with some of them constant over all years of the run."""
    constant = {name: np.full(len(parameters.years), value) for name, value in values.items()}
    return replace(parameters, values={**parameters.values, **constant})


def scaled(parameters: ResolvedParameters, name: str, factor: float) -> ResolvedParameters:
    """The parameters with one of them multiplied by a factor in every year."""
    return replace(parameters, values={**parameters.values, name: parameters.values[name] * factor})


def constant(values: dict[str, float]) -> Change:
    """A change of every run: the parameters held constant (:func:`with_values`)."""
    return lambda _run, parameters: with_values(parameters, values)


def verdicts(plan: Plan, change: Change | None = None) -> dict[str, ThresholdResult]:
    """The thresholds of the plan on the errors of test b with a change of every run."""
    table = errors_of_test_b(replace(plan, change=change))
    return {threshold.id: check_threshold(threshold, table) for threshold in plan.thresholds}


def errors_later(plan: Plan, change: Change | None = None) -> pd.DataFrame:
    """The errors of the runs under the law of the base case, prices of the version.

    Returns
    -------
    pd.DataFrame
        One error per start year, quantity and year (index), the model only.
    """
    table = errors_of_test_b(replace(plan, change=change))
    chosen = table[
        (table["source"] == "model")
        & (table["law"] == "later")
        & (table["price_basis"] == "vintage")
    ]
    return chosen.set_index(["start_year", "quantity", "year"])["error"]


def largest(result: ThresholdResult) -> float:
    """The error of largest amount that a threshold covers."""
    rows = result.rows
    return float(rows["error"].to_numpy()[int(np.argmax(rows["error"].abs().to_numpy()))])


def outside(result: ThresholdResult) -> int:
    """The number of errors outside the limit of a threshold of every error."""
    return int((~result.rows["within"]).sum())


def missed(result: ThresholdResult) -> int:
    """The number of horizons at which a threshold by horizon is missed."""
    return int((~result.rows["within"]).sum())


def mean_model(result: ThresholdResult, horizon: int) -> float:
    """The mean absolute error of the model at a horizon (threshold by horizon)."""
    rows = result.rows.set_index("horizon")
    return float(rows.loc[horizon, "model"])


# --------------------------------------------------------------------------------------
# 1 The rule of the minimum pension: lag of the pension index and rounding
# --------------------------------------------------------------------------------------


def rule_of_the_minimum_pension(plan: Plan) -> list[Entry]:
    """b1 and b3 with another lag of the pension index or another rounding of the minimum pension.

    The base case has a lag of one year and rounds to 5 francs (Entscheide C-4.4 and C-4.5); both
    come from the ordinances, not from the actual values after a start year (Entscheid V-3.6).
    """
    entries = []
    base = verdicts(plan)
    entries += [
        Entry("rule_b1_outside", outside(base["b1"]), "count", "b1 im Lauf nach Plan"),
        Entry(
            "rule_b3_missed",
            missed(base["b3"]),
            "count",
            "b3 im Lauf nach Plan: verfehlte Horizonte",
        ),
    ]
    variants = (
        ("lag_0", {"pension_index_lag_years": 0}, "Rentenindex ohne Verzögerung"),
        ("lag_2", {"pension_index_lag_years": 2}, "Rentenindex mit zwei Jahren Verzögerung"),
        ("rounding_1", {"minimum_pension_rounding": 1}, "Minimalrente auf 1 Franken gerundet"),
    )
    for key, values, label in variants:
        results = verdicts(plan, constant(values))
        how = f"Lauf nach Plan, {label} (alle Startjahre)"
        entries += [
            Entry(f"{key}_b1_outside", outside(results["b1"]), "count", how + ": b1 ausserhalb"),
            Entry(f"{key}_b1_largest", largest(results["b1"]), "share", how + ": b1 grösster"),
            Entry(f"{key}_b3_missed", missed(results["b3"]), "count", how + ": b3 verfehlt"),
            Entry(
                f"{key}_b3_h5_model",
                mean_model(results["b3"], 5),
                "share",
                how + ": b3, Horizont 5, mittlerer Betrag des Fehlers des Modells",
            ),
            Entry(
                f"{key}_b3_h10_model",
                mean_model(results["b3"], 10),
                "share",
                how + ": b3, Horizont 10, mittlerer Betrag des Fehlers des Modells",
            ),
        ]
    return entries


# --------------------------------------------------------------------------------------
# 2 The calibration factors measured in the start year
# --------------------------------------------------------------------------------------


def pension_factor_in(start: int) -> float:
    r"""The calibration factor of the pensions measured in a year, as the base case in 2025.

    .. math::

        \kappa_R(s) = \frac{R^{\text{accounts}}(s) - Z(s)}{R^{\text{model}}(s) - Z(s)}

    with the ordinary pensions of the accounts (:func:`accounts`, the accounting of the test),
    those of the run of the back-calculation with base year :math:`s` without factors and its
    supplements of the transition generation :math:`Z`.
    """
    parameters = load_inputs(scenario_file("rueckrechnung", start))
    yearly = run(without_calibration(parameters), "actual").yearly
    supplements = float(yearly.loc[start, "transition_supplements"])
    model = float(yearly.loc[start, "ordinary_pensions"]) - supplements
    booked = float(accounts().loc[start, "ordinary_pensions"]) - supplements
    return booked / model


def contribution_factor_in(start: int) -> float:
    """The calibration factor of the contributions in a year: contributions over rate times income.

    :func:`contribution_ratios` in the accounting of the test for that year (old up to 2023).
    """
    ratios = contribution_ratios(back_calculation_inputs())
    column = "old" if accounting_of(start) == OLD_ACCOUNTING else "new"
    return float(ratios.loc[start, column])


def calibration_in_the_start_year(plan: Plan) -> list[Entry]:
    r"""How much the calibration factors of 2025 carry: factors of the start year, and none.

    Also the drift of the pensions in the run of the back-calculation from 2015 (test a): the
    model with a factor over the accounts, :math:`\kappa / \rho(2015, t) - 1` with the points
    :math:`\rho` of :func:`calibration_ratios`.
    """
    base = load_inputs("base")
    pension_2025 = float(base.at_start("pension_calibration"))
    contribution_2025 = float(base.at_start("contribution_calibration"))
    pension = {run_.start_year: pension_factor_in(run_.start_year) for run_ in plan.runs}
    contribution = {run_.start_year: contribution_factor_in(run_.start_year) for run_ in plan.runs}
    entries = [
        Entry(
            f"calibration_pension_{start}",
            value,
            "factor",
            f"Kalibrierungsfaktor der Renten, gemessen im Jahr {start} wie der des Basisfalls 2025",
        )
        for start, value in pension.items()
    ]
    entries += [
        Entry(
            f"calibration_contribution_{start}",
            value,
            "factor",
            f"Kalibrierungsfaktor der Beiträge, gemessen im Jahr {start} wie der des Basisfalls",
        )
        for start, value in contribution.items()
    ]
    for name, factors in (("pension", pension), ("contribution", contribution)):
        entries += [
            Entry(f"calibration_{name}_least", min(factors.values()), "factor", "kleinster Faktor"),
            Entry(f"calibration_{name}_most", max(factors.values()), "factor", "grösster Faktor"),
        ]
    entries += [
        Entry("calibration_pension_2025", pension_2025, "factor", "Faktor der Renten, Basisfall"),
        Entry(
            "calibration_contribution_2025",
            contribution_2025,
            "factor",
            "Faktor der Beiträge, Basisfall",
        ),
        Entry(
            "calibration_pension_gap",
            max(abs(value - pension_2025) for value in pension.values()),
            "share",
            "grösster Abstand der Faktoren der Renten der Startjahre zu dem von 2025",
        ),
        Entry(
            "calibration_contribution_gap",
            max(abs(value - contribution_2025) for value in contribution.values()),
            "share",
            "grösster Abstand der Faktoren der Beiträge der Startjahre zu dem von 2025",
        ),
    ]

    def of_the_start_year(plan_run: PlanRun, parameters: ResolvedParameters) -> ResolvedParameters:
        return with_values(
            parameters,
            {
                "pension_calibration": pension[plan_run.start_year],
                "contribution_calibration": contribution[plan_run.start_year],
            },
        )

    for key, change, label in (
        ("start_factors", of_the_start_year, "mit den Faktoren des Startjahres"),
        (
            "no_factors",
            constant({"pension_calibration": 1.0, "contribution_calibration": 1.0}),
            "ohne Kalibrierungsfaktoren",
        ),
    ):
        results = verdicts(plan, change)
        entries += [
            Entry(f"{key}_b1_outside", outside(results["b1"]), "count", f"b1 {label}"),
            Entry(f"{key}_b2_largest", largest(results["b2"]), "share", f"b2 {label}"),
            Entry(
                f"{key}_b3_h5_model",
                mean_model(results["b3"], 5),
                "share",
                f"b3, Horizont 5, mittlerer Betrag des Fehlers des Modells {label}",
            ),
        ]
    first = plan.runs[0].start_year
    points = calibration_ratios(rolling_pensions())
    ratio = points[points["start_year"] == first]["ratio"].to_numpy(dtype=float)
    for key, factor, label in (
        ("drift_2025_factor", pension_2025, "mit dem Faktor von 2025"),
        ("drift_start_factor", pension[first], "mit dem Faktor des Startjahres"),
    ):
        deviation = factor / ratio - 1
        how = f"Renten der Rückrechnung ab {first} gegen die Rechnung, {label}"
        entries += [
            Entry(f"{key}_least", float(deviation.min()), "share", how + ": tiefster Wert"),
            Entry(f"{key}_most", float(deviation.max()), "share", how + ": höchster Wert"),
        ]
    return entries


# --------------------------------------------------------------------------------------
# 3 The levers of test c (check c1)
# --------------------------------------------------------------------------------------


@contextmanager
def ageing_factors_one() -> Iterator[None]:
    """Runs inside use ageing factors of 1: the pensions of a cohort do not change with age."""
    original = pension_level.ageing_factors
    pension_level.ageing_factors = lambda before, _after: np.ones(before.shape[1:])  # type: ignore[assignment]
    try:
        yield
    finally:
        pension_level.ageing_factors = original


LEVERS: dict[str, tuple[str, dict[str, float]]] = {
    "new_pension_trend": (
        "Trend der Neurenten",
        {"new_pension_trend_men": 0.0, "new_pension_trend_women": 0.0},
    ),
    "abroad_sum_trend": (
        "Trend der Rentensumme im Ausland",
        {"abroad_pension_ratio_trend_men": 0.0, "abroad_pension_ratio_trend_women": 0.0},
    ),
    "abroad_count_trend": (
        "Trend der Zahl der Renten im Ausland",
        {
            "abroad_pension_count_ratio_trend_men": 0.0,
            "abroad_pension_count_ratio_trend_women": 0.0,
        },
    ),
    "ageing": ("Altersfaktoren der Renten des Bestands", {}),
    "widowers": ("Witwerrenten nach dem Urteil des EGMR", {}),
    "supplements": ("Rentenzuschläge der Übergangsgeneration (AHV 21)", {}),
    "structure": (
        "Neurente mit Strukturfaktor mal Elastizität (bis 2040 nur die Abweichung vom Szenario)",
        {"new_pension_structure_elasticity": 0.0},
    ),
    "spouse_decline": (
        "Rückgang der Zusatzrenten für Ehepartner",
        {"spouse_supplement_decline": 0.0},
    ),
    "thirteenth": ("13. Altersrente (Gesetz)", {"thirteenth_pension_twelfths": 0.0}),
    "calibration": ("Kalibrierungsfaktor der Renten (nur Niveau)", {"pension_calibration": 1.0}),
}
"""The levers that change the expenditure of test c over time or in level: label, values that
switch them off. The ageing factors are set to 1 in the run; the widowers' pensions after the
ruling start after the last year; the supplements get a share of 0 in every year."""


def without_lever(parameters: ResolvedParameters, lever: str) -> ResolvedParameters:
    """The parameters of test c with one lever switched off (:data:`LEVERS`)."""
    if lever == "widowers":
        return with_values(
            parameters, {"widower_ruling_first_year": float(parameters.years[-1] + 1)}
        )
    if lever == "supplements":
        return with_values(parameters, {"transition_supplement_share": 0.0})
    return with_values(parameters, LEVERS[lever][1])


def flat_expenditure(parameters: ResolvedParameters) -> pd.DataFrame:
    """The yearly results of a run of test c with the expenditure of its main run (flat 13th)."""
    yearly = run(parameters, "actual").yearly.copy()
    yearly["expenditure_flat"] = expenditure_with_flat_thirteenth(
        yearly, parameters["thirteenth_pension_twelfths"]
    )
    return yearly


def per_pensioner_growth(yearly: pd.DataFrame) -> float:
    """Growth per year of the expenditure per old-age pensioner in minimum pensions."""
    pensioners = yearly[
        [
            "old_age_pensioners_switzerland_men",
            "old_age_pensioners_switzerland_women",
            "old_age_pensioners_abroad_men",
            "old_age_pensioners_abroad_women",
        ]
    ].sum(axis=1)
    level = yearly["expenditure_flat"] / pensioners / yearly["minimum_pension"]
    first, last = DRIFT_YEARS
    return float((level[last] / level[first]) ** (1 / (last - first)) - 1)


def levers_of_test_c(plan: Plan) -> list[Entry]:
    """The effect of each lever on the expenditure of test c: with it over without it, minus 1.

    The main run of test c (knowledge of mid-2024, 13th pension flat), mechanics of the first
    run. Also the growth of the expenditure per old-age pensioner in minimum pensions 2030–2040
    with all levers and without the trends, the ageing factors, the widowers' pensions after the
    ruling and the supplements.
    """
    plan_run = plan_run_of_test_c(plan)
    parameters = hindcast_inputs(plan_run, plan, "later")
    main = flat_expenditure(parameters)
    entries = []
    for lever, (label, _values) in LEVERS.items():
        if lever == "ageing":
            with ageing_factors_one():
                other = flat_expenditure(parameters)
        else:
            other = flat_expenditure(without_lever(parameters, lever))
        for year in LEVER_YEARS:
            effect = float(main.loc[year, "expenditure_flat"] / other.loc[year, "expenditure_flat"])
            entries.append(
                Entry(
                    f"lever_{lever}_{year}",
                    effect - 1,
                    "share",
                    f"Test c, Ausgaben {year}: mit «{label}» gegen ohne, minus 1",
                )
            )
    entries.append(
        Entry(
            "per_pensioner_growth_with_levers",
            per_pensioner_growth(main),
            "share",
            "Test c: Wachstum pro Jahr 2030–2040 der Ausgaben je Altersrentner in Minimalrenten",
        )
    )
    switched = parameters
    for lever in ("new_pension_trend", "abroad_sum_trend", "abroad_count_trend", "widowers"):
        switched = without_lever(switched, lever)
    switched = without_lever(switched, "supplements")
    with ageing_factors_one():
        without = flat_expenditure(switched)
    entries.append(
        Entry(
            "per_pensioner_growth_without_levers",
            per_pensioner_growth(without),
            "share",
            "dasselbe ohne Trends, Altersfaktoren, Witwerrenten nach dem Urteil und Zuschläge",
        )
    )
    return entries


# --------------------------------------------------------------------------------------
# 4 Values with the knowledge of 2026: share of men, early withdrawals, spouse supplements
# --------------------------------------------------------------------------------------


def largest_change(before: pd.Series, after: pd.Series, quantity: str) -> float:
    """The largest change of an error of one quantity over all runs and years, in its amount."""
    gap = (after - before).xs(quantity, level="quantity")
    return float(gap.abs().max())


def spouse_decline_until(start: int) -> float:
    r"""The yearly decline of the spouse supplements measured up to a start year.

    Rule of the base case (2015–2025): :math:`1 - (N(T) / N(T - 10))^{1/10}` with the number of
    spouse supplements :math:`N` (cube ``px-x-1305000000_101``), six decimals.
    """
    sources = load_sources(paths.SOURCES_FILE)
    cube = read_px(raw_file(sources, RESIDENCE_CUBE, paths.REPO_ROOT))

    def count(year: int) -> float:
        cell = {
            "Rententyp": "Zusatzrente für Ehepartner",
            "Wohnsitzstaat (Kategorie)": "Wohnsitzstaat - Total",
            "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
            "Geschlecht": "Geschlecht - Total",
            "Beobachtungseinheit": "Anzahl Renten",
            "Jahr": str(year),
        }
        return float(cube.select(cell))

    ratio = count(start) / count(start - SPOUSE_YEARS)
    return round(1 - ratio ** (1 / SPOUSE_YEARS), DECIMALS)


def knowledge_of_2026(plan: Plan) -> list[Entry]:
    """Sensitivity of the errors to values the runs keep from 2026.

    The share of the men in the AHV income and the take-up rate of the women before the reference
    age (Entscheid C-1.6) each 10 percent higher; the decline of the spouse supplements measured
    up to each start year instead of 2015–2025.
    """
    before = errors_later(plan)
    entries = []
    share_men = errors_later(
        plan, lambda _run, p: scaled(p, "ahv_income_share_men", 1 + PERTURBATION)
    )
    how = "Anteil der Männer am AHV-Einkommen 10 Prozent höher, Recht (ii)"
    entries += [
        Entry(
            "share_men_expenditure",
            largest_change(before, share_men, "expenditure"),
            "share",
            how + ": Ausgaben",
        ),
        Entry(
            "share_men_revenue",
            largest_change(before, share_men, "revenue_excl_capital_income"),
            "share",
            how + ": Einnahmen",
        ),
        Entry(
            "share_men_fund", largest_change(before, share_men, "fund"), "share", how + ": Fonds"
        ),
    ]
    early = errors_later(
        plan, lambda _run, p: scaled(p, "early_withdrawal_rate_women", 1 + PERTURBATION)
    )
    entries.append(
        Entry(
            "early_withdrawals_expenditure",
            largest_change(before, early, "expenditure"),
            "share",
            "Vorbezugsquote der Frauen 10 Prozent höher, Recht (ii): Ausgaben",
        )
    )
    declines = {run_.start_year: spouse_decline_until(run_.start_year) for run_ in plan.runs}
    spouse = errors_later(
        plan,
        lambda plan_run, p: with_values(
            p, {"spouse_supplement_decline": declines[plan_run.start_year]}
        ),
    )
    entries += [
        Entry(
            f"spouse_decline_{start}",
            value,
            "share",
            f"Rückgang der Zusatzrenten für Ehepartner, gemessen {start - SPOUSE_YEARS}–{start}",
        )
        for start, value in declines.items()
    ]
    entries.append(
        Entry(
            "spouse_expenditure",
            largest_change(before, spouse, "expenditure"),
            "share",
            "Rückgang der Zusatzrenten bis zum Startjahr gemessen, Recht (ii): Ausgaben",
        )
    )
    return entries


# --------------------------------------------------------------------------------------
# 5 The rate of return derived from the versions of the BSV
# --------------------------------------------------------------------------------------


def implied_real_return(plan_run: PlanRun, plan: Plan) -> float | None:
    r"""The real return the fund of a BSV version implies, mean up to the last actual year.

    The formula of the investment result of the model (@eq-anlageergebnis; Entscheide D-2.3 and
    D-2.6), which matches the tables of the BSV, solved for the rate:

    .. math::

        \rho^{\text{nom}}(t) = \frac{K(t) + c(t)\,(F - D) - \iota(t)\,D}
            {F - D - Q + \tfrac12 U(t)}, \qquad K(t) = F(t) - F(t-1) - U(t)

    with the fund :math:`F`, the debt of the IV :math:`D` and the money tied up :math:`Q` at the
    end of the year before, and :math:`\rho(t) = (1 + \rho^{\text{nom}}(t)) / (1 + \pi(t)) - 1`.
    Fund and pay-as-you-go result :math:`U` are those of the version at current prices
    (:func:`ahv_model.hindcast.bsv_forecast`), the inflation :math:`\pi` too. The versions give
    neither :math:`D`, :math:`Q`, the interest of the IV :math:`\iota` nor the costs :math:`c`: they
    come from the run. ``None`` without a fund.
    """
    forecast = bsv_forecast(plan_run)
    if forecast is None or forecast["current"]["fund"].isna().all():
        return None
    current = forecast["current"]
    frame = bsv_reference()
    rows = frame[
        (frame["vintage"].astype(str) == plan_run.bsv_vintage) & (frame["quantity"] == "inflation")
    ]
    prices = rows.set_index("year")["value"].astype(float) / 100
    parameters = hindcast_inputs(plan_run, plan, "later", last_year=plan.last_actual_year)
    yearly = run(parameters, "actual").yearly
    debt, tied_up = yearly["iv_debt"], yearly["fund_excl_iv_debt"] - yearly["fund_invested"]
    interest, costs = (
        pd.Series(parameters[name], index=parameters.years)
        for name in ("iv_debt_interest", "fund_cost_rate")
    )
    rates = []
    for year in (int(y) for y in current.index):
        if year - 1 not in current.index or year > plan.last_actual_year:
            continue
        fund, before = current.loc[year, "fund"], current.loc[year - 1, "fund"]
        result = current.loc[year, "pay_as_you_go_result"]
        own = before - debt[year - 1]
        earned = fund - before - result + costs[year] * own - interest[year] * debt[year - 1]
        nominal = earned / (own - tied_up[year - 1] + result / 2)
        inflation = float(prices[prices.index <= year].iloc[-1])
        rates.append((1 + nominal) / (1 + inflation) - 1)
    return float(np.mean(rates))


def return_of_the_versions(plan: Plan) -> list[Entry]:
    """The error of the fund with the real return derived from each version instead of 2 percent."""
    rates = {}
    for plan_run in plan.runs:
        rate = implied_real_return(plan_run, plan)
        if rate is not None:
            rates[plan_run.start_year] = rate
    before = errors_later(plan)
    after = errors_later(
        plan,
        lambda plan_run, p: (
            with_values(p, {"fund_real_return": rates[plan_run.start_year]})
            if plan_run.start_year in rates
            else p
        ),
    )
    year = plan.last_actual_year
    entries = [
        Entry(
            f"real_return_{start}",
            rate,
            "share",
            f"reale Rendite aus Fonds, Umlageergebnis und Teuerung der Fassung zum Start {start}, "
            f"Mittel der Jahre bis {plan.last_actual_year}, mit der Schuld der IV aus dem Lauf",
        )
        for start, rate in rates.items()
    ]
    changes = [
        float(after[(start, "fund", year)] - before[(start, "fund", year)]) for start in rates
    ]
    entries += [
        Entry("real_return_least", min(rates.values()), "share", "kleinste dieser Renditen"),
        Entry("real_return_most", max(rates.values()), "share", "grösste dieser Renditen"),
        Entry(
            "real_return_fund_most",
            max(changes, key=abs),
            "share",
            f"Fehler des Fonds {year} mit der Rendite der Fassung statt 2 Prozent, grösste "
            "Änderung über die Startjahre (Prozentpunkte der Ist-Ausgaben)",
        ),
    ]
    return entries


# --------------------------------------------------------------------------------------
# 6 One more year of run: the supplements in the last year
# --------------------------------------------------------------------------------------


def last_year_of_the_runs(plan: Plan) -> list[Entry]:
    """The expenditure of the last actual year in a run one year longer, against the plan's run.

    The runs of test b end with the last actual year (commit b6baf49). A run pays the supplements
    of the transition generation only if one of its years has a share above zero; the share of
    2025 is zero, so the runs miss the supplements of 2025. Runs whose BFS vintage ends in the
    last actual year cannot be prolonged; they are left out.
    """
    year = plan.last_actual_year
    gaps, prolonged = [], []
    for plan_run in plan.runs:
        inputs = hindcast_inputs(plan_run, plan, "later", last_year=year)
        short = run(inputs, "actual")
        try:
            longer = hindcast_inputs(plan_run, plan, "later", last_year=year + 1)
            long = run(longer, "actual")
        except ValueError:
            continue
        prolonged.append(plan_run.start_year)
        ratio = long.yearly.loc[year, "expenditure"] / short.yearly.loc[year, "expenditure"]
        gaps.append(float(ratio - 1))
    return [
        Entry(
            "last_year_supplements",
            max(gaps),
            "share",
            f"Ausgaben {year} im um ein Jahr längeren Lauf gegen den Lauf des Plans, grösster "
            f"Unterschied (Starts {', '.join(map(str, prolonged))})",
        ),
        Entry("last_year_prolonged", len(prolonged), "count", "verlängerbare Läufe"),
    ]


# --------------------------------------------------------------------------------------
# 7 Reference age of the women under the law of then
# --------------------------------------------------------------------------------------


def reference_age_in_the_plan(plan: Plan) -> list[Entry]:
    """The errors under the law of then with ``reference_age_women`` among the parameters of AHV 21.

    The plan leaves the general reference age of the women out of AHV 21, because it holds only
    for the cohorts from 1964, which reach it after 2025. Under the law of then a reform keeps its
    parameters at the value of the start year (65 in every year of the base case), so with it no
    error changes either.
    """
    reforms = dict(plan.reforms)
    reforms["ahv21"] = (*reforms["ahv21"], "reference_age_women")
    other = replace(plan, reforms=reforms)
    before = errors_of_test_b(plan)
    after = errors_of_test_b(other)
    gap = (after["error"] - before["error"]).abs().max()
    return [
        Entry(
            "reference_age_change",
            float(gap),
            "share",
            "grösste Änderung eines Fehlers, wenn das Referenzalter der Frauen wieder zu AHV 21 "
            "gehört",
        )
    ]


# --------------------------------------------------------------------------------------
# 8 Trend and jump of the calibration factors over the rolling runs (K5)
# --------------------------------------------------------------------------------------


def contribution_points(last_year: int) -> pd.DataFrame:
    r"""The points of K5 for the calibration factor of the contributions.

    .. math::

        \rho_C(s, t) = \frac{C^{\text{accounts}}(t)}{C^{\text{model, without factor}}_s(t)}

    for the run of the rolling back-calculation with base year :math:`s` and each target year
    :math:`s < t \le T` (test a, Entscheid V-2.5), like :func:`calibration_ratios` for the
    pensions. Contributions of the accounts in the accounting of the test (:func:`accounts`).

    Parameters
    ----------
    last_year : int
        :math:`T`, the last actual year.

    Returns
    -------
    pandas.DataFrame
        One row per run and target year: ``start_year``, ``year``, ``horizon`` and ``ratio``.
    """
    actual = accounts()["contributions"]
    rows = []
    for path in sorted(paths.SCENARIOS_DIR.glob("rueckrechnung_*.yaml")):
        parameters = load_inputs(path)
        start = int(parameters.years[0])
        model = run(without_calibration(parameters), "actual").yearly["contributions"]
        for year in (int(y) for y in model.index if start < int(y) <= last_year):
            ratio = float(actual[year]) / float(model[year])
            rows.append(
                {"start_year": start, "year": year, "horizon": year - start, "ratio": ratio}
            )
    return pd.DataFrame(rows)


def trend_and_jump(plan: Plan) -> list[Entry]:
    r"""K5 of Entscheid V-1.4 (point 5) for both calibration factors, over the five rolling runs.

    For each factor :math:`\kappa`: the points :math:`\rho(s, t)` within
    :data:`~ahv_model.back_calculation.CALIBRATION_BAND` percentage points of :math:`\kappa`, the
    smallest and largest point and the slope on the horizon with a level of its own for every run
    (:func:`check_calibration`), in percentage points per year as a share. For the contributions
    also the ratio to the observed basis, :math:`r(t) = C(t) / (\tau(t)\,L(t))` with the observed
    AHV income :math:`L` (:func:`contribution_ratios`): its largest distance to :math:`\kappa_C` in
    the years of the old accounting (2015–2023; 2024 and 2025 show the rest of the factor, chapter
    «Unklarheiten», section «Herleitung des Kalibrierungsfaktors der Beiträge»). Small there and
    large in :math:`\rho_C`, the pattern comes from the income path of the back-calculation, an
    input, and not from module B.
    """
    base = load_inputs("base")
    factors = {
        "contribution": float(base.at_start("contribution_calibration")),
        "pension": float(base.at_start("pension_calibration")),
    }
    points = {
        "contribution": contribution_points(plan.last_actual_year),
        "pension": calibration_ratios(rolling_pensions()),
    }
    labels = {"contribution": "Beiträge", "pension": "Renten"}
    band = str(CALIBRATION_BAND).replace(".", ",")
    entries = []
    for name, factor in factors.items():
        ratios = points[name]
        check = check_calibration(ratios, factor)
        how = f"K5, Kalibrierungsfaktor der {labels[name]}, rollierende Läufe ohne Faktor"
        entries += [
            Entry(f"k5_{name}_points", check.total, "count", how + ": Zahl der Verhältnisse"),
            Entry(
                f"k5_{name}_within",
                check.within,
                "count",
                how + f": Verhältnisse innerhalb ±{band} Prozentpunkte um den Faktor",
            ),
            Entry(f"k5_{name}_least", float(ratios["ratio"].min()), "factor", how + ": kleinstes"),
            Entry(f"k5_{name}_most", float(ratios["ratio"].max()), "factor", how + ": grösstes"),
            Entry(
                f"k5_{name}_slope",
                check.slope / 100,
                "share",
                how + ": Steigung je Jahr Horizont, eigenes Niveau je Lauf",
            ),
            Entry(
                f"k5_{name}_slope_error",
                check.standard_error / 100,
                "share",
                how + ": Standardfehler der Steigung",
            ),
        ]
    observed = contribution_ratios(back_calculation_inputs())["old"].dropna()
    old_years = [int(y) for y in observed.index if accounting_of(int(y)) == OLD_ACCOUNTING]
    distance = (observed.loc[old_years] - factors["contribution"]).abs().max()
    entries.append(
        Entry(
            "k5_contribution_observed_gap",
            float(distance),
            "share",
            "K5, Beiträge zu Satz mal beobachtetem AHV-Einkommen, alte Rechnungslegung "
            f"{old_years[0]}–{old_years[-1]}: grösster Abstand zum Faktor",
        )
    )
    return entries


# --------------------------------------------------------------------------------------
# 9 The structural factor where the version names none
# --------------------------------------------------------------------------------------

STRUCTURAL_FACTORS = ("structural_factor_men", "structural_factor_women")
"""The structural factors of men and women (group ``wages``)."""


def assumed_structure(plan: Plan) -> list[int]:
    """The start years whose file of the time sets a structural factor as an assumption."""
    years = []
    for plan_run in plan.runs:
        overrides = read_yaml(scenario_file("vergangenheit", plan_run.start_year))["overrides"]
        kinds = [overrides.get(name, {}).get("kind") for name in STRUCTURAL_FACTORS]
        if ParameterKind.ASSUMPTION.value in kinds:
            years.append(plan_run.start_year)
    return years


def structural_factor_alternatives(plan: Plan) -> list[Entry]:
    """b1 to b3 with the alternatives to the structural factor of 0.3 percent (Entscheid V-3.9).

    Where the version names no structural change, the runs take 0.3 percent for men and women, as
    every version that names one. The alternatives Entscheid V-3.9 rejects: no structural factor,
    and the structural factors of the base case (knowledge of 2026), each in the runs whose file
    of the time sets the factor as an assumption; the other runs stay as in the plan.
    """
    assumed = assumed_structure(plan)
    base = load_inputs("base")
    variants = (
        ("structure_none", dict.fromkeys(STRUCTURAL_FACTORS, 0.0), "ohne Strukturfaktor"),
        (
            "structure_base",
            {name: float(base.at_start(name)) for name in STRUCTURAL_FACTORS},
            "Strukturfaktoren des Basisfalls",
        ),
    )

    def only_assumed(values: dict[str, float]) -> Change:
        def change(plan_run: PlanRun, parameters: ResolvedParameters) -> ResolvedParameters:
            if plan_run.start_year not in assumed:
                return parameters
            return with_values(parameters, values)

        return change

    runs = ", ".join(str(year) for year in assumed)
    entries = [
        Entry(
            "structure_runs",
            len(assumed),
            "count",
            f"Läufe, deren Datei den Strukturfaktor als Annahme setzt (Start {runs})",
        )
    ]
    for key, values, label in variants:
        results = verdicts(plan, only_assumed(values))
        how = f"Lauf nach Plan, {label} in den Läufen ab {runs}"
        entries += [
            Entry(f"{key}_b1_outside", outside(results["b1"]), "count", how + ": b1 ausserhalb"),
            Entry(f"{key}_b2_outside", outside(results["b2"]), "count", how + ": b2 ausserhalb"),
            Entry(f"{key}_b2_largest", largest(results["b2"]), "share", how + ": b2 grösster"),
            Entry(f"{key}_b3_missed", missed(results["b3"]), "count", how + ": b3 verfehlt"),
            Entry(
                f"{key}_b3_h5_model",
                mean_model(results["b3"], 5),
                "share",
                how + ": b3, Horizont 5, mittlerer Betrag des Fehlers des Modells",
            ),
        ]
    return entries


# --------------------------------------------------------------------------------------
# File
# --------------------------------------------------------------------------------------

HEAD = """\
# Nebenrechnungen zur Prüfung an der Vergangenheit (Methodenbericht, Kapitel «Validierung»).
# Geschrieben von scripts/vergangenheit_nebenrechnungen.py; nicht von Hand ändern.
# Prüfen: uv run python scripts/vergangenheit_nebenrechnungen.py --check
# Alle Läufe mit der Mechanik des Laufs nach Plan (Entscheid V-3.12), Fehler in Preisen des
# Jahrgangs. share: Anteil (0,01 = 1 Prozent oder 1 Prozentpunkt); factor: Faktor.

schema_version: 1
entries:
"""


def compute() -> list[Entry]:
    """Every side calculation of the chapter."""
    plan = load_plan()
    return [
        *rule_of_the_minimum_pension(plan),
        *calibration_in_the_start_year(plan),
        *levers_of_test_c(plan),
        *knowledge_of_2026(plan),
        *return_of_the_versions(plan),
        *last_year_of_the_runs(plan),
        *reference_age_in_the_plan(plan),
        *trend_and_jump(plan),
        *structural_factor_alternatives(plan),
    ]


def _value(entry: Entry) -> str:
    if entry.unit in ("count", "year"):
        return str(round(entry.value))
    value = round(entry.value, DECIMALS)
    return f"{value + 0.0:.{DECIMALS}f}"


def file_text(entries: list[Entry]) -> str:
    """The file: one entry per number, with value, unit and how it is computed."""
    lines = [HEAD.rstrip("\n")]
    for entry in entries:
        lines += [
            f"  - id: {entry.id}",
            f"    value: {_value(entry)}",
            f"    unit: {entry.unit}",
            f'    how: "{entry.how}"',
        ]
    return "\n".join(lines) + "\n"


def main(argv: list[str] | None = None) -> int:
    """Write or check the file."""
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Nebenrechnungen der Prüfung an der Vergangenheit")
    parser.add_argument("--check", action="store_true", help="nichts schreiben, nur vergleichen")
    check = parser.parse_args(argv).check
    text = file_text(compute())
    name = TARGET.relative_to(paths.REPO_ROOT).as_posix()
    if not check:
        TARGET.write_text(text, encoding="utf-8", newline="\n")
        print(f"geschrieben  {name}")
        return 0
    if TARGET.is_file() and TARGET.read_text(encoding="utf-8") == text:
        print(f"ok  {name} ist aktuell")
        return 0
    print(f"FEHLER  {name} weicht vom Ergebnis des Skripts ab")
    return 1


if __name__ == "__main__":
    sys.exit(main())
