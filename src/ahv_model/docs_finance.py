"""Generated tables and numbers of module D and of the finance validation.

``uv run ahv build-docs`` (:func:`ahv_model.docs_build.build_docs`) writes them for the method
report: the tables of the chapter «Finanzierung und Fonds», of the sections «Abgleich mit dem
BSV», «Rückrechnung 2015–2025» and «Kalibrierungsfaktoren» of the chapter «Validierung» and of the
sections on module D and on the back-calculation in the chapter «Unklarheiten und Streitpunkte»
(inserted with ``{{< generated … >}}``), and the numbers the text quotes, as the blocks
``finance`` and ``validation`` of ``docs/_variables.yml`` (inserted with ``{{< var … >}}``).

Every table function takes finished numbers (data frames, or the data of the classes below) and
returns Markdown, so a test can feed it small inputs.
:func:`compute_finance_data` and :func:`compute_validation_data` run the comparisons once and
hold the numbers the tables read.

The tables of the chapter «Finanzierung und Fonds» end in 2040, the last year of the comparison
with the BSV; every evaluation after 2040 carries the note of Entscheid D-4.7.
"""

from __future__ import annotations

import math
import re
from dataclasses import dataclass, replace

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.back_calculation import (
    COMPONENTS,
    accounting_break,
    accounts,
    ahv_income_growth,
    back_calculation_inputs,
    casino_levy_left_out,
    compare_back_calculation,
    contribution_drift,
    contribution_ratios,
    december_ratios,
    error_by_horizon,
    observed_structural_factor,
    residuals_without_calibration,
    rolling_back_calculation,
    vat_deviation_2024,
    vat_first_year_share_matching_2024,
    vat_yield_by_year,
    without_calibration,
)
from ahv_model.benefits import other_expenditure_start
from ahv_model.bsv_reconstruction import CONTRIBUTIONS, Reconstruction, best_attempt, search
from ahv_model.docs_build import (
    SCENARIO_LABELS,
    escape_cell,
    format_number,
    format_percent,
    format_plain,
    format_signed,
    kind_cell,
    short_spec,
    source_cell,
    tolerance_limit_cell,
    variables_block,
)
from ahv_model.docs_claims import size_and_sign
from ahv_model.finance import YEARLY_COLUMNS as FINANCE_COLUMNS
from ahv_model.finance import indicators
from ahv_model.finance.drivers import drivers_of_result
from ahv_model.finance_comparison import (
    CAUSES,
    FINANCE_TOLERANCES,
    PRICE_BASES,
    START_FOR_BSV,
    alternatives_after_comparison,
    compare_finances_with_bsv,
    contribution_factor_alternatives,
    cumulated_fund_gap,
    explain_fund_gap_by_cause,
    explain_fund_gap_with_bsv,
    investment_formula_alternative,
    investment_formula_fund_gap,
    short_note_after_bsv_comparison,
    vat_variant_check,
)
from ahv_model.formatting import year_ranges
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ParameterSet, ResolvedParameters, ValueSpec
from ahv_model.reference_age_effect import COUNT_OF_THE_BSV
from ahv_model.sources import SourceRegistry
from ahv_model.texts import text
from ahv_model.validation import (
    BSV_CURRENT_PRICES,
    BSV_PRICE_BASIS,
    Measure,
    Tolerance,
    bsv_table,
    compare_expenditure_with_bsv,
    load_tolerances,
)
from ahv_model.web_export import landmarks

CHECK = "✓"
"""Mark after a value that lies within its tolerance."""

AMOUNT_UNIT = text("unit_million_francs")
"""Unit of the amounts in the tables, «Mio. Franken» (text catalogue)."""

RESULT_YEARS = (2025, 2026, 2030, 2035, 2040)
"""Years of the table of results of module D."""

CASINO_LEVY_NOTE = {
    2023: text("casino_levy_note_2023"),
}
"""Where the accounts name the one-off amount of the casino levy, by year (source
``compenswiss_geschaeftsbericht_2023``; Entscheid V-2.2)."""

FUND_GAP_YEARS = (2026, 2028, 2030, 2032, 2035, 2038, 2040)
"""Years of the reconciliation of the fund (Entscheid D-4.4)."""

DRIVER_YEARS = (2030, 2040)
"""First and last year of the drivers of the pay-as-you-go result."""

FINANCE_PARAMETERS = (
    "federal_contribution_rate",
    "vat_ahv_standard_rate_points",
    "vat_demography_points",
    "vat_demography_point_ahv_share",
    "vat_revenue_ahv_start",
    "vat_real_growth",
    "vat_real_growth_after_2040",
    "vat_income_link_year",
    "vat_income_ratio_trend",
    "vat_first_year_share",
    "vat_levied_until",
    "casino_levy_start",
    "other_revenue_start",
    "other_revenue_income_link_year",
    "fund_start",
    "iv_debt_to_ahv",
    "iv_debt_repayment",
    "iv_debt_interest",
    "fund_tied_up_contribution_share",
    "fund_cost_rate",
    "fund_real_return",
    "fund_real_return_after_2040",
    "fund_debt_real_interest",
)
"""Parameters of module D, in the order of the table of assumptions. A test compares the list with
what :func:`ahv_model.finance.run_finance` reads."""

QUANTITY_LABELS = {
    "expenditure": text("item_expenditure"),
    "revenue_excl_capital_income": text("item_revenue_excl_capital_income"),
    "pay_as_you_go_result": text("item_pay_as_you_go_result"),
    "fund": text("item_fund"),
}
"""Quantities of the comparison with the BSV (:data:`FINANCE_TOLERANCES`): German label."""

PRICE_LABELS = {BSV_CURRENT_PRICES: text("prices_current"), BSV_PRICE_BASIS: text("prices_2025")}
"""Price bases of the comparison with the BSV: label in a table heading."""

START_LABELS = {
    "bfs_scenario": text("start_bfs_scenario"),
    "observed": text("start_observed"),
}
"""Start populations of the comparison with the BSV: label in a table heading."""

FUND_GAP_LABELS = {
    "contributions": text("item_contributions"),
    "federal_contribution": text("item_federal_contribution"),
    "vat_revenue": text("item_vat"),
    "other_revenue": text("item_other_revenue"),
    "expenditure": text("item_expenditure"),
    "interest_on_gap": text("fund_gap_interest_on_gap"),
    "investment_rest": text("fund_gap_investment_rest"),
    "bsv_rounding": text("fund_gap_bsv_rounding"),
    "fund_gap": text("fund_gap_total"),
}
"""Columns of the reconciliation of the fund: German label."""

DRIVER_LABELS = {
    "pensioners": text("driver_pensioners"),
    "pension_level": text("driver_pension_level"),
    "wage_bill": text("driver_wage_bill"),
    "federal_contribution": text("item_federal_contribution"),
    "vat": text("item_vat"),
    "other_revenue": text("item_other_revenue"),
    "total": text("driver_total"),
}
"""Drivers of the pay-as-you-go result: German label."""

ITEM_LABELS = {
    "contributions": text("item_contributions"),
    "ordinary_pensions": text("item_ordinary_pensions"),
    "federal_contribution": text("item_federal_contribution"),
    "vat_revenue": text("item_vat"),
    "expenditure": text("item_expenditure"),
    "revenue_excl_capital_income": text("item_revenue_excl_capital_income"),
    "investment_result": text("item_investment_result"),
}
"""Items of the back-calculation (column of the model): German label."""


@dataclass(frozen=True)
class FinanceData:
    """The numbers the tables of module D and of the finance validation are made from.

    Attributes
    ----------
    yearly : pandas.DataFrame
        Yearly table of the base case with the observed start population
        (:func:`ahv_model.model.run`).
    tolerances : dict[str, Tolerance]
        The tolerances of ``validation/tolerances.yaml`` by ID (Entscheid D-4.1).
    bsv : pandas.DataFrame
        Comparison with the BSV, start with the population of the BFS scenario (Entscheid
        D-4.2): rows of :func:`ahv_model.finance_comparison.compare_finances_with_bsv`, amounts
        in Mio. francs, deviations as shares.
    bsv_observed : pandas.DataFrame
        The same comparison, start with the observed population.
    fund_gap : pandas.DataFrame
        The parts of the gap of the fund, summed since 2026, in percent of the expenditure of
        the BSV, by year (:func:`ahv_model.finance_comparison.cumulated_fund_gap`; Entscheid
        D-4.4).
    reconstruction : Reconstruction
        Every attempt of the full grid (729 runs) and the BSV reconstruction, if a combination
        holds every threshold (:func:`ahv_model.bsv_reconstruction.search`; Entscheid D-4.5).
    drivers : pandas.Series
        Drivers of the pay-as-you-go result between the years of :data:`DRIVER_YEARS`, Mio.
        francs at prices of 2025 (:func:`ahv_model.finance.drivers.drivers_of_result`).
    back_calculation : pandas.DataFrame
        The back-calculation against the operating accounts, amounts in Mio. francs, deviations
        as shares (:func:`ahv_model.back_calculation.compare_back_calculation`).
    accounting_break : pandas.Series
        The year 2024 in the new against the old accounting, by item, as a share.
    residuals : pandas.DataFrame
        The model without calibration factors against the references, 2016–2040, as shares
        (:func:`ahv_model.back_calculation.residuals_without_calibration`).
    last_actual_year : int
        Last year of the back-calculation; later years are the projection.
    rolling : pandas.DataFrame
        The rolling back-calculation from every base year, deviations as shares
        (:func:`ahv_model.back_calculation.rolling_back_calculation`; Entscheid V-2.5).
    causes : pandas.DataFrame
        The gap of the fund by cause, summed since 2026, in percent of the expenditure of the
        BSV, start with the population of the BFS scenario
        (:func:`ahv_model.finance_comparison.explain_fund_gap_by_cause`; Entscheid D-4.4).
    causes_observed : pandas.DataFrame
        The same with the observed start population.
    vat_variant : pandas.DataFrame
        The VAT against the variant «Finanzierung der 13. Altersrente» of the BSV
        (:func:`ahv_model.finance_comparison.vat_variant_check`; Entscheid D-1.3).
    alternatives : pandas.DataFrame
        The fund under the alternatives after 2040 and without the VAT after 2035
        (:func:`ahv_model.finance_comparison.alternatives_after_comparison`).
    investment_fits : dict[str, dict[str, float]]
        Per scenario, the formula of the investment result against a form with two free
        parameters (:func:`ahv_model.finance_comparison.investment_formula_alternative`).
    investment_fund_gaps : dict[str, float]
        Per scenario, the fund of the BSV in 2040 carried forward with the formula of the model,
        minus the fund of the BSV, million francs
        (:func:`ahv_model.finance_comparison.investment_formula_fund_gap`).
    """

    yearly: pd.DataFrame
    tolerances: dict[str, Tolerance]
    bsv: pd.DataFrame
    bsv_observed: pd.DataFrame
    fund_gap: pd.DataFrame
    reconstruction: Reconstruction
    drivers: pd.Series
    back_calculation: pd.DataFrame
    accounting_break: pd.Series
    residuals: pd.DataFrame
    last_actual_year: int
    rolling: pd.DataFrame
    causes: pd.DataFrame
    causes_observed: pd.DataFrame
    vat_variant: pd.DataFrame
    alternatives: pd.DataFrame
    investment_fits: dict[str, dict[str, float]]
    investment_fund_gaps: dict[str, float]


def compute_finance_data(parameters: ResolvedParameters, yearly: pd.DataFrame) -> FinanceData:
    """Run every comparison the finance tables need, once.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.
    yearly : pandas.DataFrame
        The yearly table of the base case with the observed start population
        (:func:`ahv_model.model.run`).

    Returns
    -------
    FinanceData
        The numbers of the finance tables.
    """
    back_calculation = back_calculation_inputs()
    return FinanceData(
        yearly=yearly,
        tolerances={t.id: t for t in load_tolerances(paths.TOLERANCES_FILE).tolerances},
        bsv=compare_finances_with_bsv(parameters, START_FOR_BSV),
        bsv_observed=compare_finances_with_bsv(parameters, "observed"),
        fund_gap=cumulated_fund_gap(explain_fund_gap_with_bsv(parameters)),
        reconstruction=search(parameters),
        drivers=drivers_of_result(yearly, *DRIVER_YEARS),
        back_calculation=compare_back_calculation(back_calculation),
        accounting_break=accounting_break(),
        residuals=residuals_without_calibration(back_calculation, parameters),
        last_actual_year=int(back_calculation.years[-1]),
        rolling=rolling_back_calculation(),
        causes=explain_fund_gap_by_cause(parameters, START_FOR_BSV),
        causes_observed=explain_fund_gap_by_cause(parameters, "observed"),
        vat_variant=vat_variant_check(parameters),
        alternatives=alternatives_after_comparison(),
        investment_fits={
            scenario: investment_formula_alternative(load_inputs(scenario))
            for scenario in SCENARIO_LABELS
        },
        investment_fund_gaps={
            scenario: investment_formula_fund_gap(load_inputs(scenario))
            for scenario in SCENARIO_LABELS
        },
    )


