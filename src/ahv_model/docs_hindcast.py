"""Tables, chart and numbers of the test against the past in the method report.

The chapter «Validierung», section «Prüfung an der Vergangenheit», shows them; the chapter
«Unklarheiten und Streitpunkte», section «Prüfung an der Vergangenheit: Schwellen b1 und b3
verfehlt», cites the numbers. The decisions are V-3.1 to V-3.13 (test b) and V-4.1 (test c).

Reads the results of :mod:`ahv_model.hindcast` and the side calculations of
``scripts/vergangenheit_nebenrechnungen.py`` (:data:`SIDE_FILE`); the texts stand in the catalogue
(``src/ahv_model/texts/de.yaml``, keys ``hindcast_…``). ``uv run ahv vergangenheit`` prints the
same tables, ``uv run ahv build-docs`` writes them to ``docs/_generated/hindcast-*.md`` and the
numbers of the text to ``docs/_variables.yml`` (block ``hindcast``).

The verdicts are those of the run of the plan. The run with the rule of the minimum pension of the
base case stands beside it and changes no verdict (Entscheid V-3.12).
"""

from __future__ import annotations

import math
from collections.abc import Hashable
from dataclasses import dataclass, replace
from typing import Any

import numpy as np
import pandas as pd
import plotly.graph_objects as go

from ahv_model import paths
from ahv_model.back_calculation import fixed_effects_slope
from ahv_model.docs_build import (
    format_number,
    format_percent,
    format_signed,
    variables_block,
    yes_or_bold_no,
)
from ahv_model.hindcast import (
    GROUPS,
    GROWTH_YEARS,
    TREND_PARAMETERS,
    ResultOfTestC,
    ThresholdResult,
    accounting_breaks,
    actual_at,
    check_threshold,
    decomposition,
    error_statistics,
    errors_of_test_b,
    fund_split,
    hindcast_inputs,
    hindcast_tables,
    load_plan,
    model_forecast,
    new_pension_levels,
    plan_run_of_test_c,
    real_growth,
    rule_against_ordinances,
    run_test_c,
    scenario_file,
    trends_until,
)
from ahv_model.hindcast import Plan as HindcastPlan
from ahv_model.model import load_inputs
from ahv_model.parameters import ParameterError
from ahv_model.texts import text
from ahv_model.yaml_io import read_yaml

QUANTITY_LABELS = {
    "expenditure": text("hindcast_quantity_expenditure"),
    "revenue_excl_capital_income": text("hindcast_quantity_revenue"),
    "pay_as_you_go_result": text("hindcast_quantity_pay_as_you_go"),
    "fund": text("hindcast_quantity_fund"),
}
"""Quantity of test b -> its label in the tables, in this order."""
SOURCE_LABELS = {
    ("model", "then"): text("hindcast_source_model_then"),
    ("model", "later"): text("hindcast_source_model_later"),
    ("bsv", "then"): text("hindcast_source_bsv"),
}
"""(source, law) of a forecast -> its label: the model under the law of then (i) and under the law
of the base case (ii), and the main series of the BSV version (Entscheid V-3.3)."""
COMPONENT_LABELS = {
    "law": text("hindcast_component_law"),
    "population": text("hindcast_component_population"),
    "inflation": text("hindcast_component_inflation"),
    "wages": text("hindcast_component_wages"),
    "minimum_pension": text("hindcast_component_minimum_pension"),
    "trends": text("hindcast_component_trends"),
    "back_calculation": text("hindcast_component_back_calculation"),
    "total": text("hindcast_component_total"),
}
"""Component of the decomposition -> its label, in the order of the tables (Entscheid V-3.13)."""
C_COLUMN_LABELS = {
    "model": text("hindcast_c_model"),
    "thirteenth_mechanics": text("hindcast_c_thirteenth_variant"),
    "wage_after_2028": text("hindcast_c_wage_variant"),
    "trends_2026": text("hindcast_c_trend_variant"),
    "before_correction": text("hindcast_c_before"),
    "corrected": text("hindcast_c_corrected"),
}
"""Column of test c -> its label: the main run, the three variants of the plan and the BSV
versions of 22.5.2024 and 16.9.2024, in this order (Entscheid V-4.1)."""
REFORM_LABELS = {
    "staf": text("hindcast_reform_staf"),
    "ahv21": text("hindcast_reform_ahv21"),
    "egmr_widowers": text("hindcast_reform_egmr_widowers"),
}
"""Id of a reform of the plan -> its label in the column of the law of then (Entscheid V-3.3)."""
SEX_LABELS = {"men": text("hindcast_sex_men"), "women": text("hindcast_sex_women")}
"""Sex in the model -> its label."""
PRICE_LABELS = {
    "vintage": text("hindcast_prices_vintage"),
    "current": text("hindcast_prices_current"),
}
"""Price basis -> its label: the prices of the version or current prices (Entscheid V-3.11)."""
BY_YEAR_QUANTITIES = ("expenditure", "revenue_excl_capital_income", "pay_as_you_go_result", "fund")
"""The quantities of the table of every error by start year and target year, in this order."""
CHART_COLOURS = {
    ("model", "then"): "#f47230",
    ("model", "later"): "#191919",
    ("bsv", "then"): "#257de0",
}
"""(source, law) of a forecast -> the colour of its line in the chart of the errors by horizon."""


@dataclass(frozen=True)
class HindcastData:
    """Everything the section «Prüfung an der Vergangenheit» shows, computed once.

    :func:`compute_hindcast_data` fills it; ``uv run ahv vergangenheit`` and ``uv run ahv
    build-docs`` read it. The verdicts are those of the run of the plan; the fields that end in
    ``_base_rule`` and ``rule_of_base_case`` hold the run with the rule of the minimum pension of
    the base case, which stands beside it (Entscheid V-3.12).

    Attributes
    ----------
    plan : ahv_model.hindcast.Plan
        The test plan.
    errors : pandas.DataFrame
        The errors of test b (:func:`ahv_model.hindcast.errors_of_test_b`): one row per source,
        start year, law, price basis, quantity and year, ``error`` as a share (@eq-fehler).
    statistics : pandas.DataFrame
        Mean, mean absolute and largest error by horizon
        (:func:`ahv_model.hindcast.error_statistics`), as shares.
    thresholds : list of ThresholdResult
        The verdicts on b1 to b3, prices of the version, as the plan judges (Entscheid V-3.11).
    thresholds_current : list of ThresholdResult
        The same thresholds at current prices, for information (Entscheid V-3.11).
    thresholds_trends_2026 : list of ThresholdResult
        The same thresholds with the trends of the base case (knowledge of 2026), for information
        (Entscheid V-3.7).
    decomposition : pandas.DataFrame
        The decomposition of every start year (:func:`ahv_model.hindcast.decomposition`,
        @eq-zerlegung, Entscheid V-3.13).
    fund_split : dict
        Start year -> the error of the fund under the law of the base case split into its sources
        (:func:`ahv_model.hindcast.fund_split`, @eq-fonds-zerlegung), million francs at current
        prices.
    test_c : ResultOfTestC
        Test c (Entscheid V-4.1).
    new_pensions : pandas.DataFrame
        Check c3: the level of the new pensions of test a against the statistics, in minimum
        pensions (:func:`ahv_model.hindcast.new_pension_levels`).
    thresholds_base_rule : list of ThresholdResult
        The verdicts with the rule of the minimum pension of the base case, beside the plan
        (Entscheid V-3.12).
    thresholds_current_base_rule : list of ThresholdResult
        The same at current prices.
    test_c_base_rule : ResultOfTestC
        Test c with the rule of the base case.
    rule_of_plan : pandas.DataFrame
        The minimum pension by the rule against the ordinances, run of the plan, francs per month
        (:func:`ahv_model.hindcast.rule_against_ordinances`).
    rule_of_base_case : pandas.DataFrame
        The same with the rule of the base case.
    """

    plan: HindcastPlan
    errors: pd.DataFrame
    statistics: pd.DataFrame
    thresholds: list[ThresholdResult]
    thresholds_current: list[ThresholdResult]
    thresholds_trends_2026: list[ThresholdResult]
    decomposition: pd.DataFrame
    fund_split: dict[int, pd.DataFrame]
    test_c: ResultOfTestC
    new_pensions: pd.DataFrame
    thresholds_base_rule: list[ThresholdResult]
    thresholds_current_base_rule: list[ThresholdResult]
    test_c_base_rule: ResultOfTestC
    rule_of_plan: pd.DataFrame
    rule_of_base_case: pd.DataFrame


