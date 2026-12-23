r"""What a higher reference age does to the AHV, and how the model meets the Federal Council.

Method report, chapter «Leistungen», section «Wirkung eines höheren Referenzalters»
(`@sec-wirkung-referenzalter`). Decision C-1.4 (Wirkung eines höheren Referenzalters und Weitergabe
an das Verhalten).

A higher reference age acts through five channels. All of them are lines of the yearly table, so the
effect on the fund is the sum of five parts, year by year (:func:`fund_parts`):

.. math::

    \Delta F(t) = \sum_{s \le t} \bigl( \underbrace{-\Delta A(s)}_{\text{pensions saved}}
        + \underbrace{\Delta C(s)}_{\text{contributions}}
        + \underbrace{\Delta E^{\text{Bund}}(s)}_{\text{federal contribution}}
        + \underbrace{\Delta E^{\text{MWST, other}}(s)}_{\text{VAT and other}}
        + \underbrace{\Delta K(s)}_{\text{interest}} \bigr)

with the expenditure :math:`A`, the contributions :math:`C`, the federal contribution
:math:`E^{\text{Bund}} = \alpha\,A` (a fixed share of the expenditure, so it falls with the
saving), the value added tax and the other revenue, and the investment result :math:`K`.
:math:`\Delta` is the run with the higher reference age minus the base case. The sum is an
identity of the accounts, not an estimate (check in :func:`check_parts`).

The hand calculation of the saving is one cohort (:func:`cohort_saving`): one year more means that
the youngest cohort of pensioners is missing from the stock in every year. The hand calculation of
the contributions is the extra full-time equivalents that the move of the participation profile by
one year brings, times the income per full-time equivalent and the contribution rate
(:func:`extra_contributions`).

The Federal Council gave figures for a higher reference age in the message on the pension
initiative (BBl 2022 1711, table 5, with AHV 21, million francs at prices of 2022) and, for the
women of AHV 21, in the message BBl 2019 6305, table 4-2. The report of the BSV of 25 April 2023
gives the effect on the pay-as-you-go result to 2050. :func:`compare_with_federal_council` puts the
model next to them. The tables of 2022 do not know the 13th old-age pension, so the like-for-like
comparison leaves it out (:func:`effect_without_thirteenth_pension`).

The model gets these figures from the law and from sources, not from a fit: the earliest age of
early drawing stays at 63 years (Art. 40 AHVG), a pension drawn before the reference age is cut
for life by 6.8 percent a year (Art. 56bis AHVV), and the claim follows a rise of the reference age
in full and the work by half, as the BSV counts since May 2026. In 2022 the Federal Council took two
thirds for both (Ecoplan, BBl 2022 1711, p. 31). :func:`compare_with_the_bsv` puts the model next to
the series of the BSV of 2026, :func:`start_age_shift` says what the shares do to the start of the
pension.

The Federal Council and the BSV count the pensions of December for the whole year. The model takes
the mean of two year ends (decision C-5.8), so in the first years of a reform it shows less. Every
comparison with their figures counts as they do (:data:`COUNT_OF_THE_BSV`).
"""

from __future__ import annotations

import json
from collections.abc import Mapping, Sequence
from dataclasses import dataclass, replace
from functools import cache
from typing import Any

import numpy as np
import pandas as pd

from ahv_model import web_export
from ahv_model.benefits.pensioners import take_up_rate
from ahv_model.model import Results, run
from ahv_model.parameters import ResolvedParameters, resolve

# ---- the figures of the Federal Council --------------------------------------------------------

INITIATIVE_MONTHS_ABOVE_65 = {2028: 2, 2029: 4, 2030: 6, 2031: 8, 2032: 10, 2033: 12}
"""The reference age of the pension initiative with AHV 21, for men and women, as months above 65
years (BBl 2022 1711, table 2, p. 22 f. of the file). Constant from 2033 on in the model run."""

