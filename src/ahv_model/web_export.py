"""Export for the website: the numbers of the runs with their sources and decisions.

The website (folder ``web/``) shows only what this module hands over (catalog decision G-3.6):

* :func:`site_data` runs the base case, the scenarios low and high and every additional
  parameter set of ``parameters/scenarios/`` with :func:`ahv_model.model.run` and writes, for every
  number, where it comes from: the sources of each parameter with publisher, date and location,
  and the codes of the decisions of the catalog (``docs/entscheidungen/``).
* :func:`calculate` runs the model with the values of sliders. The website calls it in the
  browser with the same Python code, so no formula exists a second time in JavaScript (catalog
  decision G-3.1). A slider is one value of a parameter that has a slider range, inside that range
  (catalog decision Q-2.10).

* :func:`observed` hands over the official values of the years before the projection (operating
  accounts of the AHV, population), each with its source and its location in the source, and
  :func:`back_calculation` the run of the model over these years. The charts show them so that
  the projection can be read against what happened.
* :func:`bsv_projections` hands over the financial perspectives of the BSV as published: the
  current ones next to the projection of the model, earlier ones next to what happened.

Nothing here is a formula of the model. The module selects columns of the yearly table, reads
years and periods off it (:func:`landmarks`, :func:`periods`), applies the indicator functions of
the model to official values and turns numbers into JSON.

The files of the website are written in one place, ``web/build.py``: it splits :func:`site_data`
into the JSON files of the pages and writes the yearly table of every run with
:func:`write_yearly_tables`, the values of the past with :func:`write_past_tables` and those of
the BSV with :func:`write_bsv_table`.
"""

from __future__ import annotations

import io
import json
import math
from collections.abc import Callable, Mapping
from dataclasses import dataclass, replace
from functools import cache, partial
from itertools import pairwise
from pathlib import Path
from typing import Any, NamedTuple

import numpy as np
import pandas as pd
from ruamel.yaml import YAML

from ahv_model import paths, web_pots, web_statistics, web_stochastic
from ahv_model.assumptions import (
    AssumptionSet,
    is_assumption,
    load_assumptions,
    overrides_of,
    problem_of,
)
from ahv_model.bandwidth import BAND_FILE, BAND_QUANTITIES, band_for_site, read_band
from ahv_model.decisions import (
    PARTS,
    anchor,
    code_of_source_id,
    codes_in,
    load_catalog,
    source_id,
)
from ahv_model.effects import LEVEL, Columns, account_columns, lever_effects, split_levers
from ahv_model.expenditure_growth import CAUSES, growth_causes
from ahv_model.finance import OUTSIDE_FEDERAL_BASE, indicators
from ahv_model.finance.fund import interest_bearing_capital
from ahv_model.finance_comparison import (
    FINANCE_TOLERANCES,
    REVENUE_PARTS,
    last_year_of_bsv_comparison,
    note_after_bsv_comparison,
    short_note_after_bsv_comparison,
)
from ahv_model.model import run
from ahv_model.parameters import (
    BASE,
    OFFICIAL_SCENARIOS,
    Override,
    Parameter,
    ParameterKind,
    ParameterSet,
    Reform,
    ReformStage,
    ResolvedParameters,
    ResolvedTable,
    Scenario,
    SourceRef,
    Table,
    evaluate,
    is_development,
    is_law,
    load_parameter_set,
    load_scenario,
    override_unchanged,
    resolve,
    resolve_table,
)
from ahv_model.reference import load_reference
from ahv_model.reforms import pot_real_return
from ahv_model.sources import Source, SourceKind, SourceRegistry, load_sources
from ahv_model.tables import load_tables
from ahv_model.texts import text
from ahv_model.validation import BSV_CURRENT_PRICES, BSV_PRICE_BASIS, bsv_reference, bsv_table

SCHEMA_VERSION = 1
"""Version of the exported structure, written to ``daten/laeufe.json``. It rises when a field is
renamed or removed; the pages of the website are built with the data and do not check it."""

OFFICIAL = (BASE, *OFFICIAL_SCENARIOS)
"""The base case and the scenarios low and high, in the order of the export."""

ONE_YEAR_OF_EXPENDITURE = 100.0
"""The fund in percent of the expenditure when it equals the expenditure of one year (the
guideline of Art. 107 para. 3 AHVG, catalog decision D-3.1)."""

SLIDER_SCENARIO_ID = "website_sliders"
"""Name of the run that :func:`calculate` builds from slider values."""

SLIDER_DECISION = "Q-2.10"
"""The decision that says what a slider is; the run of the sliders cites it."""

SUPPORT_DECISION = "Q-2.12"
"""The decision on support points of a development; a slider of a development cites it."""

REFORM_DECISION = "Q-2.13"
"""The decision on reforms with start year and transition; a reform cites it."""

SETTINGS_FILE_ID = "eigene_einstellungen"
"""Name of the scenario file that :func:`scenario_file` writes from the settings of the website."""

STRONG_RISE = 0.5
"""Share of the largest yearly rise of the old-age dependency ratio from which a year counts to
the period of the fastest ageing (:func:`periods`): half of the largest rise."""

OBSERVED_ACCOUNTS = {
    "fund": "fund",
    "expenditure": "expenditure",
    "revenue_excl_capital_income": "revenue_excl_capital_income",
    "pay_as_you_go_result": "pay_as_you_go_result",
    "contributions": "contributions",
    "federal_contribution": "federal_contribution",
    "vat_revenue": "vat",
}
"""Column of the model -> item of the operating account of the AHV whose official values the
website shows for the years before the projection. The pairs are those of the back-calculation
(``ahv_model.back_calculation.COMPONENTS``), with the fund and the pay-as-you-go result."""

INVESTMENT_RESULT_ITEMS = ("current_capital_income", "capital_value_change")
"""The two items of the operating account that add up to the investment result (definition of
the BSV, summed by ``ahv_model.back_calculation.accounts``)."""

INDICATORS = ("fund_ratio", "pay_as_you_go_share", "old_age_dependency_ratio")
"""Indicators that :func:`observed` computes from official values with the functions of the model
(``ahv_model.finance.indicators``)."""

OBSERVED_POPULATION = ("population_total", "population_20_64", "population_65_plus")
"""Columns of the model with official values of the BFS for the years before the projection."""

POPULATION_FILE = paths.REFERENCE_DIR / "bfs_bevoelkerung_2015_2025.csv"
"""Permanent resident population at the end of the year by age group, BFS, 2015 to 2025."""

MINIMUM_PENSION_FILE = paths.REFERENCE_DIR / "ahv_minimalrente_2001_2026.csv"
"""Minimum old-age pension of the years, BSV."""

PAST_OF_ASSUMPTIONS_FILE = paths.REFERENCE_DIR / "bfs_annahmen_1981_2025.csv"
"""The measured past of the developments with support points (``scripts/reference_bfs_annahmen.py``;
Entscheid Q-2.14 (Tempo und Trend der Entwicklungen))."""

CARDS = (
    "life_expectancy_at_birth_men",
    "life_expectancy_at_birth_women",
    "total_fertility_rate",
    "immigration",
    "emigration",
)
"""The developments the website shows with support points, past and pace: each the official
parameter, the column of the yearly table and the quantity of the past of the same name."""

FLOW_CARDS = ("immigration", "emigration")
"""The cards that count persons per year: the yearly table has no value in the base year."""

PACE_DISPLAY: dict[str, dict[str, Any]] = {
    "life_expectancy_at_birth_men": {"factor": 52, "decimals": 1, "unit": "weeks_per_year"},
    "life_expectancy_at_birth_women": {"factor": 52, "decimals": 1, "unit": "weeks_per_year"},
    "total_fertility_rate": {"factor": 1, "decimals": 4, "unit": "children_per_year"},
    "immigration": {"factor": 1, "decimals": 0, "unit": "persons_per_year"},
    "emigration": {"factor": 1, "decimals": 0, "unit": "persons_per_year"},
}
"""How the website writes the pace of a card: the factor from the unit of the series per year
(a life expectancy in years per year is shown in weeks per year: 52 weeks make a year), the
decimals and the key of the unit text."""

TREND_YEARS = 30
"""Length of the window of the past trend, in years up to the base year: the same span as from
the base year to the support point at the horizon of the BFS (Entscheid Q-2.14 (Tempo und Trend
der Entwicklungen))."""

ACCOUNTING_DECISION = "V-2.3"
"""The decision that says which accounting of the operating accounts a year takes."""

INDICATOR_DECISION = "D-3.1"
"""The decision that defines the indicators computed from official values with the formulas of
the model."""

OBSERVED_DECISIONS = (ACCOUNTING_DECISION, INDICATOR_DECISION)
"""Decisions behind the observed values."""

BACK_CALCULATION_COLUMNS = (
    "expenditure",
    "revenue_excl_capital_income",
    "pay_as_you_go_result",
    "pay_as_you_go_share",
    "contributions",
    "federal_contribution",
    "vat_revenue",
)
"""Columns of the back-calculation that the website shows next to the observed values: the items
the back-calculation is compared with (decision V-2.3) and what follows from them. Not the fund,
whose course depends on the return of the markets, and no amount at prices of 2025, because the
price index of this run starts in its own base year."""

BACK_CALCULATION_DECISIONS = ("V-2.1", "V-2.3")
"""Decisions behind the back-calculation: how it runs and what it is compared with."""

BSV_AMOUNTS = {**{name: name for name in FINANCE_TOLERANCES}, **REVENUE_PARTS}
"""Column of the model -> quantity of the tables of the BSV, for the amounts the model compares
with the financial perspectives (``ahv_model.finance_comparison``): expenditure, revenue,
pay-as-you-go result and fund, and the parts of the revenue."""

BSV_SCENARIOS = (BASE,)
"""The scenarios of the BSV that the website shows: the reference scenario only. ``low`` and
``high`` of the BSV combine population, economy and pensions in another way than low and high of
the model and must not stand next to them (Entscheid Q-3.1 (Referenzwerte und Preisbasis))."""

BSV_CURRENT_VARIANT = "geltende_ordnung"
"""Variant of the reference file with the perspectives under current law (as ``bsv_table``)."""

BSV_DECISION = "D-4.1"
"""The decision on how the model is compared with the current financial perspectives."""

BSV_REFERENCE_DECISION = "Q-3.1"
"""The decision on the reference values: price bases, and that only the reference scenario of the
BSV is compared."""

BSV_VINTAGES_DECISION = "V-3.1"
"""The decision on the earlier versions of the financial perspectives."""

BSV_DECISIONS = (BSV_DECISION, BSV_REFERENCE_DECISION, BSV_VINTAGES_DECISION, INDICATOR_DECISION)
"""Decisions behind the values of the BSV that the website shows."""


@dataclass(frozen=True)
class Quantity:
    """A column of the yearly table that the website shows.

    Attributes
    ----------
    column : str
        Name of the column in ``Results.yearly``.
    unit : str
        Kind of unit, a key of the text catalogue of the website (e.g. ``chf_million``).
    decisions : tuple[str, ...]
        Codes of the decisions that define the quantity or how it is computed.
    parameters : tuple[str, ...]
        The parameters that carry its most important official values and assumptions.
    """

    column: str
    unit: str
    decisions: tuple[str, ...]
    parameters: tuple[str, ...] = ()


def _with_2025_prices(quantity: Quantity) -> tuple[Quantity, Quantity]:
    """A quantity in current prices and the same in prices of the base year.

    The column in prices of the base year divides by the price index of the model; it cites the
    parameters of inflation in addition.
    """
    real = Quantity(
        column=f"{quantity.column}_2025_prices",
        unit=f"{quantity.unit}_2025_prices",
        decisions=quantity.decisions,
        parameters=(*quantity.parameters, "inflation", "inflation_after_2040"),
    )
    return quantity, real