# --------------------------------------------------------------------------------------
# Small helpers
# --------------------------------------------------------------------------------------


def _markdown_table(header: list[str], rows: list[list[str]], text_columns: int = 1) -> str:
    """Pipe table without a note; the first ``text_columns`` columns are left-aligned.

    Raises
    ------
    ValueError
        If a row has another number of cells than the header.
    """
    align = ["---" if i < text_columns else "---:" for i in range(len(header))]
    lines = ["| " + " | ".join(header) + " |", "|" + "|".join(align) + "|"]
    for cells in rows:
        if len(cells) != len(header):
            raise ValueError(
                text("error_table_row", count=len(cells), expected=len(header), cells=cells)
            )
        lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines)


def _with_note(table: str, note: str) -> str:
    """The table, an empty line and the note under it (the style of the other tables)."""
    return "\n".join([table, "", note]) + "\n"


def _checked(text: str, within: bool) -> str:
    """The text followed by :data:`CHECK` if the value lies within its tolerance."""
    return f"{text} {CHECK}" if within else text


def _percent(share: float) -> str:
    """A share (0.01 = 1 %) as signed percent, e.g. ``+0,15 %``; ``–`` if there is none."""
    return "–" if math.isnan(share) else format_percent(share)


def _range_cell(values: pd.Series) -> str:
    """The smallest and the largest share as percent, e.g. ``−1,50 % bis +0,50 %``."""
    return text(
        "range_from_to",
        first=_percent(float(values.min())),
        last=_percent(float(values.max())),
    )


def _within_cell(rows: pd.DataFrame) -> str:
    """Years within the tolerance, e.g. ``14 von 15``."""
    return text("count_of_total", count=int(rows["within"].sum()), total=len(rows))


def _largest_cell(rows: pd.DataFrame) -> str:
    """The largest absolute deviation with its sign and its year, e.g. ``+1,20 % (2040)``."""
    deviation = rows["deviation"].to_numpy()
    position = int(abs(deviation).argmax())
    return (
        f"{format_percent(float(deviation[position]))} ({int(rows['year'].to_numpy()[position])})"
    )


def _of_quantity(comparison: pd.DataFrame, quantity: str, price_basis: str) -> pd.DataFrame:
    """The rows of one quantity at one price basis, by year."""
    rows = comparison[
        (comparison["quantity"] == quantity) & (comparison["price_basis"] == price_basis)
    ]
    return rows.set_index("year", drop=False)


def _thresholds(tolerances: dict[str, Tolerance]) -> str:
    """The thresholds of the comparison with the BSV in one sentence part (Entscheid D-4.1)."""
    return ", ".join(
        f"{QUANTITY_LABELS[name]} {tolerance_limit_cell(tolerances[name])}"
        for name in FINANCE_TOLERANCES
    )


# --------------------------------------------------------------------------------------
# Chapter «Finanzierung und Fonds»
# --------------------------------------------------------------------------------------


def finance_results_table(yearly: pd.DataFrame) -> str:
    """Markdown table of the results of module D in the years of :data:`RESULT_YEARS`.

    Parameters
    ----------
    yearly : pandas.DataFrame
        Yearly table of the base case with the observed start population; amounts in Mio.
        francs at current prices.

    Returns
    -------
    str
        Markdown table for ``finance-results.md`` (chapter «Finanzierung und Fonds», at the
        start), with its note.
    """

    def row(name: str, decimals: int) -> tuple[str, str, pd.Series, int]:
        label, unit = FINANCE_COLUMNS[name]
        return label, unit, yearly[name], decimals

    rows = [
        (text("item_contributions"), AMOUNT_UNIT, yearly["contributions"], 1),
        row("federal_contribution", 1),
        row("vat_revenue", 1),
        (
            text("results_casino_levy_and_other"),
            AMOUNT_UNIT,
            yearly["casino_levy"] + yearly["other_revenue"],
            1,
        ),
        row("revenue_excl_capital_income", 1),
        (text("item_expenditure"), AMOUNT_UNIT, yearly["expenditure"], 1),
        row("pay_as_you_go_result", 1),
        row("investment_result", 1),
        row("fund", 1),
        row("fund_ratio", 1),
        row("old_age_dependency_ratio", 1),
        row("required_contribution_points", 2),
        row("required_vat_points", 2),
    ]
    cells = [
        [label, unit, *(format_number(float(values.loc[year]), decimals) for year in RESULT_YEARS)]
        for label, unit, values, decimals in rows
    ]
    header = [text("column_quantity"), text("column_unit"), *(str(year) for year in RESULT_YEARS)]
    table = _markdown_table(header, cells, 2)
    note = text("finance_results_note", first_year=RESULT_YEARS[0])
    return _with_note(table, note)


def _value_cell(spec: ValueSpec, unit: str) -> str:
    """Value or time path for the table of assumptions; a constant in Mio. francs, 2 decimals."""
    if not isinstance(spec, dict) and unit.startswith(AMOUNT_UNIT):
        return text("amount_million_francs", amount=format_number(spec, 2))
    return short_spec(spec, unit)


def finance_assumptions_table(parameter_set: ParameterSet, registry: SourceRegistry) -> str:
    """Markdown table of the parameters of module D with kind, value, ``set_by`` and source.

    Parameters
    ----------
    parameter_set : ParameterSet
        The base parameters (``parameters/base.yaml``).
    registry : SourceRegistry
        The sources (``data/sources.yaml``).

    Returns
    -------
    str
        Markdown table for ``finance-assumptions.md`` (chapter «Finanzierung und Fonds»,
        section «Annahmen»): one row per parameter of :data:`FINANCE_PARAMETERS`.
    """
    rows = []
    for name in FINANCE_PARAMETERS:
        parameter = parameter_set.parameters[name]
        rows.append(
            [
                f"{escape_cell(parameter.label)} (`{parameter.id}`)",
                kind_cell(parameter),
                _value_cell(parameter.base_spec, parameter.unit),
                parameter.set_by or "–",
                source_cell([ref.id for ref in parameter.sources], registry),
            ]
        )
    table = _markdown_table(
        [
            text("column_parameter"),
            text("column_kind"),
            text("column_value"),
            text("column_set_by"),
            text("column_source_or_decision"),
        ],
        rows,
        5,
    )
    note = text("finance_assumptions_note")
    return _with_note(table, note)


def finance_bsv_by_year_table(comparison: pd.DataFrame, tolerances: dict[str, Tolerance]) -> str:
    """Markdown table of the deviation from the BSV by year, BFS start, current prices.

    Parameters
    ----------
    comparison : pandas.DataFrame
        Rows of :func:`ahv_model.finance_comparison.compare_finances_with_bsv` with the start
        population of the BFS scenario; deviations as shares.
    tolerances : dict[str, Tolerance]
        The tolerances by ID (Entscheid D-4.1).

    Returns
    -------
    str
        Markdown table for the first part of ``finance-bsv.md`` (chapter «Finanzierung und
        Fonds», section «Abgleich mit dem BSV»): deviations in percent, a mark within the
        threshold.
    """
    by_quantity = {
        name: _of_quantity(comparison, name, BSV_CURRENT_PRICES) for name in FINANCE_TOLERANCES
    }
    header = [text("year")]
    for name in FINANCE_TOLERANCES:
        if tolerances[name].measure == Measure.SHARE_OF_EXPENDITURE:
            header.append(text("item_deviation_share", item=QUANTITY_LABELS[name]))
        else:
            header.append(text("item_deviation", item=QUANTITY_LABELS[name]))
    rows = []
    for year in by_quantity[FINANCE_TOLERANCES[0]].index:
        cells = [str(year)]
        for name in FINANCE_TOLERANCES:
            line = by_quantity[name].loc[year]
            cells.append(_checked(format_percent(float(line["deviation"])), bool(line["within"])))
        rows.append(cells)
    note = text("finance_bsv_by_year_note", check=CHECK, thresholds=_thresholds(tolerances))
    return _with_note(_markdown_table(header, rows), note)


def finance_bsv_summary_table(
    bfs_start: pd.DataFrame, observed_start: pd.DataFrame, tolerances: dict[str, Tolerance]
) -> str:
    """Markdown table: years within the threshold and largest deviation, by start and prices.

    Parameters
    ----------
    bfs_start : pandas.DataFrame
        Comparison with the start population of the BFS scenario, both price bases
        (Entscheid D-4.2).
    observed_start : pandas.DataFrame
        Comparison with the observed start population; only current prices are shown.
    tolerances : dict[str, Tolerance]
        The tolerances by ID.

    Returns
    -------
    str
        Markdown table for the second part of ``finance-bsv.md`` (chapter «Finanzierung und
        Fonds», section «Abgleich mit dem BSV»).
    """
    variants = [
        (START_LABELS["bfs_scenario"], BSV_CURRENT_PRICES, bfs_start),
        (START_LABELS["bfs_scenario"], BSV_PRICE_BASIS, bfs_start),
        (START_LABELS["observed"], BSV_CURRENT_PRICES, observed_start),
    ]
    header = [text("column_quantity"), text("column_threshold")]
    for start, basis, _ in variants:
        header += [text("bsv_summary_within", start=start, prices=PRICE_LABELS[basis])]
        header += [text("bsv_summary_largest", start=start, prices=PRICE_LABELS[basis])]
    rows = []
    for name in FINANCE_TOLERANCES:
        cells = [QUANTITY_LABELS[name], tolerance_limit_cell(tolerances[name])]
        for _, basis, comparison in variants:
            lines = _of_quantity(comparison, name, basis)
            cells += [_within_cell(lines), _largest_cell(lines)]
        rows.append(cells)
    note = text("finance_bsv_summary_note")
    return _with_note(_markdown_table(header, rows, 2), note)


def finance_bsv_tables(
    bfs_start: pd.DataFrame, observed_start: pd.DataFrame, tolerances: dict[str, Tolerance]
) -> str:
    """The two tables of the comparison with the BSV: by year, and the summary.

    Parameters
    ----------
    bfs_start : pandas.DataFrame
        Comparison with the start population of the BFS scenario, both price bases.
    observed_start : pandas.DataFrame
        Comparison with the observed start population.
    tolerances : dict[str, Tolerance]
        The tolerances by ID.

    Returns
    -------
    str
        Markdown for ``finance-bsv.md`` (chapter «Finanzierung und Fonds», section «Abgleich
        mit dem BSV»): :func:`finance_bsv_by_year_table` and :func:`finance_bsv_summary_table`.
    """
    return (
        finance_bsv_by_year_table(bfs_start, tolerances)
        + "\n"
        + finance_bsv_summary_table(bfs_start, observed_start, tolerances)
    )


def finance_fund_gap_table(cumulated: pd.DataFrame, limit: float) -> str:
    """Markdown table of the parts of the gap of the fund against the BSV, summed since 2026.

    The parts follow from the equation of the fund (@eq-fonds) and add up to the gap
    (Entscheid D-4.4).

    Parameters
    ----------
    cumulated : pandas.DataFrame
        Result of :func:`ahv_model.finance_comparison.cumulated_fund_gap`, by year, in percent
        of the expenditure of the BSV.
    limit : float
        Threshold of the fund as a share of the expenditure of the BSV (0.05 = 5 %).

    Returns
    -------
    str
        Markdown table for ``finance-fund-gap.md`` (chapter «Finanzierung und Fonds», section
        «Abgleich mit dem BSV», «Überleitung des Fonds»), years of :data:`FUND_GAP_YEARS`.
    """
    header = [text("year"), *FUND_GAP_LABELS.values()]
    rows = [
        [str(year), *(format_signed(float(cumulated[c].loc[year]), 2) for c in FUND_GAP_LABELS)]
        for year in FUND_GAP_YEARS
    ]
    note = text("finance_fund_gap_note", limit=format_number(limit * 100, 0))
    return _with_note(_markdown_table(header, rows), note)


RECONSTRUCTION_ROWS = 5
"""Attempts of the grid shown in the report: the ones with the smallest largest use of a
threshold."""