FEDERAL_COUNCIL_INITIATIVE = {
    2030: {"expenditure": -882.0, "contributions": 218.0},
    2032: {"expenditure": -1496.0, "contributions": 383.0},
}
"""Effect of the initiative alone with AHV 21, million francs at prices of 2022 (BBl 2022 1711,
table 5, columns «Erhöhung des Rentenalters»; source ``bbl_2022_1711``)."""

FEDERAL_COUNCIL_AHV21_WOMEN = {2030: {"expenditure": -1230.0, "contributions": 204.0}}
"""Effect of the rise of the reference age of the women from 64 to 65 years (AHV 21), million
francs at prices of 2022 (BBl 2022 1711, table 5, columns «Referenzalter»)."""

BSV_RESULT_GAIN = {
    2030: 922.0,
    2032: 1576.0,
    2035: 2300.0,
    2040: 3100.0,
    2045: 4300.0,
    2050: 5300.0,
}
"""Rise of the pay-as-you-go result through the initiative, million francs at prices of 2022: the
result with AHV 21 and the initiative minus the result with AHV 21 alone, reference scenario (report
of the BSV of 25 April 2023, p. 4; source ``bsv_bericht_renteninitiative_2023``). The reference age
of the initiative is 66 in 2033 and then rises by about one month a year."""

BSV_AGE_ABOVE_65 = {2030: 0.5, 2032: 10 / 12, 2035: 1.2, 2040: 1.7}
"""Reference age of the initiative in the years of :data:`BSV_RESULT_GAIN` that the model run can
follow, years above 65: 65 years and 6 and 10 months in 2030 and 2032 (BBl 2022 1711, table 2), 66
years in 2033 and 67 years in 2043 with a straight path between (explanations of the Federal Council
of 2024, p. 23). Later years are left out: the path after 2043 is not given."""

COUNT_OF_THE_BSV = {"amounts_from_two_year_ends": 0.0, "pension_calibration": 0.994592}
"""The December counts for the whole year, with the calibration factor that belongs to it (decision
C-5.8). The Federal Council and the BSV count so."""

BSV_STEP_SAVING = dict(
    zip(
        range(2030, 2041),
        (2339, 2687, 2608, 2508, 2357, 2453, 2395, 2378, 2298, 2321, 2266),
        strict=True,
    )
)
"""A reference age of 66 instead of 65 for men and women at once from 2030: expenditure saved less
the lower federal contribution, million francs at prices of 2025, reference scenario (BSV, 20 May
2026, figure G.2; source ``bsv_hintergrund_referenzalter_2026``). Read off the figure to about 2
million: together with figure G.4 it gives figure G.6 in every year, and the mean of 2030 to 2040 is
the «etwas mehr als 2,8 Milliarden» of page 10."""

BSV_STEP_CONTRIBUTIONS = dict(
    zip(
        range(2030, 2041),
        (248, 369, 395, 417, 428, 436, 449, 452, 454, 459, 452),
        strict=True,
    )
)
"""The extra contributions of the same step, million francs at prices of 2025 (figure G.4)."""

STAGED_START = 2030
STAGED_PER_YEAR = 0.25
STAGED_VALUE = 66.0
"""The button «Rentenalter 66» of the website: from 2030, 3 months a year, so 66 years from 2033."""

STAGED_FULL = 2033
"""First year with the full step of the button (66 years for every cohort that turns 65)."""

NEUTRAL_REDUCTION_RATE = 0.040
"""The actuarially neutral cut of an old-age pension for one year of early drawing.

4.0 % for one year, 7.7 % for two and 11.1 % for three (BBl 2019 6305, table 4-7; source
``bbl_2019_6305``). The law of 2022 and of 2027 has 6.8 % (AHVV, art. 56bis para. 1; sources
``ahvv_2026`` and ``ahvv_2027``). One year of early drawing costs the insurance one yearly pension;
a cut of 4.0 % for life pays it back on the actuarial basis of 2019, a cut of 6.8 % pays back
6.8 / 4.0 = 1.7 times as much."""