QUANTITIES: tuple[Quantity, ...] = (
    Quantity(
        "fund_ratio",
        "percent_of_expenditure",
        ("D-3.1", "D-2.1", "D-4.6"),
        ("fund_start", "fund_real_return", "fund_real_return_after_2040"),
    ),
    *_with_2025_prices(
        Quantity(
            "fund",
            "chf_million",
            ("D-2.1", "D-2.3", "D-2.5", "D-4.6"),
            ("fund_start", "iv_debt_to_ahv", "fund_real_return", "fund_real_return_after_2040"),
        )
    ),
    *_with_2025_prices(
        Quantity("fund_excl_iv_debt", "chf_million", ("D-2.1", "D-2.2"), ("iv_debt_to_ahv",))
    ),
    *_with_2025_prices(
        Quantity(
            "fund_invested",
            "chf_million",
            ("D-2.1", "D-2.6"),
            ("iv_debt_to_ahv", "fund_tied_up_contribution_share"),
        )
    ),
    Quantity("pay_as_you_go_share", "percent_of_expenditure", ("D-3.1", "D-4.1")),
    *_with_2025_prices(Quantity("pay_as_you_go_result", "chf_million", ("D-4.1", "D-3.1"))),
    *_with_2025_prices(
        Quantity(
            "expenditure",
            "chf_million",
            ("C-5.1", "C-5.3", "C-4.1", "C-7.1", "C-7.2", "D-4.1"),
            ("expenditure_start", "minimum_pension", "thirteenth_pension_twelfths"),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "revenue_excl_capital_income",
            "chf_million",
            ("B-4.1", "D-1.1", "D-1.2", "D-1.5", "D-1.6", "D-4.1"),
            (
                "contribution_rate_employee",
                "contribution_rate_employer",
                "federal_contribution_rate",
                "vat_ahv_standard_rate_points",
            ),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "contributions",
            "chf_million",
            ("B-4.1", "B-4.3", "B-1.1", "B-1.4"),
            (
                "contribution_rate_employee",
                "contribution_rate_employer",
                "ahv_income_start",
                "real_wage_growth",
                "real_wage_growth_after_2040",
            ),
        )
    ),
    *_with_2025_prices(
        Quantity("federal_contribution", "chf_million", ("D-1.1",), ("federal_contribution_rate",))
    ),
    *_with_2025_prices(
        Quantity(
            "vat_revenue",
            "chf_million",
            ("D-1.2", "D-1.3", "D-1.4", "D-1.5"),
            ("vat_ahv_standard_rate_points", "vat_revenue_ahv_start", "vat_real_growth"),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "investment_result",
            "chf_million",
            ("D-2.3", "D-2.4", "D-2.5"),
            ("fund_real_return", "fund_real_return_after_2040"),
        )
    ),
    Quantity(
        "population_total",
        "persons",
        ("A-1.1", "A-4.1"),
        ("total_fertility_rate", "immigration", "emigration"),
    ),
    Quantity("population_20_64", "persons", ("A-1.1", "A-4.1")),
    Quantity(
        "population_65_plus",
        "persons",
        ("A-1.1", "A-4.1", "A-2.3"),
        ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women"),
    ),
    Quantity("old_age_dependency_ratio", "per_100", ("D-3.1",)),
    Quantity("workers_per_pensioner", "persons_per_pension", ("D-3.1",)),
    Quantity("required_contribution_points", "percentage_points", ("D-3.1",)),
    Quantity("required_vat_points", "percentage_points", ("D-3.1", "D-1.2")),
    *_with_2025_prices(
        Quantity(
            "birth_capital_payments",
            "chf_million",
            ("D-5.1", "D-5.2"),
            ("birth_capital_amount", "birth_capital_start_year", "birth_capital_financed_by_ahv"),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "birth_capital_fund",
            "chf_million",
            ("D-5.1", "D-5.2", "D-5.3"),
            (
                "birth_capital_amount",
                "birth_capital_payout_shift",
                "birth_capital_nominal_return",
                "birth_capital_inflation",
                "birth_capital_cost_rate",
            ),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "birth_capital_relief",
            "chf_million",
            ("D-5.3", "D-5.4"),
            (
                "birth_capital_amount",
                "birth_capital_payout_shift",
                "birth_capital_financed_by_ahv",
            ),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "el_ahv_total",
            "chf_million",
            ("D-6.1", "D-6.2", "D-6.3"),
            ("el_ahv_take_up_rate", "el_ahv_cost_per_case_start", "el_ahv_real_cost_growth"),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "solidarity_fund_payments",
            "chf_million",
            ("D-6.4",),
            ("solidarity_fund_amount", "solidarity_fund_start_year"),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "solidarity_fund_fund",
            "chf_million",
            ("D-6.4",),
            (
                "solidarity_fund_amount",
                "solidarity_fund_nominal_return",
                "solidarity_fund_inflation",
                "solidarity_fund_cost_rate",
                "solidarity_fund_payout_after_years",
            ),
        )
    ),
    *_with_2025_prices(
        Quantity(
            "solidarity_fund_payouts",
            "chf_million",
            ("D-6.4",),
            ("solidarity_fund_amount", "solidarity_fund_lasting_payout"),
        )
    ),
    Quantity(
        "minimum_pension",
        "chf_per_month",
        ("C-4.1", "C-4.2", "C-4.5"),
        ("minimum_pension", "pension_index_wage_weight"),
    ),
)
"""The quantities of the website, each with its decisions and its main parameters. A test checks
that every column exists, every code stands in the catalog and every parameter is one."""

BAND_DECISION = "V-5.1"
"""The decision behind the band of earlier forecasts around the line of a quantity."""

QUANTITIES = tuple(
    replace(q, decisions=(*q.decisions, BAND_DECISION)) if q.column in BAND_QUANTITIES else q
    for q in QUANTITIES
)


@dataclass(frozen=True)
class Inputs:
    """Everything a run needs, loaded and checked once."""

    sources: SourceRegistry
    parameter_set: ParameterSet
    tables: Mapping[str, pd.DataFrame]
    assumptions: AssumptionSet


@cache
def inputs() -> Inputs:
    """Load and check the sources, the parameters with their tables and the assumptions (slow)."""
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
    assumptions = load_assumptions(paths.ASSUMPTIONS_FILE, parameter_set, sources)
    return Inputs(sources, parameter_set, tables, assumptions)


@cache
def _tables_of(official: str) -> dict[str, ResolvedTable]:
    """The tables of an official scenario, read-only.

    No setting of the website changes a table, and turning the files into arrays takes longer than
    a run of the model; so the browser does it once per scenario.
    """
    data = inputs()
    tables = {
        table_id: resolve_table(data.parameter_set.tables[table_id], frame, official)
        for table_id, frame in data.tables.items()
    }
    for table in tables.values():
        table.years.flags.writeable = False
        table.values.flags.writeable = False
    return tables


def resolved_settings(based_on: str, values: Mapping[str, Setting]) -> ResolvedParameters:
    """The parameters of the settings of the website, as :func:`resolve` gives them.

    Raises
    ------
    SliderError
        With every problem of :func:`slider_problems`.
    """
    parameter_set = inputs().parameter_set
    scenario = slider_scenario(parameter_set, based_on, values)
    parameters = resolve(parameter_set, scenario or based_on)
    tables = _tables_of(parameters.official_scenario)
    horizons = {table_id: parameter_set.tables[table_id].horizon for table_id in tables}
    return replace(
        parameters, tables=dict(tables), official_until={**parameters.official_until, **horizons}
    )


# --------------------------------------------------------------------------------------
# Numbers of a run
# --------------------------------------------------------------------------------------


def _number(value: float) -> float | None:
    """A float for JSON: ``None`` where the model has no value (``NaN``)."""
    number = float(value)
    return None if math.isnan(number) else number


GAP_QUANTITIES: tuple[Quantity, ...] = (
    Quantity("financing_gap_2025_prices", "chf_million_2025_prices", ("D-4.1", "D-3.1")),
    Quantity("financing_gap_contribution_points", "percentage_points", ("D-3.1", "D-3.2")),
    Quantity("financing_gap_vat_points", "percentage_points", ("D-3.1", "D-3.2", "D-1.2")),
    Quantity(
        "financing_gap_expenditure_cut_2025_prices",
        "chf_million_2025_prices",
        ("D-3.1", "D-1.1"),
        ("federal_contribution_rate",),
    ),
)
"""The financing gap per year, derived from the yearly table for the website only: the negative
pay-as-you-go result in million francs at prices of the base year, and the same gap in
contribution points, in VAT points and as lower expenditure. Zero in a year without a gap; no new
calculation."""


def gap_columns(yearly: pd.DataFrame) -> dict[str, np.ndarray]:
    r"""The columns of :data:`GAP_QUANTITIES` from the columns of the model, ``[year]``.

    Lower expenditure closes a gap only in part, because the Confederation pays the share
    :math:`b` of the expenditure (Art. 103 AHVG) and then pays less, too. A cut of :math:`-U/(1-b)`
    balances the pay-as-you-go result :math:`U`. The share is read off the run: the contribution of
    the Confederation over the expenditure it is paid on.
    """
    gap = np.maximum(0.0, -yearly["pay_as_you_go_result_2025_prices"].to_numpy(dtype=float))
    outside = yearly[list(OUTSIDE_FEDERAL_BASE)].to_numpy(dtype=float).sum(axis=1)
    paid_on = yearly["expenditure"].to_numpy(dtype=float) - outside
    federal_share = yearly["federal_contribution"].to_numpy(dtype=float) / paid_on
    return {
        "financing_gap_2025_prices": gap,
        "financing_gap_expenditure_cut_2025_prices": gap / (1 - federal_share),
        "financing_gap_contribution_points": np.maximum(
            0.0, yearly["required_contribution_points"].to_numpy(dtype=float)
        ),
        "financing_gap_vat_points": np.maximum(
            0.0, yearly["required_vat_points"].to_numpy(dtype=float)
        ),
    }


def series(yearly: pd.DataFrame) -> dict[str, list[float | None]]:
    """The columns of the quantities and the gap columns, one value per model year, unrounded."""
    result = {q.column: [_number(v) for v in yearly[q.column]] for q in QUANTITIES}
    result.update(
        {name: [_number(v) for v in values] for name, values in gap_columns(yearly).items()}
    )
    return result


GROWTH_DECIMALS = 3
"""Decimals of the growth by cause in million francs (a thousand francs): the page shows billions
and shares, and the files stay small."""


def growth(yearly: pd.DataFrame) -> dict[str, list[float]]:
    """The growth of the expenditure since the base year by cause (decision C-4.6).

    ``total`` and one entry per cause of :data:`ahv_model.expenditure_growth.CAUSES` and ``pots``,
    the payments into the pots minus the pensions they replace; million francs at current prices
    per model year. The causes and ``pots`` add up to ``total``. The page shows the line of the
    pots where it is not zero.
    """
    causes = growth_causes(yearly)
    return {
        name: [round(float(v), GROWTH_DECIMALS) for v in causes[name]]
        for name in ("total", *CAUSES, "pots")
    }


def _first(years: pd.Index) -> int | None:
    return int(years.min()) if len(years) else None


def _last(years: pd.Index) -> int | None:
    return int(years.max()) if len(years) else None


def landmarks(yearly: pd.DataFrame) -> dict[str, int | None]:
    """Years read off the yearly table that the website names in words.

    * ``fund_below_one_expenditure_first``: first year in which the fund is smaller than the
      expenditure of the year (``fund_ratio`` below 100 percent).
    * ``fund_used_up_first``, ``fund_used_up_last``, ``fund_used_up_years``: first and last year
      that ends without money in the fund, the loan to the IV left out
      (:func:`ahv_model.finance.indicators.used_up`, decision D-2.1), and the number of such years.
      This is what the website calls «aufgebraucht».
    * ``fund_debt_interest_first``: first year in which nothing is invested any more and the AHV
      would have to borrow: the model charges interest on a debt instead of paying a return
      (:func:`ahv_model.finance.fund.interest_bearing_capital`, decision D-2.5). Never later than
      ``fund_used_up_first`` plus one year; only a run without this year has money that lasts.
    * ``fund_negative_first``, ``fund_negative_last``, ``fund_negative_years``: first and last
      year with a negative fund, the loan to the IV included, and the number of such years: where
      the line of the chart lies below zero.
    * ``pay_as_you_go_negative_first``: first year with a negative pay-as-you-go result.
    * ``solidarity_fund_empty_first``: first year in which the solidarity fund is used up
      (:func:`ahv_model.web_pots.empty_year`; ``None`` without the lever and with a lasting payout).

    ``None`` if no year of the run meets the condition.
    """
    below = yearly.index[yearly["fund_ratio"] < ONE_YEAR_OF_EXPENDITURE]
    used_up = yearly.index[indicators.used_up(yearly[indicators.USED_UP_COLUMN].to_numpy())]
    tied_up = yearly["fund_excl_iv_debt"] - yearly[indicators.INVESTED_COLUMN]
    bearing = interest_bearing_capital(
        yearly["fund"].shift(1).to_numpy(),
        yearly["iv_debt"].shift(1).to_numpy(),
        yearly["pay_as_you_go_result"].to_numpy(),
        tied_up.shift(1).to_numpy(),
    )
    negative = yearly.index[yearly["fund"] < 0]
    deficit = yearly.index[yearly["pay_as_you_go_result"] < 0]
    return {
        "fund_below_one_expenditure_first": _first(below),
        "fund_used_up_first": _first(used_up),
        "fund_used_up_last": _last(used_up),
        "fund_used_up_years": len(used_up),
        "fund_debt_interest_first": _first(yearly.index[bearing < 0]),
        "fund_negative_first": _first(negative),
        "fund_negative_last": _last(negative),
        "fund_negative_years": len(negative),
        "pay_as_you_go_negative_first": _first(deficit),
        "solidarity_fund_empty_first": web_pots.empty_year(yearly),
    }