def compute_hindcast_data() -> HindcastData:
    """Run test b, test c and the check of the new pensions (c3) as the plan says.

    Every table shows the run of the plan: the verdicts stand for it. The verdicts and test c with
    the rule of the minimum pension of the base case (``index_from="last_ordinance"``) stand
    beside it, with the rule of the minimum pension against the ordinances in both
    (Entscheid V-3.12, Urteile zu den Schwellen b1 bis b3). The thresholds are also judged at
    current prices (Entscheid V-3.11) and with the trends of the base case (Entscheid V-3.7), both
    for information. The error of the fund is split without a run, under the law of the base case
    and at current prices (Entscheid V-3.10). The plan is ``validation/vergangenheit.yaml``.

    Returns
    -------
    HindcastData
        Every result the section «Prüfung an der Vergangenheit» and ``uv run ahv vergangenheit``
        show.
    """
    plan = load_plan()
    base_rule = replace(plan, index_from="last_ordinance")
    table = errors_of_test_b(plan)
    thresholds = [check_threshold(threshold, table) for threshold in plan.thresholds]
    thresholds_current = [
        check_threshold(replace(threshold, price_basis="current"), table)
        for threshold in plan.thresholds
    ]
    with_trends_2026 = errors_of_test_b(plan, frozenset({"trends"}))
    thresholds_trends_2026 = [
        check_threshold(threshold, with_trends_2026) for threshold in plan.thresholds
    ]
    parts = pd.concat(
        [decomposition(plan_run, plan) for plan_run in plan.runs],
        ignore_index=True,
    )
    splits = {}
    for plan_run in plan.runs:
        parameters = hindcast_inputs(plan_run, plan, "later", last_year=plan.last_actual_year)
        forecast = model_forecast(parameters, plan_run.start_year)
        current = forecast["current"]
        years = [y for y in current.index if plan_run.start_year < y <= plan.last_actual_year]
        actual = actual_at("current", plan_run.start_year).loc[years]
        joined = current.loc[years].join(actual.add_suffix("_actual"))
        splits[plan_run.start_year] = fund_split(joined)
    beside = errors_of_test_b(base_rule)
    return HindcastData(
        plan=plan,
        errors=table,
        statistics=error_statistics(table, plan.horizons),
        thresholds=thresholds,
        thresholds_current=thresholds_current,
        thresholds_trends_2026=thresholds_trends_2026,
        decomposition=parts,
        fund_split=splits,
        test_c=run_test_c(plan),
        new_pensions=new_pension_levels(plan),
        thresholds_base_rule=[check_threshold(threshold, beside) for threshold in plan.thresholds],
        thresholds_current_base_rule=[
            check_threshold(replace(threshold, price_basis="current"), beside)
            for threshold in plan.thresholds
        ],
        test_c_base_rule=run_test_c(base_rule),
        rule_of_plan=rule_against_ordinances(plan),
        rule_of_base_case=rule_against_ordinances(base_rule),
    )


def _table(header: list[str], rows: list[list[str]], text_columns: int = 1) -> str:
    """A pipe table; the first ``text_columns`` columns are left-aligned."""
    align = ["---" if i < text_columns else "---:" for i in range(len(header))]
    lines = ["| " + " | ".join(header) + " |", "|" + "|".join(align) + "|"]
    lines += ["| " + " | ".join(cells) + " |" for cells in rows]
    return "\n".join(lines)


def _percent(share: float, decimals: int = 1) -> str:
    """A share as signed percent (``+1,2 %``); ``–`` if it is not a number."""
    return "–" if math.isnan(share) else format_percent(share, decimals)


def swiss_date(iso: str) -> str:
    """A date in the Swiss form, without leading zeros: ``2016-06-16`` -> ``16.6.2016``.

    Parameters
    ----------
    iso : str
        A date ``YYYY-MM-DD`` (a cut-off date or the date of a BSV version in the plan).

    Returns
    -------
    str
        The date as ``D.M.YYYY``.
    """
    year, month, day = (int(part) for part in iso.split("-"))
    return f"{day}.{month}.{year}"


def plan_table(plan: HindcastPlan) -> str:
    """The start years of test b with their vintages and the cut-off date, as the plan fixes them.

    One row per start year (Entscheid V-3.1): the cut-off date of the knowledge, the date of the
    BSV version and not the end of the start year (Entscheid V-3.2); whether the plan requires the
    start year; the BFS vintage, the BSV version and its price basis; the reforms of the law of
    then (Entscheid V-3.3). The last row is test c, which has the same kind of knowledge
    (Entscheid V-4.1). Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-plan.md``), and printed by ``uv run ahv vergangenheit``.

    Parameters
    ----------
    plan : ahv_model.hindcast.Plan
        The test plan.

    Returns
    -------
    str
        A Markdown table with a note.
    """
    runs = [*plan.runs, plan_run_of_test_c(plan)]
    rows = [
        [
            text("hindcast_plan_row_c", start=run.start_year)
            if position == len(plan.runs)
            else str(run.start_year),
            swiss_date(run.knowledge),
            text("hindcast_required") if run.required else text("hindcast_optional"),
            str(run.bfs_vintage),
            swiss_date(run.bsv_vintage) if "-" in run.bsv_vintage else run.bsv_vintage,
            str(run.price_basis_year),
            ", ".join(REFORM_LABELS[reform] for reform in run.law_then)
            or text("hindcast_law_none"),
        ]
        for position, run in enumerate(runs)
    ]
    header = [
        text("hindcast_column_start_year"),
        text("hindcast_column_knowledge"),
        text("hindcast_column_required"),
        text("hindcast_column_bfs"),
        text("hindcast_column_bsv"),
        text("hindcast_column_price_basis"),
        text("hindcast_column_law_then"),
    ]
    return _table(header, rows, 7) + "\n\n" + text("hindcast_plan_note") + "\n"


def _threshold_detail(result: ThresholdResult) -> str:
    """The cell «Ergebnis» of one threshold of test b.

    Count and largest error, or per horizon the mean absolute errors of the model and the BSV
    against the limit (b3, @eq-b3).
    """
    threshold = result.threshold
    if threshold.statistic == "every_error":
        frame = result.rows
        worst = frame.iloc[int(np.argmax(frame["error"].abs().to_numpy()))]
        detail = text(
            "hindcast_every_error_detail",
            count=len(frame),
            outside=int((~frame["within"]).sum()),
            largest=_percent(float(worst["error"]), 2),
            start=int(worst["start_year"]),
            year=int(worst["year"]),
        )
        if result.passed_without_separate_years is not None:
            detail += " " + text(
                "hindcast_without_separate_years",
                years=f"{threshold.separate_years[0]}–{threshold.separate_years[-1]}",
                verdict=yes_or_bold_no(result.passed_without_separate_years),
            )
        return detail
    return "; ".join(
        text(
            "hindcast_mean_absolute_detail",
            horizon=int(line["horizon"]),
            model=_percent(float(line["model"]), 2).lstrip("+"),
            bsv=_percent(float(line["bsv"]), 2).lstrip("+"),
            limit=_percent(float(line["limit"]), 2).lstrip("+"),
            verdict=yes_or_bold_no(bool(line["within"])),
        )
        for line in result.rows.to_dict(orient="records")
    )


def thresholds_table(data: HindcastData) -> str:
    """The result of every threshold of test b and of the check c2 of test c.

    Rows: b1 to b3 of the run of the plan, whose verdicts hold (Entscheid V-3.12; b3 by @eq-b3);
    c2 with the expenditure of the last year and the real growth of test c (@eq-c2,
    Entscheid V-4.1). Below the thresholds of the plan, the same thresholds at current prices, for
    information: the plan judges in the prices of the version (Entscheid V-3.11, Lesart der
    Schwellen). Then the same thresholds with the trends of the base case, for information
    (Entscheid V-3.7). Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-thresholds.md``), and printed by ``uv run ahv vergangenheit``.

    Parameters
    ----------
    data : HindcastData
        The results (:func:`compute_hindcast_data`).

    Returns
    -------
    str
        A Markdown table with the columns «Schwelle», «Wortlaut (vorab festgelegt)», «eingehalten»
        and «Ergebnis»; errors in percent, expenditure in million francs.
    """
    rows = [
        [
            result.threshold.id,
            result.threshold.wording,
            yes_or_bold_no(result.passed),
            _threshold_detail(result),
        ]
        for result in data.thresholds
    ]
    checks = data.test_c.checks
    rows.append(
        [
            "c2",
            text("hindcast_c2_wording"),
            yes_or_bold_no(
                bool(checks["expenditure_closer_to_corrected"])
                and bool(checks["growth_closer_to_corrected"])
            ),
            text(
                "hindcast_c2_detail",
                level=format_number(float(checks["expenditure_last_year"])),
                growth=_percent(float(checks["real_growth"]), 2).lstrip("+"),
            ),
        ]
    )
    rows += [
        [
            text("hindcast_current_id", id=result.threshold.id),
            text("hindcast_current_wording"),
            yes_or_bold_no(result.passed),
            _threshold_detail(result),
        ]
        for result in data.thresholds_current
    ]
    rows += [
        [
            text("hindcast_trends_2026_id", id=result.threshold.id),
            text("hindcast_trends_2026_wording"),
            yes_or_bold_no(result.passed),
            _threshold_detail(result),
        ]
        for result in data.thresholds_trends_2026
    ]
    header = [
        text("hindcast_column_threshold"),
        text("hindcast_column_wording"),
        text("hindcast_column_held"),
        text("hindcast_column_result"),
    ]
    return _table(header, rows, 4) + "\n"