DRAFT_REDUCTION_RATE = 0.051
"""The mean cut for one year of early drawing in the draft AHV 2030, over the pensions of 2025.

The draft has 2.4, 6.8 and 7.5 % by income (explanatory report of 20 May 2026, table 2, p. 46;
source ``bsv_ahv2030_erlaeuternder_bericht_2026``). In December 2025, 42.8, 25.8 and 31.4 % of the
old-age pensions in Switzerland lie in the three classes, up to 60,480 francs, up to 75,600 francs
and above (AHV statistics, tables T9.1 to T9.3; sources ``bfs_ahv_t09_1_einkommen_maenner``,
``bfs_ahv_t09_2_einkommen_frauen`` and ``bfs_ahv_t09_3_einkommen_paare``): 5.1 % on average."""

LOW_INCOME_REDUCTION_RATE = 0.024
"""The cut for one year of early drawing in the lowest income class of the draft AHV 2030.

Average yearly income up to four times the minimum pension; explanatory report of 20 May 2026,
table 2, p. 46 (source ``bsv_ahv2030_erlaeuternder_bericht_2026``). It is no law: the draft is a
proposal, and art. 40a para. 3 AHVG, the rule for small incomes, is not yet in use (the Federal
Council does not change the rates before that reform, ibid. p. 45)."""


# ---- running the model with reference-age paths ------------------------------------------------


def staged_reform(
    value: float = STAGED_VALUE, start: int = STAGED_START, per_year: float | None = STAGED_PER_YEAR
) -> dict[str, Any]:
    """The setting of a reform of a law as the website sends it (decision Q-2.13)."""
    reform: dict[str, Any] = {"value": value, "start": start}
    if per_year is not None:
        reform["per_year"] = per_year
    return {"reform": reform}


def with_rate_of_the_reform(parameters: ResolvedParameters, rate: float) -> ResolvedParameters:
    """Another cut for each year of early drawing from the first year of the reform on.

    The base year is observed under the law, and until the reform the law stays (decision C-1.7).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the reference ages of the run.
    rate : float
        The cut from the first year on in which a reference age differs from that of the base
        year; without such a year from the year after the base year on. 0 switches the cut off.

    Returns
    -------
    ResolvedParameters
        A copy with the new path of ``early_withdrawal_reduction_rate``.
    """
    ages = [parameters[name] for name in ("reference_age_men", "reference_age_women")]
    changed = np.any([age != age[0] for age in ages], axis=0)
    first = int(np.argmax(changed)) if changed.any() else 1
    path = parameters["early_withdrawal_reduction_rate"].astype(float)
    path[first:] = rate
    values = {**parameters.values, "early_withdrawal_reduction_rate": path}
    return replace(parameters, values=values)


@cache
def _run_settings(settings_json: str, based_on: str, reduction_rate: float | None) -> Results:
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, based_on, json.loads(settings_json))
    resolved = resolve(data.parameter_set, scenario or based_on, data.tables)
    if reduction_rate is None:
        return run(resolved)
    return run(with_rate_of_the_reform(resolved, reduction_rate))


def run_settings(
    settings: Mapping[str, Any], based_on: str = "base", reduction_rate: float | None = None
) -> Results:
    """Run the model for settings of the website (parameter ID to setting), cached.

    Parameters
    ----------
    settings : Mapping[str, Any]
        The settings, as ``web_export.slider_scenario`` takes them; ``{}`` is the base case.
    based_on : str
        ``"base"``, ``"low"`` or ``"high"``.
    reduction_rate : float or None
        Another cut of an old-age pension for each year of early drawing than the law has, from the
        start of the reform on (:func:`with_rate_of_the_reform`); 0 switches the cut off.

    Returns
    -------
    Results
        The full results of the run.
    """
    return _run_settings(json.dumps(settings, sort_keys=True), based_on, reduction_rate)


@dataclass(frozen=True)
class FundFloor:
    """Is it enough? The fund of a run against zero and against one yearly expenditure."""

    lowest: float
    """Lowest value of the fund in percent of a yearly expenditure."""
    lowest_year: int
    last_year_below: int | None
    """Last year with a fund below one yearly expenditure (Art. 107 para. 3 AHVG), if any."""