def periods(yearly: pd.DataFrame) -> dict[str, dict[str, int] | None]:
    """Periods read off the yearly table that the charts offer as quick choices.

    * ``until_fund_used_up``: from the first year of the run to the first year that ends without
      money in the fund (:func:`landmarks`). ``None`` if there is no such year.
    * ``fastest_ageing``: the years in which the old-age dependency ratio rises fastest. A rise is
      the step from one year to the next. The period holds the year with the largest rise and the
      years before and after it, without a gap, whose rise is at least :data:`STRONG_RISE` of the
      largest; it begins with the year before the first of these rises.
    """
    years = [int(year) for year in yearly.index]
    used_up = yearly.index[indicators.used_up(yearly[indicators.USED_UP_COLUMN].to_numpy())]
    ratio = [float(value) for value in yearly["old_age_dependency_ratio"]]
    rise = {year: ratio[place] - ratio[place - 1] for place, year in enumerate(years) if place}
    largest = max(rise.values())

    def strong(year: int) -> bool:
        return year in rise and rise[year] >= STRONG_RISE * largest

    first = last = max(rise, key=lambda year: rise[year])
    while strong(first - 1):
        first -= 1
    while strong(last + 1):
        last += 1
    return {
        "until_fund_used_up": (
            {"from": years[0], "to": int(used_up.min())} if len(used_up) else None
        ),
        "fastest_ageing": {"from": first - 1, "to": last},
    }


# --------------------------------------------------------------------------------------
# Where a number comes from
# --------------------------------------------------------------------------------------


def decision_codes(refs: list[SourceRef] | list[str], *texts: str | None) -> list[str]:
    """The decisions a value cites: as a source (``entscheid_c_2_1``) or in a text, in order."""
    codes: list[str] = []
    for ref in refs:
        identifier = ref if isinstance(ref, str) else ref.id
        code = code_of_source_id(identifier)
        if code is not None:
            codes.append(code)
        if not isinstance(ref, str) and ref.at:
            codes.extend(codes_in(ref.at))
    for part in texts:
        codes.extend(codes_in(part or ""))
    return list(dict.fromkeys(codes))


def _source_refs(refs: list[SourceRef]) -> list[dict[str, Any]]:
    """The sources of a value that are not decisions, each with its location."""
    return [
        {"id": ref.id, "at": ref.at, "for": sorted(ref.coverage)}
        for ref in refs
        if code_of_source_id(ref.id) is None
    ]


def _compact(values: Any) -> float | list[float | None] | None:
    """One number if a parameter has the same value in every year, else one per year."""
    numbers = [_number(v) for v in values]
    return numbers[0] if all(n == numbers[0] for n in numbers) else numbers


def _mean_to_horizon(parameter: Parameter, resolved: ResolvedParameters) -> float | None:
    """The mean of an official time path from the first projection year to its horizon.

    ``None`` for a parameter without a horizon or a path. It is the mean the BSV states for its
    rates
    (the bars of a rate on the website show it); the years come from the resolved parameters.
    """
    if parameter.horizon is None or parameter.path is None:
        return None
    years = [int(year) for year in resolved.years]
    values = resolved.values[parameter.id]
    inside = [
        float(v)
        for year, v in zip(years, values, strict=True)
        if years[0] < year <= parameter.horizon
    ]
    return float(np.mean(inside)) if inside else None


def parameter_entry(
    parameter: Parameter, parameter_set: ParameterSet, resolved: Mapping[str, ResolvedParameters]
) -> dict[str, Any]:
    """One parameter for the website: texts, kind, slider range, values, sources and decisions.

    ``values`` holds what the model reads in the scenarios base, low and high: one number, or
    one per model year for a time path (low and high only where they differ from base). After the
    horizon of an official parameter these are the values of the assumption that continues it.
    ``path_start`` is the first year of the time path in the parameter file: a path that continues
    an official series starts after its horizon, and the years before it in ``values`` repeat its
    first value and are not read by the model.
    """
    values = {name: _compact(resolved[name].values[parameter.id]) for name in OFFICIAL}
    continuation = parameter_set.continuation_of(parameter.id)
    return {
        "label": parameter.label,
        "description": parameter.description,
        "unit": parameter.unit,
        "kind": parameter.kind.value,
        "set_by": parameter.set_by,
        "rationale": parameter.rationale,
        "no_alternative": parameter.no_alternative,
        "horizon": parameter.horizon,
        "continues": parameter.continues,
        "continued_by": continuation.id if continuation is not None else None,
        "has_path": parameter.path is not None,
        "mean_to_horizon": _mean_to_horizon(parameter, resolved[BASE]),
        "path_start": min(parameter.path) if parameter.path else None,
        "slider": slider_entry(parameter, parameter_set),
        "values": {
            name: value for name, value in values.items() if name == BASE or value != values[BASE]
        },
        "sources": _source_refs(parameter.sources),
        "decisions": decision_codes(parameter.sources, parameter.rationale),
    }


def past_trend(years: list[int], values: list[float], first: int, last: int) -> float:
    r"""The trend of a measured series: slope of the least-squares line from ``first`` to ``last``.

    @eq-trend-vergangenheit; Entscheid Q-2.14 (Tempo und Trend der Entwicklungen). With the
    measured values :math:`x_t` of the years :math:`t` in the window and their means
    :math:`\bar t` and :math:`\bar x`:

    .. math::

        b = \frac{\sum_t (t - \bar t)(x_t - \bar x)}{\sum_t (t - \bar t)^2}

    A line through all years of the window, not the difference of its first and last year, so
    that a single year such as 2015 (influenza) or 2020 (pandemic) weighs little.

    Parameters
    ----------
    years : list[int]
        The years of the measured values; gaps are allowed.
    values : list[float]
        The measured values, in the unit of the series.
    first, last : int
        The window, both years included.

    Returns
    -------
    float
        :math:`b`, in the unit of the series per year.
    """
    inside = [
        (year, value) for year, value in zip(years, values, strict=True) if first <= year <= last
    ]
    t = np.array([year for year, _ in inside], dtype=float)
    x = np.array([value for _, value in inside], dtype=float)
    return float(((t - t.mean()) * (x - x.mean())).sum() / ((t - t.mean()) ** 2).sum())


def pace(yearly: pd.Series, points: list[int]) -> list[dict[str, Any]]:
    r"""The mean change per year between support points, :math:`(x_{y_1} - x_{y_0}) / (y_1 - y_0)`.

    Entscheid Q-2.14 (Tempo und Trend der Entwicklungen).

    Parameters
    ----------
    yearly : pandas.Series
        One value per model year, indexed by year.
    points : list[int]
        The years of the support points, the base year first.

    Returns
    -------
    list[dict[str, Any]]
        One entry per segment: ``from``, ``to`` (years), ``per_year`` (unit of the series per year).
    """
    first = yearly.index[points[0] <= yearly.index]
    values = yearly.loc[first].dropna()
    begin = int(
        values.index[0]
    )  # a flow has no value in the base year: the pace starts at its first value
    marks = [begin, *points[1:]]
    return [
        {
            "from": start,
            "to": end,
            "per_year": _number((float(yearly[end]) - float(yearly[start])) / (end - start)),
        }
        for start, end in pairwise(marks)
    ]


def card_points(parameter_set: ParameterSet) -> dict[str, list[int]]:
    """The years of the support points of each card: base year, horizon, last model year."""
    years = parameter_set.years
    return {
        card: [years.start, int(horizon), years.end]
        for card in CARDS
        if (horizon := parameter_set[card].horizon) is not None
    }


def card_runs(yearly: pd.DataFrame) -> dict[str, Any]:
    """Each card in a run: its values per model year and its pace (:func:`pace`).

    The values come from the yearly table of the model (for the life expectancy: the one its
    mortality gives), not from the parameter.
    """
    points = card_points(inputs().parameter_set)
    return {
        card: {
            "values": [_number(value) for value in yearly[card]],
            "pace": pace(yearly[card], years),
        }
        for card, years in points.items()
    }


def emigration_limited_from(parameters: ResolvedParameters, yearly: pd.DataFrame) -> int | None:
    """First year with fewer emigrations than the setting asks for, or ``None``.

    When a setting shrinks the population, the limit of the emigration rates holds the total below
    the one of the setting (Entscheid A-1.9 (Obergrenze der Auswanderung)). The website then says
    so on the cards of the migration instead of hiding it.
    """
    asked = parameters["emigration"][1:]
    computed = yearly["emigration"].to_numpy(dtype=float)[1:]
    limited = asked - computed > 0.5  # half a person: rounding is no limit
    return int(parameters.years[1:][np.argmax(limited)]) if limited.any() else None


def rate_runs(resolved: ResolvedParameters) -> dict[str, list[float]]:
    """The rates with a support point (wages, prices, return …) as the run uses them, per year.

    A card shows the value of a year; how the line gets there and what holds after the official
    horizon is the rule of the model (Entscheid Q-2.12), so the values come from the resolved
    parameters and not from the website.
    """
    parameter_set = inputs().parameter_set
    developments = card_points(parameter_set)
    rates = [
        parameter.id
        for parameter in parameter_set.parameters.values()
        if parameter.id not in developments and support_year(parameter, parameter_set) is not None
    ]
    return {rate: [float(value) for value in np.asarray(resolved[rate])] for rate in rates}


def law_runs(resolved: ResolvedParameters, values: Mapping[str, Setting]) -> dict[str, list[float]]:
    """The laws a setting changes, as the run uses them, per year (Entscheid Q-2.13).

    The card of a law draws the stages of the reform from here, so the rule of the transition
    stands only in the model. An uncertain assumption can change a law, too (Entscheid L-3.6).
    """
    data = inputs()
    changed = dict.fromkeys(name for name in values if not is_assumption(name))
    changed |= dict.fromkeys(overrides_of(data.assumptions, values))
    return {
        name: [float(value) for value in np.asarray(resolved[name])]
        for name in changed
        if is_law(data.parameter_set[name], data.parameter_set)
    }


def cards() -> dict[str, Any]:
    """The developments with support points for the website: past, trend and support years.

    Returns
    -------
    dict[str, Any]
        Card (the official parameter) -> ``continuation`` (the parameter after the horizon),
        ``support_years``, ``past`` (``years``, ``values``, ``unit``, ``source``, ``at`` per
        year), ``trend`` (``from``, ``to``, ``per_year``; :func:`past_trend`).
    """
    parameter_set = inputs().parameter_set
    past = load_reference(PAST_OF_ASSUMPTIONS_FILE)
    base_year = parameter_set.years.start
    result: dict[str, Any] = {}
    for card, points in card_points(parameter_set).items():
        rows = past[past["quantity"] == card].sort_values("year")
        years = [int(year) for year in rows["year"]]
        values = [float(value) for value in rows["value"]]
        continuation = parameter_set.continuation_of(card)
        first = base_year - TREND_YEARS + 1
        result[card] = {
            "continuation": continuation.id if continuation is not None else None,
            "support_years": points[1:],
            "pace_display": PACE_DISPLAY[card],
            "past": {
                "years": years,
                "values": values,
                "unit": rows["unit"].iloc[0],
                "source": rows["source_id"].iloc[0],
                "at": list(rows["at"]),
            },
            "trend": {
                "from": first,
                "to": base_year,
                "per_year": past_trend(years, values, first, base_year),
            },
        }
    return result


def support_year(parameter: Parameter, parameter_set: ParameterSet) -> int | None:
    """The year of the support point that the slider of a development sets.

    The official path has its support point at its horizon (2055 for the BFS), the assumption that
    continues it in the last model year (Entscheid Q-2.12 (Stützpunkte für Entwicklungen)).

    Returns
    -------
    int | None
        The year, or ``None`` for a parameter that is no development.
    """
    if not is_development(parameter, parameter_set):
        return None
    if parameter.continues is not None:
        return parameter_set.years.end
    return parameter.horizon