ASSUMPTION_LABELS = {
    "inflation": text("shift_inflation"),
    "real_wage_growth": text("shift_real_wage_growth"),
    "structural_factor_men": text("shift_structural_factor_men"),
    "structural_factor_women": text("shift_structural_factor_women"),
    "vat_real_growth": text("shift_vat_real_growth"),
    "fund_real_return": text("shift_fund_real_return"),
}
"""The six shifted assumptions (:data:`ahv_model.bsv_reconstruction.SHIFTED`): short label."""


def finance_reconstruction_table(reconstruction: Reconstruction) -> str:
    """Markdown table of the search for the BSV reconstruction (Entscheid D-4.5).

    Parameters
    ----------
    reconstruction : Reconstruction
        The result of :func:`ahv_model.bsv_reconstruction.search`.

    Returns
    -------
    str
        Markdown table for ``finance-reconstruction.md`` (chapter «Finanzierung und Fonds»,
        section «Abgleich mit dem BSV», «BSV-Nachbau»): the reconstruction, if there is one, and the
        :data:`RECONSTRUCTION_ROWS` attempts of the full grid with the smallest largest use of a
        threshold (ties: smallest sum of the shifts), each with the shift of every assumption in
        percentage points and the use of every threshold (largest deviation of 2026–2040 divided
        by the threshold, bold above 1).
    """
    attempts, chosen = reconstruction.attempts, reconstruction.chosen
    columns = [(name, basis) for name in FINANCE_TOLERANCES for basis in PRICE_BASES]
    columns.append(CONTRIBUTIONS)
    header = [
        *ASSUMPTION_LABELS.values(),
        *(
            text("reconstruction_column", item=QUANTITY_LABELS[name], prices=PRICE_LABELS[basis])
            for name, basis in columns[:-1]
        ),
        text("reconstruction_contributions_column"),
    ]
    ranked = sorted(attempts, key=lambda a: (a.largest_use, a.sum_of_shifts))
    rows = []
    for attempt in ([chosen] if chosen else []) + ranked[:RECONSTRUCTION_ROWS]:
        cells = [format_signed(attempt.shifts[name] * 100, 2) for name in ASSUMPTION_LABELS]
        for column in columns:
            usage = float(attempt.usage[column])
            shown = format_number(usage, 3)
            cells.append(f"**{shown}**" if usage > 1 else shown)
        rows.append(cells)
    if chosen:
        verdict = text("reconstruction_holds", count=sum(attempt.holds for attempt in attempts))
    else:
        verdict = text("reconstruction_holds_none")
    note = text("reconstruction_note", runs=len(attempts), rows=RECONSTRUCTION_ROWS) + " " + verdict
    return _with_note(_markdown_table(header, rows), note)


def finance_vat_variant_table(check: pd.DataFrame) -> str:
    """Markdown table of the VAT against the variant «Finanzierung der 13. Altersrente».

    The test checks the course of the raise, not its size; the first year, with the share
    :math:`s^Q` of @eq-mwst-quartal, has no threshold (Entscheid D-1.3).

    Parameters
    ----------
    check : pandas.DataFrame
        Result of :func:`ahv_model.finance_comparison.vat_variant_check`: VAT of the BSV in
        Mio. francs, the raise relative to the VAT without it and its rounding as shares.

    Returns
    -------
    str
        Markdown table for ``finance-vat-variant.md`` (chapter «Finanzierung und Fonds»,
        section «Abgleich mit dem BSV», «Mehrwertsteuer: Test an der Variante des BSV»): the
        first year and the years of full effect.
    """
    header = [
        text("year"),
        text("vat_variant_column_bsv_base"),
        text("vat_variant_column_increase_bsv"),
        text("vat_variant_column_share_bsv"),
        text("vat_variant_column_share_model"),
        text("vat_variant_column_rounding"),
        text("vat_variant_column_within"),
    ]
    rows = []
    shown = check[check["first_year"] | check["full_effect"]]
    for year, row in shown.iterrows():
        if bool(row["first_year"]):
            verdict = text("vat_variant_first_year")
        else:
            verdict = CHECK if bool(row["within"]) else text("answer_no")
        rows.append(
            [
                str(year),
                format_number(float(row["bsv_base"]), 0),
                format_number(float(row["bsv_variant"] - row["bsv_base"]), 0),
                format_percent_plain(float(row["bsv_share"])),
                format_percent_plain(float(row["model_share"])),
                format_percent_plain(float(row["bound"])),
                verdict,
            ]
        )
    first = shown[shown["first_year"]].iloc[0]
    second = shown[shown["full_effect"]].iloc[0]
    bsv_first = float(first["bsv_share"]) / float(second["bsv_share"])
    model_first = float(first["model_share"]) / float(second["model_share"])
    note = text(
        "vat_variant_note",
        model_share=format_percent_plain(model_first, 0),
        bsv_share=format_percent_plain(bsv_first, 0),
    )
    return _with_note(_markdown_table(header, rows), note)


def investment_alternative_table(fits: dict[str, dict[str, float]]) -> str:
    r"""Markdown table: formula of the investment result against a form with two free parameters.

    The form (@eq-anlageergebnis-alternative) is fitted to the tables of the BSV and therefore
    not used (Entscheid D-2.3).

    Parameters
    ----------
    fits : dict[str, dict[str, float]]
        Per scenario, the result of
        :func:`ahv_model.finance_comparison.investment_formula_alternative`: largest rests and
        :math:`Q` in Mio. francs, :math:`\iota` as a share per year.

    Returns
    -------
    str
        Markdown table for ``finance-investment-alternative.md`` (chapter «Finanzierung und
        Fonds», section «Rechnung und Fonds»): one row per scenario, :math:`Q` in billion
        francs, :math:`\iota` in percent.
    """
    header = [
        text("scenario"),
        text("investment_column_rest_model"),
        text("investment_column_rest_alternative"),
        text("investment_column_not_invested"),
        text("investment_column_debt_interest"),
    ]
    rows = [
        [
            SCENARIO_LABELS[scenario],
            format_number(fit["largest_rest_model"], 1),
            format_number(fit["largest_rest_alternative"], 1),
            format_number(fit["not_invested"] / 1000, 1),
            f"{format_number(fit['debt_interest'] * 100, 2)} %",
        ]
        for scenario, fit in fits.items()
    ]
    note = text("investment_note")
    return _with_note(_markdown_table(header, rows), note)


def finance_alternatives_table(alternatives: pd.DataFrame, base: pd.DataFrame) -> str:
    """Markdown table of the fund under the alternatives after 2040 and without the VAT after 2035.

    The alternatives of Entscheid D-1.4 (no VAT after 2035), D-1.5 (VAT after 2040), D-1.6
    (other revenue) and D-2.4 (real return after 2040).

    Parameters
    ----------
    alternatives : pandas.DataFrame
        Result of :func:`ahv_model.finance_comparison.alternatives_after_comparison`: fund in
        percent of the expenditure, difference to the base case in percentage points.
    base : pandas.DataFrame
        Yearly table of the base case (column ``fund_ratio``, fund in percent of the
        expenditure).

    Returns
    -------
    str
        Markdown table for ``finance-alternatives.md`` (chapter «Unklarheiten und
        Streitpunkte», section «Alternativen nach 2040»), with the note of Entscheid D-4.7.
    """
    years = sorted(int(year) for year in alternatives["year"].unique())
    header = [text("column_run"), *(str(year) for year in years)]
    fund_ratio = base["fund_ratio"].to_dict()
    rows = [
        [
            text("alternatives_base_case"),
            *(format_number(float(fund_ratio[year]), 1) for year in years),
        ]
    ]
    for label, lines in alternatives.groupby("label", sort=False):
        ratios = lines.set_index("year")["fund_ratio"].to_dict()
        differences = lines.set_index("year")["difference"].to_dict()
        cells = [str(label)]
        for year in years:
            ratio = float(ratios[year])
            difference = float(differences[year])
            cells.append(f"{format_number(ratio, 1)} ({format_signed(difference, 1)})")
        rows.append(cells)
    note = text("finance_alternatives_note") + " " + short_note_after_bsv_comparison()
    return _with_note(_markdown_table(header, rows), note)


def format_percent_plain(share: float, decimals: int = 3) -> str:
    """A share as percent with decimal comma and no ``+`` sign, e.g. ``27,170 %``.

    Parameters
    ----------
    share : float
        Share (0.01 = 1 %).
    decimals : int
        Decimals of the percent.

    Returns
    -------
    str
        The percent with the unit ``%``.
    """
    return f"{format_number(share * 100, decimals)} %"


def finance_drivers_table(drivers: pd.Series, yearly: pd.DataFrame, years: tuple[int, int]) -> str:
    """Markdown table of the drivers of the change of the pay-as-you-go result.

    Parameters
    ----------
    drivers : pandas.Series
        Result of :func:`ahv_model.finance.drivers.drivers_of_result`, Mio. francs at prices
        of 2025.
    yearly : pandas.DataFrame
        Yearly table of the same run (for the pay-as-you-go result of both years at prices of
        2025).
    years : tuple[int, int]
        First and last year of the change (:data:`DRIVER_YEARS`).

    Returns
    -------
    str
        Markdown table for ``finance-drivers.md`` (chapter «Finanzierung und Fonds», section
        «Treiber des Umlageergebnisses 2030–2040»), with its note.
    """
    first, last = years
    header = [text("column_driver"), text("drivers_change_column", first=first, last=last)]
    rows = []
    for name, label in DRIVER_LABELS.items():
        value = format_signed(float(drivers[name]), 0)
        rows.append([f"**{label}**", f"**{value}**"] if name == "total" else [label, value])
    result = yearly["pay_as_you_go_result_2025_prices"]
    note = text(
        "drivers_note",
        first=first,
        first_result=format_number(float(result.loc[first])),
        last=last,
        last_result=format_number(float(result.loc[last])),
    )
    return _with_note(_markdown_table(header, rows), note)


# --------------------------------------------------------------------------------------
# Chapter «Validierung»
# --------------------------------------------------------------------------------------


def _back_calculation_sentence(label: str, rows: pd.DataFrame) -> str:
    """How many years of the back-calculation lie within the threshold, and which do not.

    ``rows`` are the rows of one item of
    :func:`ahv_model.back_calculation.compare_back_calculation`; ``label`` is its German name.
    """
    limit = float(rows["limit"].iloc[0])
    outside = [str(int(year)) for year in rows.loc[~rows["within"].astype(bool), "year"]]
    values = {
        "label": label,
        "inside": len(rows) - len(outside),
        "total": len(rows),
        "limit": format_number(limit * 100, 0),
        "outside": ", ".join(outside),
    }
    if outside:
        return text("back_sentence_outside", **values)
    return text("back_sentence", **values)


def validation_bsv_summary(data: FinanceData, contributions: pd.DataFrame) -> str:
    """Markdown part «Abgleich mit dem BSV» of the chapter «Validierung»: table and two lines.

    Parameters
    ----------
    data : FinanceData
        The numbers of the finance comparisons (:func:`compute_finance_data`).
    contributions : pandas.DataFrame
        Rows of :func:`ahv_model.validation.compare_contributions_with_bsv` for the base case
        (prices of 2025), deviations as shares.

    Returns
    -------
    str
        Markdown for ``validation-bsv-summary.md``: the table of the thresholds of Entscheid
        D-4.1 (BFS start, current prices; the contributions at prices of 2025) with its note, a
        line on the BSV reconstruction (Entscheid D-4.5) and a line on the back-calculation
        (Entscheid V-2.3).
    """
    rows = []
    for name in FINANCE_TOLERANCES:
        lines = _of_quantity(data.bsv, name, BSV_CURRENT_PRICES)
        tolerance = data.tolerances[name]
        rows.append(
            [
                escape_cell(tolerance.quantity),
                tolerance_limit_cell(tolerance),
                _within_cell(lines),
                _largest_cell(lines),
            ]
        )
    tolerance = data.tolerances["contributions"]
    rows.append(
        [
            escape_cell(tolerance.quantity),
            tolerance_limit_cell(tolerance),
            _within_cell(contributions),
            _largest_cell(contributions),
        ]
    )
    table = _markdown_table(
        [
            text("column_quantity"),
            text("column_threshold"),
            text("column_years_within"),
            text("column_largest_deviation_year"),
        ],
        rows,
        2,
    )
    note = text("validation_summary_note")
    chosen = data.reconstruction.chosen
    reconstruction = (
        text("reconstruction_found", shift=format_number(chosen.largest_shift * 100, 2))
        if chosen
        else text("reconstruction_none")
    )
    back = data.back_calculation
    first, last = int(back["year"].min()), int(back["year"].max())
    parts = [
        _back_calculation_sentence(ITEM_LABELS[name], back[back["quantity"] == name])
        for name in ("expenditure", "revenue_excl_capital_income")
    ]
    back_calculation = text(
        "back_calculation_summary", first=first, last=last, parts="; ".join(parts)
    )
    return "\n".join([table, "", note, "", reconstruction, "", back_calculation]) + "\n"