def fund_floor(results: Results) -> FundFloor:
    """The lowest fund of a run and the last year in which it lies below one yearly expenditure."""
    ratio = results.yearly["fund_ratio"]
    years = [int(year) for year in ratio.index]
    below = [year for year in years if ratio[year] < 100]
    lowest_year = min(years, key=lambda year: float(ratio[year]))
    return FundFloor(float(ratio[lowest_year]), lowest_year, below[-1] if below else None)


def run_paths(
    men: Mapping[int, float] | None = None,
    women: Mapping[int, float] | None = None,
    pass_through: float | None = None,
    pass_through_labour: float | None = None,
    minimum_age_shift: float | None = None,
    reduction_rate: float | None = None,
    first_shifting_age: float | None = None,
    count_of_the_bsv: bool = False,
) -> Results:
    """Run the base case with reference ages that change in steps of any size.

    The website's regulators move in steps of three months; the initiative moves by two months a
    year. This function takes the reference age of the cohort that turns 65 in a year directly (each
    entry holds until the next one; the base year keeps 65). The behaviour parameters keep the
    value of the base case unless a value is given.

    Parameters
    ----------
    men, women : Mapping[int, float] or None
        Year to reference age; ``None`` leaves the law.
    pass_through, pass_through_labour : float or None
        The share of the rise that reaches the claim of the pension and the work (parameters
        ``reference_age_pass_through`` and ``reference_age_pass_through_labour``).
    minimum_age_shift : float or None
        The share of the rise by which the earliest age of early drawing rises (parameter
        ``early_withdrawal_minimum_age_shift``; 0 is the law, 1 keeps the window as it was).
    reduction_rate : float or None
        The cut of an old-age pension for each year of early drawing from the first year of the
        other reference age on (:func:`with_rate_of_the_reform`); 0 switches the cut off.
    first_shifting_age : float or None
        The first age whose participation rate moves with the reference age (parameter
        ``participation_shift_first_age``). It acts only if the reference age differs from the law.
    count_of_the_bsv : bool
        Whether the December counts for the whole year (:data:`COUNT_OF_THE_BSV`).

    Returns
    -------
    Results
        The full results of the run.
    """
    data = web_export.inputs()
    resolved = resolve(data.parameter_set, "base", data.tables)
    years = [int(year) for year in resolved.years]
    values = dict(resolved.values)

    def path(points: Mapping[int, float]) -> np.ndarray:
        out = np.empty(len(years))
        current = 65.0
        for position, year in enumerate(years):
            current = float(points.get(year, current))
            out[position] = current
        out[0] = 65.0
        return out

    if men is not None:
        values["reference_age_men"] = path(men)
    if women is not None:
        values["reference_age_women"] = path(women)
    for name, value in (
        ("reference_age_pass_through", pass_through),
        ("reference_age_pass_through_labour", pass_through_labour),
        ("early_withdrawal_minimum_age_shift", minimum_age_shift),
        ("participation_shift_first_age", first_shifting_age),
        *(COUNT_OF_THE_BSV.items() if count_of_the_bsv else ()),
    ):
        if value is not None:
            values[name] = np.full(len(years), float(value))
    changed = replace(resolved, values=values)
    if reduction_rate is not None:
        changed = with_rate_of_the_reform(changed, reduction_rate)
    return run(changed)


def initiative_path(long: bool = False) -> dict[int, float]:
    """The reference age of the initiative by year, for men and women.

    65 years until 2027, then 2 months a year to 66 years in 2033 (BBl 2022 1711, table 2). With
    ``long`` it goes on from 2034 on by a tenth of a year a year to 67 years in 2043 (explanations
    of the Federal Council, p. 23), the path behind the report of the BSV of 2023.
    """
    path = {2026: 65.0}
    path.update({year: 65.0 + months / 12 for year, months in INITIATIVE_MONTHS_ABOVE_65.items()})
    if long:
        path.update({year: 66.0 + (year - 2033) / 10 for year in range(2034, 2044)})
    return path


