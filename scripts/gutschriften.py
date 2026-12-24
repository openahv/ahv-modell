r"""Derive the child-raising and care credits in the new pensions from the published numbers.

Decisions C-3.4 and C-3.10. The federal administration publishes three numbers on the credits
(sources in ``data/sources.yaml``): the share of the first-time old-age pensions of 2019 with
credits, the mean rise of the old-age pension through the credits (a range of 50 to 100 francs per
month) and the minimum pension of the year. They give the part of the new pension that the credits
give, in minimum pensions (parameter ``credit_effect_new_pension``):

.. math::

    g_0 = q\,\frac{\Delta}{m}, \qquad q = \frac{69\,000}{91\,000}, \quad \Delta = 75, \quad m = 1225

The elasticity of the years of credit to the completed fertility (parameter
``credit_fertility_elasticity``) follows from the law: one credit for each calendar year with a
child under 16 in care (Art. 29sexies para. 1 AHVG), however many children there are. A woman with
one child has 16 years of credit, each further child adds the spacing :math:`s` of the births:

.. math::

    E = (16 - s)\,(1 - \pi_0) + s\,F

with the share :math:`\pi_0` of childless women and the completed fertility :math:`F`. A fall of
:math:`F` that hits only mothers of several children gives :math:`\varepsilon_{A} = s F / E`; a
fall that only adds childless women (mean number of children of mothers :math:`m_M = F /
(1 - \pi_0)` unchanged) gives :math:`\varepsilon_{B} = (F / E)\,((16 - s)/m_M + s)`. The parameter
is the middle of both.

The hand examples of the decision use the pension formula of Art. 34 paras. 2 and 3 AHVG for a
person with a full contribution period, without splitting, ceiling for couples or supplement
(:func:`monthly_pension`).

The rejected alternative of decision C-3.10 follows the births inside the scenario too: the
exposure of the cohort retiring in year :math:`t` is measured against the cohort that retires in
the base year, with the observed rates of the years before the base year
(:func:`exposure_inside_the_scenario`, :func:`alternative_results`). It changes the base case.

Usage::

    uv run python scripts/gutschriften.py                  # prints the derivation
    uv run python scripts/gutschriften.py --alternative    # and the run of the rejected alternative
    uv run python scripts/gutschriften.py --link           # and the effect of the link to births
"""

from __future__ import annotations

import csv
import sys
from unittest import mock

import numpy as np
import pandas as pd

from ahv_model import paths

NEW_PENSIONS_2019 = 91_000
"""Persons who first drew an old-age pension of the 1st pillar in 2019 (BSV, 2021)."""
WITH_CREDITS_2019 = 69_000
"""Of them with child-raising credits in their pension (BSV, 2021)."""
EFFECT_RANGE = (50.0, 100.0)
"""Mean rise of the old-age pension through child-raising credits, francs per month (BSV, 2025)."""
EFFECT_FRANCS = sum(EFFECT_RANGE) / 2
"""The middle of the range: 75 francs per month."""
MINIMUM_PENSION_2023 = 1225.0
"""Minimum pension of 2023 and 2024 in francs per month (ordinance on the adjustment)."""

CHILDLESS_SHARE = 0.23
"""Share of childless women aged 50 to 59 (BFS, survey 2018)."""
FULL_YEARS = 16
"""Years of credit of a woman with one child (child under 16, Art. 29sexies para. 1 AHVG)."""
SPACING = 3.0
"""Years that a further child adds to the years of credit: spacing of the births (assumption)."""
FIRST_COHORT_YEAR, LAST_COHORT_YEAR = 1990, 2014
"""Years with the births of women born in 1970 at ages 20 to 44 (proxy for their fertility)."""

ENTRY_AGE = 65
"""Age at which a cohort enters the pension statistics: the cohort of a year was born 65 earlier."""

KINK = 36.0
"""Income of the kink of the pension formula in minimum pensions: 36 times the monthly minimum."""


