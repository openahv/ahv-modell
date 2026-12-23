r"""Comparison of module D with the financial perspectives of the BSV (validation, stage 4).

Method report, chapter «Finanzierung und Fonds», section «Abgleich mit dem BSV», and chapter
«Validierung», section «Abgleich mit dem BSV». The thresholds come from
``validation/tolerances.yaml`` (Entscheid D-4.1). The model runs with the population of the
reference scenario of the BFS at the end of 2025, as the BSV does; the run with the observed
population is shown next to it (Entscheid D-4.2). Amounts in million francs.

**Reconciliation of the fund** (Entscheid D-4.4). The fund of the model and of the BSV follow the
same identity (@eq-fonds), so their gap :math:`\Delta F(t) = F(t) - F^{\text{BSV}}(t)` adds up
from the gaps of its parts:

.. math::

    \Delta F(t) = \Delta F(t-1) + \Delta C(t) + \Delta E^{\text{Bund}}(t)
        + \Delta E^{\text{MWST}}(t) + \Delta E^{\text{übrige}}(t) - \Delta A(t) + \Delta K(t)

    \Delta K(t) = \underbrace{K(t) - \hat K(t)}_{\text{Zins auf der Lücke}}
        + \underbrace{\hat K(t) - K^{\text{BSV}}(t)}_{\text{Rest des Anlageergebnisses}}

:math:`\hat K` is the formula of the model (@eq-anlageergebnis) on the fund, the expenditure and the
pay-as-you-go result of the BSV. The rest of the investment result is what it gives minus what the
BSV publishes: rounding and whatever the BSV computes differently.

The module also holds the note on every evaluation after 2040 (Entscheid D-4.7), the test of the
VAT on the variant «Finanzierung der 13. Altersrente» of the BSV (Entscheid D-1.3), the runs of
the alternatives after 2040 and the alternative form of the investment result (Entscheid D-2.3).
"""

from __future__ import annotations

from dataclasses import replace

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.demography import StartPopulation
from ahv_model.finance.fund import investment_result, nominal_return
from ahv_model.model import load_inputs, run
from ahv_model.parameters import BASE, ResolvedParameters
from ahv_model.texts import text
from ahv_model.validation import (
    BSV_CURRENT_PRICES,
    BSV_PRICE_BASIS,
    BSV_VARIANT_13TH,
    START_FOR_BSV,
    Measure,
    bsv_reference,
    bsv_table,
    compare_contributions_with_bsv,
    explain_contribution_gap_with_bsv,
    explain_expenditure_gap_with_bsv,
    tolerance_of,
)
from ahv_model.yaml_io import read_yaml

FINANCE_TOLERANCES = ("expenditure", "revenue_excl_capital_income", "pay_as_you_go_result", "fund")
"""Tolerances of module D, in the order of the tables of the BSV."""

PRICE_BASES = (BSV_CURRENT_PRICES, BSV_PRICE_BASIS)
"""The BSV publishes at current prices and at constant prices of 2025; both are compared."""


REVENUE_PARTS = {
    "contributions": "contributions",
    "federal_contribution": "federal_contribution",
    "vat_revenue": "vat",
}
"""Column of the model -> quantity of the tables of the BSV, for the parts of the revenue."""