def price_ratio_2025_over_2022() -> float:
    """Prices of 2025 divided by prices of 2022, from the yearly inflation of the model (BFS).

    The tables of the Federal Council are at prices of 2022, the model's constant prices are those
    of 2025; an amount at prices of 2025 divided by this ratio is at prices of 2022.
    """
    path = web_export.inputs().parameter_set["inflation"].path
    assert path is not None
    return float(np.prod([1 + path[year] for year in (2023, 2024, 2025)]))


def start_age_shift(
    results: Results,
    pass_through: float,
    minimum_age_shift: float,
    rise: float = 1.0,
    current_law: float = 65.0,
) -> dict[str, float]:
    r"""By how many years one year of rise moves the mean start of the pension.

    A cohort whose reference age rises by :math:`\Delta` draws on average later by the area between
    the take-up profile of current law and the profile with the rise (the ages run from 50 to
    100 years in steps of a hundredth of a year, as long as the cohort lives):

    .. math::

        \int \bigl(\beta_s(a - \bar a^{R}) - \beta_s^{\Delta}(a)\bigr)\, da \Big/ \Delta

    with the behaviour reference age :math:`\bar a^{R} + \lambda\Delta` and the longer window of
    early drawing (decision C-1.4). It is 1 for a pass-through of 1 and a minimum age that rises
    with the reference age, and below 1 for the two assumptions that the law and the Federal
    Council set. The model counts the whole cohort at every age, without deaths.

    Parameters
    ----------
    results : Results
        A run, for the take-up profile of the base year.
    pass_through, minimum_age_shift : float
        :math:`\lambda` and :math:`\mu` (parameters ``reference_age_pass_through`` and
        ``early_withdrawal_minimum_age_shift``).
    rise : float
        :math:`\Delta`, the rise of the reference age in years.
    current_law : float
        :math:`\bar a^{R}`, the reference age of current law.

    Returns
    -------
    dict[str, float]
        ``men`` and ``women``, years of later start per year of rise.
    """
    profile = results.benefits.take_up_profile
    first_offset = results.benefits.first_offset
    ages = np.arange(50.0, 100.0, 0.01)
    shape = (1, profile.shape[0], len(ages))
    grid = np.broadcast_to(ages, shape)
    before = take_up_rate(profile, first_offset, grid - current_law)
    behaviour = current_law + pass_through * rise
    extension = np.full(shape, (pass_through - minimum_age_shift) * rise)
    after = take_up_rate(profile, first_offset, grid - behaviour, extension)
    area = ((before - after)[0] * 0.01).sum(axis=1) / rise
    return {"men": float(area[0]), "women": float(area[1])}


# ---- the parts of the effect -------------------------------------------------------------------

PARTS = ("pensions", "contributions", "federal_contribution", "vat_and_other", "interest")
"""The parts of the effect on the fund, in the order of the equation of the module."""


def fund_parts(base: pd.DataFrame, reform: pd.DataFrame) -> pd.DataFrame:
    """The yearly parts of the change of the fund, million francs at current prices.

    Parameters
    ----------
    base, reform : pandas.DataFrame
        The yearly tables of the base case and of the run with the higher reference age.

    Returns
    -------
    pandas.DataFrame
        One row per year; the columns of :data:`PARTS` and ``operating_result`` (their sum, equal
        to the change of the operating result of the run).
    """
    d = reform.astype(float) - base.astype(float)
    parts = pd.DataFrame(
        {
            "pensions": -d["expenditure"],
            "contributions": d["contributions"],
            "federal_contribution": d["federal_contribution"],
            "vat_and_other": d["vat_revenue"] + d["casino_levy"] + d["other_revenue"],
            "interest": d["investment_result"].fillna(0.0),
        }
    )
    parts["operating_result"] = parts[list(PARTS)].sum(axis=1)
    return parts


def cumulative_parts(parts: pd.DataFrame) -> pd.DataFrame:
    """The parts summed from the first year to each year: they add up to the change of the fund."""
    return parts.cumsum()