def share_with_credits(with_credits: float, first_time: float) -> float:
    """Share of the new pensions with credits, :math:`q`.

    Parameters
    ----------
    with_credits : float
        First-time old-age pensions with child-raising credits.
    first_time : float
        All first-time old-age pensions of the year.

    Returns
    -------
    float
        The share between 0 and 1.
    """
    return with_credits / first_time


def credit_effect(share: float, francs: float, minimum: float) -> float:
    r"""Part of the new pension that the credits give, :math:`g_0 = q\,\Delta / m`.

    Parameters
    ----------
    share : float
        :math:`q`, share of the new pensions with credits.
    francs : float
        :math:`\Delta`, mean rise of the pension of those with credits, francs per month.
    minimum : float
        :math:`m`, minimum pension in francs per month.

    Returns
    -------
    float
        :math:`g_0` in minimum pensions.
    """
    return share * francs / minimum


def completed_fertility() -> float:
    """Proxy for the completed fertility of the women who now retire: mean total fertility rate.

    Returns
    -------
    float
        Mean of the total fertility rate of the years 1990 to 2014 (from the reference file of
        the observed rates of the BFS).
    """
    path = paths.REPO_ROOT / "validation" / "reference" / "bfs_annahmen_1981_2025.csv"
    with path.open(encoding="utf-8", newline="") as handle:
        rates = {
            int(row["year"]): float(row["value"])
            for row in csv.DictReader(handle)
            if row["quantity"] == "total_fertility_rate" and row["scenario"] == "actual"
        }
    years = range(FIRST_COHORT_YEAR, LAST_COHORT_YEAR + 1)
    return sum(rates[year] for year in years) / len(years)


def years_of_credit(childless: float, fertility: float, spacing: float) -> float:
    r"""Mean years with a child-raising credit of a woman, :math:`E`.

    Parameters
    ----------
    childless : float
        :math:`\\pi_0`, share of childless women.
    fertility : float
        :math:`F`, completed fertility (children per woman).
    spacing : float
        :math:`s`, years that a further child adds.

    Returns
    -------
    float
        :math:`E = (16 - s)(1 - \\pi_0) + s F`.
    """
    return (FULL_YEARS - spacing) * (1 - childless) + spacing * fertility


def elasticity_bounds(childless: float, fertility: float, spacing: float) -> tuple[float, float]:
    r"""The two limits of the elasticity of the years of credit to the completed fertility.

    Parameters
    ----------
    childless, fertility, spacing : float
        As in :func:`years_of_credit`.

    Returns
    -------
    tuple of float
        :math:`\\varepsilon_A` (only mothers of several children have fewer children) and
        :math:`\\varepsilon_B` (only the number of mothers falls).
    """
    years = years_of_credit(childless, fertility, spacing)
    mothers = fertility / (1 - childless)
    lower = spacing * fertility / years
    upper = fertility / years * ((FULL_YEARS - spacing) / mothers + spacing)
    return lower, upper


def monthly_pension(income: float, minimum: float) -> float:
    """Full monthly old-age pension for a decisive average annual income (Art. 34 AHVG).

    Between the minimum and the maximum pension the pension rises by 13/600 of the income up to
    36 minimum pensions and by 8/600 above, from a fixed part of 74 and 104 percent of the
    minimum pension.

    Parameters
    ----------
    income : float
        Decisive average annual income in francs.
    minimum : float
        Minimum pension in francs per month.

    Returns
    -------
    float
        Pension in francs per month, between the minimum and twice the minimum pension.
    """
    if income <= 12 * minimum:
        return minimum
    if income <= KINK * minimum:
        return 0.74 * minimum + 13 / 600 * income
    return min(2 * minimum, 1.04 * minimum + 8 / 600 * income)


def credit_income(years: float, contribution_years: float, minimum: float) -> float:
    """Rise of the decisive average income through ``years`` of full credits (Art. 30 para. 2).

    The credits count as income and are divided by the contribution years with the other
    incomes; every credit is three times the annual minimum pension (Art. 29sexies para. 2).

    Parameters
    ----------
    years : float
        Years with a full credit (a halved credit counts half).
    contribution_years : float
        Contribution years of the person.
    minimum : float
        Minimum pension in francs per month.

    Returns
    -------
    float
        Rise of the decisive average annual income in francs.
    """
    return years * 3 * 12 * minimum / contribution_years