def back_calculation_table(comparison: pd.DataFrame, left_out: dict[int, float]) -> str:
    """Markdown table of the back-calculation against the operating accounts, by year.

    Parameters
    ----------
    comparison : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.compare_back_calculation`: amounts in Mio.
        francs, deviations as shares.
    left_out : dict[int, float]
        Base year -> one-off amount of the casino levy in its accounts, Mio. francs, left out
        of the start value (:func:`ahv_model.back_calculation.casino_levy_left_out`; Entscheid
        V-2.2). Each year needs an entry in :data:`CASINO_LEVY_NOTE`.

    Returns
    -------
    str
        Markdown table for ``back-calculation.md`` (chapter «Validierung», section «Rückrechnung
        2015–2025»), with a note on the threshold (Entscheid V-2.3) and on each one-off amount.
    """
    by_item = {
        name: comparison[comparison["quantity"] == name].set_index("year") for name in COMPONENTS
    }

    def deviation(name: str, year: int) -> str:
        item = by_item[name]
        has_tolerance = not math.isnan(float(item["limit"].loc[year]))
        cell = _percent(float(item["deviation"].loc[year]))
        return _checked(cell, has_tolerance and bool(item["within"].loc[year]))

    header = [text("year")]
    for name in ("expenditure", "revenue_excl_capital_income"):
        label = ITEM_LABELS[name]
        header += [
            text("item_model", item=label),
            text("item_accounts", item=label),
            text("item_deviation", item=label),
        ]
    other = ("contributions", "federal_contribution", "vat_revenue", "ordinary_pensions")
    header += [text("item_deviation", item=ITEM_LABELS[name]) for name in other]
    rows = []
    for year in by_item["expenditure"].index:
        cells = [str(year)]
        for name in ("expenditure", "revenue_excl_capital_income"):
            item = by_item[name]
            cells += [
                format_number(float(item["model"].loc[year])),
                format_number(float(item["actual"].loc[year])),
                deviation(name, year),
            ]
        cells += [deviation(name, year) for name in other]
        rows.append(cells)
    limit = float(by_item["expenditure"]["limit"].iloc[0])
    note = text("back_calculation_note", check=CHECK, limit=format_number(limit * 100, 0))
    for year, amount in sorted(left_out.items()):
        note += " " + text(
            "back_calculation_one_off",
            year=year,
            amount=format_number(amount, 2),
            source=CASINO_LEVY_NOTE[year],
        )
    return _with_note(_markdown_table(header, rows), note)


def back_calculation_accounting_table(breaks: pd.Series) -> str:
    """Markdown table of the break of the accounting: 2024 in the new against the old version.

    Parameters
    ----------
    breaks : pandas.Series
        Result of :func:`ahv_model.back_calculation.accounting_break`, by item of the operating
        account, as shares.

    Returns
    -------
    str
        Markdown table for ``back-calculation-accounting.md`` (chapter «Validierung», section
        «Rückrechnung 2015–2025»; Entscheid V-2.3, point 1).
    """
    labels = {COMPONENTS[column]: ITEM_LABELS[column] for column in COMPONENTS}
    rows = [[labels[str(item)], _percent(float(share))] for item, share in breaks.items()]
    table = _markdown_table([text("column_item"), text("accounting_break_column")], rows)
    note = text("accounting_break_note")
    return _with_note(table, note)


def description_sentence(text: str, last: bool = False) -> str:
    """The first (or the last) sentence of a parameter description.

    A sentence ends at a full stop before a capital letter; «Mio. Franken» does not end one.

    Parameters
    ----------
    text : str
        The description (German, from ``parameters/base.yaml``).
    last : bool
        Return the last sentence instead of the first.

    Returns
    -------
    str
        The sentence, with runs of white space joined to one space.
    """
    sentences = re.split(r"(?<=\.)(?<!Mio\.)\s+(?=[A-ZÄÖÜ])", " ".join(text.split()))
    return sentences[-1 if last else 0]


def calibration_factors_table(
    parameter_set: ParameterSet,
    parameters: ResolvedParameters,
    residuals: pd.DataFrame,
    last_actual_year: int,
) -> str:
    """Markdown table of the calibration factors and start values from the accounts.

    Each row shows the deviation of the model without the factors from its reference, in the
    back-calculation and in the projection: a factor must be justified by the table «ohne
    Kalibrierung», and factors and start values stand in one table (Entscheid V-1.4).

    Parameters
    ----------
    parameter_set : ParameterSet
        The base parameters (labels and descriptions).
    parameters : ResolvedParameters
        Resolved parameters of the base case (values).
    residuals : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.residuals_without_calibration`, as shares.
    last_actual_year : int
        Last year of the back-calculation.

    Returns
    -------
    str
        Markdown table for ``calibration-factors.md`` (chapter «Validierung», section
        «Kalibrierungsfaktoren»): the factors of the contributions (module B) and of the
        pensions (module C) and the start values of the helplessness allowance and of the other
        expenditure (Mio. francs).
    """
    p = parameter_set.parameters
    past = residuals.loc[:last_actual_year]
    future = residuals.loc[last_actual_year + 1 :]
    first_past, first_future = int(past.index[0]), int(future.index[0])
    last_future = int(future.index[-1])

    def amount(value: float) -> str:
        return text("amount_million_francs", amount=format_number(value, 2))

    factor, start = text("calibration_kind_factor"), text("calibration_kind_start")
    labour, benefits = text("calibration_module_labour"), text("calibration_module_benefits")
    rows = [
        (
            f"{p['contribution_calibration'].label} (`contribution_calibration`)",
            labour,
            factor,
            format_number(parameters.at_start("contribution_calibration"), 6),
            description_sentence(p["contribution_calibration"].description),
            "contributions",
        ),
        (
            f"{p['pension_calibration'].label} (`pension_calibration`)",
            benefits,
            factor,
            format_number(parameters.at_start("pension_calibration"), 6),
            description_sentence(p["pension_calibration"].description),
            "expenditure",
        ),
        (
            text("calibration_row_helplessness"),
            benefits,
            start,
            amount(parameters.at_start("helplessness_allowance_start")),
            description_sentence(p["helplessness_allowance_start"].description, last=True),
            "expenditure",
        ),
        (
            text("calibration_row_other_expenditure"),
            benefits,
            start,
            amount(other_expenditure_start(parameters)),
            text("calibration_derivation_other_expenditure"),
            "expenditure",
        ),
    ]
    header = [
        text("calibration_column_factor"),
        text("column_module"),
        text("column_kind"),
        text("column_value"),
        text("calibration_column_derivation"),
        text("calibration_column_past", first=first_past, last=last_actual_year),
        text("calibration_column_future", first=first_future, last=last_future),
    ]
    cells = [
        [
            escape_cell(label),
            module,
            kind,
            value,
            escape_cell(derivation),
            f"{_range_cell(past[item])} ({ITEM_LABELS[item]})",
            f"{_range_cell(future[item])} ({ITEM_LABELS[item]})",
        ]
        for label, module, kind, value, derivation, item in rows
    ]
    note = text("calibration_note")
    return _with_note(_markdown_table(header, cells, 7), note)


def without_calibration_table(residuals: pd.DataFrame, last_actual_year: int) -> str:
    """Markdown tables of the model without calibration factors: back-calculation and projection.

    Parameters
    ----------
    residuals : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.residuals_without_calibration`, as shares.
    last_actual_year : int
        Last year of the back-calculation; the following years are the projection.

    Returns
    -------
    str
        Markdown for ``without-calibration.md`` (chapter «Validierung», section
        «Kalibrierungsfaktoren»; Entscheid V-1.4): one table per part, deviations in percent,
        only items with a reference, and a note.
    """
    blocks = [
        (
            text("without_calibration_back", first=int(residuals.index[0]), last=last_actual_year),
            residuals.loc[:last_actual_year],
        ),
        (
            text(
                "without_calibration_projection",
                first=last_actual_year + 1,
                last=int(residuals.index[-1]),
            ),
            residuals.loc[last_actual_year + 1 :],
        ),
    ]
    parts = []
    for title, block in blocks:
        columns = [str(name) for name in block.columns if block[name].notna().any()]
        header = [text("year"), *(_residual_heading(name) for name in columns)]
        rows = [
            [str(year), *(_percent(float(block[name].loc[year])) for name in columns)]
            for year in block.index
        ]
        parts.append(f"{title}\n\n{_markdown_table(header, rows)}\n")
    note = text("without_calibration_note")
    return "\n".join([*parts, note]) + "\n"


def _residual_heading(name: str) -> str:
    """Column heading of the table without calibration; the investment result names its measure."""
    label = ITEM_LABELS[name]
    if name == "investment_result":
        return text("residual_investment_column", item=label)
    return label


ROLLING_LABELS = {
    "expenditure": text("item_expenditure"),
    "revenue_excl_capital_income": text("item_revenue_excl_capital_income"),
    "contributions": text("item_contributions"),
}
"""Quantities of the tables of the rolling back-calculation: German label."""


def rolling_back_calculation_table(rolling: pd.DataFrame) -> str:
    """Errors of the rolling back-calculation by horizon and by base year and calendar year.

    Parameters
    ----------
    rolling : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.rolling_back_calculation`, deviations as
        shares.

    Returns
    -------
    str
        Markdown for ``back-calculation-rolling.md`` (chapter «Validierung», section
        «Rückrechnung 2015–2025», «Rollierende Rückrechnung»; Entscheid V-2.5): the errors by
        horizon (:func:`ahv_model.back_calculation.error_by_horizon`), the errors by base year
        and calendar year, in percent, and a note.
    """
    errors = error_by_horizon(rolling)
    rows = [
        [
            ROLLING_LABELS[str(line["quantity"])],
            (
                text("horizon_year", horizon=line["horizon"])
                if line["horizon"] == 1
                else text("horizon_years", horizon=line["horizon"])
            ),
            str(line["runs"]),
            _percent(float(line["mean"])),
            format_percent(float(line["mean_absolute"])).lstrip("+"),
            f"{_percent(float(line['largest']))} ({line['largest_start']})",
        ]
        for line in errors.to_dict(orient="records")
    ]
    by_horizon = _markdown_table(
        [
            text("column_quantity"),
            text("rolling_column_horizon"),
            text("rolling_column_runs"),
            text("rolling_column_mean"),
            text("rolling_column_mean_absolute"),
            text("rolling_column_largest"),
        ],
        rows,
        text_columns=2,
    )
    years = sorted(int(year) for year in rolling["year"].unique())
    detail_rows = []
    for quantity, label in ROLLING_LABELS.items():
        lines = rolling[rolling["quantity"] == quantity]
        for start in sorted(int(year) for year in lines["start_year"].unique()):
            of_start = lines[lines["start_year"] == start].set_index("year")["deviation"]
            detail_rows.append(
                [label, str(start)]
                + [_percent(float(of_start[y])) if y in of_start.index else "–" for y in years]
            )
    by_year = _markdown_table(
        [text("column_quantity"), text("rolling_column_base_year"), *map(str, years)],
        detail_rows,
        2,
    )
    note = text("rolling_note")
    return "\n".join([by_horizon, "", by_year, "", note]) + "\n"


CAUSE_COLUMNS = {
    "contributions_volume": text("cause_column_contributions_volume"),
    "contributions_bsv": text("cause_column_contributions_bsv"),
    "contributions_other": text("cause_column_contributions_other"),
    "thirteenth_pension": text("cause_column_thirteenth_pension"),
    "expenditure_other": text("cause_column_expenditure_other"),
    "federal_contribution": text("item_federal_contribution"),
    "vat_and_other": text("cause_column_vat_and_other"),
    "interest_and_rest": text("cause_column_interest_and_rest"),
}
"""Short column headings for the causes of :data:`ahv_model.finance_comparison.CAUSES`
(Entscheid D-4.4)."""