def check_parts(base: pd.DataFrame, reform: pd.DataFrame, tolerance: float = 1e-9) -> float:
    """Largest gap between the sum of the cumulative parts and the change of the fund (relative).

    Parameters
    ----------
    base, reform : pandas.DataFrame
        The yearly tables.
    tolerance : float
        Relative to the larger of the fund and one million francs.

    Returns
    -------
    float
        The gap, relative to the size of the fund.

    Raises
    ------
    AssertionError
        If the gap is larger than ``tolerance``.
    """
    cumulative = cumulative_parts(fund_parts(base, reform))
    change = reform["fund"].astype(float) - base["fund"].astype(float)
    scale = np.maximum(reform["fund"].abs(), 1.0)
    gap = float(((cumulative["operating_result"] - change).abs() / scale).max())
    assert gap <= tolerance, f"Die Teile summieren sich nicht zur Fondswirkung (Abstand {gap:.2e})"
    return gap


EXPENDITURE_ITEMS = {
    "old_age_switzerland": ("old_age_pensions_switzerland",),
    "old_age_abroad": ("old_age_pensions_abroad",),
    "thirteenth_pension": ("thirteenth_pension",),
    "survivors_and_children": ("survivor_pensions", "child_pensions"),
    "transition_supplements": ("transition_supplements",),
    "helplessness_allowances": ("helplessness_allowances",),
    "other_expenditure": ("other_expenditure",),
}
"""The items of the expenditure of module C, each a sum of columns of the yearly table."""


def expenditure_parts(base: pd.DataFrame, reform: pd.DataFrame) -> pd.DataFrame:
    """The change of each item of the expenditure, million francs at current prices.

    The items add up to the change of the total expenditure (a test checks it).
    """
    d = reform.astype(float) - base.astype(float)
    return pd.DataFrame(
        {name: sum(d[column] for column in columns) for name, columns in EXPENDITURE_ITEMS.items()}
    )


# ---- hand calculations -------------------------------------------------------------------------


def cohort_saving(base: Results, year: int, offset_for_limit: int = 5) -> dict[str, float]:
    r"""The saving of one year more by hand: one cohort of new pensioners, million francs.

    A reference age one year higher moves the take-up profile one year to the right. In every
    year the stock of pensions then lacks the youngest cohort, whatever the age of the stock: the
    sum over the ages of the difference of the two profiles is the take-up in the long run,
    :math:`\beta_s(5)`, and the pension of the cohort is the level of new pensions
    :math:`r^{N}_s` in minimum pensions times the minimum pension times 12:

    .. math::

        S_s = P_s(65, t)\,\beta_s(5)\,r^{N}_s(t)\,m(t)\,12

    Parameters
    ----------
    base : Results
        The base case.
    year : int
        The year.
    offset_for_limit : int
        The years after the reference age whose take-up stands for the long run (5).

    Returns
    -------
    dict[str, float]
        ``men``, ``women`` and ``total``, million francs; ``people_men``, ``people_women``,
        ``take_up_men``, ``take_up_women``, ``level_men``, ``level_women`` (minimum pensions) and
        ``minimum_pension`` (francs per month) are the inputs.
    """
    yearly = base.yearly
    position = list(yearly.index).index(year)
    population = base.demography.population.population
    profile = base.benefits.take_up_profile
    column = offset_for_limit - base.benefits.first_offset
    minimum = float(yearly["minimum_pension"].iloc[position])
    result: dict[str, float] = {"minimum_pension": minimum}
    total = 0.0
    for sex, name in enumerate(("men", "women")):
        people = float(population[position, sex, 65])
        take_up = float(profile[sex, column])
        level = float(yearly[f"new_pension_level_{name}"].iloc[position])
        saving = people * take_up * level * minimum * 12 / 1e6
        result.update(
            {
                name: saving,
                f"people_{name}": people,
                f"take_up_{name}": take_up,
                f"level_{name}": level,
            }
        )
        total += saving
    result["total"] = total
    return result


FIRST_AFFECTED_COHORT_YEAR = {"men": 2026, "women": 2029}
"""The first year in which a cohort turns 65 under the higher reference age: 2026 for men; for
women 2029, because the law fixes the reference age of the cohorts 1961 to 1963 (AHV 21; decision
C-1.1)."""