def slider_entry(parameter: Parameter, parameter_set: ParameterSet) -> dict[str, Any] | None:
    """The slider of a parameter on the website: range, step, and what a value of it sets.

    ``min`` and ``max`` are the range on the website (Entscheid Q-2.10 (Regler und
    Reglerbereiche)); ``offered`` is false for a slider that only scenario files use.
    ``support_year`` is the year of the support point a development sets, ``reform`` whether a law
    takes a start year and a transition.
    """
    slider = parameter.slider
    if slider is None:
        return None
    low, high = slider.site_range
    return {
        "min": low,
        "max": high,
        "step": float(slider.step),
        "offered": slider.offered_on_site,
        "reason": slider.site.reason if slider.site is not None else None,
        "support_year": support_year(parameter, parameter_set),
        "reform": is_law(parameter, parameter_set),
    }


def table_entry(table: Table) -> dict[str, Any]:
    """One table by age and sex for the website (the values stay in the CSV file)."""
    after = [table.after_horizon] if table.after_horizon else []
    return {
        "label": table.label,
        "description": table.description,
        "unit": table.unit,
        "kind": table.kind,
        "file": table.file,
        "horizon": table.horizon,
        "set_by": table.set_by,
        "rationale": table.rationale,
        "no_alternative": table.no_alternative,
        "sources": [
            {"id": source_id, "at": None, "for": [BASE]}
            for source_id in table.sources
            if code_of_source_id(source_id) is None
        ],
        "decisions": decision_codes([*table.sources, *after], table.rationale),
    }


def source_entry(source: Source, registry: SourceRegistry) -> dict[str, Any]:
    """One source of the register: publisher, title, address, date, licence and checksum."""
    return {
        "title": source.title,
        "publisher": source.publisher,
        "kind": source.kind.value,
        "official": registry.is_official(source),
        "url": source.url,
        "table": source.table,
        "retrieved": source.retrieved.isoformat() if source.retrieved else None,
        "license": source.license,
        "redistributable": source.redistributable,
        "sha256": source.sha256,
    }


def catalog_entries() -> dict[str, dict[str, str]]:
    """Every decision of the catalog: title, page and fixed anchor.

    Raises
    ------
    ValueError
        If the catalog has a problem of form (``uv run ahv check`` lists them).
    """
    catalog, problems = load_catalog(paths.REPO_ROOT)
    if problems:
        raise ValueError("\n".join(problems))
    return {
        code: {
            "title": decision.title,
            "page": Path(decision.page).name,
            "anchor": anchor(code),
        }
        for code, decision in catalog.items()
    }


# --------------------------------------------------------------------------------------
# The runs of the website
# --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class SiteRun:
    """One run the website shows: an official scenario or an additional parameter set."""

    id: str
    yearly: pd.DataFrame
    scenario: Scenario | None = None
    file: str | None = None

    @property
    def based_on(self) -> str | None:
        """The official scenario an additional parameter set deviates from."""
        return self.scenario.based_on if self.scenario is not None else None


def scenario_files() -> list[Path]:
    """The additional parameter sets that project the same years as the base case.

    The sets of the back-calculation and of the test against the past have their own years and
    their own base year; the method report shows them, the website does not.
    """
    data = inputs()
    files = []
    for path in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        scenario = load_scenario(path, data.parameter_set, data.sources)
        if scenario.years is None:
            files.append(path)
    return files


def site_runs() -> list[SiteRun]:
    """Run base, low, high and every file of :func:`scenario_files`."""
    data = inputs()
    runs = [
        SiteRun(id=name, yearly=run(resolve(data.parameter_set, name, data.tables)).yearly)
        for name in OFFICIAL
    ]
    for path in scenario_files():
        scenario = load_scenario(path, data.parameter_set, data.sources)
        yearly = run(resolve(data.parameter_set, scenario, data.tables)).yearly
        file = path.relative_to(paths.REPO_ROOT).as_posix()
        runs.append(SiteRun(id=scenario.id, yearly=yearly, scenario=scenario, file=file))
    return runs


def _override_entry(override: Override) -> dict[str, Any]:
    def years(path: Mapping[int, float] | None) -> dict[str, float] | None:
        return None if path is None else {str(year): float(v) for year, v in path.items()}

    reform = override.reform
    return {
        "value": None if override.value is None else float(override.value),
        "path": years(override.path),
        "support": years(override.support),
        "reform": None if reform is None else reform.model_dump(),
        "kind": override.kind,
        "set_by": override.set_by,
        "rationale": override.rationale,
        "sources": _source_refs(override.sources),
        "decisions": decision_codes(override.sources, override.rationale),
    }


def run_entry(site_run: SiteRun) -> dict[str, Any]:
    """One run for the website: what it changes, its numbers and its landmarks."""
    entry: dict[str, Any] = {
        "based_on": site_run.based_on,
        "file": site_run.file,
        "yearly": series(site_run.yearly),
        "landmarks": landmarks(site_run.yearly),
        "periods": periods(site_run.yearly),
        "cards": card_runs(site_run.yearly),
    }
    if site_run.scenario is None:  # the official scenarios; a scenario file sets more than a slider
        entry["growth"] = growth(site_run.yearly)
        entry["financing_need"] = financing_need(site_run.id, {}, site_run.yearly)
    if site_run.scenario is not None:
        entry["label"] = site_run.scenario.label
        entry["description"] = site_run.scenario.description
        entry["overrides"] = {
            parameter_id: _override_entry(override)
            for parameter_id, override in site_run.scenario.overrides.items()
        }
    return entry


# --------------------------------------------------------------------------------------
# The years before the projection: official values and the back-calculation
# --------------------------------------------------------------------------------------


def _part(rows: pd.DataFrame, quantity: str, years: list[int]) -> dict[str, Any]:
    """Label, source and location per year of one quantity of a reference file."""
    lines = rows[rows["quantity"] == quantity].set_index("year").loc[years]
    source_ids = set(lines["source_id"])
    if len(source_ids) != 1:
        raise ValueError(f"{quantity}: more than one source id from {years[0]} to {years[-1]}")
    return {
        "quantity": quantity,
        "label": str(lines["label"].iloc[0]),
        "source": source_ids.pop(),
        "at": [str(at) for at in lines["at"]],
        "values": [float(value) for value in lines["value"]],
    }


def _observed_entry(
    values: Any, parts: list[dict[str, Any]], rule: str | None = None, accounts: bool = False
) -> dict[str, Any]:
    """One observed quantity: its values, where each comes from and how it is derived.

    ``accounts`` marks a value of the operating accounts, whose accounting changes in 2024.
    """
    decisions = [INDICATOR_DECISION] if rule in INDICATORS else []
    return {
        "values": [float(value) for value in values],
        "parts": parts,
        "rule": rule,
        "accounts": accounts,
        "decisions": decisions + ([ACCOUNTING_DECISION] if accounts else []),
    }


def observed() -> dict[str, Any]:
    """Official values of the years up to the base year, for the charts of the past.

    Amounts are those of the operating accounts of the AHV at current prices, as
    ``ahv_model.back_calculation.accounts`` reads them: up to 2023 in the old accounting, from
    2024 in the new one (decision V-2.3). The population is the permanent resident population at
    the end of the year (BFS). Three indicators are computed from these official values with the
    functions of the model (``ahv_model.finance.indicators``), so that they mean the same as in
    the projection: fund and pay-as-you-go result in percent of the expenditure, and the old-age
    dependency ratio. No value is at prices of 2025: the official figures are at current prices.

    Returns
    -------
    dict[str, Any]
        ``years`` (from the first year of the operating accounts to the base year),
        ``accounting`` (the accounting of each year) and ``quantities``: column of the model ->
        ``values`` (one per year), ``parts`` (per official item: ``label``, ``source``, ``at``
        and ``values`` per year), ``rule`` (``None`` for a value as published, otherwise the name
        of what was computed from the parts), ``accounts`` (a value of the operating accounts)
        and ``decisions``.
    """
    # Imported here: only the build of the website reads the reference files, not the browser.
    from ahv_model.back_calculation import ACCOUNTS_FILE, accounting_of, accounts

    base_year = int(resolve(inputs().parameter_set, BASE, inputs().tables).years[0])
    table = accounts()
    years = [int(year) for year in table.index if int(year) <= base_year]
    accounting = [accounting_of(year) for year in years]
    lines = load_reference(ACCOUNTS_FILE)
    lines = lines[lines["price_basis"] == BSV_CURRENT_PRICES]
    # of a year with two accountings, the line of the accounting that ``accounts`` takes
    taken = lines[lines["accounting"] == lines["year"].map(accounting_of)]
    people = load_reference(POPULATION_FILE)
    pension = load_reference(MINIMUM_PENSION_FILE)

    def account(item: str) -> dict[str, Any]:
        return _part(taken, item, years)

    def population(column: str) -> dict[str, Any]:
        return _part(people, column, years)

    amounts = table.loc[years]
    quantities = {
        column: _observed_entry(amounts[item], [account(item)], accounts=True)
        for column, item in OBSERVED_ACCOUNTS.items()
    }
    quantities["investment_result"] = _observed_entry(
        amounts["investment_result"],
        [account(item) for item in INVESTMENT_RESULT_ITEMS],
        rule="investment_result",
        accounts=True,
    )
    quantities["fund_ratio"] = _observed_entry(
        indicators.fund_ratio(amounts["fund"].to_numpy(), amounts["expenditure"].to_numpy()),
        [account("fund"), account("expenditure")],
        rule="fund_ratio",
        accounts=True,
    )
    quantities["pay_as_you_go_share"] = _observed_entry(
        indicators.pay_as_you_go_share(
            amounts["pay_as_you_go_result"].to_numpy(), amounts["expenditure"].to_numpy()
        ),
        [account("pay_as_you_go_result"), account("expenditure")],
        rule="pay_as_you_go_share",
        accounts=True,
    )
    for column in OBSERVED_POPULATION:
        part = population(column)
        quantities[column] = _observed_entry(part["values"], [part])
    aged, working = population("population_65_plus"), population("population_20_64")
    quantities["old_age_dependency_ratio"] = _observed_entry(
        indicators.old_age_dependency_ratio(
            pd.Series(aged["values"]).to_numpy(), pd.Series(working["values"]).to_numpy()
        ),
        [aged, working],
        rule="old_age_dependency_ratio",
    )
    minimum = _part(pension, "minimum_pension", years)
    quantities["minimum_pension"] = _observed_entry(minimum["values"], [minimum])
    return {"years": years, "accounting": accounting, "quantities": quantities}


def back_calculation() -> dict[str, Any]:
    """The back-calculation of the model for the years before the projection (decision V-2.1).

    The same core runs from the first year of the operating accounts with the observed
    population and the law of each year; its first year holds the start values, the years after
    it are computed. The website shows it next to the official values.

    Returns
    -------
    dict[str, Any]
        ``years``, ``file`` (the scenario file of the run), ``decisions`` and ``yearly``: the
        columns of :data:`BACK_CALCULATION_COLUMNS`, one value per year, unrounded.
    """
    # Imported here: only the build of the website runs the back-calculation, not the browser.
    from ahv_model.back_calculation import BACK_CALCULATION_FILE, back_calculation_inputs

    yearly = run(back_calculation_inputs(), "actual").yearly
    return {
        "years": [int(year) for year in yearly.index],
        "file": BACK_CALCULATION_FILE.relative_to(paths.REPO_ROOT).as_posix(),
        "decisions": list(BACK_CALCULATION_DECISIONS),
        "yearly": {
            column: [_number(value) for value in yearly[column]]
            for column in BACK_CALCULATION_COLUMNS
        },
    }


def _published(parts: list[dict[str, Any]], decisions: list[str]) -> dict[str, Any]:
    """A value of the BSV as published: one item of its tables."""
    return {"values": parts[0]["values"], "parts": parts, "rule": None, "decisions": decisions}


def _indicator(rule: str, parts: list[dict[str, Any]], decisions: list[str]) -> dict[str, Any]:
    """An indicator computed from two published items with the function of the model."""
    function = {
        "fund_ratio": indicators.fund_ratio,
        "pay_as_you_go_share": indicators.pay_as_you_go_share,
    }[rule]
    values = function(*(pd.Series(part["values"]).to_numpy() for part in parts))
    return {
        "values": [float(value) for value in values],
        "parts": parts,
        "rule": rule,
        "decisions": [INDICATOR_DECISION, *decisions],
    }