def finance_fund_gap_causes_table(causes: pd.DataFrame, observed: pd.DataFrame) -> str:
    """The gap of the fund by cause in every year 2026–2040, in percent of the expenditure.

    Parameters
    ----------
    causes : pandas.DataFrame
        Result of :func:`ahv_model.finance_comparison.explain_fund_gap_by_cause`, start with
        the population of the BFS scenario, in percent of the expenditure of the BSV.
    observed : pandas.DataFrame
        The same with the observed population as start.

    Returns
    -------
    str
        Markdown table for ``finance-fund-gap-causes.md`` (chapter «Finanzierung und Fonds»,
        section «Abgleich mit dem BSV», «Überleitung nach Ursachen»; Entscheid D-4.4): one row
        per year with the causes (summed since 2026), the gap of the fund, the part of the start
        population (observed minus BFS scenario; Entscheid D-4.2) and the gap with the observed
        start.
    """
    header = [
        text("year"),
        *CAUSE_COLUMNS.values(),
        text("fund_gap_total"),
        text("causes_column_start_population"),
        text("causes_column_observed_gap"),
    ]
    rows = []
    for year in causes.index:
        gap = float(causes["fund_gap"].loc[year])
        gap_observed = float(observed["fund_gap"].loc[year])
        rows.append(
            [
                str(year),
                *(format_signed(float(causes[cause].loc[year]), 2) for cause in CAUSE_COLUMNS),
                f"**{format_signed(gap, 2)}**",
                format_signed(gap_observed - gap, 2),
                format_signed(gap_observed, 2),
            ]
        )
    table = _markdown_table(header, rows)
    labels = "; ".join(f"«{CAUSE_COLUMNS[c]}»: {label}" for c, label in CAUSES.items())
    note = text("causes_note", labels=labels)
    return _with_note(table, note)


# --------------------------------------------------------------------------------------
# Chapters «Validierung» and «Unklarheiten und Streitpunkte»: tables and numbers of the
# back-calculation that the text of the report quotes
# --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class ValidationData:
    r"""The numbers of the back-calculation and of the factors that the report quotes in its text.

    Attributes
    ----------
    income_growth : pandas.DataFrame
        Growth of the AHV income, observed and in the model, 2016–2025, share per year
        (:func:`ahv_model.back_calculation.ahv_income_growth`).
    structural_factor : pandas.DataFrame
        The structural factor of the accounts against the model, 2016–2025, share per year
        (:func:`ahv_model.back_calculation.observed_structural_factor`; Entscheid V-2.4).
    contribution_gap : pandas.Series
        Contributions of the accounts divided by those of the model without calibration
        factors, by year 2016–2025, without unit.
    vat_yield : pandas.DataFrame
        Yield of one VAT point, 2015–2025, Mio. francs, and its ratio to the AHV income
        (:func:`ahv_model.back_calculation.vat_yield_by_year`).
    contribution_ratios : pandas.DataFrame
        The ratio of the contributions of the accounts to those of the rate, :math:`r(t)`, in
        the old and the new accounting (:func:`ahv_model.back_calculation.contribution_ratios`).
    factor_alternatives : pandas.DataFrame
        The comparison with the BSV for other values of :math:`\kappa_C`
        (:func:`ahv_model.finance_comparison.contribution_factor_alternatives`; Entscheid
        B-4.3).
    december : pandas.DataFrame
        The booked pensions against the stock of December
        (:func:`ahv_model.back_calculation.december_ratios`; Entscheid C-5.1).
    vat_2024 : dict[str, float]
        Deviation of the VAT 2024 from the accounts (share), with the first-year share of the
        parameters and with 1, and the first-year share that would meet the accounts, for the
        back-calculations from 2015 and from 2023 (Entscheid D-1.3).
    expenditure : pandas.DataFrame
        The expenditure against the BSV, start with the population of the BFS scenario
        (:func:`ahv_model.validation.compare_expenditure_with_bsv`), deviations as shares.
    expenditure_observed : pandas.DataFrame
        The same, start with the observed population.
    kappa_effect : pandas.Series
        The expenditure of the base case relative to the one without the calibration factor
        of the pensions, minus 1, by year (both with the observed start).
    without_kappa_2025 : float
        The expenditure 2025 without that factor against the accounts, as a share.
    """

    income_growth: pd.DataFrame
    structural_factor: pd.DataFrame
    contribution_gap: pd.Series
    vat_yield: pd.DataFrame
    contribution_ratios: pd.DataFrame
    factor_alternatives: pd.DataFrame
    december: pd.DataFrame
    vat_2024: dict[str, float]
    expenditure: pd.DataFrame
    expenditure_observed: pd.DataFrame
    kappa_effect: pd.Series
    without_kappa_2025: float


PERMANENT_FACTOR_DECIMALS = 5
"""Decimals of the factors in the table of alternatives for ``κ_C``, as the parameter names them."""

ROLLING_FILE_2023 = paths.SCENARIOS_DIR / "rueckrechnung_2023.yaml"
"""The back-calculation from 2023: the run in which the first year of the raise of the VAT (2024)
is the first year computed."""


def compute_validation_data(parameters: ResolvedParameters, yearly: pd.DataFrame) -> ValidationData:
    """Run the comparisons whose numbers the text of the report quotes.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.
    yearly : pandas.DataFrame
        The yearly table of the base case with the observed start population
        (:func:`ahv_model.model.run`).

    Returns
    -------
    ValidationData
        The numbers of the back-calculation and of the calibration factors.
    """
    past = back_calculation_inputs()
    from_2023 = load_inputs(ROLLING_FILE_2023)
    ratios = contribution_ratios(past)
    permanent = round(float(ratios["old"].mean()), PERMANENT_FACTOR_DECIMALS)
    adjusted_2024 = round(float(ratios["new"].loc[2024]), PERMANENT_FACTOR_DECIMALS)
    factors = {
        "base": parameters.at_start("contribution_calibration"),
        "permanent": permanent,
        "new_accounting_2024": adjusted_2024,
        "none": 1.0,
    }
    without_factors = run(without_calibration(past), "actual").yearly
    actual = accounts()
    years = list(range(int(past.years[0]) + 1, int(past.years[-1]) + 1))
    gap = actual.loc[years, "contributions"] / without_factors.loc[years, "contributions"]
    without_kappa = run(without_calibration(parameters)).yearly
    return ValidationData(
        income_growth=ahv_income_growth(past),
        structural_factor=observed_structural_factor(past),
        contribution_gap=gap,
        vat_yield=vat_yield_by_year(past),
        contribution_ratios=ratios,
        factor_alternatives=contribution_factor_alternatives(parameters, factors),
        december=december_ratios(),
        vat_2024={
            "from_2015": vat_deviation_2024(past),
            "from_2015_full": vat_deviation_2024(past, 1.0),
            "from_2023": vat_deviation_2024(from_2023),
            "from_2023_full": vat_deviation_2024(from_2023, 1.0),
            "share_from_2015": vat_first_year_share_matching_2024(past),
            "share_from_2023": vat_first_year_share_matching_2024(from_2023),
        },
        expenditure=compare_expenditure_with_bsv(parameters),
        expenditure_observed=compare_expenditure_with_bsv(parameters, "observed"),
        kappa_effect=yearly["expenditure"] / without_kappa["expenditure"] - 1,
        without_kappa_2025=float(
            without_kappa["expenditure"].loc[2025] / actual["expenditure"].loc[2025] - 1
        ),
    )


def ahv_income_growth_table(growth: pd.DataFrame) -> str:
    """Markdown table of the growth of the AHV income, observed and in the model.

    Parameters
    ----------
    growth : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.ahv_income_growth`, share per year.

    Returns
    -------
    str
        Markdown table for ``income-growth.md`` (chapter «Validierung», section «Rückrechnung
        2015–2025», «Was die Rückrechnung zeigt»): one column per year, growth in percent.
    """
    header = [text("year"), *(str(year) for year in growth.index)]
    rows = [
        [text("income_growth_accounts")]
        + [format_number(float(value) * 100, 1) for value in growth["observed"]],
        [text("income_growth_model")]
        + [format_number(float(value) * 100, 1) for value in growth["model"]],
    ]
    return _markdown_table(header, rows) + "\n"


def vat_yield_table(vat_yield: pd.DataFrame) -> str:
    """Markdown table of the yield of one VAT point and its ratio to the AHV income.

    Parameters
    ----------
    vat_yield : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.vat_yield_by_year`: yield in Mio. francs,
        ratio as a share.

    Returns
    -------
    str
        Markdown table for ``vat-yield.md`` (chapter «Unklarheiten und Streitpunkte», section
        «Die Mehrwertsteuer wuchs langsamer als das BIP und die Einkommen»; Entscheid D-1.5):
        one column per year, the ratio in percent.
    """
    header = [text("year"), *(str(year) for year in vat_yield.index)]
    rows = [
        [text("vat_yield_points")]
        + [format_number(float(value)) for value in vat_yield["accounts"]],
        [text("vat_yield_share")]
        + [format_number(float(value) * 100, 3) for value in vat_yield["share"]],
    ]
    return _markdown_table(header, rows) + "\n"


def calibration_alternatives_table(alternatives: pd.DataFrame) -> str:
    """Markdown table of the comparison with the BSV for other values of ``κ_C``.

    Parameters
    ----------
    alternatives : pandas.DataFrame
        Result of :func:`ahv_model.finance_comparison.contribution_factor_alternatives`, with
        the rows ``base``, ``permanent``, ``new_accounting_2024`` and ``none``; deviations as
        shares.

    Returns
    -------
    str
        Markdown table for ``calibration-alternatives.md`` (chapter «Unklarheiten und
        Streitpunkte», section «Herleitung des Kalibrierungsfaktors der Beiträge»; Entscheid
        B-4.3): per factor the range of the deviation of the contributions, the years outside
        the threshold and the gap of the fund 2040 in percent of the expenditure of the BSV.
    """
    factor_labels = {
        "base": text("calibration_label_base"),
        "permanent": text("calibration_label_permanent"),
        "new_accounting_2024": text("calibration_label_new_accounting_2024"),
        "none": text("calibration_label_none"),
    }
    rows = []
    for line in alternatives.to_dict(orient="records"):
        factor = "1" if line["factor"] == 1 else format_plain(float(line["factor"]))
        if line["first_outside"]:
            outside = text(
                "outside_from_year",
                count=line["outside"],
                total=line["years"],
                year=line["first_outside"],
            )
        else:
            outside = text("count_of_total", count=line["outside"], total=line["years"])
        rows.append(
            [
                f"{factor} {factor_labels[str(line['label'])]}",
                text(
                    "range_from_to",
                    first=format_percent(float(line["deviation_min"])),
                    last=format_percent(float(line["deviation_max"])),
                ),
                outside,
                format_number(float(line["fund"]) * 100, 1),
            ]
        )
    header = [
        "$\\kappa_C$",
        text("calibration_alternatives_column_contributions"),
        text("calibration_alternatives_column_outside"),
        text("calibration_alternatives_column_fund"),
    ]
    note = text("calibration_alternatives_note")
    return _with_note(_markdown_table(header, rows, 1), note)


def december_ratio_table(december: pd.DataFrame) -> str:
    """Markdown table of the booked pensions against the December stock and the mean of two.

    Parameters
    ----------
    december : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.december_ratios`: ratios without unit,
        real growth of the stock as a share per year.

    Returns
    -------
    str
        Markdown table for ``december-ratio.md`` (chapter «Unklarheiten und Streitpunkte»,
        section «Streitpunkt: Renten eines Jahres aus dem Dezemberbestand oder dem
        Jahresmittel»; Entscheid C-5.1): per way the range and span of the ratio in the old
        accounting, the slope of the least-squares line over the real growth of the stock, and
        the values of the new accounting.
    """
    old = december.loc[december["december_old"].notna()]
    new = december.loc[december["december_new"].notna()]
    growth = old["stock_growth"].to_numpy()

    def row(label: str, name: str) -> list[str]:
        ratio = old[f"{name}_old"]
        slope = float(np.polyfit(growth, ratio.to_numpy(), 1)[0])
        newer = text("separator_and").join(
            format_number(float(value), 4) for value in new[f"{name}_new"]
        )
        return [
            label,
            text(
                "range_from_to",
                first=format_number(float(ratio.min()), 4),
                last=format_number(float(ratio.max()), 4),
            ),
            format_number(float(ratio.max() - ratio.min()), 4),
            format_number(slope, 2),
            newer,
        ]

    first, last = int(old.index[0]), int(old.index[-1])
    header = [
        text("december_column_ratio"),
        text("december_column_old", first=first, last=last),
        text("december_column_span"),
        text("december_column_slope"),
        text(
            "december_column_new",
            years=text("separator_and").join(str(year) for year in new.index),
        ),
    ]
    rows = [
        row(text("december_row_stock"), "december"),
        row(text("december_row_mean"), "mean"),
    ]
    return _markdown_table(header, rows, 1) + "\n"