def statistics_table(statistics: pd.DataFrame, price_basis: str) -> str:
    """Mean and mean absolute error by horizon: model under both laws and BSV, four quantities.

    One row per quantity and forecast (the model under the law of then (i) and under the law of
    the base case (ii), the main series of the BSV version), one column per horizon of the plan;
    each cell gives the mean error, the mean absolute error and the number of start years. Shown
    in the chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-statistics.md`` at the prices of the version,
    ``docs/_generated/hindcast-statistics-current.md`` at current prices); ``uv run ahv
    vergangenheit`` prints the first.

    Parameters
    ----------
    statistics : pandas.DataFrame
        The statistics of the errors (:func:`ahv_model.hindcast.error_statistics`), shares.
    price_basis : str
        ``vintage`` for the prices of the version (@eq-preisbasis) or ``current``.

    Returns
    -------
    str
        A Markdown table in percent, with a note.
    """
    rows = []
    chosen = statistics[statistics["price_basis"] == price_basis]
    for quantity, key in QUANTITY_LABELS.items():
        for (source, law), source_key in SOURCE_LABELS.items():
            lines = chosen[
                (chosen["quantity"] == quantity)
                & (chosen["source"] == source)
                & (chosen["law"] == law)
            ].set_index("horizon")
            cells = []
            for horizon in sorted(statistics["horizon"].unique()):
                if horizon in lines.index:
                    line = lines.loc[horizon]
                    cells.append(
                        f"{_percent(float(line['mean']))} "
                        f"({_percent(float(line['mean_absolute'])).lstrip('+')}; "
                        f"{int(line['runs'])})"
                    )
                else:
                    cells.append("–")
            rows.append([key, source_key, *cells])
    horizons = sorted(int(h) for h in statistics["horizon"].unique())
    header = [
        text("hindcast_column_quantity"),
        text("hindcast_column_source"),
        *(text("hindcast_column_horizon", horizon=h) for h in horizons),
    ]
    return _table(header, rows, 2) + "\n\n" + text("hindcast_statistics_note") + "\n"


def unjudged_horizons(plan: HindcastPlan) -> tuple[int, ...]:
    """The horizons up to the longest of the plan that no threshold judges.

    Parameters
    ----------
    plan : Plan
        The test plan (thresholds and horizons).

    Returns
    -------
    tuple of int
        The horizons from 1 to the longest of the plan without a limit of b1, b2 or a horizon of
        b3 (6 to 9; Entscheid V-3.11).
    """
    judged = {h for t in plan.thresholds for horizons, _ in t.limits for h in horizons}
    judged |= {h for t in plan.thresholds for h in t.horizons}
    return tuple(h for h in range(1, max(plan.horizons) + 1) if h not in judged)


def unjudged_statistics_table(data: HindcastData) -> str:
    """Mean and mean absolute error at the horizons without a threshold, model and BSV.

    The same table as :func:`statistics_table` at the prices of the version, for the horizons of
    :func:`unjudged_horizons`. Shown in the chapter «Unklarheiten und Streitpunkte», section
    «Prüfung an der Vergangenheit: Schwelle b1 verfehlt»
    (``docs/_generated/hindcast-statistics-unjudged.md``).

    Parameters
    ----------
    data : HindcastData
        The results (:func:`compute_hindcast_data`).

    Returns
    -------
    str
        A Markdown table in percent, with a note.
    """
    statistics = error_statistics(data.errors, unjudged_horizons(data.plan))
    return statistics_table(statistics, "vintage")


def by_year_table(errors: pd.DataFrame, price_basis: str) -> str:
    r"""Every error of the four quantities by start year and target year.

    One row per quantity, start year and forecast (the model under both laws, the BSV), one column
    per target year. The error is :math:`e^{\text{V}}_{t_0}(t)` of @eq-fehler: forecast minus
    actual, divided by the actual value or, for the pay-as-you-go result and the fund, by the
    actual expenditure.
    Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit», at the prices of
    the version (``docs/_generated/hindcast-by-year.md``), and printed by ``uv run ahv
    vergangenheit``.

    Parameters
    ----------
    errors : pandas.DataFrame
        The errors of test b (:func:`ahv_model.hindcast.errors_of_test_b`), shares.
    price_basis : str
        ``vintage`` for the prices of the version (@eq-preisbasis) or ``current``.

    Returns
    -------
    str
        A Markdown table in percent; ``–`` where a forecast has no value for a year.
    """
    years = sorted(int(y) for y in errors["year"].unique())
    rows = []
    for quantity in BY_YEAR_QUANTITIES:
        chosen = errors[(errors["quantity"] == quantity) & (errors["price_basis"] == price_basis)]
        for start in sorted(int(s) for s in chosen["start_year"].unique()):
            for (source, law), source_key in SOURCE_LABELS.items():
                lines = chosen[
                    (chosen["start_year"] == start)
                    & (chosen["source"] == source)
                    & (chosen["law"] == law)
                ].set_index("year")["error"]
                if lines.empty:
                    continue
                rows.append(
                    [
                        QUANTITY_LABELS[quantity],
                        str(start),
                        source_key,
                        *(_percent(float(lines[y])) if y in lines.index else "–" for y in years),
                    ]
                )
    header = [
        text("hindcast_column_quantity"),
        text("hindcast_column_start_year"),
        text("hindcast_column_source"),
        *map(str, years),
    ]
    return _table(header, rows, 3) + "\n"


def decomposition_table(parts: pd.DataFrame, price_basis: str, year: int) -> str:
    """The decomposition of the error of each start year in one target year.

    One row per quantity and component, one column per start year (@eq-zerlegung,
    Entscheid V-3.13): the law, the population, inflation and wages replaced step by step, the
    rest (minimum pension by the rule, trends up to the start year, the error of test a) and the
    error of the run under the law of then (i), which the parts add up to. The order changes the
    parts; the note therefore gives, for the expenditure, the effect of the law and of each group
    replaced alone. Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit», for
    the last actual year (``docs/_generated/hindcast-decomposition.md`` at the prices of the
    version, ``docs/_generated/hindcast-decomposition-current.md`` at current prices); ``uv run
    ahv vergangenheit`` prints the first.

    Parameters
    ----------
    parts : pandas.DataFrame
        The decomposition of every start year (:func:`ahv_model.hindcast.decomposition`),
        shares.
    price_basis : str
        ``vintage`` for the prices of the version (@eq-preisbasis) or ``current``.
    year : int
        The target year.

    Returns
    -------
    str
        A Markdown table in percent of the actual value (pay-as-you-go result and fund: of the
        actual expenditure), with a note.
    """
    chosen = parts[
        (parts["price_basis"] == price_basis)
        & (parts["year"] == year)
        & (parts["kind"] != "single")
    ]
    starts = sorted(int(s) for s in chosen["start_year"].unique())
    rows = []
    for quantity, key in QUANTITY_LABELS.items():
        lines = chosen[chosen["quantity"] == quantity]
        for component, component_key in COMPONENT_LABELS.items():
            cells = []
            for start in starts:
                value = lines[(lines["start_year"] == start) & (lines["component"] == component)]
                cells.append(_percent(float(value["error"].iloc[0]), 2) if len(value) else "–")
            rows.append([key, component_key, *cells])
    header = [
        text("hindcast_column_quantity"),
        text("hindcast_column_component"),
        *(text("hindcast_column_start", start=s) for s in starts),
    ]
    single = parts[(parts["kind"] == "single") & (parts["price_basis"] == price_basis)]
    single = single[(single["year"] == year) & (single["quantity"] == "expenditure")]
    note_cells = []
    for start in starts:
        effects = single[single["start_year"] == start].set_index("component")["error"]
        note_cells.append(
            text(
                "hindcast_single_detail",
                start=start,
                parts=", ".join(
                    f"{COMPONENT_LABELS[name]} {_percent(float(effects[name]), 2)}"
                    for name in effects.index
                ),
            )
        )
    note = text(
        "hindcast_decomposition_note",
        year=year,
        prices=PRICE_LABELS[price_basis],
        singles="; ".join(note_cells),
    )
    return _table(header, rows, 2) + "\n\n" + note + "\n"