def _bsv_scenario(lines: pd.DataFrame, scenario: str, years: list[int]) -> dict[str, Any]:
    """The columns of the model in one scenario of the current financial perspectives."""
    decisions = [BSV_DECISION, BSV_REFERENCE_DECISION]
    of_scenario = lines[lines["scenario"] == scenario]

    def part(quantity: str, basis: str) -> dict[str, Any]:
        return _part(of_scenario[of_scenario["price_basis"] == basis], quantity, years)

    columns: dict[str, Any] = {}
    for column, quantity in BSV_AMOUNTS.items():
        columns[column] = _published([part(quantity, BSV_CURRENT_PRICES)], decisions)
        columns[f"{column}_2025_prices"] = _published([part(quantity, BSV_PRICE_BASIS)], decisions)
    columns["fund_ratio"] = _published([part("fund_ratio", BSV_CURRENT_PRICES)], decisions)
    columns["pay_as_you_go_share"] = _indicator(
        "pay_as_you_go_share",
        [part("pay_as_you_go_result", BSV_CURRENT_PRICES), part("expenditure", BSV_CURRENT_PRICES)],
        decisions,
    )
    return columns


def _bsv_vintage(lines: pd.DataFrame) -> dict[str, Any]:
    """The columns of the model in one earlier version, at current prices."""
    decisions = [BSV_VINTAGES_DECISION]
    years = sorted({int(year) for year in lines["year"]})

    def part(quantity: str) -> dict[str, Any]:
        return _part(lines, quantity, years)

    columns = {name: _published([part(name)], decisions) for name in FINANCE_TOLERANCES}
    columns["fund_ratio"] = _indicator("fund_ratio", [part("fund"), part("expenditure")], decisions)
    columns["pay_as_you_go_share"] = _indicator(
        "pay_as_you_go_share", [part("pay_as_you_go_result"), part("expenditure")], decisions
    )
    return {"years": years, "quantities": columns}


def missed_thresholds() -> dict[str, list[int]]:
    """The years in which the base case misses a threshold against the BSV (decision D-4.1).

    One entry per quantity with a threshold, empty if it holds in every year. The population
    starts as in the scenario of the BFS, as the thresholds demand (decision D-4.2); a year counts
    as missed if one of the two price bases misses.
    """
    # Imported here: only the build of the website compares with the BSV, not the browser.
    from ahv_model.finance_comparison import compare_finances_with_bsv
    from ahv_model.validation import compare_contributions_with_bsv

    data = inputs()
    base = resolve(data.parameter_set, BASE, data.tables)
    table = pd.concat([compare_finances_with_bsv(base), compare_contributions_with_bsv(base)])
    missed = table[~table["within"].astype(bool)]
    return {
        str(quantity): sorted(
            {int(year) for year in missed["year"][missed["quantity"] == quantity]}
        )
        for quantity in dict.fromkeys(table["quantity"])
    }


def bsv_projections() -> dict[str, Any]:
    """The financial perspectives of the BSV as published, for the charts.

    **Current perspectives** (current law, reference scenario, see :data:`BSV_SCENARIOS`;
    ``ahv_model.validation.bsv_table``): the amounts the model compares with them
    (:data:`BSV_AMOUNTS`), at current prices under the name of the column
    and at constant prices of 2025 under ``<column>_2025_prices``, as the BSV publishes both;
    the fund in percent of the expenditure as the BSV publishes it (whole percent); and the
    pay-as-you-go result in percent of the expenditure, computed from two published values with
    the function of the model. Nothing is converted between price bases.

    **Earlier perspectives**: the versions that the BSV published at current prices, so that
    they stand next to the observed values without a conversion. Versions that the reference
    files hold only at constant prices of an earlier year are named in ``not_comparable`` and
    not shown.

    Returns
    -------
    dict[str, Any]
        ``years`` and ``scenarios`` (scenario -> column of the model -> ``values``, ``parts``,
        ``rule``, ``decisions`` as in :func:`observed`) of the current perspectives, ``earlier``
        (version -> ``years`` and ``quantities``), ``not_comparable`` (the other versions) and
        ``missed`` (:func:`missed_thresholds`).
    """
    # Imported here: only the build of the website reads the earlier versions, not the browser.
    from ahv_model import hindcast

    current = bsv_reference()
    current = current[current["variant"] == BSV_CURRENT_VARIANT]
    years = [int(year) for year in bsv_table("expenditure", BASE, BSV_CURRENT_PRICES).index]
    vintages = hindcast.bsv_reference()
    amounts = vintages[vintages["quantity"].isin(FINANCE_TOLERANCES)]
    amounts = amounts[amounts["scenario"] == BASE]
    at_current_prices = amounts[amounts["price_basis"] == BSV_CURRENT_PRICES]
    shown = sorted(set(at_current_prices["vintage"]))
    return {
        "years": years,
        "scenarios": {name: _bsv_scenario(current, name, years) for name in BSV_SCENARIOS},
        "earlier": {
            vintage: _bsv_vintage(at_current_prices[at_current_prices["vintage"] == vintage])
            for vintage in shown
        },
        "not_comparable": sorted(set(amounts["vintage"]) - set(shown)),
        "missed": missed_thresholds(),
    }


def site_data(runs: list[SiteRun] | None = None) -> dict[str, Any]:
    """Everything the website shows, as one structure for JSON.

    Parameters
    ----------
    runs : list[SiteRun] | None
        The runs of :func:`site_runs`, if they are computed already.

    Returns
    -------
    dict[str, Any]
        ``model`` (years, the fixed notes of the model for charts), ``quantities`` (the columns with
        unit, decisions and parameters), ``runs`` (numbers per run), ``observed`` and
        ``back_calculation`` (the years before the projection), ``cards`` (the developments with
        support points, :func:`cards`), ``bsv`` (the financial
        perspectives of the BSV as published), ``bandwidth`` (how far earlier forecasts were off,
        :func:`ahv_model.bandwidth.band_for_site`), ``stochastic`` (the fan of the Monte Carlo
        simulation, :func:`ahv_model.web_stochastic.for_site`), ``parameters``, ``tables``,
        ``sources``, ``decisions`` and ``parts`` (the model parts of the catalog).
    """
    data = inputs()
    resolved = {name: resolve(data.parameter_set, name, data.tables) for name in OFFICIAL}
    years = [int(year) for year in resolved[BASE].years]
    return {
        "schema_version": SCHEMA_VERSION,
        "model": {
            "title": data.parameter_set.title,
            "years": years,
            "base_year": years[0],
            "last_year": years[-1],
            "official": list(OFFICIAL),
            "last_year_of_bsv_comparison": last_year_of_bsv_comparison(),
            "note_after_bsv_short": short_note_after_bsv_comparison(),
            "note_after_bsv_long": note_after_bsv_comparison(resolved[BASE]).splitlines(),
            "note_credits": text("credits_note"),
            "slider_decision": SLIDER_DECISION,
        },
        "quantities": {
            q.column: {
                "unit": q.unit,
                "decisions": list(q.decisions),
                "parameters": list(q.parameters),
            }
            for q in (*QUANTITIES, *GAP_QUANTITIES)
        },
        "runs": {site_run.id: run_entry(site_run) for site_run in runs or site_runs()},
        "observed": observed(),
        "cards": cards(),
        "statistics": web_statistics.statistics(data.parameter_set),
        "back_calculation": back_calculation(),
        "bsv": bsv_projections(),
        "bandwidth": band_for_site(read_band(), years[0]),
        "stochastic": web_stochastic.for_site(),
        "parameters": {
            parameter.id: parameter_entry(parameter, data.parameter_set, resolved)
            for parameter in data.parameter_set.parameters.values()
        },
        "tables": {
            table_id: table_entry(table) for table_id, table in data.parameter_set.tables.items()
        },
        "sources": {
            source.id: source_entry(source, data.sources)
            for source in data.sources.sources.values()
            if source.kind != SourceKind.DECISION and not source.example
        },
        "decisions": catalog_entries(),
        "parts": dict(PARTS),
    }


# --------------------------------------------------------------------------------------
# Sliders
# --------------------------------------------------------------------------------------


class SliderError(ValueError):
    """Slider values that the model does not accept.

    Attributes
    ----------
    problems : list[dict[str, Any]]
        One entry per problem with a ``code`` (``bad_request``, ``unknown_scenario``,
        ``unknown_parameter``, ``no_slider``, ``not_a_number``, ``outside_range``,
        ``unknown_assumption``) and the
        values the website needs to say it in words.
    """

    def __init__(self, problems: list[dict[str, Any]]) -> None:
        super().__init__(json.dumps(problems, ensure_ascii=False))
        self.problems = problems


def _is_number(value: object) -> bool:
    """True for a finite number (not a truth value, not a text)."""
    return isinstance(value, int | float) and not isinstance(value, bool) and math.isfinite(value)


Setting = float | str | Mapping[str, Any]
"""One setting of the website: a number, ``{"support": level}`` for a development,
``{"reform": {"value": …, "start": …, "per_year": …}}`` for a law or, under the key
``assumption.<id>``, the name of the alternative of an uncertain assumption
(:mod:`ahv_model.assumptions`, Entscheid L-3.6). A development may add
``"near": [{"year": …, "level": …}, …]``, more support points in other years (Entscheid Q-2.12,
point 7), and ``"from_measured": true|false``, the switch for the start at the last measured value
(without it the start follows the support points, Entscheid Q-2.12, point 6);
``{"from_measured": true}`` alone starts the path at the measured value without any support point,
and a list ``near`` alone holds points without one at the horizon. Links from before the list hold
one point without the brackets. A reform may add ``"then": [{"value": …, "start": …,
"per_year": …}, …]``, its later stages (Entscheid Q-2.13, point 7)."""

DEVELOPMENT_KEYS = frozenset({"support", "near", "from_measured"})
"""The keys of the setting of a development."""


def slider_problems(
    parameter_set: ParameterSet, based_on: str, values: Mapping[str, Setting]
) -> list[dict[str, Any]]:
    """What is wrong with settings of the website, empty if nothing.

    Rules of Entscheid Q-2.10 (Regler und Reglerbereiche), Q-2.12 (Stützpunkte für
    Entwicklungen) and Q-2.13 (Reformen mit Startjahr und Übergang): a slider exists only for a
    parameter with a slider range that the website offers, and its value lies inside the range of
    the website. A development takes a support point, never a value from the year after the base
    year; a reform only a law. A parameter without a range describes the law of the base year and
    is fixed.
    """
    problems: list[dict[str, Any]] = []
    if based_on not in OFFICIAL:
        problems.append({"code": "unknown_scenario", "scenario": based_on})
    for parameter_id, setting in values.items():
        if is_assumption(parameter_id):
            problem = problem_of(inputs().assumptions, based_on, parameter_id, setting)
        elif parameter_id not in parameter_set.parameters:
            problem = {"code": "unknown_parameter"}
        else:
            problem = _setting_problem(parameter_set, parameter_set[parameter_id], setting)
        if problem is not None:
            problems.append({**problem, "parameter": parameter_id})
    return problems


def _setting_problem(
    parameter_set: ParameterSet, parameter: Parameter, setting: Setting
) -> dict[str, Any] | None:
    """The problem of one setting (:func:`slider_problems`), or ``None``."""
    slider = parameter.slider
    if slider is None:
        return {"code": "no_slider"}
    if not slider.offered_on_site:
        return {"code": "not_on_site"}
    development = is_development(parameter, parameter_set)
    if isinstance(setting, Mapping):
        keys = set(setting)
        if keys <= DEVELOPMENT_KEYS and keys:
            if not development or ("from_measured" in keys and parameter.measured is None):
                return {"code": "no_support"}
            if "from_measured" in keys and not isinstance(setting["from_measured"], bool):
                return {"code": "bad_request"}
            if "near" in keys:
                if "support" not in keys and not isinstance(setting["near"], list):
                    return {"code": "bad_request"}
                problem = _near_problem(parameter_set, parameter, setting["near"])
                if problem is not None:
                    return problem
            if "support" not in keys:
                return None  # the switch or the points in other years alone
            value = setting["support"]
        elif set(setting) == {"reform"} and isinstance(setting["reform"], Mapping):
            reform = setting["reform"]
            if not is_law(parameter, parameter_set):
                return {"code": "no_reform"}
            problem = _reform_problem(parameter_set, parameter, reform)
            if problem is not None:
                return problem
            value = reform["value"]
        else:
            return {"code": "bad_request"}
    elif development:
        return {"code": "support_needed"}
    else:
        value = setting
    if isinstance(value, str) or not _is_number(value):
        return {"code": "not_a_number"}
    low, high = slider.site_range
    if not low <= value <= high:
        return {"code": "outside_range", "value": float(value), "min": low, "max": high}
    return None


def near_points(setting: Mapping[str, Any]) -> list[Any]:
    """The support points of a development in other years than the one of its slider.

    A link from before the list holds one point without the brackets.
    """
    near = setting.get("near", [])
    return near if isinstance(near, list) else [near]