def _number(share: float, decimals: int = 2, signed: bool = False) -> str:
    """A share (0.01 = 1 %) as a number of percent without unit (the text says «Prozent»).

    E.g. ``−1,10``; with ``signed`` a positive value gets a ``+``.
    """
    return (format_signed if signed else format_number)(share * 100, decimals)


def validation_variables(data: ValidationData, finance: FinanceData) -> str:
    """Numbers of the validation for the text of the method report (YAML text, key ``validation``).

    A number of percent carries no unit: the text says «Prozent». A number whose sentence says the
    direction («darunter») stands without its sign, and once more with it (``_signed``) for the
    claim beside the sentence (:mod:`ahv_model.docs_claims`). ``…_first`` and ``…_last`` are the
    first and the last year of the comparison with the BSV.

    Parameters
    ----------
    data : ValidationData
        The comparisons of :func:`compute_validation_data`.
    finance : FinanceData
        The comparisons of :func:`compute_finance_data` (back-calculation).

    Returns
    -------
    str
        The block ``validation`` of ``docs/_variables.yml``, read by the chapters «Validierung»,
        «Unklarheiten und Streitpunkte» and others with ``{{< var validation.… >}}``.
    """
    values: dict[str, str] = {}
    values.update(_expenditure_variables(data))
    values.update(_calibration_variables(data))
    values.update(_vat_variables(data, finance.back_calculation))
    values.update(_income_variables(data))
    values.update(_back_calculation_variables(finance.back_calculation))
    values.update(_rolling_contribution_variables(finance.rolling))
    return variables_block("validation", values)


def _expenditure_variables(data: ValidationData) -> dict[str, str]:
    """Expenditure against the BSV with both starts, and the effect of the factor of pensions.

    Deviations in percent of the BSV: the lowest, the highest and the largest in either direction
    with their years, and the years in which the expenditure grows less than that of the BSV; the
    effect of the calibration factor of the pensions ``κ_R`` in percent of the expenditure
    (Entscheid C-5.2).
    """
    bfs, observed = data.expenditure, data.expenditure_observed

    def worst(comparison: pd.DataFrame, largest: bool) -> tuple[float, int]:
        deviation = comparison["deviation"].to_numpy()
        position = int(deviation.argmax() if largest else deviation.argmin())
        return float(deviation[position]), int(comparison["year"].to_numpy()[position])

    def farthest(comparison: pd.DataFrame) -> tuple[float, int]:
        return max(worst(comparison, False), worst(comparison, True), key=lambda item: abs(item[0]))

    bfs_min, bfs_min_year = worst(bfs, False)
    bfs_far, bfs_far_year = farthest(bfs)
    observed_far, observed_far_year = farthest(observed)
    observed_min, observed_min_year = worst(observed, False)
    observed_max, observed_max_year = worst(observed, True)
    by_year = bfs.set_index("year")["deviation"]
    start_effect = observed.set_index("year")["deviation"] - by_year
    growth = bfs.set_index("year")[["model", "reference"]].pct_change().iloc[1:]
    slower = growth.index[growth["model"] < growth["reference"]]
    return {
        "expenditure_years": str(len(bfs)),
        "expenditure_bfs_within": str(int(bfs["within"].sum())),
        **size_and_sign("expenditure_bfs_least", bfs_min * 100),
        "expenditure_bfs_least_year": str(bfs_min_year),
        "expenditure_bfs_largest_signed": _number(bfs_far, signed=True),
        "expenditure_bfs_largest_year": str(bfs_far_year),
        "expenditure_slower_years": year_ranges(int(year) for year in slower),
        **size_and_sign("expenditure_bfs_first", float(by_year.iloc[0]) * 100),
        **size_and_sign("expenditure_bfs_last", float(by_year.iloc[-1]) * 100),
        "expenditure_observed_within": str(int(observed["within"].sum())),
        "expenditure_observed_min": _number(observed_min),
        "expenditure_observed_min_year": str(observed_min_year),
        "expenditure_observed_max_signed": _number(observed_max, signed=True),
        "expenditure_observed_max_year": str(observed_max_year),
        "expenditure_observed_largest_signed": _number(observed_far, signed=True),
        "expenditure_observed_largest_year": str(observed_far_year),
        "expenditure_start_effect_first": _number(float(start_effect.iloc[0])),
        "expenditure_start_effect_last": _number(float(start_effect.iloc[-1])),
        **size_and_sign("kappa_pensions_effect_least", float(data.kappa_effect.min()) * 100),
        **size_and_sign("kappa_pensions_effect_most", float(data.kappa_effect.max()) * 100),
        **size_and_sign("without_kappa_pensions_2025", data.without_kappa_2025 * 100),
    }


def _calibration_variables(data: ValidationData) -> dict[str, str]:
    """The calibration factor of the contributions ``κ_C`` and its two parts (Entscheid B-4.3).

    The permanent part is the mean ratio :math:`r(t)` of the old accounting, the rest the factor
    divided by it; ratios without unit, their differences in percentage points. Also the step of
    the ratio of the contributions of the accounts to the model without factors between
    2016–2020 and 2021–2024, its range and the slope of its least-squares line in percentage
    points per year.
    """
    ratios = data.contribution_ratios
    old, new_2024 = ratios["old"].dropna(), float(ratios["new"].loc[2024])
    ratio_2025 = float(ratios["new"].loc[2025])
    factor = float(data.factor_alternatives.set_index("label")["factor"].loc["base"])
    permanent = float(old.mean())
    gap = data.contribution_gap
    return {
        "kappa_contributions": format_number(factor, 6),
        "ratio_permanent": format_number(permanent, 5),
        "ratio_least": format_number(float(old.min()), 5),
        "ratio_most": format_number(float(old.max()), 5),
        "ratio_spread": format_number(float(old.std(ddof=1)), 5),
        "ratio_2025": format_number(ratio_2025, 5),
        "ratio_rest": format_number(factor / permanent, 5),
        "ratio_new_2024": format_number(new_2024, 5),
        "ratio_2025_below_least": format_number((float(old.min()) - ratio_2025) * 100, 2),
        "ratio_2025_below_old_2024": format_number((float(old.loc[2024]) - ratio_2025) * 100, 2),
        "ratio_2025_below_new_2024": format_number((new_2024 - ratio_2025) * 100, 2),
        "contributions_new_2024_higher": _number(new_2024 / float(old.loc[2024]) - 1),
        "contribution_gap_early": format_number(float(gap.loc[2016:2020].mean()), 3),
        "contribution_gap_late": format_number(float(gap.loc[2021:2024].mean()), 3),
        "contribution_gap_step": format_number(
            float(gap.loc[2021:2024].mean() - gap.loc[2016:2020].mean()) * 100, 1
        ),
        "contribution_gap_least": format_number(float(gap.min()), 3),
        "contribution_gap_most": format_number(float(gap.max()), 3),
        "contribution_gap_slope_signed": format_signed(
            float(np.polyfit(np.arange(len(gap)), gap.to_numpy(), 1)[0]) * 100, 2
        ),
    }


def _vat_variables(data: ValidationData, back_calculation: pd.DataFrame) -> dict[str, str]:
    """The yield of one VAT point against the GDP and the income, and the VAT of 2024.

    Growth since 2015 and deviations in percent; yields in Mio. francs. The model lets the yield
    grow with the nominal GDP in the back-calculation (Entscheid D-1.2); 2024 is the first year
    of the raise of the VAT points (Entscheid D-1.3). ``back_calculation`` is the result of
    :func:`ahv_model.back_calculation.compare_back_calculation`.
    """
    table = data.vat_yield

    def growth(column: str, last: int) -> str:
        return _number(float(table[column].loc[last] / table[column].loc[2015] - 1), 1)

    vat = back_calculation[back_calculation["quantity"] == "vat_revenue"].set_index("year")
    two_four = data.vat_2024
    ratio = table["share"]
    full_yield = float(
        table["accounts"].loc[2024] * table["points"].loc[2024] / table["points_full"].loc[2024]
    )
    income_2024 = float(table["income"].loc[2024])
    return {
        "vat_yield_growth_2025": growth("accounts", 2025),
        "vat_gdp_growth_2025": growth("model", 2025),
        "vat_income_growth_2025": growth("income", 2025),
        "vat_yield_growth_2023": growth("accounts", 2023),
        "vat_gdp_growth_2023": growth("model", 2023),
        "vat_income_growth_2023": growth("income", 2023),
        "vat_share_least": format_number(float(ratio.min()) * 100, 3),
        "vat_share_most": format_number(float(ratio.max()) * 100, 3),
        **size_and_sign("vat_share_change", float(ratio.loc[2025] / ratio.loc[2015] - 1) * 100, 1),
        "vat_yield_2024_full": format_number(full_yield),
        "vat_share_2024_full": format_number(full_yield / income_2024 * 100, 3),
        "vat_points_2024": format_number(float(table["points"].loc[2024]), 1),
        "vat_model_2024": format_number(float(vat["model"].loc[2024])),
        "vat_accounts_2024": format_number(float(vat["actual"].loc[2024])),
        "vat_model_growth_2024": _number(
            float(vat["model"].loc[2024] / vat["model"].loc[2023] - 1), 1
        ),
        "vat_accounts_growth_2024": _number(
            float(vat["actual"].loc[2024] / vat["actual"].loc[2023] - 1), 1
        ),
        "vat_deviation_2023": _number(float(vat["deviation"].loc[2023]), 1),
        "vat_deviation_2024": _number(two_four["from_2015"], 1),
        "vat_deviation_2025_one": _number(float(vat["deviation"].loc[2025]), 1),
        "vat_deviation_2025_two": _number(float(vat["deviation"].loc[2025]), 2),
        "vat_deviation_2024_full": _number(two_four["from_2015_full"], 1),
        "vat_below_2023": _number(float(vat["deviation"].loc[2023]) - two_four["from_2015"], 1),
        "vat_below_2025": _number(float(vat["deviation"].loc[2025]) - two_four["from_2015"], 1),
        **size_and_sign("vat_deviation_2024_from_2023", two_four["from_2023"] * 100, 1),
        "vat_deviation_2024_from_2023_full": _number(two_four["from_2023_full"], 1),
        "vat_share_matching_from_2023": format_number(two_four["share_from_2023"], 2),
        "vat_share_matching_from_2015": format_number(two_four["share_from_2015"], 2),
    }


def _income_variables(data: ValidationData) -> dict[str, str]:
    """The structural factor of the accounts and the growth of the income in 2021, in percent.

    The structural factor the accounts show is a diagnosis, not a calibration (Entscheid V-2.4).
    """
    factor = data.structural_factor
    observed, model = factor["observed"], factor["model"]
    return {
        "structural_observed_mean": _number(float(observed.mean())),
        "structural_model_mean": _number(float(model.mean())),
        "structural_observed_least": _number(float(observed.min())),
        "structural_observed_least_year": str(
            int(observed.index[int(observed.to_numpy().argmin())])
        ),
        "structural_observed_most": _number(float(observed.max())),
        "structural_observed_most_year": str(
            int(observed.index[int(observed.to_numpy().argmax())])
        ),
        "structural_model_least": format_number(float(model.min()) * 100, 3),
        "structural_model_most": format_number(float(model.max()) * 100, 3),
        "income_growth_2021_accounts": _number(float(data.income_growth["observed"].loc[2021]), 1),
        "income_growth_2021_model": _number(float(data.income_growth["model"].loc[2021]), 1),
    }