def explained_horizons(result: ThresholdResult) -> list[dict[Hashable, Any]]:
    """The horizons of b3 that the chapter explains: the missed ones or, if all hold, the tightest.

    Parameters
    ----------
    result : ThresholdResult
        The verdict on b3 with one row per horizon.

    Returns
    -------
    list of dict
        The rows of every horizon outside its limit; without one, the row of the horizon closest
        to its limit.
    """
    rows = result.rows
    missed = rows[~rows["within"]]
    if missed.empty:
        missed = rows.loc[[(rows["limit"] - rows["model"]).idxmin()]]
    return missed.to_dict(orient="records")


def missed_cells(results: list[ThresholdResult]) -> dict[tuple[int, int], list[str]]:
    """The errors behind every missed threshold: (start year, target year) -> threshold ids.

    ``every_error``: each error outside its limit. ``mean_absolute_by_horizon``: each error of a
    horizon whose mean misses the limit, for the start years of that mean; if all horizons hold,
    those of the horizon closest to its limit (:func:`explained_horizons`). They are the columns
    of :func:`decomposition_cells_table`, which decomposes each on its own (Entscheid V-3.13).

    Parameters
    ----------
    results : list of ThresholdResult
        The verdicts on the thresholds (:attr:`HindcastData.thresholds`).

    Returns
    -------
    dict
        (start year, target year) -> the ids of the missed thresholds the error lies behind,
        sorted by start year and target year.
    """
    cells: dict[tuple[int, int], list[str]] = {}
    for result in results:
        rows = result.rows
        if result.threshold.statistic == "every_error":
            outside = rows[~rows["within"]]
            pairs = [
                (int(s), int(y))
                for s, y in zip(outside["start_year"], outside["year"], strict=True)
            ]
        else:
            pairs = [
                (int(start), int(start) + int(line["horizon"]))
                for line in explained_horizons(result)
                for start in str(line["start_years"]).split(", ")
            ]
        for pair in pairs:
            cells.setdefault(pair, []).append(result.threshold.id)
    return dict(sorted(cells.items()))


OWN_PARTS = ("minimum_pension", "trends", "back_calculation")
"""The parts the model estimates in its own way, beside the inputs of the BSV version: the minimum
pension by the rule, the trends up to the start year and the error with every input actual (test a;
Entscheid V-3.13)."""
DECOMPOSITION_ROWS = (
    "population",
    "inflation",
    "wages",
    "minimum_pension",
    "trends",
    "back_calculation",
)
"""The parts of the decomposition from the law of the base case on (rows of
:func:`decomposition_cells_table`)."""


def decomposition_cells_table(data: HindcastData) -> str:
    """The decomposition of the expenditure for every error behind a missed threshold.

    One column per error (start year and target year, prices of the version; :func:`missed_cells`).
    The rows: the error under the law of then (i) and the law of the base case (ii), the parts of
    :func:`ahv_model.hindcast.decomposition`: (i) = law + (ii), (ii) = the sum of the other parts
    (@eq-zerlegung); then the error of the BSV, the gap to it (absolute error (i) minus absolute
    error of the BSV) and the sum of the parts the model estimates in its own way
    (:data:`OWN_PARTS`). The parts change from year to year, and the last actual year alone does
    not explain the missed thresholds; therefore each error behind one is decomposed on its own
    (Entscheid V-3.13). Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-decomposition-cells.md``), and printed by ``uv run ahv
    vergangenheit``.

    Parameters
    ----------
    data : HindcastData
        The results (:func:`compute_hindcast_data`): the verdicts of the run of the plan, the
        decomposition and the errors of the BSV.

    Returns
    -------
    str
        A Markdown table in percent of the actual expenditure, with a note.
    """
    cells = missed_cells(data.thresholds)
    parts = data.decomposition
    chosen = parts[
        (parts["price_basis"] == "vintage")
        & (parts["quantity"] == "expenditure")
        & (parts["kind"] != "single")
    ].set_index(["start_year", "year", "component"])["error"]
    bsv = data.errors[
        (data.errors["source"] == "bsv")
        & (data.errors["price_basis"] == "vintage")
        & (data.errors["quantity"] == "expenditure")
    ].set_index(["start_year", "year"])["error"]

    def cell(start: int, year: int, component: str) -> str:
        return _percent(float(chosen[(start, year, component)]), 2)

    rows = [
        [COMPONENT_LABELS["total"], *(cell(s, y, "total") for s, y in cells)],
        [COMPONENT_LABELS["law"], *(cell(s, y, "law") for s, y in cells)],
        [
            text("hindcast_cells_later"),
            *(
                _percent(float(chosen[(s, y, "total")] - chosen[(s, y, "law")]), 2)
                for s, y in cells
            ),
        ],
        *(
            [COMPONENT_LABELS[name], *(cell(s, y, name) for s, y in cells)]
            for name in DECOMPOSITION_ROWS
        ),
        [
            text("hindcast_cells_bsv"),
            *(_percent(float(bsv[(s, y)]), 2) if (s, y) in bsv.index else "–" for s, y in cells),
        ],
        [
            text("hindcast_cells_gap"),
            *(
                _percent(abs(float(chosen[(s, y, "total")])) - abs(float(bsv[(s, y)])), 2)
                if (s, y) in bsv.index
                else "–"
                for s, y in cells
            ),
        ],
        [
            text("hindcast_cells_own"),
            *(
                _percent(sum(float(chosen[(s, y, name)]) for name in OWN_PARTS), 2)
                for s, y in cells
            ),
        ],
    ]
    header = [
        text("hindcast_column_component"),
        *(
            text("hindcast_column_cell", start=s, year=y, ids=", ".join(ids))
            for (s, y), ids in cells.items()
        ),
    ]
    return _table(header, rows) + "\n\n" + text("hindcast_cells_note") + "\n"


def fund_split_table(splits: dict[int, pd.DataFrame], year: int) -> str:
    """The error of the fund in one year, split into its sources, by start year.

    Per start year: the sum of the errors in the pay-as-you-go result, the sum of the errors in
    the investment result, the rest and the error of the fund (@eq-fonds-zerlegung). The rest
    stands for the breaks of the accounting, which the model does not have; the note names those
    up to the year (:func:`ahv_model.hindcast.accounting_breaks`). The fund has no threshold,
    because it collects the errors of all years before and the swings of the markets; the split
    shows which part of its error comes from which source (Entscheid V-3.10). Shown in the chapter
    «Validierung», section «Prüfung an der Vergangenheit», for the last actual year
    (``docs/_generated/hindcast-fund.md``).

    Parameters
    ----------
    splits : dict
        Start year -> the split of :func:`ahv_model.hindcast.fund_split`
        (:attr:`HindcastData.fund_split`), million francs.
    year : int
        The year shown; a start year whose run does not reach it has no row.

    Returns
    -------
    str
        A Markdown table in million francs at current prices (forecast minus actual), with a note.
    """
    rows = []
    for start, split in splits.items():
        if year not in split.index:
            continue
        position = list(split.index).index(year)
        columns = ("pay_as_you_go_result", "investment_result", "rest", "fund")
        rows.append(
            [
                str(start),
                *(format_number(float(split[name].to_numpy()[position])) for name in columns),
            ]
        )
    header = [
        text("hindcast_column_start_year"),
        text("hindcast_fund_pay_as_you_go"),
        text("hindcast_fund_investment"),
        text("hindcast_fund_rest"),
        text("hindcast_fund_total"),
    ]
    breaks = accounting_breaks()
    described = ", ".join(
        text("hindcast_fund_break", year=when, amount=format_number(float(amount)))
        for when, amount in zip(breaks.index.astype(int), breaks.to_numpy(dtype=float), strict=True)
        if when <= year
    )
    note = text("hindcast_fund_note", year=year, breaks=described)
    return _table(header, rows) + "\n\n" + note + "\n"