def _near_years(parameter_set: ParameterSet, parameter: Parameter) -> tuple[int, int]:
    """First and last year of the other support points of a development.

    The official path takes them between the base year and its horizon, the assumption that
    continues it between the horizon and the last model year (Entscheid Q-2.12, point 7).
    """
    if parameter.continues is not None:
        horizon = parameter_set[parameter.continues].horizon
        return (horizon or parameter_set.years.start) + 1, parameter_set.years.end - 1
    return parameter_set.years.start + 1, (parameter.horizon or 0) - 1


def _near_problem(
    parameter_set: ParameterSet, parameter: Parameter, near: object
) -> dict[str, Any] | None:
    """The first problem of the support points in other years (:func:`near_points`), or ``None``."""
    points = near_points({"near": near})
    if not points or not all(
        isinstance(point, Mapping) and set(point) == {"year", "level"} for point in points
    ):
        return {"code": "bad_request"}
    slider = parameter.slider
    assert slider is not None
    first, last = _near_years(parameter_set, parameter)
    low, high = slider.site_range
    for point in points:
        year, level = point["year"], point["level"]
        if not (_is_number(year) and float(year).is_integer() and first <= year <= last):
            return {"code": "bad_near_year", "first": first, "last": last}
        if not _is_number(level):
            return {"code": "not_a_number"}
        if not low <= level <= high:
            return {"code": "outside_range", "value": float(level), "min": low, "max": high}
    if len({int(point["year"]) for point in points}) < len(points):
        return {"code": "same_year_twice"}
    return None


STAGE_KEYS = frozenset({"value", "start", "per_year"})
"""The keys of one stage of a reform; ``per_year`` may be left out."""


def reform_stages(reform: Mapping[str, Any]) -> list[Any]:
    """The stages of a reform: the first one and those under ``then`` (Entscheid Q-2.13)."""
    later = reform.get("then") or []
    first = {key: value for key, value in reform.items() if key != "then"}
    return [first, *later] if isinstance(later, list) else [first, later]


def _reform_problem(
    parameter_set: ParameterSet, parameter: Parameter, reform: Mapping[str, Any]
) -> dict[str, Any] | None:
    """The first problem of the stages of a reform, or ``None``.

    The value of the first stage is checked with the numbers of all settings
    (:func:`_setting_problem`).
    """
    stages = reform_stages(reform)
    for stage in stages:
        if not isinstance(stage, Mapping) or not {"value", "start"} <= set(stage) <= STAGE_KEYS:
            return {"code": "bad_request"}
        problem = _stage_problem(parameter_set, parameter, stage)
        if problem is not None:
            return problem
    if any(later["start"] <= earlier["start"] for earlier, later in pairwise(stages)):
        return {"code": "bad_stages"}
    slider = parameter.slider
    assert slider is not None
    low, high = slider.site_range
    for stage in stages[1:]:
        if not _is_number(stage["value"]):
            return {"code": "not_a_number"}
        if not low <= stage["value"] <= high:
            value = float(stage["value"])
            return {"code": "outside_range", "value": value, "min": low, "max": high}
    return None


def _stage_problem(
    parameter_set: ParameterSet, parameter: Parameter, stage: Mapping[str, Any]
) -> dict[str, Any] | None:
    """The problem of the start year and the transition of one stage, or ``None``."""
    start, per_year = stage["start"], stage.get("per_year")
    first, last = parameter_set.years.start + 1, parameter_set.years.end
    if not (_is_number(start) and float(start).is_integer() and first <= start <= last):
        return {"code": "bad_start", "first": first, "last": last}
    if per_year is not None:
        slider = parameter.slider
        assert slider is not None
        if not _is_number(per_year) or per_year <= 0 or not slider.on_step(slider.min + per_year):
            return {"code": "bad_per_year"}
    return None


def _override(
    parameter: Parameter, setting: Setting, year: int | None, scenario_level: float | None = None
) -> Override:
    """The deviation of a scenario file for one valid setting of the website.

    ``scenario_level`` is the level of the scenario at the support year: the switch alone is a
    support point on it that marks the start at the measured value.
    """
    official = parameter.kind == ParameterKind.OFFICIAL
    kind = ParameterKind.ASSUMPTION.value if official else None
    if isinstance(setting, Mapping) and DEVELOPMENT_KEYS & set(setting):
        assert year is not None and scenario_level is not None
        points = {int(point["year"]): float(point["level"]) for point in near_points(setting)}
        if "support" in setting:
            points[year] = float(setting["support"])
        form: dict[str, Any] = {"support": dict(sorted((points or {year: scenario_level}).items()))}
        if "from_measured" in setting:
            form["from_measured"] = bool(setting["from_measured"])
        decision = SUPPORT_DECISION
    elif isinstance(setting, Mapping):
        first, *later = [_stage_fields(stage) for stage in reform_stages(setting["reform"])]
        form = {"reform": Reform(**first, then=[ReformStage(**s) for s in later] or None)}
        decision = REFORM_DECISION
    else:
        form = {"value": float(setting)}
        decision = SLIDER_DECISION
    return Override(
        **form,
        kind=kind,
        sources=[SourceRef(id=source_id(decision), at=decision)],
        rationale=text("settings_rationale"),
    )


def _stage_fields(stage: Mapping[str, Any]) -> dict[str, Any]:
    """The fields of a stage of a reform (:class:`ReformStage`) from a valid setting."""
    per_year = stage.get("per_year")
    return {
        "value": float(stage["value"]),
        "start": int(stage["start"]),
        "per_year": None if per_year is None else float(per_year),
    }


def _as_reform(parameter_set: ParameterSet, parameter_id: str, setting: Setting) -> Setting:
    """A plain number on a law is a reform from the first projection year.

    The base year keeps the law, so a reform that acts from the start year on is the same for a
    number and for a reform with that start (Entscheid Q-2.13).
    """
    if isinstance(setting, Mapping) or not is_law(parameter_set[parameter_id], parameter_set):
        return setting
    return {"reform": {"value": setting, "start": parameter_set.years.start + 1}}


def _scenario_level(parameter_set: ParameterSet, based_on: str, parameter_id: str) -> float | None:
    """The level of the scenario at the support year of a development; ``None`` for other values."""
    parameter = parameter_set[parameter_id]
    year = support_year(parameter, parameter_set)
    if year is None:
        return None
    return float(evaluate(parameter.spec_for(based_on), np.array([year]))[0])


def slider_scenario(
    parameter_set: ParameterSet, based_on: str, values: Mapping[str, Setting]
) -> Scenario | None:
    """The settings of the website as a parameter set that deviates from an official scenario.

    A number on a parameter with a time path applies from the year after the base year
    (Entscheid Q-2.10 (Regler und Reglerbereiche), point 5); a development takes a support point
    in its year (:func:`support_year`), a law a reform. A value that replaces an official one is
    an assumption of the person who set the slider, so the parameter is official in no year of
    this run. An uncertain assumption brings the deviations of its alternative; a slider the person
    has set on one of its parameters wins (Entscheid L-3.6).

    Returns
    -------
    Scenario | None
        The scenario, or ``None`` without any value (the official scenario itself).

    Raises
    ------
    SliderError
        With every problem of :func:`slider_problems`.
    """
    problems = slider_problems(parameter_set, based_on, values)
    if problems:
        raise SliderError(problems)
    # the switch set to «official start» alone changes nothing
    values = {
        parameter_id: setting
        for parameter_id, setting in values.items()
        if not (isinstance(setting, Mapping) and dict(setting) == {"from_measured": False})
    }
    if not values:
        return None
    overrides = overrides_of(inputs().assumptions, values)
    overrides |= {
        parameter_id: _override(
            parameter_set[parameter_id],
            _as_reform(parameter_set, parameter_id, setting),
            support_year(parameter_set[parameter_id], parameter_set),
            _scenario_level(parameter_set, based_on, parameter_id),
        )
        for parameter_id, setting in values.items()
        if not is_assumption(parameter_id)
    }
    return Scenario(
        schema_version=1,
        id=SETTINGS_FILE_ID,
        label=text("settings_label"),
        description=text("settings_description"),
        based_on=based_on,  # pyright: ignore[reportArgumentType]  # checked by slider_problems
        overrides=overrides,
        website_settings=True,
    )


def scenario_file(based_on: str, values: Mapping[str, Setting]) -> str:
    """The settings of the website as a scenario file (YAML) that the repository runs.

    ``uv run ahv run --scenario <file>`` gives the same numbers as :func:`calculate`, bit for
    bit (Entscheid Q-2.12 (Stützpunkte für Entwicklungen)). A setting equal to the scenario is
    left out, because a scenario file holds only deviations.

    Parameters
    ----------
    based_on : str
        ``"base"``, ``"low"`` or ``"high"``.
    values : Mapping[str, Setting]
        The settings, as for :func:`calculate`.

    Returns
    -------
    str
        The file, YAML in UTF-8, with a comment at the top.

    Raises
    ------
    SliderError
        If a setting is not valid, or if no setting deviates from the scenario.
    """
    data = inputs()
    scenario = slider_scenario(data.parameter_set, based_on, values)
    if scenario is not None:
        kept = {
            parameter_id: override
            for parameter_id, override in scenario.overrides.items()
            if not _unchanged(data.parameter_set[parameter_id], override, based_on, data)
        }
        scenario = scenario.model_copy(update={"overrides": kept}) if kept else None
    if scenario is None:
        raise SliderError([{"code": "no_deviation"}])
    content = scenario.model_dump(exclude_none=True)
    content = {
        **{key: content[key] for key in ("schema_version", "id", "label", "description")},
        **{key: content[key] for key in ("based_on", "website_settings", "overrides")},
    }
    stream = io.StringIO()
    yaml = YAML()
    yaml.default_flow_style = None
    yaml.width = 100
    yaml.dump(content, stream)
    header = "".join(f"# {line}\n" for line in text("settings_file_header").splitlines())
    return header + stream.getvalue()


def _unchanged(parameter: Parameter, override: Override, based_on: str, data: Inputs) -> bool:
    """Whether a deviation leaves the values of ``based_on`` as they are, in every year."""
    years = data.parameter_set.years.as_array()
    return override_unchanged(parameter, override, based_on, years)


def scenario_file_json(request: str) -> str:
    """:func:`scenario_file` for the browser: JSON in, JSON out, errors as data.

    Returns
    -------
    str
        ``{"ok": true, "file": "...", "name": "eigene_einstellungen.yaml"}`` or
        ``{"ok": false, "problems": [...]}``.
    """
    try:
        content = json.loads(request)
        if not isinstance(content, dict) or not isinstance(content.get("values", {}), dict):
            raise SliderError([{"code": "bad_request"}])
        file = scenario_file(str(content.get("based_on", BASE)), content.get("values", {}))
    except json.JSONDecodeError:
        return to_json({"ok": False, "problems": [{"code": "bad_request"}]})
    except SliderError as error:
        return to_json({"ok": False, "problems": error.problems})
    return to_json({"ok": True, "file": file, "name": f"{SETTINGS_FILE_ID}.yaml"})


REFORM_START = 2030
"""Start year the website proposes for a reform of a law, a realistic one after parliament and vote
(Entscheid Q-2.13, point 6). A plain number on a law in a link still means «at once from the year
after the base year», so links from before this default compute as they did."""

NEED_START = REFORM_START
NEED_YEAR = 2050
NEED_TARGET_PERCENT = 100.0
"""Defaults of the financing need: from 2030 on, the fund at the end of 2050 at 100 percent of one
year's expenditure."""

NEED_VAT = "vat_ahv_standard_rate_points"
NEED_CONTRIBUTIONS = ("contribution_rate_employee", "contribution_rate_employer")
NEED_STEP = 1.0
"""The test step of the financing need, one percentage point of VAT or of the contribution rate
(half of it on each side of the contribution)."""


def _fund_ratio_in(yearly: pd.DataFrame, year: int) -> float:
    """The fund in percent of one year's expenditure at the end of ``year``."""
    position = int(np.flatnonzero(yearly.index.to_numpy() == year)[0])
    return float(yearly["fund_ratio"].to_numpy(dtype=float)[position])


def _with_points(
    base: ResolvedParameters, amounts: Mapping[str, float], start: int
) -> ResolvedParameters:
    """The parameters of the user with constant amounts on top of them from ``start`` on.

    The amount is a payment of its own: a reform the user has set keeps its value, its start and
    its transition, and the range of a slider does not apply, because nobody sets this value.
    """
    from_start = base.years >= start
    paths = {name: base.values[name] + amount * from_start for name, amount in amounts.items()}
    return replace(base, values={**base.values, **paths})