def _back_calculation_variables(back_calculation: pd.DataFrame) -> dict[str, str]:
    """Revenue and expenditure of the back-calculation that the chapter «Validierung» quotes.

    The deviation of the revenue without capital income 2021–2025, without the gap of the
    contributions (2021–2024) and 2023 without the one-off amount of the casino levy in the
    accounts (Entscheid V-2.2), in percent; the years within and outside ±1 percent; the gap of the
    contributions 2021–2024 in percent and Mio. francs; the deviation of the expenditure 2025 by
    item, in percent and Mio. francs, and the largest deviation of the pensions (and the offset of
    the helplessness allowances) in percentage points of the expenditure of the accounts. Runs the
    back-calculation once more (:func:`ahv_model.model.run`).

    Parameters
    ----------
    back_calculation : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.compare_back_calculation`.

    Returns
    -------
    dict[str, str]
        Key of ``docs/_variables.yml`` -> formatted number.
    """

    def item(name: str) -> pd.DataFrame:
        return back_calculation[back_calculation["quantity"] == name].set_index("year")

    revenue, contributions = item("revenue_excl_capital_income"), item("contributions")
    gap = contributions["model"] - contributions["actual"]
    values = {
        f"revenue_deviation_{year}_signed": _number(
            float(revenue["deviation"].loc[year]), 2, signed=True
        )
        for year in range(2021, 2026)
    }
    inside = revenue["within"].astype(bool)
    values["revenue_within"] = str(int(inside.sum()))
    values["revenue_years"] = str(len(revenue))
    values["revenue_outside_years"] = year_ranges(int(year) for year in revenue.index[~inside])
    for year in range(2021, 2025):
        values[f"contributions_deviation_{year}_signed"] = _number(
            float(contributions["deviation"].loc[year]), 2, signed=True
        )
        values.update(size_and_sign(f"contributions_gap_francs_{year}", float(gap.loc[year]), 0))
        without_gap = (revenue["model"].loc[year] - gap.loc[year]) / revenue["actual"].loc[year]
        values[f"revenue_without_gap_{year}_signed"] = _number(
            float(without_gap - 1), 2, signed=True
        )
    one_off = casino_levy_left_out()[2023]
    without_one_off = float(revenue["model"].loc[2023] / (revenue["actual"].loc[2023] - one_off))
    values["revenue_deviation_2023_without_one_off_signed"] = _number(
        without_one_off - 1, 2, signed=True
    )
    yearly = run(back_calculation_inputs(), "actual").yearly
    actual = accounts()
    years = list(range(2016, 2026))
    pensions = (yearly["ordinary_pensions"] - actual["ordinary_pensions"]).loc[years]
    allowances = (yearly["helplessness_allowances"] - actual["helplessness_allowances"]).loc[years]
    expenditure = (yearly["expenditure"] - actual["expenditure"]).loc[years]
    other = expenditure - pensions - allowances
    spent = actual["expenditure"].loc[years]
    largest = int(pensions.index[int((pensions / spent).abs().to_numpy().argmax())])
    values.update(
        {
            "back_pensions_2025_signed": _number(
                float(pensions[2025] / actual["ordinary_pensions"][2025]), 2, signed=True
            ),
            **size_and_sign("back_pensions_2025_mio", float(pensions[2025]), 1),
            **size_and_sign("back_allowances_2025_mio", float(allowances[2025]), 1),
            **size_and_sign("back_other_2025_mio", float(other[2025]), 1),
            "back_expenditure_2025_signed": _number(
                float(expenditure[2025] / spent[2025]), 2, signed=True
            ),
            **size_and_sign("back_expenditure_2025_mio", float(expenditure[2025]), 1),
            "back_pensions_largest_signed": _number(
                float(pensions[largest] / spent[largest]), 2, signed=True
            ),
            "back_pensions_largest_year": str(largest),
            "back_allowances_offset_most_signed": _number(
                float((allowances / spent).loc[2021:2023].max()), 2, signed=True
            ),
        }
    )
    return values


STEP_OF_THE_INCOME = 2021
"""The year in which the AHV income of the accounts jumps (Entscheid V-2.4)."""


def _rolling_contribution_variables(rolling: pd.DataFrame) -> dict[str, str]:
    """The errors of the contributions in the rolling back-calculation, by horizon and by year.

    In percent, with sign: the mean over the runs after 1, 3 and 5 years; after 3 years the run that
    crosses the step of the income 2021 and the mean of the others; the mean over the runs by target
    year; and the drift test of the run from 2015 (:func:`contribution_drift`) in percentage points
    per year (Entscheid V-2.5).

    Parameters
    ----------
    rolling : pandas.DataFrame
        Result of :func:`ahv_model.back_calculation.rolling_back_calculation`.

    Returns
    -------
    dict[str, str]
        Key of ``docs/_variables.yml`` -> formatted number.
    """
    rows = rolling[rolling["quantity"] == "contributions"]
    values = {}
    for horizon in (1, 3, 5):
        mean = float(rows.loc[rows["horizon"] == horizon, "deviation"].mean())
        values[f"rolling_contributions_{horizon}_signed"] = _number(mean, 2, signed=True)
    three = rows[rows["horizon"] == 3]
    crosses = (three["start_year"] < STEP_OF_THE_INCOME) & (three["year"] >= STEP_OF_THE_INCOME)
    crossing = three[crosses]
    values["rolling_contributions_3_crossing_start"] = str(int(crossing["start_year"].iloc[0]))
    values["rolling_contributions_3_crossing_count"] = str(len(crossing))
    values["rolling_contributions_3_crossing_signed"] = _number(
        float(crossing["deviation"].mean()), 2, signed=True
    )
    values["rolling_contributions_3_others_signed"] = _number(
        float(three.loc[~crosses, "deviation"].mean()), 2, signed=True
    )
    for year, error in rows.groupby("year")["deviation"].mean().items():
        values[f"rolling_contributions_in_{year}_signed"] = _number(float(error), 2, signed=True)
    drift = contribution_drift(back_calculation_inputs())
    values["contribution_drift_signed"] = format_signed(drift.mean, 3)
    values["contribution_drift_error"] = format_number(drift.standard_error, 2)
    return values


VAT_LAPSE_FILE = "alternative_ohne_mwst_ab_2036.yaml"
"""Scenario file without the VAT after 2035 (Entscheid D-1.4): its rows in
:func:`ahv_model.finance_comparison.alternatives_after_comparison`."""


def finance_variables(parameters: ResolvedParameters, data: FinanceData) -> str:
    """Numbers of module D and of the comparison with the BSV for the text of the report.

    A number of percent carries no unit: the text says «Prozent». Numbers that can take either
    sign (differences, deviations, slopes, results) carry ``+`` or ``−``, or stand once without the
    sign and once with it (:func:`ahv_model.docs_claims.size_and_sign`); the format of each key
    stands in the code. The fund is the fund of the base case in percent of the expenditure of the
    year, unless the key says «bfs» (start with the population of the BFS scenario, the start of
    the comparison with the BSV). The side calculations are not part of the model; each docstring
    says what they compute.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.
    data : FinanceData
        The comparisons of :func:`compute_finance_data`.

    Returns
    -------
    str
        YAML text, the block ``finance`` of ``docs/_variables.yml``, read with
        ``{{< var finance.… >}}``.
    """
    values: dict[str, str] = {}
    values.update(_base_year_variables(data.yearly))
    values.update(_investment_variables(data))
    values.update(_fund_variables(data))
    values.update(_alternative_variables(data))
    values.update(_reconstruction_variables(data))
    values.update(_december_variables(parameters, data.yearly))
    values.update(_december_ratio_variables())
    values.update(_contribution_factor_rolling_variables(data.rolling))
    values.update(_negative_fund_variables(parameters, data.yearly))
    values.update(_scenario_expenditure_variables())
    return variables_block("finance", values)


def _base_year_variables(yearly: pd.DataFrame) -> dict[str, str]:
    """Amounts of the base year that the section «Einnahmen» and «Rechnung und Fonds» quote.

    They are the start values of the run (from the operating account 2025), in million francs:
    federal contribution and expenditure (Entscheid D-1.1), VAT, its points and the yield of one
    point (Entscheid D-1.2), fund and debt of the IV at the end of the year (Entscheid D-2.1).
    """

    def amount(column: str, decimals: int = 2) -> str:
        return format_number(float(yearly[column].iloc[0]), decimals)

    return {
        "federal_2025": amount("federal_contribution"),
        "expenditure_2025": amount("expenditure"),
        "vat_2025": amount("vat_revenue"),
        "vat_points_2025": amount("vat_points_for_ahv", 1),
        "vat_yield_2025": amount("vat_yield_per_point", 1),
        "fund_2025": amount("fund"),
        "iv_debt_2025": amount("iv_debt", 1),
    }


def _investment_variables(data: FinanceData) -> dict[str, str]:
    """The formula of the investment result on the numbers of the BSV (Entscheid D-2.3).

    Per scenario, million francs: the fund 2040 of the BSV carried forward with its pay-as-you-go
    results and the formula of the model, minus its own fund (signed), and the largest rest of the
    formula in a year 2026–2035; for the base case also the largest rest of the form with two
    values fitted to the tables of the BSV.
    """
    fitted = data.investment_fits["base"]["largest_rest_alternative"]
    return {
        **{
            f"investment_fund_2040_{scenario}": format_signed(gap, 0)
            for scenario, gap in data.investment_fund_gaps.items()
        },
        **{
            f"investment_rest_{scenario}": format_number(fit["largest_rest_model"], 1)
            for scenario, fit in data.investment_fits.items()
        },
        "investment_rest_fitted_base": format_number(fitted, 1),
    }


def _fund_variables(data: FinanceData) -> dict[str, str]:
    """The fund 2040 in the base case and against the BSV, with both starts.

    Also the fund 2130 of the base case, the counts of :func:`_threshold_counts` and the causes of
    the gap of the fund in 2040 (Entscheid D-4.4), in percentage points of the expenditure of the
    BSV.
    """
    ratio = data.yearly["fund_ratio"]
    bfs = _of_quantity(data.bsv, "fund", BSV_CURRENT_PRICES)
    observed = _of_quantity(data.bsv_observed, "fund", BSV_CURRENT_PRICES)
    return {
        "fund_ratio_2040": format_number(float(ratio.loc[2040]), 1),
        "fund_ratio_2130": format_number(float(ratio.loc[2130]), 1),
        "fund_bfs_2040_bn": format_number(float(bfs["model"].loc[2040]) / 1000, 1),
        "fund_gap_observed_2040": _number(float(observed["deviation"].loc[2040]), 1),
        "fund_within_bfs": str(int(bfs["within"].sum())),
        "fund_within_observed": str(int(observed["within"].sum())),
        **_threshold_counts(data),
        **{
            f"cause_{cause}_2040_signed": format_signed(float(data.causes[cause].loc[2040]), 2)
            for cause in CAUSES
        },
    }


def _alternative_variables(data: FinanceData) -> dict[str, str]:
    """The fund under the lapse of the VAT after 2035, and the range of all alternatives 2130.

    Fund in percent of the expenditure, difference to the base case in percentage points
    (Entscheid D-1.4).
    """
    lines = data.alternatives[data.alternatives["file"] == VAT_LAPSE_FILE].set_index("year")
    last = data.alternatives[data.alternatives["year"] == data.alternatives["year"].max()]
    return {
        "alternatives_fund_least_2130": format_number(float(last["fund_ratio"].min()), 1),
        "alternatives_fund_most_2130": format_number(float(last["fund_ratio"].max()), 1),
        "vat_lapse_fund_2040": format_number(float(lines["fund_ratio"].loc[2040]), 1),
        "vat_lapse_difference_2040": format_signed(float(lines["difference"].loc[2040]), 1),
        "vat_lapse_fund_2130": format_number(float(lines["fund_ratio"].loc[2130]), 1),
    }


def _reconstruction_variables(data: FinanceData) -> dict[str, str]:
    """How many combinations hold and how far the BSV reconstruction uses the threshold of the fund.

    Without a reconstruction it is the best attempt of the full grid, the one with the smallest
    largest use of a threshold; the use is the largest deviation divided by the threshold
    (Entscheid D-4.5).
    """
    attempts = data.reconstruction.attempts
    shown = data.reconstruction.chosen or best_attempt(attempts)
    return {
        "reconstruction_holding": str(sum(a.holds for a in attempts)),
        "reconstruction_fund_current": format_number(
            float(shown.usage[("fund", BSV_CURRENT_PRICES)]), 2
        ),
        "reconstruction_fund_2025": format_number(float(shown.usage[("fund", BSV_PRICE_BASIS)]), 2),
    }


def december_alternative(parameters: ResolvedParameters) -> pd.DataFrame:
    """The base case with the stock of December for the whole year, as the BSV counts.

    A run of the model with :data:`ahv_model.reference_age_effect.COUNT_OF_THE_BSV`: pensions and
    labour volume of a year follow the end of the year instead of the mean of two year ends, and
    the calibration factor of the pensions is the one that meets the accounts 2025 with this rule.
    Both rules stand with their effect in the report (Entscheid C-5.8; chapter «Unklarheiten und
    Streitpunkte», section «Streitpunkt: Renten eines Jahres aus dem Dezemberbestand oder dem
    Jahresmittel»).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.

    Returns
    -------
    pandas.DataFrame
        The yearly table of the alternative run, observed start.
    """
    count = {name: np.full(len(parameters.years), v) for name, v in COUNT_OF_THE_BSV.items()}
    return run(replace(parameters, values={**parameters.values, **count})).yearly