def compare_finances_with_bsv(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    """Compare expenditure, revenue, pay-as-you-go result and fund with the BSV, year by year.

    At current prices and at prices of 2025 (Entscheid D-4.1, Entscheid Q-3.1).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``, ``low`` or ``high``; the thresholds apply
        to ``base`` only (Entscheid D-4.1).
    start : StartPopulation, optional
        The population the projection starts with; by default the scenario of the BFS
        (Entscheid D-4.2).

    Returns
    -------
    pandas.DataFrame
        One row per quantity, price basis and year with the columns ``quantity``,
        ``price_basis``, ``year``, ``model`` and ``reference`` (million francs), ``deviation``
        (signed share: relative, or of the expenditure of the BSV, as the tolerance says),
        ``limit`` (share) and ``within``.
    """
    return finance_deviations(run(parameters, start).yearly, parameters.official_scenario)


def finance_deviations(yearly: pd.DataFrame, scenario: str) -> pd.DataFrame:
    """The comparison of :func:`compare_finances_with_bsv` from a finished run.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of a run.
    scenario : str
        The official scenario whose tables of the BSV apply (``base``, ``low``, ``high``).

    Returns
    -------
    pandas.DataFrame
        The rows of :func:`compare_finances_with_bsv`.
    """
    frames = []
    for basis in PRICE_BASES:
        deflator = 1.0 if basis == BSV_CURRENT_PRICES else yearly["price_index"]
        expenditure = bsv_table("expenditure", scenario, basis)
        for quantity in FINANCE_TOLERANCES:
            tolerance = tolerance_of(quantity)
            years = tolerance.years
            model = (yearly[quantity] / deflator).loc[years]
            reference = bsv_table(quantity, scenario, basis)[years]
            scale = reference.abs() if tolerance.measure == Measure.RELATIVE else expenditure[years]
            deviation = (model - reference) / scale
            frames.append(
                pd.DataFrame(
                    {
                        "quantity": quantity,
                        "price_basis": basis,
                        "year": years,
                        "model": model.to_numpy(),
                        "reference": reference.to_numpy(),
                        "deviation": deviation.to_numpy(),
                        "limit": tolerance.limit,
                        "within": (deviation.abs() <= tolerance.limit).to_numpy(),
                    }
                )
            )
    return pd.concat(frames, ignore_index=True)


def formula_on(
    parameters: ResolvedParameters,
    fund_before: np.ndarray,
    debt_before: np.ndarray | float,
    pay_as_you_go_result: np.ndarray,
    contributions_before: np.ndarray,
    years: list[int] | None = None,
) -> np.ndarray:
    """The investment result of the model (@eq-anlageergebnis) on given amounts, year by year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Return, inflation, debt interest, tied-up share, costs and interest of the IV.
    fund_before, debt_before, pay_as_you_go_result, contributions_before : numpy.ndarray
        Fund and debt of the IV at the end of the year before, result of the year and
        contributions of the year before, million francs, one value per year of ``years``.
    years : list of int, optional
        The years; by default every model year.

    Returns
    -------
    numpy.ndarray
        :math:`K(t)`, million francs.
    """

    def of(values: np.ndarray) -> np.ndarray:
        series = pd.Series(values, index=parameters.years)
        return (series if years is None else series[years]).to_numpy()

    inflation = parameters["inflation"]
    return np.asarray(
        investment_result(
            of(nominal_return(parameters["fund_real_return"], inflation)),
            fund_before,
            debt_before,
            pay_as_you_go_result,
            of(nominal_return(parameters["fund_debt_real_interest"], inflation)),
            tied_up=of(parameters["fund_tied_up_contribution_share"]) * contributions_before,
            cost_rate=of(parameters["fund_cost_rate"]),
            loan_rate=of(parameters["iv_debt_interest"]),
        )
    )


def explain_fund_gap_with_bsv(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    """Split the gap of the fund against the BSV into its parts, year by year (Entscheid D-4.4).

    Formulas in the module docstring. At current prices. The parts of one year add up to the
    change of the gap, and their sums since 2026 add up to the gap itself.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    start : StartPopulation, optional
        The population the projection starts with; by default the scenario of the BFS.

    Returns
    -------
    pandas.DataFrame
        One row per year 2026–2040, million francs: the gap of each part in the year
        (``contributions``, ``federal_contribution``, ``vat_revenue``, ``other_revenue``,
        ``expenditure`` with the sign it has in the fund, ``interest_on_gap``,
        ``investment_rest``, ``bsv_rounding``), the gap of the fund (``fund_gap``) and the
        expenditure of the BSV (``bsv_expenditure``).
    """
    tolerance = tolerance_of("fund")
    years = tolerance.years
    scenario = parameters.official_scenario
    yearly = run(parameters, start).yearly

    def bsv(quantity: str) -> pd.Series:
        return bsv_table(quantity, scenario, BSV_CURRENT_PRICES)

    index = yearly.index
    debt = yearly["iv_debt"]
    fund_bsv = bsv("fund")
    result_bsv = bsv("pay_as_you_go_result")
    gap_fund = yearly["fund"] - fund_bsv
    parts = pd.DataFrame(index=pd.Index(years, name="year"))
    for column, quantity in REVENUE_PARTS.items():
        parts[column] = (yearly[column] - bsv(quantity))[years]
    other = yearly["casino_levy"] + yearly["other_revenue"]
    parts["other_revenue"] = (other - bsv("other_revenue"))[years]
    parts["expenditure"] = -(yearly["expenditure"] - bsv("expenditure"))[years]
    previous_gap = gap_fund.shift(1)

    def on_model_years(series: pd.Series) -> np.ndarray:
        return series.reindex(index).to_numpy()

    on_bsv = formula_on(
        parameters,
        on_model_years(fund_bsv.shift(1)),
        on_model_years(debt.shift(1)),
        on_model_years(result_bsv),
        on_model_years(bsv("contributions").shift(1)),
    )
    formula_on_bsv = pd.Series(on_bsv, index=index)
    # what the same formula gives more or less on the fund and the flows of the model
    parts["interest_on_gap"] = (yearly["investment_result"] - formula_on_bsv)[years]
    parts["investment_rest"] = (formula_on_bsv - bsv("investment_result"))[years]
    # the first year starts from no gap, so the gap of the base year (the BSV rounds its fund of
    # 2025) goes into the rounding line and the sums since then add up to the gap itself
    change = (gap_fund - previous_gap)[years]
    change.iloc[0] = gap_fund[years[0]]
    parts["bsv_rounding"] = change - parts.sum(axis=1)
    parts["fund_gap"] = gap_fund[years]
    parts["bsv_expenditure"] = bsv("expenditure")[years]
    return parts


FUND_GAP_PARTS = (
    "contributions",
    "federal_contribution",
    "vat_revenue",
    "other_revenue",
    "expenditure",
    "interest_on_gap",
    "investment_rest",
    "bsv_rounding",
)
"""Columns of :func:`explain_fund_gap_with_bsv` that add up to the change of the gap. The rounding
of the BSV holds what its rounded tables leave open (the gap of 2025, and from 2036 on amounts
rounded to 100 million francs)."""


def cumulated_fund_gap(parts: pd.DataFrame) -> pd.DataFrame:
    """Sum the parts of the gap since 2026, in percent of the expenditure of the BSV of the year.

    The row of a year adds up to the gap of the fund in percent of the expenditure (column
    ``fund_gap``), the measure of the threshold (Entscheid D-4.1).

    Parameters
    ----------
    parts : pandas.DataFrame
        Rows of :func:`explain_fund_gap_with_bsv`.

    Returns
    -------
    pandas.DataFrame
        One row per year, the columns of :data:`FUND_GAP_PARTS` and ``fund_gap``, percent of
        the expenditure of the BSV.
    """
    summed = parts[list(FUND_GAP_PARTS)].cumsum()
    shares = summed.div(parts["bsv_expenditure"], axis=0) * 100
    shares["fund_gap"] = parts["fund_gap"] / parts["bsv_expenditure"] * 100
    return shares


CAUSES: dict[str, str] = {
    "contributions_volume": text("cause_contributions_volume"),
    "contributions_bsv": text("cause_contributions_bsv"),
    "contributions_other": text("cause_contributions_other"),
    "thirteenth_pension": text("cause_thirteenth_pension"),
    "expenditure_other": text("cause_expenditure_other"),
    "federal_contribution": text("cause_federal_contribution"),
    "vat_and_other": text("cause_vat_and_other"),
    "interest_and_rest": text("cause_interest_and_rest"),
}
"""Lines of the reconciliation of the fund by cause and their labels from the text catalogue
(Entscheid D-4.4)."""


def explain_fund_gap_by_cause(
    parameters: ResolvedParameters, start: StartPopulation = START_FOR_BSV
) -> pd.DataFrame:
    r"""Split the gap of the fund by cause, summed since 2026 (Entscheid D-4.4).

    The gap of the contributions of a year (current prices) is split like their ratio to the BSV
    (:func:`ahv_model.validation.explain_contribution_gap_with_bsv`): each factor gets the share
    of its logarithm, so the parts add up exactly. The labour volume against the FTE of the BSV,
    the BSV against itself (its published assumptions compounded from its contributions 2025
    give more than it shows; how it computes is not published) and the rest (start, the
    computation by sex, the allowance). The gap of the expenditure is split into the 13th
    old-age pension (the BSV publishes its cost) and the rest, which no published assumption
    explains; the BSV writes that its new model raises the pensions in the short and medium term
    and dampens them towards 2040 (``bsv_fp_2026_veraenderungsanalyse``, p. 1–3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    start : StartPopulation, optional
        The population the projection starts with; by default the scenario of the BFS. The run
        with the observed population gives the column «Startbestand» of the report
        (Entscheid D-4.2).

    Returns
    -------
    pandas.DataFrame
        One row per year 2026–2040, one column per cause of :data:`CAUSES` and ``fund_gap``,
        percent of the expenditure of the BSV of the year; the causes of a row add up to the
        gap of the fund.
    """
    parts = explain_fund_gap_with_bsv(parameters, start)
    contributions = explain_contribution_gap_with_bsv(parameters, start).set_index("year")
    expenditure = explain_expenditure_gap_with_bsv(parameters, start)
    logs = contributions[["start", "volume", "bsv", "rest"]].transform(np.log1p)
    shares = logs.div(logs.sum(axis=1), axis=0)
    gap = parts["contributions"]
    flows = pd.DataFrame(index=parts.index)
    flows["contributions_volume"] = gap * shares["volume"]
    flows["contributions_bsv"] = gap * shares["bsv"]
    flows["contributions_other"] = gap * (shares["start"] + shares["rest"])
    flows["thirteenth_pension"] = -expenditure.loc[parts.index, "gap_thirteenth"]
    flows["expenditure_other"] = parts["expenditure"] - flows["thirteenth_pension"]
    flows["federal_contribution"] = parts["federal_contribution"]
    flows["vat_and_other"] = parts["vat_revenue"] + parts["other_revenue"]
    flows["interest_and_rest"] = (
        parts["interest_on_gap"] + parts["investment_rest"] + parts["bsv_rounding"]
    )
    summed = flows.cumsum().div(parts["bsv_expenditure"], axis=0) * 100
    summed["fund_gap"] = parts["fund_gap"] / parts["bsv_expenditure"] * 100
    return summed


def last_year_of_bsv_comparison() -> int:
    """The last year the fund is compared with the BSV.

    Returns
    -------
    int
        The last year of the threshold of the fund in ``validation/tolerances.yaml`` (2040).
    """
    return tolerance_of("fund").last_year


def short_note_after_bsv_comparison() -> str:
    """One sentence for tables and charts with values after the comparison (Entscheid D-4.7).

    Returns
    -------
    str
        The text of the key ``note_after_bsv`` of the text catalogue.
    """
    return text("note_after_bsv", year=last_year_of_bsv_comparison())


def note_after_bsv_comparison(parameters: ResolvedParameters) -> str:
    """The long note of Entscheid D-4.7 with the gap of the fund and its causes in the last year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``: the comparison with the BSV applies to
        the reference scenario.

    Returns
    -------
    str
        Three lines: the values after the last year of the comparison are shown although it is
        not fulfilled; the gap of the fund in that year in percent of the expenditure of the BSV;
        the causes of :data:`CAUSES`, largest first.
    """
    causes = explain_fund_gap_by_cause(parameters)
    last = last_year_of_bsv_comparison()
    row = {column: float(causes[column].to_dict()[last]) for column in [*CAUSES, "fund_gap"]}
    ordered = sorted(CAUSES, key=lambda cause: -abs(row[cause]))
    listed = "; ".join(f"{CAUSES[cause]} {_signed(row[cause])}" for cause in ordered)
    lines = (
        short_note_after_bsv_comparison(),
        text("note_after_bsv_gap", year=last, gap=_signed(row["fund_gap"])),
        text("note_after_bsv_causes", causes=listed),
    )
    return "\n".join(lines)


def _signed(value: float) -> str:
    """A signed number with one decimal and a decimal comma, e.g. ``+17,9``."""
    return f"{value:+.1f}".replace(".", ",").replace("-", "−")


FIRST_YEAR_ROUNDED_COARSELY = 2036
"""First year in which the BSV rounds the amounts of its tables to :data:`COARSE_STEP`, before to
1 million francs (notes of ``bsv_fp_2026_geltende_ordnung_nominal`` and
``bsv_fp_2026_geltende_ordnung`` in ``data/sources.yaml``)."""

COARSE_STEP = 100.0
"""Rounding step of the BSV from :data:`FIRST_YEAR_ROUNDED_COARSELY` on, in million francs."""


def vat_variant_check(parameters: ResolvedParameters) -> pd.DataFrame:
    r"""Test the VAT of the model on the variant «Finanzierung der 13. Altersrente» of the BSV.

    Entscheid D-1.3. The variant raises the VAT for the AHV from 2028. No source names the
    raise in points, so the check takes it from the years of full effect of the BSV that are
    rounded to 1 million francs (up to 2035) and tests the course, not the size: the raise as a
    share of the VAT without it, :math:`r(t) = \Delta E^{\text{MWST}}(t) / E^{\text{MWST}}(t)`,
    must be the same in every year of full effect, in the model and at the BSV within its
    rounding. Both published amounts are rounded to a step :math:`h` (1, from
    :data:`FIRST_YEAR_ROUNDED_COARSELY` on :data:`COARSE_STEP` million francs): the raise is
    exact to :math:`h`, the base to :math:`h/2`, so :math:`r` to
    :math:`(h + r\,h/2) / E^{\text{MWST}}`. The first year is shown without a threshold: the
    model has the share :math:`s^{\text{Q}}` of ``vat_first_year_share``, the BSV what its
    tables give.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``.

    Returns
    -------
    pandas.DataFrame
        One row per year 2026–2040: the VAT of the BSV without and with the raise
        (``bsv_base``, ``bsv_variant``, million francs), ``bsv_share`` and ``model_share``
        (:math:`r(t)`, shares), ``bound`` (the rounding of :math:`r` at the BSV, share),
        ``first_year`` and ``full_effect`` (both flags) and ``within`` (empty outside the years
        of full effect).
    """
    tolerance = tolerance_of("fund")
    years = tolerance.years
    reference = bsv_reference()
    variant = reference[
        (reference["quantity"] == "vat")
        & (reference["variant"] == BSV_VARIANT_13TH)
        & (reference["price_basis"] == BSV_CURRENT_PRICES)
        & (reference["scenario"] == parameters.official_scenario)
    ].set_index("year")["value"][years]
    base = bsv_table("vat", parameters.official_scenario, BSV_CURRENT_PRICES)[years]
    raise_bsv = variant - base
    first = int(raise_bsv[raise_bsv > 0].index[0])
    full = [year for year in years if year > first]
    bsv_share = raise_bsv / base
    step = pd.Series(
        [1.0 if y < FIRST_YEAR_ROUNDED_COARSELY else COARSE_STEP for y in years], index=years
    )
    bound = (step + bsv_share * step / 2) / base

    points = parameters["vat_ahv_standard_rate_points"]
    fine = [year for year in full if step[year] == 1.0]
    full_share = float(bsv_share[fine].mean())
    size = full_share * float(points[parameters.years == first][0])
    raised = np.where(parameters.years >= first, points + size, points)
    with_raise = run(
        replace(parameters, values={**parameters.values, "vat_ahv_standard_rate_points": raised})
    )
    without = run(parameters).yearly["vat_revenue"]
    model_share = (with_raise.yearly["vat_revenue"] - without) / without
    frame = pd.DataFrame(
        {
            "bsv_base": base,
            "bsv_variant": variant,
            "bsv_share": bsv_share,
            "model_share": model_share[years],
            "bound": bound,
        },
        index=pd.Index(years, name="year"),
    )
    frame["first_year"] = frame.index == first
    frame["full_effect"] = frame.index > first
    gap = (frame["model_share"] - frame["bsv_share"]).abs()
    frame["within"] = (gap <= frame["bound"]).where(frame["full_effect"])
    return frame


ALTERNATIVE_FILES = "alternative_*.yaml"
"""Scenario files with the alternatives (among them those of Entscheid D-1.4, D-1.5, D-1.6 and
D-2.4)."""

ALTERNATIVE_YEARS = (2040, 2070, 2100, 2130)
"""Years in which the effect of the alternatives is shown."""


def alternatives_after_comparison() -> pd.DataFrame:
    """Run every scenario file of :data:`ALTERNATIVE_FILES` and compare its fund with the base case.

    Returns
    -------
    pandas.DataFrame
        One row per alternative and year of :data:`ALTERNATIVE_YEARS`: ``file``, ``label``,
        ``year``, ``fund_ratio`` (fund in percent of the expenditure), ``difference``
        (percentage points of a year's expenditure against the base case) and
        ``fund_2025_prices`` (billion francs at prices of 2025).
    """
    base = run(load_inputs(BASE)).yearly
    rows = []
    for path in sorted(paths.SCENARIOS_DIR.glob(ALTERNATIVE_FILES)):
        label = str(read_yaml(path)["label"])
        yearly = run(load_inputs(path)).yearly
        for year in ALTERNATIVE_YEARS:
            ratio = float(yearly["fund_ratio"].to_dict()[year])
            rows.append(
                {
                    "file": path.name,
                    "label": label,
                    "year": year,
                    "fund_ratio": ratio,
                    "difference": ratio - float(base["fund_ratio"].to_dict()[year]),
                    "fund_2025_prices": float(yearly["fund_2025_prices"].to_dict()[year]) / 1000,
                }
            )
    return pd.DataFrame(rows)


def investment_formula_alternative(parameters: ResolvedParameters) -> dict[str, float]:
    r"""Compare the formula of the investment result with a form with two free parameters.

    On the tables of the BSV (current prices, scenario of the parameters, from the first year of
    the comparison to the last year before :data:`FIRST_YEAR_ROUNDED_COARSELY`) the formula of
    the model (:func:`ahv_model.finance.fund.investment_result`) misses the investment result of
    the BSV by some tens of million francs a year. The alternative (@eq-anlageergebnis-alternative)
    fits a fixed part :math:`Q` of the capital that is not invested and the interest :math:`\iota`
    on the debt of the IV to the tables, instead of taking them from the accounts:

    .. math::

        K(t) = \rho^{\text{nom}}(t)\,\bigl(F(t-1) - D^{\text{IV}} - Q + \tfrac12 U(t)\bigr)
            + \iota\,D^{\text{IV}}

    :math:`Q` and :math:`\iota` are estimated by least squares on the tables of the BSV. With two
    parameters fitted to the BSV the form is a calibration on the projection, which
    Entscheid D-2.3 rules out; it is shown only to size the rest.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of one scenario (``base``, ``low`` or ``high``).

    Returns
    -------
    dict[str, float]
        ``largest_rest_model`` and ``largest_rest_alternative`` (million francs, largest absolute
        rest of the years), ``not_invested`` (:math:`Q`, million francs) and ``debt_interest``
        (:math:`\iota`, share per year).
    """
    first, last = tolerance_of("fund").first_year, FIRST_YEAR_ROUNDED_COARSELY - 1
    years = list(range(first, last + 1))
    scenario = parameters.official_scenario

    def bsv(quantity: str) -> np.ndarray:
        return (
            bsv_table(quantity, scenario, BSV_CURRENT_PRICES)
            .reindex([year - 1 for year in years] + years)
            .to_numpy()
        )

    rate = pd.Series(
        nominal_return(parameters["fund_real_return"], parameters["inflation"]),
        index=parameters.years,
    )[years].to_numpy()
    debt = parameters.at_start("iv_debt_to_ahv")
    n = len(years)
    fund_before = bsv("fund")[:n]
    result = bsv("pay_as_you_go_result")[n:]
    observed = bsv("investment_result")[n:]
    model = formula_on(parameters, fund_before, debt, result, bsv("contributions")[:n], years)
    bare = np.asarray(investment_result(rate, fund_before, debt, result))
    target = observed - bare  # what the alternative adds: −ρ·X + i·D
    design = np.column_stack([-rate, np.full(n, debt)])
    (not_invested, debt_interest), *_ = np.linalg.lstsq(design, target, rcond=None)
    alternative = bare + design @ np.array([not_invested, debt_interest])
    return {
        "largest_rest_model": float(np.max(np.abs(model - observed))),
        "largest_rest_alternative": float(np.max(np.abs(alternative - observed))),
        "not_invested": float(not_invested),
        "debt_interest": float(debt_interest),
    }


def investment_formula_fund_gap(parameters: ResolvedParameters) -> float:
    r"""Carry the fund of the BSV forward with the formula of the model instead of its result.

    From the fund of the BSV in the base year, every year of the comparison adds the
    pay-as-you-go result of the BSV and the investment result of the model's formula on that
    fund (:func:`ahv_model.finance.fund.investment_result`, debt of the IV fixed at its start
    value, as the BSV keeps it; Entscheid D-2.3; @eq-anlageergebnis-auf-bsv):

    .. math::

        \tilde F(t) = \tilde F(t-1) + U^{\text{BSV}}(t)
            + K\bigl(\tilde F(t-1), D^{\text{IV}}, U^{\text{BSV}}(t), C^{\text{BSV}}(t-1)\bigr)

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of one scenario (``base``, ``low`` or ``high``).

    Returns
    -------
    float
        :math:`\tilde F` minus the fund of the BSV in the last year of the comparison (2040),
        million francs at current prices.
    """
    years = tolerance_of("fund").years
    scenario = parameters.official_scenario
    fund = bsv_table("fund", scenario, BSV_CURRENT_PRICES)
    result = bsv_table("pay_as_you_go_result", scenario, BSV_CURRENT_PRICES)
    contributions = bsv_table("contributions", scenario, BSV_CURRENT_PRICES)
    debt = parameters.at_start("iv_debt_to_ahv")
    carried = float(fund[years[0] - 1])
    for year in years:
        flow, paid_in = np.array([result[year]]), np.array([contributions[year - 1]])
        before = np.array([carried])
        carried += float((flow + formula_on(parameters, before, debt, flow, paid_in, [year]))[0])
    return carried - float(fund[years[-1]])


def contribution_factor_alternatives(
    parameters: ResolvedParameters, factors: dict[str, float]
) -> pd.DataFrame:
    """Compare with the BSV when the calibration factor of the contributions differs.

    One run of the base case per factor, with ``contribution_calibration`` set to the value in
    every year and everything else unchanged; the start is the population of the BFS scenario
    (Entscheid V-1.4, Entscheid B-4.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario ``base``.
    factors : dict[str, float]
        Text of the row -> value of ``contribution_calibration`` (without unit).

    Returns
    -------
    pandas.DataFrame
        One row per factor with the columns ``label``, ``factor``, ``deviation_min`` and
        ``deviation_max`` (contributions at prices of 2025 against the BSV, shares), ``years``
        (years compared), ``outside`` (years outside the threshold), ``first_outside`` (the first
        such year, 0 if none) and ``fund`` (deviation of the fund in 2040 at current prices, as a
        share of the expenditure of the BSV).
    """
    fund_year = tolerance_of("fund").last_year
    rows = []
    for label, factor in factors.items():
        values = {
            **parameters.values,
            "contribution_calibration": np.full(len(parameters.years), factor),
        }
        changed = replace(parameters, values=values)
        contributions = compare_contributions_with_bsv(changed)
        outside = contributions[~contributions["within"]]
        fund = compare_finances_with_bsv(changed)
        fund = fund[(fund["quantity"] == "fund") & (fund["price_basis"] == BSV_CURRENT_PRICES)]
        rows.append(
            {
                "label": label,
                "factor": factor,
                "deviation_min": float(contributions["deviation"].min()),
                "deviation_max": float(contributions["deviation"].max()),
                "years": len(contributions),
                "outside": len(outside),
                "first_outside": int(outside["year"].min()) if len(outside) else 0,
                "fund": float(fund.set_index("year")["deviation"].loc[fund_year]),
            }
        )
    return pd.DataFrame(rows)