def test_c_table(result: ResultOfTestC) -> str:
    """Expenditure of test c and of the BSV versions of 2024 in every year, prices of 2023.

    One row per year from the start year of test c to its last year, one column each for the main
    run (13th old-age pension as a flat supplement of 8.33 percent), the three variants of the
    plan and the BSV versions of 22.5.2024 and 16.9.2024 (Entscheid V-4.1). The last row is the
    real growth over the last seven years (c2: 2033–2040) of each column (@eq-c2). Shown in the
    chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-c.md``), and printed by ``uv run ahv vergangenheit``.

    Parameters
    ----------
    result : ResultOfTestC
        Test c (:func:`ahv_model.hindcast.run_test_c`).

    Returns
    -------
    str
        A Markdown table in million francs at the prices of 2023 (``–`` where a version has no
        value) and the real growth in percent per year, with a note.
    """
    table = result.expenditure
    rows = []
    for position, year in enumerate(int(y) for y in table.index):
        cells = [str(year)]
        for column in C_COLUMN_LABELS:
            value = float(table[column].to_numpy(dtype=float)[position])
            cells.append("–" if math.isnan(value) else format_number(value))
        rows.append(cells)
    last = int(table.index[-1])
    rows.append(
        [
            text("hindcast_c_growth_row", first=last - GROWTH_YEARS, last=last),
            *(_percent(real_growth(table[column]), 2).lstrip("+") for column in C_COLUMN_LABELS),
        ]
    )
    header = [text("year"), *C_COLUMN_LABELS.values()]
    return _table(header, rows) + "\n\n" + text("hindcast_c_note") + "\n"


def base_rule_table(data: HindcastData) -> str:
    """The verdicts of the run of the plan and, beside them, with the rule of the base case.

    One row per threshold b1 to b3 (prices of the version) and for c2: whether it holds and the
    result, first in the run of the plan, whose verdicts hold, then in the run with the rule of the
    minimum pension of the base case, for information (Entscheid V-3.12, Urteile zu den Schwellen
    b1 bis b3). In the run of the plan the rule measures wages and prices from the index levels of
    the start year; the rule of the base case measures from those of the last ordinance
    (Entscheid C-4.3). Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-base-rule.md``), and printed by ``uv run ahv vergangenheit``.

    Parameters
    ----------
    data : HindcastData
        The results (:func:`compute_hindcast_data`).

    Returns
    -------
    str
        A Markdown table, one row per threshold and c2, with a note; errors in percent,
        expenditure in million francs.
    """
    rows = []
    pairs = zip(data.thresholds, data.thresholds_base_rule, strict=True)
    for of_plan, beside in pairs:
        rows.append(
            [
                of_plan.threshold.id,
                yes_or_bold_no(of_plan.passed),
                _threshold_detail(of_plan),
                yes_or_bold_no(beside.passed),
                _threshold_detail(beside),
            ]
        )
    cells = []
    for result in (data.test_c, data.test_c_base_rule):
        checks = result.checks
        cells += [
            yes_or_bold_no(
                bool(checks["expenditure_closer_to_corrected"])
                and bool(checks["growth_closer_to_corrected"])
            ),
            text(
                "hindcast_c2_detail",
                level=format_number(float(checks["expenditure_last_year"])),
                growth=_percent(float(checks["real_growth"]), 2).lstrip("+"),
            ),
        ]
    rows.append(["c2", *cells])
    header = [
        text("hindcast_column_threshold"),
        text("hindcast_base_rule_plan_held"),
        text("hindcast_base_rule_plan_result"),
        text("hindcast_base_rule_held"),
        text("hindcast_base_rule_result"),
    ]
    return _table(header, rows, 5) + "\n\n" + text("hindcast_base_rule_note") + "\n"


def rule_table(of_plan: pd.DataFrame, of_base_case: pd.DataFrame) -> str:
    """Largest gap of the minimum pension by the rule to the ordinances, by start year.

    Every input is actual except the minimum pension, which follows the rule of the model from the
    start year on (:func:`ahv_model.hindcast.rule_against_ordinances`). Per start year, the gap of
    largest amount in the years after it up to the last actual year, in the run of the plan and
    with the rule of the base case (Entscheide V-3.12 and C-4.3). Shown in the chapter
    «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-minimum-pension-rule.md``), and printed by ``uv run ahv
    vergangenheit``.

    Parameters
    ----------
    of_plan : pandas.DataFrame
        :func:`ahv_model.hindcast.rule_against_ordinances` for the run of the plan, francs per
        month.
    of_base_case : pandas.DataFrame
        The same with the rule of the base case.

    Returns
    -------
    str
        A Markdown table: per start year the largest gap in francs per month (rule minus
        ordinance) and its year, for both runs, with a note.
    """
    rows = []
    for start in sorted(int(s) for s in of_plan["start_year"].unique()):
        cells = [str(start)]
        for frame in (of_plan, of_base_case):
            lines = frame[frame["start_year"] == start]
            gap = (lines["rule"] - lines["ordinance"]).to_numpy(dtype=float)
            position = int(np.argmax(np.abs(gap)))
            cells.append(
                text(
                    "hindcast_rule_gap",
                    gap=format_signed(float(gap[position])),
                    year=int(lines["year"].iloc[position]),
                )
            )
        rows.append(cells)
    header = [
        text("hindcast_column_start_year"),
        text("hindcast_rule_plan"),
        text("hindcast_rule_base_case"),
    ]
    return _table(header, rows) + "\n\n" + text("hindcast_rule_note") + "\n"


TREND_LABELS = {
    "new_pension_trend": text("hindcast_trend_new_pension"),
    "abroad_pension_ratio_trend": text("hindcast_trend_abroad_sum"),
    "abroad_pension_count_ratio_trend": text("hindcast_trend_abroad_count"),
}
"""Trend of module C (name without the sex) -> its label in the table of the trends."""


def trends_table(plan: HindcastPlan) -> str:
    """The six trends of module C by start year (rule up to the start year) and of the base case.

    One row per start year with the trends measured by the rule of the base case with the data up
    to the start year only (:func:`ahv_model.hindcast.trends_until`, Entscheid V-3.7). The row of
    the base case comes from ``parameters/base.yaml``; test c measures up to its base year, the
    last start year. Shown in the chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-trends.md``).

    Parameters
    ----------
    plan : ahv_model.hindcast.Plan
        The test plan.

    Returns
    -------
    str
        A Markdown table of the trends per year (minimum pensions for the new pensions, ratio
        abroad to Switzerland for the pensions abroad), four decimals, with a note.
    """
    base = load_inputs("base")
    rows = []
    for plan_run in plan.runs:
        trends = trends_until(plan_run.start_year)
        label = str(plan_run.start_year)
        if plan_run.start_year == plan_run_of_test_c(plan).start_year:
            label = text("hindcast_trend_row_with_c", start=plan_run.start_year)
        rows.append([label, *(format_signed(trends[name], 4) for name in TREND_PARAMETERS)])
    rows.append(
        [
            text("hindcast_trend_row_base"),
            *(format_signed(float(base.at_start(name)), 4) for name in TREND_PARAMETERS),
        ]
    )
    header = [
        text("hindcast_column_start_year"),
        *(
            text(
                "hindcast_trend_column",
                quantity=TREND_LABELS[name.rsplit("_", 1)[0]],
                sex=SEX_LABELS[name.rsplit("_", 1)[1]],
            )
            for name in TREND_PARAMETERS
        ),
    ]
    return _table(header, rows) + "\n\n" + text("hindcast_trend_note") + "\n"


def c3_last_year(plan: HindcastPlan) -> int:
    """The last year of test a that c3 shows: the last actual year of the knowledge of test c.

    Check c3 asks whether test a, run up to that year, would have shown a deviation of the new
    pensions (Entscheid V-4.1).

    Parameters
    ----------
    plan : ahv_model.hindcast.Plan
        The test plan (section ``test_c``).

    Returns
    -------
    int
        The start year of test c.
    """
    return plan_run_of_test_c(plan).start_year