def _december_variables(parameters: ResolvedParameters, yearly: pd.DataFrame) -> dict[str, str]:
    """Effect of the stock of December for the whole year (:func:`december_alternative`).

    Against the base case: the expenditure in percent and the fund in points of the expenditure in
    2040, 2070 and 2130, the last of the first years in which the expenditure is higher and the
    largest of these differences with its year; the calibration factor of the alternative; and the
    real growth of the stock of pensions of the base case in percent (Entscheid C-5.8).
    """
    alternative = december_alternative(parameters)
    expenditure = ((alternative["expenditure"] / yearly["expenditure"] - 1) * 100).loc[2026:]
    fund = alternative["fund_ratio"] - yearly["fund_ratio"]
    growth = (yearly["ordinary_pensions"] / yearly["minimum_pension"]).pct_change() * 100
    values = {
        "december_factor": format_number(COUNT_OF_THE_BSV["pension_calibration"], 6),
        "december_higher_last": str(int(expenditure[expenditure > 0].index.max())),
        "december_expenditure_most_signed": format_signed(float(expenditure.max()), 1),
        "december_expenditure_most_year": str(int(expenditure.index[int(expenditure.argmax())])),
    }
    for year in (2040, 2070, 2130):
        change = float(expenditure.loc[year])
        values.update(size_and_sign(f"december_expenditure_{year}", change, 1))
        values.update(size_and_sign(f"december_fund_{year}", float(fund.loc[year]), 1))
        values[f"stock_growth_{year}"] = format_number(float(growth.loc[year]), 2)
    return values


def _december_ratio_variables() -> dict[str, str]:
    """Range and slope of the ratios of :func:`ahv_model.back_calculation.december_ratios`.

    The booked pensions against the two ways of turning the stock into a year, old accounting
    2016–2024, and the values of 2025 (new accounting); ratios without unit, the real growth of
    the stock in percent per year. The slope is the one of the least-squares line of the ratio
    over the real growth of the stock (as a share), with its standard error. Were the booked
    pensions one of the two ways times a fixed factor, the slope of that way would be 0 and that
    of the other ±0.5 (Entscheid C-5.1).
    """
    december = december_ratios()
    old = december.loc[december["december_old"].notna()]
    growth = old["stock_growth"].to_numpy()
    values = {
        "december_growth_min": format_number(float(growth.min()) * 100, 1),
        "december_growth_max": format_number(float(growth.max()) * 100, 1),
    }
    for name in ("december", "mean"):
        ratio = old[f"{name}_old"].to_numpy()
        (slope, _), covariance = np.polyfit(growth, ratio, 1, cov=True)
        values[f"ratio_{name}_min"] = format_number(float(ratio.min()), 4)
        values[f"ratio_{name}_max"] = format_number(float(ratio.max()), 4)
        values[f"ratio_{name}_slope"] = format_signed(float(slope), 2)
        values[f"ratio_{name}_slope_error"] = format_number(float(np.sqrt(covariance[0, 0])), 2)
        latest = december[f"{name}_new"].to_numpy(dtype=float)[-1]  # 2025
        values[f"ratio_{name}_2025"] = format_number(float(latest), 4)
    return values


def _contribution_factor_rolling_variables(base: pd.DataFrame) -> dict[str, str]:
    """The rolling back-calculation with the calibration factor of the contributions and at 1.

    Errors of the contributions over all runs and years (mean, mean absolute, largest absolute,
    in percent), the number of runs and of errors, the number of runs in which the factor 1 and in
    which the factor of the base case meets the contributions better on average, and the number of
    errors of the revenue without capital income outside ±1 percent, the threshold of the
    back-calculation (Entscheid B-4.3: the past does not decide between the two). ``base`` is the
    rolling back-calculation of the base case
    (:func:`ahv_model.back_calculation.rolling_back_calculation`); the run at 1 is computed here.
    """
    values: dict[str, str] = {}
    better: dict[str, pd.Series] = {}
    for key, rolling in (
        ("base", base),
        ("one", rolling_back_calculation({"contribution_calibration": 1.0})),
    ):
        rows = rolling[rolling["quantity"] == "contributions"]
        errors = rows["deviation"] * 100
        values[f"rolling_contributions_{key}_mean"] = format_signed(float(errors.mean()), 2)
        values[f"rolling_contributions_{key}_mean_abs"] = format_number(
            float(errors.abs().mean()), 2
        )
        values[f"rolling_contributions_{key}_max_abs"] = format_number(float(errors.abs().max()), 2)
        better[key] = errors.abs().groupby(rows["start_year"]).mean()
        revenue = rolling[rolling["quantity"] == "revenue_excl_capital_income"]
        values[f"rolling_revenue_{key}_outside"] = str(int((~revenue["within"].astype(bool)).sum()))
        values["rolling_errors"] = str(len(errors))
        values["rolling_runs"] = str(len(better[key]))
    values["rolling_contributions_one_better_runs"] = str(
        int((better["one"] < better["base"]).sum())
    )
    values["rolling_contributions_base_better_runs"] = str(
        int((better["base"] < better["one"]).sum())
    )
    return values


NEGATIVE_FUND_RATES = {"efv": 0.014, "none": 0.0, "three": 0.03, "four": 0.04}
"""Real rates on a debt of the fund the chapter shows, share per year: the real rate of the EFV
(1.4 instead of 2 percent), no real rate at all, and 3 and 4 percent (Entscheid D-2.5)."""

LOWER_WAGE_WEIGHT = 0.25
"""Weight of the wages in the pension index of the run that shows what it does to the fund, from
2030 on (0.5 by law, Entscheid C-4.2)."""


def _negative_fund_variables(
    parameters: ResolvedParameters, yearly: pd.DataFrame
) -> dict[str, str]:
    """The negative fund of the base case and what the interest on it alone does (Entscheid D-2.5).

    The first year with interest on a debt instead of a return, the years that end without money in
    the fund (Entscheid D-2.1), the years with a negative fund, the investment result of 2090 and
    2100 in percent of the expenditure (the interest the fund pays on its debt,
    @eq-anlageergebnis-negativ), the pay-as-you-go result 2100 in percent of the expenditure and the
    first year from which it stays positive, the lowest fund with its year, and the fund in percent
    of the expenditure in 2070, 2100 and 2130 in the base case and with the rates of
    :data:`NEGATIVE_FUND_RATES` (one run each, with their lowest fund). For the section «Zerlegung
    und Wertung» also how far the pension index falls behind the wage index from 2025 to 2130, in
    percent, the fund 2070 with :data:`LOWER_WAGE_WEIGHT`, and the fund 2130 without the structural
    factor and with pensions that follow the wages in full, both from 2041 on.
    """
    used_up = yearly.index[indicators.used_up(yearly[indicators.USED_UP_COLUMN].to_numpy())]
    negative = yearly.index[yearly["fund"] < 0]
    share = yearly["investment_result"] / yearly["expenditure"] * 100
    deficit = yearly.index[yearly["pay_as_you_go_result"] <= 0]
    behind = (yearly["pension_index"] / yearly["wage_index"]).iloc[[0, -1]].to_numpy()
    span = len(yearly) - 1

    def fund_with(first: int, value: float, *names: str) -> pd.Series:
        """Fund in percent of the expenditure with parameters on a value from a year on."""
        changed = {
            name: np.where(parameters.years >= first, value, parameters.values[name])
            for name in names
        }
        other = replace(parameters, values={**parameters.values, **changed})
        return run(other).yearly["fund_ratio"]

    weight = "pension_index_wage_weight"
    structure = ("structural_factor_men", "structural_factor_women")
    values = {
        "debt_interest_first": str(landmarks(yearly)["fund_debt_interest_first"]),
        "fund_lowest": format_signed(float(yearly["fund_ratio"].min()), 0),
        "fund_lowest_year": str(int(yearly.index[int(yearly["fund_ratio"].argmin())])),
        "result_positive_from": str(int(deficit.max()) + 1),
        **size_and_sign("index_behind_wages_2130", float(behind[1] / behind[0] - 1) * 100, 0),
        **size_and_sign(
            "index_behind_wages_yearly", float((behind[1] / behind[0]) ** (1 / span) - 1) * 100, 1
        ),
        "wage_weight_25_fund_2070": format_signed(
            float(fund_with(2030, LOWER_WAGE_WEIGHT, weight).loc[2070]), 0
        ),
        "wages_only_fund_2130": format_signed(float(fund_with(2041, 1.0, weight).loc[2130]), 0),
        "no_structure_fund_2130": format_signed(
            float(fund_with(2041, 0.0, *structure).loc[2130]), 0
        ),
        "used_up_first": str(int(used_up.min())),
        "used_up_last": str(int(used_up.max())),
        "used_up_years": str(len(used_up)),
        "negative_fund_first": str(int(negative.min())),
        "negative_fund_last": str(int(negative.max())),
        "negative_fund_years": str(len(negative)),
        "debt_interest_2090": format_number(float(-share.loc[2090]), 1),
        "debt_interest_2100": format_number(float(-share.loc[2100]), 1),
        "result_share_2100": format_signed(
            float(yearly["pay_as_you_go_result"].loc[2100] / yearly["expenditure"].loc[2100]) * 100,
            1,
        ),
    }
    for key, rate in NEGATIVE_FUND_RATES.items():
        rates = {"fund_debt_real_interest": np.full(len(parameters.years), rate)}
        other = run(replace(parameters, values={**parameters.values, **rates})).yearly
        for year in (2070, 2100, 2130):
            values[f"negative_fund_{key}_{year}"] = format_signed(
                float(other["fund_ratio"].loc[year]), 0
            )
        values[f"negative_fund_{key}_lowest"] = format_signed(float(other["fund_ratio"].min()), 0)
        values[f"negative_fund_{key}_lowest_year"] = str(
            int(other.index[int(other["fund_ratio"].argmin())])
        )
    for year in (2070, 2100, 2130):
        values[f"negative_fund_base_{year}"] = format_signed(
            float(yearly["fund_ratio"].loc[year]), 0
        )
    return values


def _scenario_expenditure_variables() -> dict[str, str]:
    """Expenditure 2040 of the three scenarios, model and BSV, in Mio. francs at current prices.

    The scenarios «low» and «high» of the model are pure BFS scenarios (Entscheid L-1.1); those
    of the BSV combine the population with other mean pensions, so its expenditure lies close
    together in all three (chapter «Unklarheiten und Streitpunkte», section «Streitpunkt:
    Szenarien «tief» und «hoch» anders gebaut als beim BSV»). The model starts with the
    population of the BFS scenario, as for the comparison with the BSV (Entscheid D-4.2).
    """
    values: dict[str, str] = {}
    for scenario in ("low", "base", "high"):
        yearly = run(load_inputs(scenario), START_FOR_BSV).yearly
        values[f"expenditure_2040_{scenario}"] = format_number(
            float(yearly["expenditure"].loc[2040])
        )
        reference = bsv_table("expenditure", scenario, BSV_CURRENT_PRICES)
        values[f"bsv_expenditure_2040_{scenario}"] = format_number(float(reference.loc[2040]))
    return values


def _threshold_counts(data: FinanceData) -> dict[str, str]:
    """Years within the threshold and the largest deviation, per quantity against the BSV.

    For the revenue without capital income and the pay-as-you-go result, start with the
    population of the BFS scenario, current prices; the largest deviation in percent (of the
    reference or of the expenditure of the BSV, as the threshold measures it) with its year. The
    revenue also at prices of 2025 (``revenue_within_bfs_2025_prices``), and the number of years
    compared (``threshold_years``).
    """
    values: dict[str, str] = {}
    for quantity, key in (
        ("revenue_excl_capital_income", "revenue"),
        ("pay_as_you_go_result", "result"),
    ):
        rows = _of_quantity(data.bsv, quantity, BSV_CURRENT_PRICES)
        deviation = rows["deviation"].astype(float)
        worst = int(rows["year"].to_numpy()[int(np.argmax(deviation.abs().to_numpy()))])
        values[f"{key}_within_bfs"] = str(int(rows["within"].sum()))
        values[f"{key}_largest_bfs"] = format_signed(float(deviation.loc[worst]) * 100, 2)
        values[f"{key}_largest_year_bfs"] = str(worst)
    revenue_2025 = _of_quantity(data.bsv, "revenue_excl_capital_income", BSV_PRICE_BASIS)
    values["revenue_within_bfs_2025_prices"] = str(int(revenue_2025["within"].sum()))
    values["threshold_years"] = str(len(_of_quantity(data.bsv, "fund", BSV_CURRENT_PRICES)))
    return values