def pension_gain(income: float, years: float, contribution_years: float, minimum: float) -> float:
    """Rise of the monthly pension through the credits, for one person without splitting.

    Parameters
    ----------
    income : float
        Decisive average annual income without the credits, in francs.
    years : float
        Years with a full credit.
    contribution_years : float
        Contribution years of the person.
    minimum : float
        Minimum pension in francs per month.

    Returns
    -------
    float
        Pension with credits minus pension without credits, in francs per month.
    """
    shifted = income + credit_income(years, contribution_years, minimum)
    return monthly_pension(shifted, minimum) - monthly_pension(income, minimum)


def observed_rates() -> dict[int, float]:
    """The observed total fertility rate by year, 1981 to 2025 (reference file of the BFS rates).

    Returns
    -------
    dict of int to float
        Children per woman.
    """
    path = paths.REPO_ROOT / "validation" / "reference" / "bfs_annahmen_1981_2025.csv"
    with path.open(encoding="utf-8", newline="") as handle:
        return {
            int(row["year"]): float(row["value"])
            for row in csv.DictReader(handle)
            if row["quantity"] == "total_fertility_rate" and row["scenario"] == "actual"
        }


def exposure_inside_the_scenario(
    rate: np.ndarray,
    years: np.ndarray,
    profile: np.ndarray,
    first_age: int,
    elasticity: float,
) -> np.ndarray:
    r"""Exposure of the cohort of each year to credits, against the cohort of the base year.

    :math:`\kappa(t) = 1 + \varepsilon\,(F(t - a^{E}) / F(t_0 - a^{E}) - 1)` with the completed
    fertility :math:`F(c) = \sum_a w_a\,\mathrm{TFR}(c + a)`. Years before 1981 take the rate of
    1981; the years from the base year on take the path of the run. This is the alternative
    that decision C-3.10 rejects.

    Parameters
    ----------
    rate : numpy.ndarray
        Total fertility rate of the run, ``[year]``.
    years : numpy.ndarray
        The model years.
    profile : numpy.ndarray
        Share of the births by age of the mother, ``[age]`` from ``first_age``.
    first_age : int
        First age of ``profile``.
    elasticity : float
        :math:`\varepsilon`.

    Returns
    -------
    numpy.ndarray
        :math:`\kappa(t)`, ``[year]``; 1 in the base year.
    """
    observed = observed_rates()
    weights = profile / profile.sum()
    ages = first_age + np.arange(len(profile))

    def at(year: int) -> float:
        if year < years[0]:
            return observed[max(year, min(observed))]
        return float(rate[min(year - int(years[0]), len(rate) - 1)])

    def completed(cohort: int) -> float:
        return sum(w * at(cohort + int(a)) for w, a in zip(weights, ages, strict=True))

    start = completed(int(years[0]) - ENTRY_AGE)
    return np.array([1 + elasticity * (completed(int(t) - ENTRY_AGE) / start - 1) for t in years])


def alternative_results() -> tuple[pd.DataFrame, pd.DataFrame]:
    """Run the base case and the rejected alternative that follows the births inside the scenario.

    Returns
    -------
    tuple of pandas.DataFrame
        The yearly results of the base case and of the alternative.
    """
    from ahv_model.model import run
    from ahv_model.parameters import resolve
    from ahv_model.web_export import inputs

    data = inputs()
    parameters = resolve(data.parameter_set, "base", data.tables)
    base = run(parameters)
    demography = base.demography.inputs
    kappa = exposure_inside_the_scenario(
        parameters["total_fertility_rate"],
        parameters.years,
        demography.fertility_profile[0],
        demography.first_fertile_age,
        parameters.at_start("credit_fertility_elasticity"),
    )
    shift = parameters["credit_effect_new_pension"] * (kappa - 1)
    shift[0] = 0.0
    by_sex = np.repeat(shift[:, None], 2, axis=1)  # the same for men and women
    with mock.patch("ahv_model.benefits.credit_shift", lambda *args, **kwargs: by_sex):
        alternative = run(parameters)
    return base.yearly, alternative.yearly