def new_pension_table(levels: pd.DataFrame, last_year: int) -> str:
    """c3: level of the new pensions, model of test a against the statistics, by sex.

    The level is the mean old-age pension of the 65-year-olds in Switzerland in December divided
    by the minimum pension of the year. Per sex and start year of test a: the level of the model
    and of the AHV statistics in the last year shown, their deviation and that year. Per sex also
    the slope of the deviation over the horizon, with a level of its own for every start year
    (:func:`ahv_model.back_calculation.fixed_effects_slope`): a surcharge on the new pensions that
    grows with the years after the last register year, as the BSV had, would show as a rising
    deviation (Entscheid V-4.1, check c3). Shown in the chapter «Validierung», section «Prüfung an
    der Vergangenheit» (``docs/_generated/hindcast-c3.md``), and printed by ``uv run ahv
    vergangenheit``.

    Parameters
    ----------
    levels : pandas.DataFrame
        The levels of the new pensions (:func:`ahv_model.hindcast.new_pension_levels`), in
        minimum pensions.
    last_year : int
        The last target year shown (:func:`c3_last_year`).

    Returns
    -------
    str
        A Markdown table: levels in minimum pensions (four decimals), deviation in percent, slope in
        percentage points per year of horizon with its standard error; with a note.
    """
    chosen = levels[levels["year"] <= last_year]
    rows = []
    for sex in ("men", "women"):
        lines = chosen[chosen["sex"] == sex]
        slope = fixed_effects_slope(lines.assign(deviation=lines["deviation"] * 100), "deviation")
        for start in sorted(int(s) for s in lines["start_year"].unique()):
            run = lines[lines["start_year"] == start]
            rows.append(
                [
                    SEX_LABELS[sex],
                    str(start),
                    format_number(float(run["model"].iloc[-1]), 4),
                    format_number(float(run["statistics"].iloc[-1]), 4),
                    _percent(float(run["deviation"].iloc[-1]), 2),
                    str(int(run["year"].iloc[-1])),
                ]
            )
        rows.append(
            [
                SEX_LABELS[sex],
                text("hindcast_slope"),
                "",
                "",
                text(
                    "hindcast_slope_value",
                    slope=format_number(slope.slope, 2),
                    error=format_number(slope.standard_error, 2),
                ),
                "",
            ]
        )
    header = [
        text("hindcast_column_sex"),
        text("hindcast_column_start_year"),
        text("hindcast_c3_model"),
        text("hindcast_c3_statistics"),
        text("hindcast_c3_deviation"),
        text("year"),
    ]
    return _table(header, rows, 2) + "\n\n" + text("hindcast_c3_note", last=last_year) + "\n"


def error_chart(statistics: pd.DataFrame) -> go.Figure:
    """Mean absolute error of the expenditure by horizon: model under both laws and the BSV.

    One line each for the model under the law of then (i) and under the law of the base case (ii)
    and for the main series of the BSV versions, at the prices of the version; each tick of the
    horizon names the number of start years. Shown in the chapter «Validierung», section «Prüfung
    an der Vergangenheit» (``docs/_generated/hindcast-chart.md``).

    Parameters
    ----------
    statistics : pandas.DataFrame
        The statistics of the errors (:func:`ahv_model.hindcast.error_statistics`), shares.

    Returns
    -------
    plotly.graph_objects.Figure
        The chart: mean absolute error in percent against the horizon in years.
    """
    figure = go.Figure()
    chosen = statistics[
        (statistics["quantity"] == "expenditure") & (statistics["price_basis"] == "vintage")
    ]
    for (source, law), key in SOURCE_LABELS.items():
        lines = chosen[(chosen["source"] == source) & (chosen["law"] == law)]
        lines = lines.sort_values("horizon")
        figure.add_trace(
            go.Scatter(
                x=lines["horizon"],
                y=lines["mean_absolute"] * 100,
                mode="lines+markers",
                name=key,
                line={"color": CHART_COLOURS[(source, law)]},
            )
        )
    subtitle = text("hindcast_chart_subtitle")
    runs = chosen.groupby("horizon")["runs"].max().sort_index()
    horizons = [int(h) for h in runs.index]
    figure.update_layout(
        title={"text": f"{text('hindcast_chart_title')}<br><sup>{subtitle}</sup>"},
        xaxis={
            "title": text("hindcast_chart_x"),
            "tickvals": horizons,
            "ticktext": [
                text("hindcast_chart_tick", horizon=h, runs=int(runs[h])) for h in horizons
            ],
        },
        yaxis={"title": text("hindcast_chart_y"), "rangemode": "tozero"},
        plot_bgcolor="#ffffff",
        paper_bgcolor="#ffffff",
        legend={"orientation": "h", "y": -0.25},
        separators=".’",
    )
    return figure


SIDE_FILE = paths.REPO_ROOT / "validation" / "vergangenheit_nebenrechnungen.yaml"
"""The side calculations of the chapter, written by ``scripts/vergangenheit_nebenrechnungen.py``
with the mechanics of the run of the plan (Entscheid V-3.12)."""
LEVER_LABELS = {
    "new_pension_trend": text("hindcast_lever_new_pension_trend"),
    "abroad_sum_trend": text("hindcast_lever_abroad_sum_trend"),
    "abroad_count_trend": text("hindcast_lever_abroad_count_trend"),
    "ageing": text("hindcast_lever_ageing"),
    "widowers": text("hindcast_lever_widowers"),
    "supplements": text("hindcast_lever_supplements"),
    "structure": text("hindcast_lever_structure"),
    "spouse_decline": text("hindcast_lever_spouse_decline"),
    "thirteenth": text("hindcast_lever_thirteenth"),
    "calibration": text("hindcast_lever_calibration"),
}
"""The levers of check c1 of test c in the order of the table (``lever_<id>_<year>`` in the side
file; Entscheid V-4.1). The calibration factor of the pensions acts on the level only
(Entscheid V-1.4)."""


def side_calculations() -> dict[str, tuple[float, str]]:
    """The entries of the side file: id -> (value, unit).

    :data:`SIDE_FILE` holds what is computed beyond the runs of the plan: other values of a rule,
    the calibration factors measured in each start year (Entscheid V-1.4), the levers of test c
    and sensitivities. The chapter shows them in the table of the levers (:func:`levers_table`)
    and in the text (variables ``side_…``).

    Returns
    -------
    dict
        Id of an entry -> its value and its unit: ``share`` (0.01 = 1 percent or 1 percentage
        point), ``factor``, ``count`` or ``year``.

    Raises
    ------
    ParameterError
        If the file is missing or an entry lacks a field or has no number.
    """
    if not SIDE_FILE.is_file():
        raise ParameterError(text("hindcast_side_missing", file=SIDE_FILE.name))
    entries = read_yaml(SIDE_FILE).get("entries") or []
    try:
        return {str(e["id"]): (float(e["value"]), str(e["unit"])) for e in entries}
    except (KeyError, TypeError, ValueError) as error:
        raise ParameterError(
            text("hindcast_side_invalid", file=SIDE_FILE.name, error=str(error))
        ) from error


def levers_table() -> str:
    """c1: the effect of each lever on the expenditure of test c in three years (side file).

    Each lever that raises or lowers the expenditure over time is switched off alone in the main
    run of test c; its effect is the expenditure with the lever divided by the expenditure without
    it, minus 1 (Entscheid V-4.1, check c1). The script ``scripts/vergangenheit_nebenrechnungen.py``
    computes the effects; this function only reads them (:func:`side_calculations`). Shown in the
    chapter «Validierung», section «Prüfung an der Vergangenheit»
    (``docs/_generated/hindcast-side-levers.md``).

    Returns
    -------
    str
        A Markdown table, one row per lever of :data:`LEVER_LABELS` and one column per year of the
        side file, in percent, with a note.
    """
    side = side_calculations()
    years = sorted({int(key.rsplit("_", 1)[1]) for key in side if key.startswith("lever_")})
    rows = [
        [
            label,
            *(_percent(side[f"lever_{lever}_{year}"][0], 2) for year in years),
        ]
        for lever, label in LEVER_LABELS.items()
    ]
    header = [text("hindcast_column_lever"), *map(str, years)]
    return _table(header, rows) + "\n\n" + text("hindcast_levers_note") + "\n"


def _side_variables() -> dict[str, str]:
    """``side_<id>`` for every side calculation of the side file.

    Shares in percent (two decimals, three below one tenth of a percent, with ``…_abs`` without
    sign), factors (calibration factors, Entscheid V-1.4) with five decimals, counts as they are.
    """
    values = {}
    for key, (value, unit) in side_calculations().items():
        if unit in ("count", "year"):
            values[f"side_{key}"] = str(round(value))
        elif unit == "factor":
            values[f"side_{key}"] = format_number(value, 5)
        else:
            decimals = 3 if abs(value) < 0.001 else 2
            values[f"side_{key}"] = _percent_number(value, decimals)
            values[f"side_{key}_abs"] = format_number(abs(value) * 100, decimals)
    return values