def extra_contributions(base: Results, year: int, first_shifting_age: int = 55) -> dict[str, float]:
    r"""The extra contributions of one year more by hand, million francs.

    The participation profile of a cohort moves by one year from the age :math:`a_0` on, if the
    cohort turns 65 in or after the first year of the higher reference age
    (:data:`FIRST_AFFECTED_COHORT_YEAR`), so in the year :math:`t` up to the age
    :math:`65 + t - t_s`. The extra full-time equivalents are, with the rate
    :math:`\varepsilon^{\text{VZÄ}}_s(a)` of the base case,

    .. math::

        \Delta V_s = \sum_{a_0 \le a \le 65 + t - t_s} P_s(a)\,
            \bigl(\varepsilon^{\text{VZÄ}}_s(a - 1) - \varepsilon^{\text{VZÄ}}_s(a)\bigr) / 100

    The labour volume adds commuters and short-term residents in proportion to the resident labour
    force, the income per full-time equivalent is that of the base case before the allowance of
    working pensioners, and the contributions are rate times calibration times income. The allowance
    that working pensioners no longer have (a few percent of the contributions) is left out.

    Parameters
    ----------
    base : Results
        The base case.
    year : int
        The year.
    first_shifting_age : int
        :math:`a_0`, the first age that moves (parameter ``participation_shift_first_age``).

    Returns
    -------
    dict[str, float]
        ``extra_fte`` (resident full-time equivalents), ``extra_volume`` (with commuters and
        short-term residents), ``income_per_fte`` (francs), ``rate``, ``calibration`` and
        ``contributions`` (million francs).
    """
    yearly = base.yearly
    position = list(yearly.index).index(year)
    population = base.demography.population.population
    rates = base.labour.participation_fte
    first_age = base.labour.first_age
    last_table_age = first_age + rates.shape[-1] - 1
    pensioners = float(
        yearly["working_pensioners_men"].iloc[position]
        + yearly["working_pensioners_women"].iloc[position]
    )
    allowance = float(yearly["pensioner_allowance_total"].iloc[position]) / pensioners
    extra_fte = extra_volume = extra_income = 0.0
    for sex, name in enumerate(("men", "women")):
        last_age = min(last_table_age, 65 + year - FIRST_AFFECTED_COHORT_YEAR[name])
        ages = np.arange(first_shifting_age, last_age + 1)
        columns = ages - first_age
        drop = rates[position, sex, columns - 1] - rates[position, sex, columns]
        resident = float((population[position, sex, ages] * drop).sum() / 100)
        outside = float(
            yearly[f"cross_border_commuters_{name}"].iloc[position]
            + yearly[f"short_term_residents_{name}"].iloc[position]
        )
        persons = float(yearly[f"contributing_labour_force_{name}"].iloc[position])
        volume = resident * (1 + outside / persons)
        gross = float(
            yearly[f"ahv_income_{name}"].iloc[position]
            + allowance * yearly[f"working_pensioners_{name}"].iloc[position]
        )
        per_fte = gross * 1e6 / float(yearly[f"labour_volume_of_year_{name}"].iloc[position])
        extra_fte += resident
        extra_volume += volume
        extra_income += volume * per_fte
    rate = float(yearly["contribution_rate"].iloc[position])
    calibration = float(
        yearly["contributions"].iloc[position] / (rate * yearly["ahv_income"].iloc[position])
    )
    return {
        "extra_fte": extra_fte,
        "extra_volume": extra_volume,
        "income_per_fte": extra_income / extra_volume,
        "rate": rate,
        "calibration": calibration,
        "contributions": extra_income * rate * calibration / 1e6,
    }


# ---- the Federal Council -----------------------------------------------------------------------


def effect_in_prices_of_2022(
    base: pd.DataFrame, reform: pd.DataFrame, column: str, year: int
) -> float:
    """The change of one column in one year, million francs at prices of 2022."""
    change = float(reform[column].loc[year] - base[column].loc[year])
    return change / float(base["price_index"].loc[year]) / price_ratio_2025_over_2022()