def link_effect(
    scenario: str = "geburtenrate_alternativ_basis",
) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Run a scenario file with and without the link of the credits to the births.

    Parameters
    ----------
    scenario : str
        File name (without ``.yaml``) in ``parameters/scenarios/``; one that changes the birth rate.

    Returns
    -------
    tuple of pandas.DataFrame
        The yearly results with the link (elasticity of the parameter) and without it (0).
    """
    from dataclasses import replace

    from ahv_model.model import run
    from ahv_model.parameters import load_scenario, resolve
    from ahv_model.web_export import inputs

    data = inputs()
    file = paths.REPO_ROOT / "parameters" / "scenarios" / f"{scenario}.yaml"
    parameters = resolve(
        data.parameter_set, load_scenario(file, data.parameter_set, data.sources), data.tables
    )
    zero = np.zeros(len(parameters.years))
    values = {**parameters.values, "credit_fertility_elasticity": zero}
    return run(parameters).yearly, run(replace(parameters, values=values)).yearly


def main() -> int:
    """Print the derivation of the three parameters of the credits.

    Returns
    -------
    int
        0.
    """
    share = share_with_credits(WITH_CREDITS_2019, NEW_PENSIONS_2019)
    print(f"Anteil der Neurenten mit Gutschriften 2019: {share:.4f}")
    for francs in (EFFECT_RANGE[0], EFFECT_FRANCS, 81.0, EFFECT_RANGE[1]):
        effect = credit_effect(share, francs, MINIMUM_PENSION_2023)
        print(f"  {francs:5.0f} Franken: g0 = {effect:.4f} Minimalrenten")
    fertility = completed_fertility()
    years = years_of_credit(CHILDLESS_SHARE, fertility, SPACING)
    lower, upper = elasticity_bounds(CHILDLESS_SHARE, fertility, SPACING)
    print(f"Kinderzahl (Mittel {FIRST_COHORT_YEAR}-{LAST_COHORT_YEAR}): {fertility:.3f}")
    print(f"Jahre mit Gutschrift je Frau: {years:.2f}")
    print(f"Elastizität: {lower:.3f} bis {upper:.3f}, Mitte {(lower + upper) / 2:.3f}")
    gain = pension_gain(30_000.0, 16, 44, 1260.0)
    print(f"Handbeispiel (alleinerziehend, 16 Jahre, 30 000 Franken): +{gain:.2f} Franken im Monat")
    if "--alternative" in sys.argv:
        base, alternative = alternative_results()
        print(
            "Verworfene Alternative (Geburten auch im Szenario verfolgt), gegenüber dem Basisfall:"
        )
        for year in (2040, 2050, 2070, 2100, 2130):
            before, after = base.loc[year], alternative.loc[year]
            level = after["new_pension_level_men"] / before["new_pension_level_men"] - 1
            spent = after["expenditure"] / before["expenditure"] - 1
            fund = f"{after['fund_ratio']:.1f} statt {before['fund_ratio']:.1f} %"
            line = f"  {year}: Neurente {100 * level:+.2f} %, Ausgaben {100 * spent:+.2f} %"
            print(f"{line}, Fonds {fund}")
    if "--link" in sys.argv:
        with_link, without = link_effect()
        print(
            "Verknüpfung mit den Geburten in «geburtenrate_alternativ_basis», mit gegenüber ohne:"
        )
        for year in (2050, 2070, 2100, 2130):
            before, after = without.loc[year], with_link.loc[year]
            level = after["new_pension_level_men"] / before["new_pension_level_men"] - 1
            spent = after["expenditure"] / before["expenditure"] - 1
            fund = f"{after['fund_ratio']:.1f} statt {before['fund_ratio']:.1f} %"
            line = f"  {year}: Neurente {100 * level:+.2f} %, Ausgaben {100 * spent:+.2f} %"
            print(f"{line}, Fonds {fund}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