def _verdict_variables(results: list[ThresholdResult]) -> dict[str, str]:
    """``verdicts``: «b2 ist erfüllt, b1 und b3 nicht» from the verdicts of the run of the plan.

    Only the run of the plan gives the verdicts (Entscheid V-3.12).
    """
    held = [result.threshold.id for result in results if result.passed]
    missed = [result.threshold.id for result in results if not result.passed]
    if not missed:
        return {"verdicts": text("hindcast_verdicts_all")}
    if not held:
        return {"verdicts": text("hindcast_verdicts_none")}
    if len(held) == 1:
        return {"verdicts": text("hindcast_verdicts_one", held=held[0], missed=_listed(missed))}
    return {"verdicts": text("hindcast_verdicts_many", held=_listed(held), missed=_listed(missed))}


def _cell_variables(data: HindcastData) -> dict[str, str]:
    """The parts of the errors behind b3, means over the start years of a horizon.

    The horizons are the missed ones or, if all hold, the one closest to its limit
    (:func:`explained_horizons`).

    ``b3_h<h>_gap``: model minus BSV (mean absolute errors, @eq-b3), percentage points.
    ``b3_h<h>_own_<part>``: mean of the parts the BSV had to estimate in its own way too: the
    minimum pension by the rule, the trends up to the start year and the error with all inputs
    actual (test a), and their sum (Entscheid V-3.13).
    """
    values: dict[str, str] = {}
    parts = data.decomposition
    chosen = parts[
        (parts["price_basis"] == "vintage")
        & (parts["quantity"] == "expenditure")
        & (parts["kind"] == "rest")
    ].set_index(["start_year", "year", "component"])["error"]
    for result in data.thresholds:
        if result.threshold.statistic != "mean_absolute_by_horizon":
            continue
        key = result.threshold.id
        for line in explained_horizons(result):
            horizon = int(line["horizon"])
            starts = [int(s) for s in str(line["start_years"]).split(", ")]
            prefix = f"{key}_h{horizon}"
            values[f"{prefix}_gap"] = format_number((line["model"] - line["bsv"]) * 100, 2)
            total = 0.0
            for part in OWN_PARTS:
                mean = float(np.mean([chosen[(s, s + horizon, part)] for s in starts]))
                total += mean
                values[f"{prefix}_own_{part}"] = _percent_number(mean)
            values[f"{prefix}_own_sum"] = _percent_number(total)
    return values


def _b1_variables(result: ThresholdResult, key: str, errors: pd.DataFrame) -> dict[str, str]:
    """How the errors outside a threshold of every error split, and the closest one inside.

    ``<key>_outside_over``/``_under``: errors outside above/below the actual value;
    ``<key>_outside_over_from``: the smallest horizon of those above;
    ``<key>_outside_under_cells``: start and year of those below;
    ``<key>_closest``: the error inside with the smallest distance to its limit (three
    decimals), with start, year and limit; ``<key>_unjudged_…``: the largest error of the same
    quantity at the horizons the threshold leaves out (6 to 9), with start and year.
    """
    rows = result.rows
    out = rows[~rows["within"]]
    over, under = out[out["error"] > 0], out[out["error"] < 0]
    inside = rows[rows["within"]]
    room = inside["limit"] - inside["error"].abs()
    closest = inside.iloc[int(np.argmin(room.to_numpy()))]
    unjudged = errors[
        (errors["source"] == "model")
        & (errors["law"] == result.threshold.law)
        & (errors["price_basis"] == result.threshold.price_basis)
        & (errors["quantity"] == result.threshold.quantity)
        & ~errors["horizon"].isin(rows["horizon"].unique())
    ]
    worst = unjudged.iloc[int(np.argmax(unjudged["error"].abs().to_numpy()))]
    return {
        f"{key}_unjudged_horizons": text(
            "hindcast_horizon_range",
            first=int(unjudged["horizon"].min()),
            last=int(unjudged["horizon"].max()),
        ),
        f"{key}_unjudged_largest": _percent_number(float(worst["error"])),
        f"{key}_unjudged_largest_start": str(int(worst["start_year"])),
        f"{key}_unjudged_largest_year": str(int(worst["year"])),
        f"{key}_outside_over": str(len(over)),
        f"{key}_outside_under": str(len(under)),
        f"{key}_outside_over_from": str(int(over["horizon"].min())) if len(over) else "–",
        f"{key}_outside_under_cells": _listed(
            [
                text("hindcast_cell", start=int(s), year=int(y))
                for s, y in zip(under["start_year"], under["year"], strict=True)
            ]
        ),
        f"{key}_closest": _percent_number(float(closest["error"]), 3),
        f"{key}_closest_start": str(int(closest["start_year"])),
        f"{key}_closest_year": str(int(closest["year"])),
        f"{key}_closest_limit": format_number(float(closest["limit"]) * 100, 0),
    }


def _test_c_variables(result: ResultOfTestC) -> dict[str, str]:
    """Levels in the last year and growth over its last seven years of every column of test c.

    ``c_<column>_2040`` in million francs, ``c_<column>_growth`` in percent per year (@eq-c2).
    """
    table = result.expenditure
    values = {}
    for column in C_COLUMN_LABELS:
        values[f"c_{column}_2040"] = format_number(float(table[column].iloc[-1]))
        values[f"c_{column}_growth"] = format_number(real_growth(table[column]) * 100, 2)
    return values


def hindcast_variables(data: HindcastData) -> str:
    """Numbers of the text of the chapter (``docs/_variables.yml``, block ``hindcast``).

    The chapters «Validierung» (section «Prüfung an der Vergangenheit») and «Unklarheiten und
    Streitpunkte» cite them as ``{{< var hindcast.… >}}``: the verdicts and key numbers of every
    threshold in the run of the plan, at current prices, with the trends of the base case and with
    the rule of the base case (Entscheide V-3.7, V-3.11 and V-3.12); the parts of the
    decomposition (Entscheid V-3.13); test c with c2 and c3 (Entscheid V-4.1); the trends
    (Entscheid V-3.7); the population of the BFS vintages; and the side calculations
    (:func:`side_calculations`).

    Parameters
    ----------
    data : HindcastData
        The results (:func:`compute_hindcast_data`).

    Returns
    -------
    str
        The block ``hindcast``: name -> number as text, in percent or percentage points, million
        francs, francs per month, change per year (trends), count or year.
    """
    plan = data.plan
    values: dict[str, str] = {"last_year": str(plan.last_actual_year)}
    values.update(_verdict_variables(data.thresholds))
    for result in data.thresholds:
        if result.threshold.statistic == "every_error" and not result.passed:
            values.update(_b1_variables(result, result.threshold.id, data.errors))
    values.update(_cell_variables(data))
    values.update(_test_c_variables(data.test_c))
    values.update(_side_variables())
    for result in data.thresholds:
        values.update(_threshold_variables(result, result.threshold.id))
    for result in data.thresholds_current:
        values.update(_threshold_variables(result, f"{result.threshold.id}_current"))
    for result in data.thresholds_trends_2026:
        values.update(_threshold_variables(result, f"{result.threshold.id}_trends2026"))
    values.update(_thirteenth_variables(data.test_c))
    values.update(_base_rule_variables(data))
    values.update(_decomposition_variables(data.decomposition, plan.last_actual_year))
    values.update(_population_variables(plan))
    values.update(_trend_variables(plan))
    values.update(_c3_variables(data.new_pensions, c3_last_year(plan)))
    checks = data.test_c.checks
    values["c_expenditure_2040"] = format_number(float(checks["expenditure_last_year"]))
    values["c_growth"] = format_number(float(checks["real_growth"]) * 100, 2)
    values["runs"] = str(len(data.plan.runs))
    values["groups"] = str(len(GROUPS))
    return variables_block("hindcast", values)


def _percent_number(share: float, decimals: int = 2) -> str:
    """A share as a signed number of percent, without the sign ``%`` (for running text)."""
    return format_signed(share * 100, decimals)


def _listed(items: list[str]) -> str:
    """Items as a list in running text: ``1, 3 und 10``."""
    if len(items) < 2:
        return "".join(items)
    return ", ".join(items[:-1]) + " " + text("hindcast_and") + " " + items[-1]