NEED_TOLERANCE = 0.01
"""How close the fund comes to the target, in percentage points of one year's expenditure."""

NEED_RUNS = 8
"""The most runs of the search for the points of one instrument (two or three are the rule)."""


def _need_points(ratio_with: Callable[[float], float], ratio: float, target: float) -> float | None:
    """The points that bring the fund to the target; a run confirms the value, else ``None``.

    The extra revenue goes into the fund one for one. The ratio is nearly a straight line in the
    points. It has a kink wherever a year turns from debt to wealth: two rates may apply there
    (Entscheid D-2.5), and the costs of managing the fund arise on wealth only (Entscheid D-2.6).
    The secant through the last two runs closes in on the target.

    Parameters
    ----------
    ratio_with : Callable[[float], float]
        The fund in the target year with these points added, in percent of one year's expenditure.
    ratio, target : float
        The fund without the points and the target, in percent of one year's expenditure.
    """
    before, before_ratio, points = 0.0, ratio, NEED_STEP
    for _ in range(NEED_RUNS):
        reached = ratio_with(points)
        if abs(reached - target) < NEED_TOLERANCE:
            return points
        slope = (reached - before_ratio) / (points - before)
        if slope <= 0:
            return None
        before, before_ratio = points, reached
        points += (target - reached) / slope
    return None


def financing_need(
    based_on: str,
    values: Mapping[str, Setting],
    yearly: pd.DataFrame,
    start: int = NEED_START,
    year: int = NEED_YEAR,
    target: float = NEED_TARGET_PERCENT,
) -> dict[str, Any]:
    """Additional VAT points or contribution points that bring the fund to a target in a year.

    From ``start`` on, VAT or the contribution rate is raised by a constant amount so that the fund
    stands at ``target`` percent of one year's expenditure at the end of ``year``. Each instrument
    alone suffices. The amount comes on top of what the user has set, whose own start and
    transition stay (:func:`_with_points`), and a run confirms it (:func:`_need_points`). Nothing
    in the model changes. A VAT point is one point of the standard rate with the lower rates raised
    in proportion, as in the tables of the BSV (Entscheid D-3.2).

    Returns
    -------
    dict[str, Any]
        ``start``, ``year``, ``target`` (as asked), ``fund_ratio`` (in ``year``, as set),
        ``gap`` (``False`` if the fund reaches the target without help), ``vat_points`` and
        ``contribution_points`` (zero without a gap; ``None`` if no amount reaches the target), and
        ``on_top_of``, the instruments the user has set already (the amount is added to them).
    """
    data = inputs()
    first, last = data.parameter_set.years.start + 1, data.parameter_set.years.end
    if not (first <= start <= year <= last):
        raise ValueError(text("need_years_error", start=start, year=year, first=first, last=last))
    ratio = _fund_ratio_in(yearly, year)
    result: dict[str, Any] = {
        "start": start,
        "year": year,
        "target": target,
        "fund_ratio": ratio,
        "gap": ratio < target,
        "vat_points": 0.0,
        "contribution_points": 0.0,
        "on_top_of": [p for p in (NEED_VAT, *NEED_CONTRIBUTIONS) if p in values],
    }
    if not result["gap"]:
        return result
    instruments = {
        "vat_points": {NEED_VAT: NEED_STEP},
        "contribution_points": {name: NEED_STEP / 200 for name in NEED_CONTRIBUTIONS},
    }
    base = resolved_settings(based_on, values)

    def ratio_with(amounts: Mapping[str, float], points: float) -> float:
        added = {name: points * amount for name, amount in amounts.items()}
        return _fund_ratio_in(run(_with_points(base, added, start)).yearly, year)

    for name, amounts in instruments.items():
        result[name] = _need_points(partial(ratio_with, amounts), ratio, target)
    return result


def calculate(
    based_on: str, values: Mapping[str, Setting], need: Mapping[str, int] | bool | None = None
) -> dict[str, Any]:
    """Run the model with slider values and return the numbers of the website.

    Parameters
    ----------
    based_on : str
        ``"base"``, ``"low"`` or ``"high"``: the scenario the sliders start from.
    values : Mapping[str, Setting]
        Parameter ID -> setting of its slider (:data:`Setting`). Empty: the official scenario
        itself.
    need : Mapping[str, int] | bool | None
        ``{"start": …, "year": …}`` for the financing need (:func:`financing_need`); the defaults
        without it. ``False`` leaves it out (``None`` in the result): it takes several runs, and
        the website does not need it while a slider is still moving.

    Returns
    -------
    dict[str, Any]
        ``based_on``, ``values``, ``yearly`` (:func:`series`), ``growth`` (:func:`growth`),
        ``landmarks``, ``periods``, ``cards`` (:func:`card_runs`), ``emigration_limited_from``
        (:func:`emigration_limited_from`), ``rates`` (:func:`rate_runs`), ``laws``
        (:func:`law_runs`), ``pots`` (:func:`ahv_model.web_pots.pots`) and ``financing_need``
        (:func:`financing_need`).

    Raises
    ------
    SliderError
        If a value is not a slider of the model or lies outside its range.
    ValueError, AssertionError
        If the model stops because the values do not fit together
        (catalog decision Q-2.11); the message names the problem and, where it can, the
        parameters.
    """
    resolved = resolved_settings(based_on, values)
    results = run(resolved)
    yearly = results.yearly
    _remember(_key(based_on, values), yearly)
    return {
        "based_on": based_on,
        "values": dict(values),
        "yearly": series(yearly),
        "growth": growth(yearly),
        "landmarks": landmarks(yearly),
        "periods": periods(yearly),
        "cards": card_runs(yearly),
        "emigration_limited_from": emigration_limited_from(resolved, yearly),
        "rates": rate_runs(resolved),
        "laws": law_runs(resolved, values),
        "pots": web_pots.pots(results, resolved),
        "financing_need": None
        if need is False
        else financing_need(
            based_on, values, yearly, **(need if isinstance(need, Mapping) else {})
        ),
    }


def default_pot_returns() -> dict[str, float]:
    """The real return of each pot with the values of the base case (Entscheid D-5.2).

    The cards of the levers show it before the model has run in the browser.
    """
    resolved = resolved_settings(BASE, {})
    return {pot: pot_real_return(resolved, pot) for pot in web_pots.POTS}


BREAK_EVEN_STEP = 1e-4
"""How exactly :func:`pot_break_even_return` finds the nominal return (a hundredth of a point)."""


def pot_break_even_return(based_on: str, values: Mapping[str, Setting]) -> float:
    """The real return of the pots from which on the AHV fund stands higher in the last year.

    Both pots earn the same nominal return. Below the value found, a fund with the payments and the
    relief of the pots in ``values`` ends the model years lower than without them, in percent of one
    year's expenditure; the return of the pots decides between the two (decision D-5.2). Found by
    halving the range of the slider, so it takes about ten runs.
    """
    names = [f"{pot}_nominal_return" for pot in web_pots.POTS]

    def end(settings: Mapping[str, Setting]) -> tuple[ResolvedParameters, float]:
        resolved = resolved_settings(based_on, settings)
        return resolved, float(run(resolved).yearly["fund_ratio"].iloc[-1])

    without = end({name: v for name, v in values.items() if not name.startswith(web_pots.POTS)})[1]
    slider = inputs().parameter_set[names[0]].slider
    if slider is None:
        raise ValueError(names[0])
    low, high = slider.min, slider.max
    resolved = resolved_settings(based_on, {})
    while high - low > BREAK_EVEN_STEP:
        middle = (low + high) / 2
        resolved, ratio = end({**values, **dict.fromkeys(names, middle)})
        low, high = (middle, high) if ratio < without else (low, middle)
    return pot_real_return(resolved, web_pots.POTS[0])


@cache
def sliders_without_effect() -> tuple[str, ...]:
    """The sliders that, moved alone, change no number of the website in the base case.

    Every slider of the website is set once to the lower and once to the upper end of its range on
    the website while all other values stay those of the base case, and the model runs
    (a development takes the value as its support point). A slider is listed
    if both runs give exactly the numbers of the base case: its value acts only together with
    another value, or on an intermediate quantity the website does not show. A run the model stops
    counts as an effect. Nothing is estimated here; the model itself answers.
    """
    parameter_set = inputs().parameter_set
    unchanged = _numbers({})
    without_effect = []
    for parameter in parameter_set.parameters.values():
        if parameter.slider is None or not parameter.slider.offered_on_site:
            continue
        ends = parameter.slider.site_range
        if all(_same_numbers(parameter, value, unchanged) for value in ends):
            without_effect.append(parameter.id)
    return tuple(without_effect)


def measured_start_levels() -> dict[str, dict[str, float]]:
    """What the switch «Start beim Messwert» alone gives for the fund, per development and scenario.

    An own line begins at the measured value of the base year, not at the one of the scenario
    (decision Q-2.12, point 6). Whoever sets fewer immigrants and sees a higher fund would draw the
    wrong conclusion. The calculator says it together with the result, so the build runs the switch
    alone beforehand.

    Returns
    -------
    dict[str, dict[str, float]]
        Card (:data:`CARDS`) -> scenario -> fund in percent of one year's expenditure in the last
        year of the comparison with the BSV; only cards whose measured value differs from the
        scenario.
    """
    parameter_set = inputs().parameter_set
    base_year = parameter_set.years.start
    year = last_year_of_bsv_comparison()
    result: dict[str, dict[str, float]] = {}
    for card, entry in cards().items():
        past = entry["past"]
        if base_year not in past["years"]:
            continue
        measured = past["values"][past["years"].index(base_year)]
        levels = {}
        for scenario in OFFICIAL:
            if resolved_settings(scenario, {}).at_start(card) == measured:
                continue
            yearly = run(resolved_settings(scenario, {card: {"from_measured": True}})).yearly
            levels[scenario] = float(yearly["fund_ratio"].loc[year])
        if levels:
            result[card] = levels
    return result


def site_setting(parameter: Parameter, value: float | Mapping[str, Any]) -> Setting:
    """The setting the website sends for a slider on ``value``.

    A support point for a development (Entscheid Q-2.12 (Stützpunkte für Entwicklungen)), else the
    number. A setting that is already written out (a reform, a support point with its start) stays.
    """
    if isinstance(value, Mapping):
        return value
    if is_development(parameter, inputs().parameter_set):
        return {"support": value}
    return value


def site_settings(values: Mapping[str, float | Mapping[str, Any]]) -> dict[str, Setting]:
    """Numbers of sliders as the website sends them (:func:`site_setting`).

    For an example or an address of the website that names only numbers.
    """
    parameter_set = inputs().parameter_set
    return {
        parameter_id: site_setting(parameter_set[parameter_id], value)
        if parameter_id in parameter_set.parameters
        else value
        for parameter_id, value in values.items()
    }


def _numbers(values: Mapping[str, Setting]) -> dict[str, list[float | None]]:
    """The numbers of the website for settings on the base case, with a single run.

    :func:`calculate` adds the financing need, which takes several runs more.
    """
    return series(run(resolved_settings(BASE, values)).yearly)


def _same_numbers(parameter: Parameter, value: float, unchanged: dict[str, Any]) -> bool:
    """Whether the base case with one slider on ``value`` gives the numbers of the base case."""
    try:
        return _numbers({parameter.id: site_setting(parameter, value)}) == unchanged
    except (ValueError, AssertionError):
        return False  # the model stops: the value has an effect


def pace_support(
    based_on: str, card: str, per_year: float, setting: Mapping[str, Any] | None = None
) -> float:
    """The support point at the horizon that gives a pace from the base year on.

    The inverse of :func:`pace` for the first segment (Entscheid Q-2.14 (Tempo und Trend der
    Entwicklungen)). The own path starts at the last measured value unless the switch of the card
    is off, and may pass through a near point (Entscheid Q-2.12, points 6 and 7), so the
    pace is that of the path with this form. The path is linear in its support point: two paths,
    with the support point at each end of its range, give the one with the wanted pace. The
    website lets a reader type the pace; the model, not the page, turns it into the support point
    (Entscheid G-4.6).

    Parameters
    ----------
    based_on : str
        ``"base"``, ``"low"`` or ``"high"``.
    card : str
        One of :data:`CARDS`.
    per_year : float
        The pace, in the unit of the series per year.
    setting : Mapping[str, Any] | None
        The setting of the card now; its ``near`` and ``from_measured`` stay.

    Returns
    -------
    float
        The value at the first support point of the card.

    Raises
    ------
    SliderError
        If ``card`` is no card of the website.
    """
    if card not in CARDS or based_on not in OFFICIAL:
        raise SliderError([{"code": "bad_request"}])
    parameter_set = inputs().parameter_set
    points = card_points(parameter_set)[card]
    slider = parameter_set[card].slider
    assert slider is not None  # every card has one
    form = {key: value for key, value in (setting or {}).items() if key != "support"}

    def pace_with(support: float) -> float:
        resolved = resolved_settings(based_on, {card: {**form, "support": support}})
        path = pd.Series(resolved[card], index=resolved.years)
        if card in FLOW_CARDS:
            path.iloc[0] = np.nan  # as in the yearly table: a flow starts after the base year
        return float(pace(path, points)[0]["per_year"])

    low, high = slider.site_range
    at_low, at_high = pace_with(low), pace_with(high)
    return low + (per_year - at_low) / (at_high - at_low) * (high - low)