def effect_without_thirteenth_pension(
    base: pd.DataFrame, reform: pd.DataFrame, column: str, year: int
) -> float:
    """The change of one column in one year without the 13th old-age pension, prices of 2022.

    The tables of the Federal Council are from 2022, two years before the vote on the 13th
    old-age pension; the model pays it from 2026. To compare like with like the saving that the
    13th pension adds is taken out: from the expenditure in full, from the pay-as-you-go result
    by the part the federal contribution does not carry (the federal contribution is a fixed
    share of the expenditure). The contributions do not change.

    Parameters
    ----------
    base, reform : pandas.DataFrame
        Yearly tables of the base case and of the run.
    column : str
        ``"expenditure"``, ``"contributions"`` or ``"pay_as_you_go_result"``.
    year : int
        The year.

    Returns
    -------
    float
        Million francs at prices of 2022.
    """
    change = effect_in_prices_of_2022(base, reform, column, year)
    if column == "contributions":
        return change
    thirteenth = effect_in_prices_of_2022(base, reform, "thirteenth_pension", year)
    if column == "expenditure":
        return change - thirteenth
    assert column == "pay_as_you_go_result", column
    share = float(base["federal_contribution"].loc[year] / base["expenditure"].loc[year])
    return change + (1 - share) * thirteenth


def compare_with_federal_council(
    base: Results, reform: Results, figures: Mapping[int, Mapping[str, float]], years: Sequence[int]
) -> list[dict[str, float]]:
    """The model next to the figures of the Federal Council, million francs at prices of 2022.

    Parameters
    ----------
    base, reform : Results
        The base case and the run with the reference age of the Federal Council's figures.
    figures : Mapping[int, Mapping[str, float]]
        Year to ``expenditure`` and ``contributions`` (:data:`FEDERAL_COUNCIL_INITIATIVE`).
    years : Sequence[int]
        The years to compare.

    Returns
    -------
    list[dict[str, float]]
        One row per year with ``year``, the model and the Federal Council figure of expenditure
        and contributions and their ratios (model over Federal Council). The expenditure comes
        twice: as the model pays it and, as ``..._without_13th``, without the 13th old-age
        pension that the tables of 2022 do not know.
    """
    rows = []
    for year in years:
        row: dict[str, float] = {"year": float(year)}
        for column in ("expenditure", "contributions"):
            model = effect_in_prices_of_2022(base.yearly, reform.yearly, column, year)
            official = figures[year][column]
            row.update({f"model_{column}": model, f"official_{column}": official})
            row[f"ratio_{column}"] = model / official
        like_for_like = effect_without_thirteenth_pension(
            base.yearly, reform.yearly, "expenditure", year
        )
        row["model_expenditure_without_13th"] = like_for_like
        row["ratio_expenditure_without_13th"] = like_for_like / figures[year]["expenditure"]
        rows.append(row)
    return rows


def compare_with_the_bsv(base: Results, reform: Results) -> pd.DataFrame:
    """The model next to the series of the BSV of May 2026: 66 years at once from 2030.

    Parameters
    ----------
    base, reform : Results
        The base case and the run with the step of the BSV, both with :data:`COUNT_OF_THE_BSV`.

    Returns
    -------
    pandas.DataFrame
        One row per year 2030–2040, million francs at prices of 2025: ``bsv_saving`` and
        ``model_saving`` (expenditure saved less the lower federal contribution),
        ``bsv_contributions`` and ``model_contributions``.
    """
    years = list(BSV_STEP_SAVING)
    d = (reform.yearly - base.yearly).loc[years]
    return pd.DataFrame(
        {
            "bsv_saving": pd.Series(BSV_STEP_SAVING, dtype=float),
            "model_saving": d["federal_contribution_2025_prices"] - d["expenditure_2025_prices"],
            "bsv_contributions": pd.Series(BSV_STEP_CONTRIBUTIONS, dtype=float),
            "model_contributions": d["contributions_2025_prices"],
        }
    )