def _threshold_variables(result: ThresholdResult, key: str) -> dict[str, str]:
    """Verdict and key numbers of one threshold of test b, named ``<key>_…``.

    Errors in percent; for b3 per horizon the mean absolute errors and the limit (@eq-b3).
    """
    values = {f"{key}_held": text("answer_yes") if result.passed else text("answer_no")}
    rows = result.rows
    if result.threshold.statistic == "every_error":
        worst = rows.iloc[int(np.argmax(rows["error"].abs().to_numpy()))]
        values[f"{key}_count"] = str(len(rows))
        values[f"{key}_outside"] = str(int((~rows["within"]).sum()))
        values[f"{key}_largest"] = _percent_number(float(worst["error"]))
        values[f"{key}_largest_abs"] = format_number(abs(float(worst["error"])) * 100, 2)
        values[f"{key}_largest_start"] = str(int(worst["start_year"]))
        values[f"{key}_largest_year"] = str(int(worst["year"]))
        return values
    for _, row in rows.iterrows():
        horizon = int(row["horizon"])
        values[f"{key}_h{horizon}_model"] = format_number(float(row["model"]) * 100, 2)
        values[f"{key}_h{horizon}_bsv"] = format_number(float(row["bsv"]) * 100, 2)
        values[f"{key}_h{horizon}_limit"] = format_number(float(row["limit"]) * 100, 2)
    values[f"{key}_missed"] = _listed([str(int(h)) for h in rows[~rows["within"]]["horizon"]])
    values[f"{key}_kept"] = _listed([str(int(h)) for h in rows[rows["within"]]["horizon"]])
    return values


def _decomposition_variables(parts: pd.DataFrame, year: int) -> dict[str, str]:
    """The parts of the decomposition in the last actual year, prices of the version.

    The parts of @eq-zerlegung (Entscheid V-3.13), in percentage points.
    ``dec_<start>_<component>`` for the expenditure, ``dec_revenue_<start>_<component>`` for the
    revenue without capital income, each also as ``…_abs``; ``dec_back_calculation_most`` is the
    largest error of test a in the expenditure over the start years in that year.
    ``dec_back_calculation_all_<quantity>`` is the error of test a of largest amount over all
    start years and years (``…_start``, ``…_year``), for the expenditure and the revenue.
    """
    vintage = parts[(parts["kind"] != "single") & (parts["price_basis"] == "vintage")]
    chosen = vintage[vintage["year"] == year]
    prefixes = {"expenditure": "dec", "revenue_excl_capital_income": "dec_revenue"}
    values: dict[str, str] = {}
    for _, row in chosen[chosen["quantity"].isin(prefixes)].iterrows():
        name = f"{prefixes[row['quantity']]}_{int(row['start_year'])}_{row['component']}"
        values[name] = _percent_number(float(row["error"]))
        values[f"{name}_abs"] = format_number(abs(float(row["error"])) * 100, 2)
    back = chosen[
        (chosen["quantity"] == "expenditure") & (chosen["component"] == "back_calculation")
    ]
    values["dec_back_calculation_most"] = format_number(float(back["error"].abs().max()) * 100, 2)
    for quantity, key in (
        ("expenditure", "expenditure"),
        ("revenue_excl_capital_income", "revenue"),
    ):
        lines = vintage[
            (vintage["quantity"] == quantity) & (vintage["component"] == "back_calculation")
        ]
        worst = lines.iloc[int(np.argmax(lines["error"].abs().to_numpy()))]
        name = f"dec_back_calculation_all_{key}"
        values[name] = _percent_number(float(worst["error"]))
        values[f"{name}_abs"] = format_number(abs(float(worst["error"])) * 100, 2)
        values[f"{name}_start"] = str(int(worst["start_year"]))
        values[f"{name}_year"] = str(int(worst["year"]))
    return values


def _population_variables(plan: HindcastPlan) -> dict[str, str]:
    """How many more people aged 65 and over each BFS vintage expected in the last actual year.

    ``population_65_gap_<vintage>``: vintage minus observed, in percent of the observed (BFS,
    population at 31.12.).
    """
    year = plan.last_actual_year
    tables = hindcast_tables()
    observed_table = load_inputs(scenario_file("rueckrechnung", plan.runs[0].start_year)).tables[
        "population_observed"
    ]
    observed = float(observed_table.at_year(year)[:, 65:].sum())
    values = {}
    for vintage in sorted({run.bfs_vintage for run in plan.runs}):
        expected = float(tables[f"population_bfs_{vintage}"].at_year(year)[:, 65:].sum())
        values[f"population_65_gap_{vintage}"] = format_number((expected / observed - 1) * 100, 1)
    return values


def _trend_variables(plan: HindcastPlan) -> dict[str, str]:
    """Trends of the first start year, of the last actual year and of test c (four decimals).

    Measured by the rule of the base case with the data up to each year (Entscheid V-3.7).
    """
    first = trends_until(plan.runs[0].start_year)
    last = trends_until(plan.last_actual_year)
    then_c = trends_until(plan_run_of_test_c(plan).start_year)
    return {
        f"trend_abroad_count_men_{plan.runs[0].start_year}": format_signed(
            first["abroad_pension_count_ratio_trend_men"], 4
        ),
        "trend_abroad_count_men_last": format_signed(
            last["abroad_pension_count_ratio_trend_men"], 4
        ),
        "c_trend_new_men": format_signed(then_c["new_pension_trend_men"], 4),
        "c_trend_new_women": format_signed(then_c["new_pension_trend_women"], 4),
    }


def _c3_variables(levels: pd.DataFrame, last_year: int) -> dict[str, str]:
    """Smallest and largest deviation of the new pensions in the last year c3 shows, by sex.

    Over the start years of test a, in percent (check c3, Entscheid V-4.1).
    """
    chosen = levels[levels["year"] <= last_year]
    values = {}
    for sex in ("men", "women"):
        lines = chosen[chosen["sex"] == sex]
        last = lines.sort_values("year").groupby("start_year")["deviation"].last()
        values[f"c3_{sex}_least"] = _percent_number(float(last.min()))
        values[f"c3_{sex}_most"] = _percent_number(float(last.max()))
    return values


def _thirteenth_variables(result: ResultOfTestC) -> dict[str, str]:
    """Difference of the 13th pension after the mechanics of the model to the flat 8.33 percent.

    ``c_thirteenth_gap_first`` and ``c_thirteenth_gap_last`` in million francs (prices of 2023)
    for the first year of the 13th pension (``c_thirteenth_first_year``) and the last year of
    test c, and ``c_thirteenth_gap_share`` in percent of the expenditure of the last year. The main
    run takes the flat supplement, as the BSV did; the mechanics of the model is a variant
    (Entscheid V-4.1).
    """
    table = result.expenditure
    gap = table["thirteenth_mechanics"] - table["model"]
    paid = gap[gap.abs() > 0]
    first, last = int(paid.index[0]), int(table.index[-1])
    return {
        "c_thirteenth_first_year": str(first),
        "c_thirteenth_gap_first": format_number(float(gap.loc[first])),
        "c_thirteenth_gap_last": format_number(float(gap.loc[last])),
        "c_thirteenth_gap_share": format_number(
            float(gap.loc[last] / table["model"].loc[last]) * 100, 2
        ),
    }


def _base_rule_variables(data: HindcastData) -> dict[str, str]:
    """Key numbers with the rule of the base case (``base_rule_…``) and the gaps of both rules.

    ``rule_gap_plan_…`` and ``rule_gap_base_rule_…``: the largest gap of the minimum pension by
    the rule to the ordinances in francs per month, over all start years (``_most``), by start
    year and over the start years after the first (``_later_most``). The run with the rule of the
    base case changes no verdict (Entscheid V-3.12).
    """
    values: dict[str, str] = {}
    for result in data.thresholds_base_rule:
        values.update(_threshold_variables(result, f"base_rule_{result.threshold.id}"))
    for result in data.thresholds_current_base_rule:
        values.update(_threshold_variables(result, f"base_rule_{result.threshold.id}_current"))
    checks = data.test_c_base_rule.checks
    values["base_rule_c_expenditure_2040"] = format_number(float(checks["expenditure_last_year"]))
    values["base_rule_c_growth"] = format_number(float(checks["real_growth"]) * 100, 2)
    for key, frame in (("plan", data.rule_of_plan), ("base_rule", data.rule_of_base_case)):
        gaps = (frame["rule"] - frame["ordinance"]).abs()
        by_start = gaps.groupby(frame["start_year"]).max()
        values[f"rule_gap_{key}_most"] = format_number(float(gaps.max()))
        for start, gap in by_start.items():
            values[f"rule_gap_{key}_{start}"] = format_number(float(gap))
        later = by_start[by_start.index > by_start.index.min()]
        values[f"rule_gap_{key}_later_most"] = format_number(float(later.max()))
    return values