def pace_support_json(request: str) -> str:
    """:func:`pace_support` for the browser, JSON in and out.

    In: ``{"based_on", "card", "per_year"}`` and optionally ``"setting"``.
    """
    try:
        content = json.loads(request)
        support = pace_support(
            str(content["based_on"]),
            str(content["card"]),
            float(content["per_year"]),
            content.get("setting"),
        )
    except (json.JSONDecodeError, KeyError, TypeError, ValueError, SliderError):
        return to_json({"ok": False, "problems": [{"code": "bad_request"}]})
    return to_json({"ok": True, "support": support})


def calculate_json(request: str) -> str:
    """:func:`calculate` for the browser: JSON in, JSON out, errors as data.

    Parameters
    ----------
    request : str
        ``{"based_on": "base", "values": {"<parameter_id>": <number>, ...}}``.

    Returns
    -------
    str
        ``{"ok": true, "result": {...}}``, or ``{"ok": false, "problems": [...]}`` for a request
        that cannot be read and for slider values the model does not accept, or
        ``{"ok": false, "message": "..."}`` if the model stopped the run (catalog decision Q-2.11);
        the message is the one of the model.
    """
    try:
        content = json.loads(request)
    except json.JSONDecodeError:
        return to_json({"ok": False, "problems": [{"code": "bad_request"}]})
    try:
        if not isinstance(content, dict) or not isinstance(content.get("values", {}), dict):
            raise SliderError([{"code": "bad_request"}])
        result = calculate(
            str(content.get("based_on", BASE)), content.get("values", {}), content.get("need")
        )
    except SliderError as error:
        return to_json({"ok": False, "problems": error.problems})
    except (ValueError, AssertionError) as error:
        return to_json({"ok": False, "message": str(error)})
    return to_json({"ok": True, "result": result})


EFFECT_CACHE_SIZE = 96
"""How many runs (the quantities of the website) the browser keeps: moving one slider changes one
lever, so every other lever keeps its run."""

EFFECT_QUANTITY = "fund_ratio"
"""The quantity of the figure in the calculator unless the page names another."""


class EffectRun(NamedTuple):
    """What the effects keep of a run: the quantities of the website and its landmarks."""

    yearly: pd.DataFrame
    landmarks: dict[str, int | None]


_effect_cache: dict[tuple[str, str], EffectRun] = {}


def _key(based_on: str, values: Mapping[str, Setting]) -> tuple[str, str]:
    return based_on, json.dumps(values, sort_keys=True)


def _kept_columns() -> list[str]:
    """The columns of a run that the effects need: the quantities and the gap points."""
    names = [*(q.column for q in QUANTITIES), "required_contribution_points", "required_vat_points"]
    return list(dict.fromkeys([*names, *OUTSIDE_FEDERAL_BASE]))


def _remember(key: tuple[str, str], yearly: pd.DataFrame) -> EffectRun:
    """Keep the quantities and the landmarks of a run in the cache."""
    kept = EffectRun(yearly[_kept_columns()].copy(), landmarks(yearly))
    _effect_cache.pop(key, None)
    _effect_cache[key] = kept
    while len(_effect_cache) > EFFECT_CACHE_SIZE:
        _effect_cache.pop(next(iter(_effect_cache)))
    return kept


def _effect_run(based_on: str, values: Mapping[str, Setting]) -> EffectRun:
    """One run: from the cache, or the model runs once.

    :func:`calculate` fills the cache with the run the page asks for, so the run of all settings
    costs nothing.
    """
    key = _key(based_on, values)
    if key in _effect_cache:
        return _effect_cache[key]
    return _remember(key, run(resolved_settings(based_on, values)).yearly)


def effects(
    based_on: str,
    values: Mapping[str, Setting],
    groups: Mapping[str, list[str]] | None = None,
    quantity: str = EFFECT_QUANTITY,
) -> dict[str, Any]:
    """What each setting does on its own and what the settings do together (decision L-3.5).

    Parameters
    ----------
    based_on : str
        ``"base"``, ``"low"`` or ``"high"``: the scenario the sliders start from.
    values : Mapping[str, Setting]
        All settings of the person (:data:`Setting`).
    groups : Mapping[str, list[str]] | None
        Lever -> the parameters that belong to it (a card of the website). Every other setting is
        a lever of its own.
    quantity : str
        The quantity of the figure (a column of :func:`series`): its values without and with each
        setting.

    Returns
    -------
    dict[str, Any]
        The result of :func:`ahv_model.effects.lever_effects` for every model year, ``quantity``
        and, for the reference and each lever on its own, its :func:`landmarks` (``None`` if the
        model stops with the lever alone).

    Raises
    ------
    SliderError
        If a value is not a slider of the model or lies outside its range, or if the quantity is
        none of the website.
    ValueError, AssertionError
        If the model stops for the settings together (the levers on their own are not asked to
        run).
    """
    problems = slider_problems(inputs().parameter_set, based_on, values)
    if problems:
        raise SliderError(problems)
    gaps = {gap.column for gap in GAP_QUANTITIES}
    if quantity not in gaps | {q.column for q in QUANTITIES}:
        raise SliderError([{"code": "bad_request"}])

    def columns(settings: Mapping[str, Setting]) -> Columns:
        yearly = _effect_run(based_on, settings).yearly
        level = gap_columns(yearly)[quantity] if quantity in gaps else yearly[quantity]
        return {**account_columns(yearly), LEVEL: np.asarray(level, dtype=float)}

    reference = _effect_run(based_on, {})
    years = [int(year) for year in reference.yearly.index]
    result = lever_effects(columns, values, years, groups, switchable=CARDS)
    alone = split_levers(values, groups, CARDS)
    for lever in result["levers"]:
        stopped = lever["effect"] is None
        lever["landmarks"] = (
            None if stopped else _effect_run(based_on, alone[lever["id"]]).landmarks
        )
    result["reference"]["landmarks"] = reference.landmarks
    return {"quantity": quantity, **result}


def effect_steps(
    values: Mapping[str, Setting], groups: Mapping[str, list[str]] | None = None
) -> list[dict[str, Setting]]:
    """The runs :func:`effects` needs: the reference, all settings and every lever on its own.

    The page asks for them one by one (:func:`effects_json` with a ``step``), so the browser stays
    free between two runs, and then once for the result, which finds every run in the cache.
    """
    return [{}, dict(values), *split_levers(values, groups, CARDS).values()]


def effects_json(request: str) -> str:
    """:func:`effects` for the browser, JSON in and out.

    The request holds ``based_on``, ``values``, ``groups`` and ``quantity``.

    With a ``"step"`` (a number from 0) only that run of :func:`effect_steps` is computed and kept
    in the cache, and the answer is ``{"ok": true, "steps": <number of runs>}``; without it the
    answer is ``{"ok": true, "effects": ...}``.
    """
    try:
        content = json.loads(request)
        values, groups = content.get("values", {}), content.get("groups")
        if not isinstance(values, dict) or not (groups is None or isinstance(groups, dict)):
            raise SliderError([{"code": "bad_request"}])
        based_on = str(content.get("based_on", BASE))
        if "step" in content:
            problems = slider_problems(inputs().parameter_set, based_on, values)
            steps = effect_steps(values, groups)
            if (
                problems
                or not isinstance(content["step"], int)
                or not 0 <= content["step"] < len(steps)
            ):
                raise SliderError(problems or [{"code": "bad_request"}])
            _effect_run(based_on, steps[content["step"]])
            return to_json({"ok": True, "steps": len(steps)})
        result = effects(based_on, values, groups, str(content.get("quantity", EFFECT_QUANTITY)))
    except (json.JSONDecodeError, AttributeError):
        return to_json({"ok": False, "problems": [{"code": "bad_request"}]})
    except SliderError as error:
        return to_json({"ok": False, "problems": error.problems})
    except (ValueError, AssertionError) as error:
        return to_json({"ok": False, "message": str(error)})
    return to_json({"ok": True, "effects": result})


# --------------------------------------------------------------------------------------
# Files
# --------------------------------------------------------------------------------------


def to_json(content: Any) -> str:
    """JSON with unrounded numbers (``repr`` of a float reads back to the same float)."""
    return json.dumps(content, ensure_ascii=False, allow_nan=False, separators=(",", ":"))


CSV_ENCODING = "utf-8-sig"
"""Encoding of the tables with German text: with its mark at the start, Excel shows the umlauts."""


def write_yearly_tables(folder: Path, runs: list[SiteRun]) -> list[Path]:
    """Write the whole yearly table of every run as ``lauf-<id>.csv`` and return the paths.

    The tables hold every intermediate quantity (catalog decision G-3.5) with 17 significant
    digits, so a float reads back to the same float and each number can be recomputed.
    """
    folder.mkdir(parents=True, exist_ok=True)
    written = []
    for site_run in runs:
        table = folder / f"lauf-{site_run.id}.csv"
        site_run.yearly.to_csv(table, index_label="year", float_format="%.17g", lineterminator="\n")
        written.append(table)
    return written


def _official_lines(quantities: dict[str, Any], years: list[int]) -> list[dict[str, Any]]:
    """One line per quantity and year: value, rule, sources and locations of its items."""
    return [
        {
            "quantity": column,
            "year": year,
            "value": entry["values"][place],
            "rule": entry["rule"] or "",
            "source_id": "; ".join(part["source"] for part in entry["parts"]),
            "at": "; ".join(f"{part['label']}: {part['at'][place]}" for part in entry["parts"]),
        }
        for column, entry in quantities.items()
        for place, year in enumerate(years)
    ]


def write_bsv_table(folder: Path, bsv: dict[str, Any]) -> Path:
    """Write the values of :func:`bsv_projections` as ``bsv.csv`` and return the path.

    One line per version (``current`` or the year of an earlier one), scenario, quantity and
    year, with the rule if the value is computed from two published items, and the sources and
    locations of these items.
    """
    folder.mkdir(parents=True, exist_ok=True)
    lines = [
        {"version": "current", "scenario": scenario, **line}
        for scenario, quantities in bsv["scenarios"].items()
        for line in _official_lines(quantities, bsv["years"])
    ]
    lines += [
        {"version": vintage, "scenario": BASE, **line}
        for vintage, entry in bsv["earlier"].items()
        for line in _official_lines(entry["quantities"], entry["years"])
    ]
    target = folder / "bsv.csv"
    pd.DataFrame(lines).to_csv(
        target, index=False, float_format="%.17g", lineterminator="\n", encoding=CSV_ENCODING
    )
    return target


def write_bandwidth_table(folder: Path) -> Path:
    """Copy the band of earlier forecasts (decision V-5.1) to ``bandbreite.csv``."""
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "bandbreite.csv"
    target.write_text(BAND_FILE.read_text(encoding="utf-8"), encoding="utf-8", newline="\n")
    return target


def write_past_tables(folder: Path, seen: dict[str, Any], back: dict[str, Any]) -> list[Path]:
    """Write the official values of the past and the back-calculation as CSV; return the paths.

    * ``beobachtet.csv``: one line per quantity and year of :func:`observed`: the value, the rule
      if it is computed from official items, and the sources and locations of these items.
    * ``rueckrechnung.csv``: the columns of :func:`back_calculation`, one line per year.

    Numbers have 17 significant digits, as in the tables of the runs.
    """
    folder.mkdir(parents=True, exist_ok=True)
    lines = _official_lines(seen["quantities"], seen["years"])
    observed_file = folder / "beobachtet.csv"
    pd.DataFrame(lines).to_csv(
        observed_file,
        index=False,
        float_format="%.17g",
        lineterminator="\n",
        encoding=CSV_ENCODING,
    )
    back_file = folder / "rueckrechnung.csv"
    pd.DataFrame(back["yearly"], index=pd.Index(back["years"], name="year")).to_csv(
        back_file, float_format="%.17g", lineterminator="\n"
    )
    return [observed_file, back_file]
