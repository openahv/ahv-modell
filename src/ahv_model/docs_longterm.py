"""Generated parts of the method report for the projection to 2130.

Tables and numbers of the chapter «Unsicherheit» (additional parameter sets, ranges and effects
of the sensitivity, drivers of the pay-as-you-go result), of the long-term sections of the chapter
«Unklarheiten und Streitpunkte» (comparison runs and variants of single assumptions), the table
of the oldest in the chapter «Demografie» and the drift of the pension items in the chapter
«Validierung». :func:`ahv_model.docs_build.build_docs` writes them to ``docs/_generated/`` and
``docs/_variables.yml``.

Presentation layer: every number comes from :func:`ahv_model.model.run` or from
:func:`ahv_model.scenarios.sensitivity`; nothing is computed twice. The rules after the official
horizons are Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten), the sets Entscheid L-2.1
(Wirkung der Parametersätze und Tabelle «Alle Annahmen») and the ranges Entscheid L-3.1
(Bandbreiten der Sensitivität).
"""

from __future__ import annotations

from dataclasses import dataclass, replace

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.back_calculation import (
    back_calculation_inputs,
    calibration_ratios,
    check_calibration,
    december_pension_sums,
    drift_by_pension_item,
    pension_sums_of_the_year,
    rolling_pensions,
)
from ahv_model.benefits import observed_commuter_share
from ahv_model.benefits.abroad import lag_ages
from ahv_model.charts import scenario_name
from ahv_model.docs_build import (
    escape_cell,
    format_number,
    format_plain,
    format_signed,
    format_spec,
    source_cell,
    variables_block,
)
from ahv_model.docs_claims import size_and_sign
from ahv_model.finance.drivers import drivers_of_share
from ahv_model.finance_comparison import (
    cumulated_fund_gap,
    explain_fund_gap_with_bsv,
    last_year_of_bsv_comparison,
    short_note_after_bsv_comparison,
)
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import (
    BASE,
    OFFICIAL_SCENARIOS,
    Override,
    Parameter,
    ParameterSet,
    ResolvedParameters,
    Scenario,
    SourceRef,
    load_parameter_set,
    load_scenario,
    resolve,
)
from ahv_model.scenarios import (
    KEY_QUANTITIES,
    SCENARIO_LABELS,
    SENSITIVITY_FILE,
    range_scenarios,
)
from ahv_model.sources import load_sources
from ahv_model.tables import load_tables
from ahv_model.texts import text

SHOWN_YEARS = (2055, 2100, 2130)
"""Years of the table of the oldest (display window, not a model input)."""

ADDITIONAL_SETS = (
    "geburtenrate_alternativ_tief",
    "geburtenrate_alternativ_basis",
    "geburtenrate_alternativ_hoch",
    "geburtenrate_erholung",
    "lebenserwartung_gerade",
    "lebenserwartung_uno_eurostat",
    "strukturfaktor_auslaufen_2070",
    "neurente_ohne_strukturfaktor",
    "neurente_elastizitaet_obergrenze",
    "gutschriften_halbe_hoehe",
    "gutschriften_anderthalbfache_hoehe",
    "alternative_mwst_trend_2015_2025",
    "lebenserwartung_bfs_periodentafeln",
    "sterblichkeit_plateau_0_5",
    "iv_zins_1_ab_2027",
)
"""Additional parameter sets in ``parameters/scenarios/`` shown in the chapter «Unsicherheit», in
display order (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)). The set
:data:`SET_OF_EVERY_SCENARIO` has one file per scenario."""

SET_OF_EVERY_SCENARIO = "geburtenrate_alternativ_"
"""Beginning of the names of the files that are one set, once for each scenario of the BFS."""

SENSITIVITY_YEARS = (2040, 2070, 2100, 2130)
"""Years of the sensitivity table (display window)."""

TORNADOS = (("pay_as_you_go_share", 2100), ("fund_ratio", 2070), ("fund_ratio", 2130))
"""Key quantity and year of each tornado chart (Entscheid L-3.1 (Bandbreiten der Sensitivität))."""

SET_YEARS = (2040, 2070, 2100, 2130)
"""Years of the table of the additional sets."""

COMMUTER_YEARS = (2070, 2080, 2100)
"""Years of the share of the supplement for commuters in the text."""


def oldest_share(results: Results, year: int, first_age: int) -> float:
    """Share of the persons aged ``first_age`` and over in the population at the end of a year.

    Parameters
    ----------
    results : Results
        A run of :func:`ahv_model.model.run`.
    year : int
        Calendar year, within the model years.
    first_age : int
        First age counted, in years.

    Returns
    -------
    float
        Share in percent of the permanent resident population on 31 December.
    """
    population = results.demography.population.population
    position = year - int(results.yearly.index[0])
    return float(100 * population[position, :, first_age:].sum() / population[position].sum())


def oldest_table(results: dict[str, Results]) -> str:
    """Share of the persons aged 100 and over per scenario, with the life expectancy at birth.

    Chapter «Demografie», file ``longterm-oldest.md``; it shows what the mortality of the oldest
    after 2075 means for the population (Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown table: share in percent in the years :data:`SHOWN_YEARS`, life expectancy at
        birth of men and women in the last model year, in years.
    """
    columns = " | ".join(text("oldest_share_column", year=year) for year in SHOWN_YEARS)
    lines = [
        text("oldest_header", columns=columns),
        "|---|" + "---:|" * (len(SHOWN_YEARS) + 1),
    ]
    for scenario in (*OFFICIAL_SCENARIOS[:1], BASE, *OFFICIAL_SCENARIOS[1:]):
        result = results[scenario]
        shares = " | ".join(format_number(oldest_share(result, y, 100), 2) for y in SHOWN_YEARS)
        last = result.yearly.iloc[-1]
        life = (
            f"{format_number(float(last['life_expectancy_at_birth_men']), 1)} / "
            f"{format_number(float(last['life_expectancy_at_birth_women']), 1)}"
        )
        lines.append(f"| {scenario_name(scenario)} | {shares} | {life} |")
    return "\n".join(lines) + "\n"


def sensitivity_markdown(table: pd.DataFrame) -> str:
    """Tables of the sensitivity: effect of each assumption, low and high, per year.

    Chapter «Unsicherheit», section «Sensitivität», file ``sensitivity.md``; the effect is
    @eq-tornado (Entscheid L-3.1 (Bandbreiten der Sensitivität)).

    Parameters
    ----------
    table : pandas.DataFrame
        From :func:`ahv_model.scenarios.sensitivity`: one row per key quantity, year and
        assumption, with the value of the reference scenario and the effects of the low and the
        high value, in percent and percentage points of the expenditure of the year.

    Returns
    -------
    str
        Markdown, one table per key quantity (rows: assumptions; cells: effect of the low and
        the high value in percentage points), with the note on the values after 2040
        (Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)).
    """
    years = sorted(table["year"].unique())
    parts = []
    for quantity, title in KEY_QUANTITIES.items():
        part = table[table["quantity"] == quantity]
        lines = [
            text("sensitivity_title", title=title),
            "",
            text("sensitivity_header", years=" | ".join(str(y) for y in years)),
            "|---|---|" + "---:|" * len(years),
        ]
        base = part.groupby("year")["base"].first()
        lines.append(
            text(
                "sensitivity_reference_row",
                values=" | ".join(format_number(float(base[y]), 1) for y in years),
            )
        )
        for (group, label), rows in part.groupby(["group", "label"], sort=False):
            cells = []
            for year in years:
                row = rows[rows["year"] == year].iloc[0]
                cells.append(
                    f"{format_signed(float(row.effect_low), 1)} / "
                    f"{format_signed(float(row.effect_high), 1)}"
                )
            lines.append(f"| {group} | {escape_cell(str(label))} | " + " | ".join(cells) + " |")
        parts.append("\n".join(lines))
    note = text("sensitivity_note") + " " + short_note_after_bsv_comparison()
    return "\n\n".join(parts) + "\n\n" + note + "\n"


def ranges_table() -> str:
    """The ranges of ``parameters/sensitivity.yaml`` with their values and sources.

    Chapter «Unsicherheit», section «Sensitivität», file ``sensitivity-ranges.md``
    (Entscheid L-3.1 (Bandbreiten der Sensitivität)).

    Returns
    -------
    str
        Markdown table: assumption with its unit, base value, low and high value (in the unit of
        the parameter) and the sources with their location.
    """
    sources = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    lines = [
        text("ranges_header"),
        "|---|---:|---:|---:|---|",
    ]
    for item, _, _ in range_scenarios(SENSITIVITY_FILE, parameter_set, sources).values():
        parameter_id = next(iter(item.low))
        parameter = parameter_set[parameter_id]
        cited = "; ".join(
            f"{sources[ref.id].title}" + (f", {ref.at}" if ref.at else "") for ref in item.sources
        )
        lines.append(
            f"| {escape_cell(item.label)} ({escape_cell(parameter.unit)}) "
            f"| {format_spec(parameter.base_spec)} | {format_plain(item.low[parameter_id])} "
            f"| {format_plain(item.high[parameter_id])} | {escape_cell(cited)} |"
        )
    return "\n".join(lines) + "\n"


def additional_sets_table() -> str:
    """Key results of the additional sets against the scenario they start from.

    Chapter «Unsicherheit», section «Zusätzliche Sätze», file ``longterm-sets.md``
    (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)).

    Returns
    -------
    str
        Markdown table of the sets :data:`ADDITIONAL_SETS` in the years :data:`SET_YEARS`: fund
        and pay-as-you-go result in percent of the expenditure of the year, population aged 20 to
        64 in thousands; each cell shows the set and, in brackets, its scenario of the BFS.
    """
    lines = [
        text("sets_header", years=" | ".join(str(y) for y in SET_YEARS)),
        "|---|---|" + "---:|" * len(SET_YEARS),
    ]
    quantities = {
        "fund_ratio": (text("key_fund_ratio"), 0, 1.0),
        "pay_as_you_go_share": (text("key_pay_as_you_go_share"), 1, 1.0),
        "population_20_64": (text("sets_quantity_population_20_64"), 0, 1 / 1000),
    }
    official: dict[str, pd.DataFrame] = {}
    for name in ADDITIONAL_SETS:
        parameters = load_inputs(paths.SCENARIOS_DIR / f"{name}.yaml")
        based_on = parameters.based_on
        if based_on not in official:
            official[based_on] = run(load_inputs(based_on)).yearly
        own = run(parameters).yearly
        for quantity, (label, decimals, factor) in quantities.items():
            cells = [
                f"{format_number(_value(own, y, quantity) * factor, decimals)} "
                f"({format_number(_value(official[based_on], y, quantity) * factor, decimals)})"
                for y in SET_YEARS
            ]
            lines.append(
                f"| {name} ({scenario_name(based_on)}) | {label} | " + " | ".join(cells) + " |"
            )
    return "\n".join(lines) + "\n\n" + short_note_after_bsv_comparison() + "\n"


def _value(frame: pd.DataFrame, year: int, column: str) -> float:
    """One number of a table by year (index) and column."""
    return _value_of(frame[column], year)


def plateau_effect_until(base: ResolvedParameters, last_year: int) -> float:
    """Largest change of the expenditure up to ``last_year`` through the plateau of the oldest.

    The base case against the same run without the lower bound of the mortality of the oldest
    (chapter «Demografie»; Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)).

    Parameters
    ----------
    base : ResolvedParameters
        Resolved parameters of the reference scenario.
    last_year : int
        Last calendar year compared.

    Returns
    -------
    float
        Largest absolute relative change of the expenditure in a year up to ``last_year``, in
        millionths.
    """
    without = replace(base, values={**base.values, "mortality_plateau": np.zeros(len(base.years))})
    first = run(base).yearly.loc[:last_year, "expenditure"]
    second = run(without).yearly.loc[:last_year, "expenditure"]
    return float((first / second - 1).abs().max() * 1e6)


def adjustment_phase(yearly: pd.DataFrame, year: int) -> float:
    r"""How far the pay-as-you-go result of a year lies above the mean with its neighbours.

    The pensions rise every second year (Art. 33ter AHVG). With the result :math:`U` in percent
    of the expenditure (chapter «Unsicherheit», paragraph «Zweijährige Rentenanpassung»):

    .. math::

        \Delta(t) = U(t) - \tfrac14\,\bigl(U(t-1) + 2\,U(t) + U(t+1)\bigr)

    Parameters
    ----------
    yearly : pandas.DataFrame
        Yearly results of a run, indexed by calendar year, with ``pay_as_you_go_share``.
    year : int
        Calendar year; the years before and after must be model years too.

    Returns
    -------
    float
        :math:`\Delta(t)` in percentage points of the expenditure.
    """
    share = yearly["pay_as_you_go_share"]
    before, now, after = (_value_of(share, year + step) for step in (-1, 0, 1))
    return now - (before + 2 * now + after) / 4


EARLIER_LAG = 25
"""A round lag of 25 years, the rejected alternative to the rule for :math:`L`; the chapter
«Unklarheiten» compares its window with that of the rule (Entscheid C-6.3 (Abstand zwischen
Grenzarbeit und Rente))."""


def lag_window(parameters: ResolvedParameters, lag: int) -> pd.Series:
    r"""Observed share of the commuters in the working years of those who retire up to :math:`T`.

    The window runs from :math:`t_0 + 1 - L` to :math:`T - L`, with the base year :math:`t_0` and
    :math:`T` the last year of the trend of the pensions abroad (chapter «Unklarheiten und
    Streitpunkte», section «Renten im Ausland und Grenzgänger»; Entscheid C-6.2 (Zuschlag für
    Grenzgänger ab 2041)).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of a run.
    lag : int
        The lag :math:`L` between the work as a commuter and the pension, in years.

    Returns
    -------
    pandas.Series
        Share of the commuters among the employed persons, in percent, by calendar year, as
        :func:`ahv_model.benefits.observed_commuter_share` reads it.

    Raises
    ------
    ValueError
        If the window starts before the observed series.
    """
    last_trend_year = int(parameters.at_start("pension_trend_last_year"))  # as in module C
    share, years = observed_commuter_share(parameters)
    observed = pd.Series(100 * share, index=years.astype(int))
    first, last = int(parameters.years[0]) + 1 - lag, last_trend_year - lag
    if first < observed.index[0]:
        raise ValueError(text("error_lag_window", first=first, observed=observed.index[0]))
    return observed.loc[first:last]


def lag_window_variables(parameters: ResolvedParameters) -> dict[str, str]:
    """The window of :func:`lag_window` with the lag of the parameter and with :data:`EARLIER_LAG`.

    Also the first year and the lowest year of the whole observed series, and the year that
    :math:`T - L` reaches at the upper end of the slider of :math:`L`. Chapter «Unklarheiten und
    Streitpunkte», gap of the double count (Entscheid C-6.3 (Abstand zwischen Grenzarbeit und
    Rente), Entscheid C-6.4 (Reihe der Grenzgänger ab 1991)).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the reference scenario.

    Returns
    -------
    dict of str to str
        Variable name -> formatted value: calendar years, shares in percent and changes in
        percentage points.

    Raises
    ------
    ValueError
        If the lag has no slider.
    """
    lag = round(parameters.at_start("commuter_pension_lag"))
    window = lag_window(parameters, lag)
    earlier = lag_window(parameters, EARLIER_LAG)
    share, years = observed_commuter_share(parameters)
    registry = load_sources(paths.SOURCES_FILE)
    slider = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)["commuter_pension_lag"].slider
    if slider is None:
        raise ValueError(text("error_no_slider", parameter="commuter_pension_lag"))
    last_trend_year = int(parameters.at_start("pension_trend_last_year"))
    return {
        "lag_window_first": str(window.index[0]),
        "lag_window_last": str(window.index[-1]),
        "lag_share_first": format_number(float(window.iloc[0]), 2),
        "lag_share_last": format_number(float(window.iloc[-1]), 2),
        "lag_share_low": format_number(float(window.min()), 2),
        "lag_share_low_year": str(window.index[int(window.to_numpy().argmin())]),
        "lag_share_change": format_signed(float(window.iloc[-1] - window.iloc[0]), 2),
        "lag_earlier": str(EARLIER_LAG),
        "lag_earlier_window_first": str(earlier.index[0]),
        "lag_earlier_window_last": str(earlier.index[-1]),
        "lag_earlier_share_change": format_signed(float(earlier.iloc[-1] - earlier.iloc[0]), 2),
        "lag_slider_reach": str(last_trend_year - round(slider.max)),
        "commuter_series_first": str(int(years[0])),
        "commuter_series_low_year": str(int(years[int(share.argmin())])),
    }


FERTILITY_SET = "geburtenrate_alternativ_basis"
"""The set «Geburtenrate alternativ» with the reference scenario (Entscheid L-2.2 (Geburtenrate
alternativ))."""


def fertility_set_variables(base: Results) -> dict[str, str]:
    """Why the set :data:`FERTILITY_SET` lowers population and contributions early.

    Emigration is a fixed total of the BFS, spread by rate times population (chapter
    «Demografie», equation @eq-auswanderung): with fewer children, more of the total falls on
    the adults. Chapter «Unklarheiten und Streitpunkte», section «Langfrist: Demografie nach dem
    Horizont».

    Parameters
    ----------
    base : Results
        Run of the reference scenario.

    Returns
    -------
    dict of str to str
        The change of the population aged 20 to 64 and of the contributions at prices of 2025
        in the last year of the comparison with the BSV, in percent; that year; and the first
        year in which the population is lower in every age with emigrants.
    """
    other = run(load_inputs(paths.SCENARIOS_DIR / f"{FERTILITY_SET}.yaml"))
    last = last_year_of_bsv_comparison()

    def change(column: str) -> float:
        ratio = _value(other.yearly, last, column) / _value(base.yearly, last, column)
        return 100 * (ratio - 1)

    lower = other.demography.population.population < base.demography.population.population
    leaving = base.demography.population.emigrants > 0
    every_age = (lower | ~leaving).all(axis=(1, 2)) & leaving.any(axis=(1, 2))
    return {
        **size_and_sign("fertility_population_20_64", change("population_20_64")),
        **size_and_sign("fertility_contributions", change("contributions_2025_prices")),
        "fertility_every_age_lower_from": str(int(base.yearly.index[int(every_age.argmax())])),
        "fertility_comparison_year": str(last),
    }


def longterm_variables(
    results: dict[str, Results], base: ResolvedParameters, sensitivity_table: pd.DataFrame
) -> str:
    """Numbers of the projection to 2130 for the text of the method report.

    Used as ``{{< var longterm.… >}}`` in the chapters «Demografie», «Leistungen»,
    «Finanzierung und Fonds», «Unsicherheit», «Unklarheiten und Streitpunkte», «Grenzen» and in
    the summary.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the three official scenarios.
    base : ResolvedParameters
        Resolved parameters of the reference scenario.
    sensitivity_table : pandas.DataFrame
        From :func:`ahv_model.scenarios.sensitivity`, with the last model year among its years.

    Returns
    -------
    str
        YAML text with the key ``longterm`` (block of ``docs/_variables.yml``); shares in
        percent, gaps in percent of one year's expenditure, ages and life expectancies in years.
    """
    gap = cumulated_fund_gap(explain_fund_gap_with_bsv(base))
    last = last_year_of_bsv_comparison()
    of_one_set = sum(name.startswith(SET_OF_EVERY_SCENARIO) for name in ADDITIONAL_SETS)
    values: dict[str, str] = {
        "additional_files": str(len(ADDITIONAL_SETS)),
        "additional_sets": str(len(ADDITIONAL_SETS) - of_one_set + 1),
        "fund_gap_bsv_2040": format_number(_value(gap, last, "fund_gap"), 1),
        "plateau_effect_2040_millionths": format_number(plateau_effect_until(base, last), 1),
        "eta": format_number(base.at_start("new_pension_structure_elasticity"), 2),
    }
    for scenario, result in results.items():
        ratio = result.yearly["vat_yield_per_point"] / result.yearly["ahv_income"]
        base_year = int(result.yearly.index[0])
        first, end = _value_of(ratio, base_year), _value_of(ratio, last)
        trend = 100 * float(np.log(end / first)) / (last - base_year)
        values[f"vat_ratio_trend_{SCENARIO_LABELS[scenario].lower()}"] = format_signed(trend, 2)
    reference = results[BASE].yearly
    inside = [year for year in SENSITIVITY_YEARS if year + 1 in reference.index]
    phase = [adjustment_phase(reference, year) for year in inside]
    values["adjustment_phase_least"] = format_number(min(phase), 1)
    values["adjustment_phase_most"] = format_number(max(phase), 1)
    pensioner_age, worker_age = lag_ages(
        results[BASE].benefits.pensioners[0],
        results[BASE].benefits.first_observed_age,
        results[BASE].demography.population.population[0],
        results[BASE].labour.participation[0],
        results[BASE].labour.first_age,
    )
    values["lag_pensioner_age"] = format_number(pensioner_age, 2)
    values["lag_worker_age"] = format_number(worker_age, 2)
    values["lag_difference"] = format_number(pensioner_age - worker_age, 2)
    values["commuter_lag"] = format_number(base.at_start("commuter_pension_lag"), 0)
    values.update(lag_window_variables(base))
    values.update(fertility_set_variables(results[BASE]))
    for year in COMMUTER_YEARS:
        share = 100 * _value(reference, year, "old_age_pensions_abroad_commuters")
        values[f"commuter_share_{year}"] = format_number(
            share / _value(reference, year, "expenditure"), 1
        )
    for scenario, result in results.items():
        label = SCENARIO_LABELS[scenario].lower()
        for year in SHOWN_YEARS:
            values[f"oldest_share_{label}_{year}"] = format_number(
                oldest_share(result, year, 100), 2
            )
        last = result.yearly.iloc[-1]
        for sex in ("men", "women"):
            values[f"life_expectancy_{sex}_{label}_end"] = format_number(
                float(last[f"life_expectancy_at_birth_{sex}"]), 1
            )
    values.update(lever_variables(sensitivity_table, int(base.years[-1])))
    return variables_block("longterm", values)


DRIVER_PERIODS = ((2040, 2070), (2070, 2100), (2100, 2130), (2040, 2130))
"""Periods of the table of drivers of the pay-as-you-go result (display window)."""

DRIVER_LABELS = {
    "workers": text("share_driver_workers"),
    "structure": text("share_driver_structure"),
    "indexation": text("share_driver_indexation"),
    "pension_level": text("share_driver_pension_level"),
    "rate": text("share_driver_rate"),
    "federal": text("item_federal_contribution"),
    "vat": text("item_vat"),
    "other": text("share_driver_other"),
    "total": text("share_driver_total"),
}
"""German row labels of :data:`ahv_model.finance.drivers.SHARE_PARTS` and the total."""


def share_drivers_table(yearly: pd.DataFrame) -> str:
    """Drivers of the change of the pay-as-you-go result, per period.

    Chapter «Unsicherheit», section «Annahmen nach dem amtlichen Horizont», file
    ``longterm-drivers.md``; the parts come from :func:`ahv_model.finance.drivers.drivers_of_share`
    (Entscheid L-3.3 (Zerlegung des Umlageergebnisses)).

    Parameters
    ----------
    yearly : pandas.DataFrame
        Yearly results of the reference scenario, indexed by calendar year.

    Returns
    -------
    str
        Markdown table: contribution of each driver to the change in the periods
        :data:`DRIVER_PERIODS`, in percentage points of the expenditure, with the result at the
        start and at the end of each period in percent of the expenditure.
    """
    parts = {period: drivers_of_share(yearly, *period) for period in DRIVER_PERIODS}
    share = yearly["pay_as_you_go_share"]
    header = " | ".join(f"{first}–{last}" for first, last in DRIVER_PERIODS)
    lines = [
        text("share_drivers_header", periods=header),
        "|---|" + "---:|" * len(DRIVER_PERIODS),
    ]
    for name, label in DRIVER_LABELS.items():
        cells = " | ".join(format_signed(float(parts[p][name]), 1) for p in DRIVER_PERIODS)
        lines.append(f"| {label} | {cells} |")
    start = " | ".join(format_number(_value_of(share, first), 1) for first, _ in DRIVER_PERIODS)
    end = " | ".join(format_number(_value_of(share, last), 1) for _, last in DRIVER_PERIODS)
    lines.append(text("share_drivers_start", values=start))
    lines.append(text("share_drivers_end", values=end))
    return "\n".join(lines) + "\n\n" + short_note_after_bsv_comparison() + "\n"


def _value_of(series: pd.Series, year: int) -> float:
    """One number of a series by year (index)."""
    return float(series.to_numpy()[list(series.index).index(year)])


DEMOGRAPHY_FILES = (
    "lebenserwartung_gerade",
    "lebenserwartung_uno_eurostat",
    "lebenserwartung_bfs_periodentafeln",
    "sterblichkeit_plateau_0_5",
    "geburtenrate_erholung",
    "geburtenrate_alternativ_basis",
)
"""Comparison runs of the demography after the horizon, in display order; the table takes their
labels from the files (Entscheid L-2.4 (Vergleichsläufe zur Lebenserwartung))."""

STRUCTURE_FILES = (
    "strukturfaktor_auslaufen_2070",
    "neurente_ohne_strukturfaktor",
    "neurente_elastizitaet_obergrenze",
)
"""Variants of the structural factor and of the new pension after 2040 (Entscheid B-1.4
(Strukturfaktor nach 2040), Entscheid C-3.7 (Neurente nach 2040 und Strukturfaktor))."""

CASE_YEARS = (2070, 2130)
"""Years of the tables of comparison runs and variants (display window)."""

VARIANT_SOURCE = SourceRef(id="entscheid_l_2_1", at=text("variant_source_at"))
"""Source of the variants of single assumptions computed for the chapter «Unklarheiten»."""

LAG_VARIANT_STEP = 5.0
"""The chapter shows the lag :math:`L` over its slider range in steps of this many years."""

TREND_AND_WIDOWER_VARIANTS = (
    ("pension_trend_last_year", (2030.0, 2035.0)),
    ("widower_ruling_exit_rate", (1 / 24, 1 / 6)),
)
"""The last year of the trends of the pensions and the exit rate of the widowers' pensions after
the ruling of the ECHR, with the other values the chapter shows (Entscheid C-3.5 (Neurente bis
2040), Entscheid C-2.3 (Witwerrenten nach dem Urteil des EGMR))."""

CALIBRATION_AND_RULE_VARIANTS = (
    ("pension_calibration", (1.0,)),
    ("contribution_calibration", (1.0,)),
    ("fund_debt_real_interest", (0.014, 0.0)),
    ("orphan_driver_age_limit", (60.0, 70.0)),
    ("ageing_factor_pairs", (1.0, 3.0)),
)
"""Assumptions with the other values the chapter shows: the calibration factors at 1, the real
rate on a negative fund as the EFV has it and without real rate, the age limit of the driver of
the orphans' pensions and the number of pairs of years of the ageing factors (Entscheide C-5.2
(Kalibrierungsfaktor der Renten), B-4.3 (Kalibrierungsfaktor der Beiträge), D-2.5 (Negativer
Fonds), C-2.5 (Treiber der Waisenrenten) and C-3.8 (Altersfaktor des Bestands))."""


def commuter_and_widower_variants(
    parameter_set: ParameterSet,
) -> tuple[tuple[str, tuple[float, ...]], ...]:
    """The variants of :func:`value_cases` for the chapter «Unklarheiten und Streitpunkte».

    The lag :math:`L` runs from the lower to the upper end of its slider in steps of
    :data:`LAG_VARIANT_STEP` years, both ends included, without its base value; then
    :data:`TREND_AND_WIDOWER_VARIANTS`.

    Parameters
    ----------
    parameter_set : ParameterSet
        The parameters of ``parameters/base.yaml``.

    Returns
    -------
    tuple of (str, tuple of float)
        Parameter ID and the values to show, in the unit of the parameter.

    Raises
    ------
    ValueError
        If the lag has no slider.
    """
    lag = parameter_set["commuter_pension_lag"]
    if lag.slider is None:
        raise ValueError(text("error_no_slider", parameter=lag.id))
    steps = np.arange(lag.slider.min, lag.slider.max, LAG_VARIANT_STEP)
    values = [float(value) for value in (*steps, lag.slider.max) if value != lag.base_spec]
    return (("commuter_pension_lag", tuple(values)), *TREND_AND_WIDOWER_VARIANTS)


@dataclass(frozen=True)
class Case:
    """One row of a table of comparison runs.

    Attributes
    ----------
    label : str
        Name of the run in the first column.
    parameters : ResolvedParameters
        The resolved parameters of the run.
    sources : str
        Cell with the sources of the deviation (``–`` for the base case).
    """

    label: str
    parameters: ResolvedParameters
    sources: str


def file_cases(files: tuple[str, ...]) -> list[Case]:
    """The base case and the comparison runs of some files in ``parameters/scenarios/``.

    Parameters
    ----------
    files : tuple of str
        Names of the scenario files, without ``.yaml``.

    Returns
    -------
    list of Case
        The reference scenario first, then one case per file with the label of the file.
    """
    registry = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)
    cases = [Case(text("case_reference_scenario"), load_inputs(BASE), "–")]
    for name in files:
        path = paths.SCENARIOS_DIR / f"{name}.yaml"
        scenario = load_scenario(path, parameter_set, registry)
        ids = [ref.id for override in scenario.overrides.values() for ref in override.sources]
        cases.append(
            Case(
                escape_cell(scenario.label),
                load_inputs(path),
                source_cell(ids, registry),
            )
        )
    return cases


def variant_scenario(
    parameter: Parameter, value: float, source: SourceRef = VARIANT_SOURCE
) -> Scenario:
    """The base case with one assumption at another value, as a slider sets it.

    Parameters
    ----------
    parameter : Parameter
        The assumption.
    value : float
        Its other value, in the unit of the parameter.
    source : SourceRef
        Source of the variant; by default Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle
        «Alle Annahmen»).

    Returns
    -------
    Scenario
        A scenario based on ``base`` that overrides only this parameter.
    """
    return Scenario(
        schema_version=1,
        id=f"{parameter.id}_variant",
        label=parameter.label,
        description=parameter.label,
        based_on=BASE,
        overrides={
            parameter.id: Override(
                value=value,
                sources=[source],
                rationale=text("variant_rationale"),
                set_by="KI (Claude)",
            )
        },
    )


def value_cases(variants: tuple[tuple[str, tuple[float, ...]], ...]) -> list[Case]:
    """The base case and the base case with one assumption at another value.

    Each value is set as a slider sets it and checked like a scenario file
    (:func:`ahv_model.parameters.resolve`).

    Parameters
    ----------
    variants : tuple of (str, tuple of float)
        Parameter ID and its other values, in the unit of the parameter.

    Returns
    -------
    list of Case
        The reference scenario first, then one case per value; the sources are the decisions of
        the parameter and Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle
        Annahmen»).
    """
    registry = load_sources(paths.SOURCES_FILE)
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)
    tables = load_tables(parameter_set, registry, paths.REPO_ROOT)
    cases = [Case(text("case_reference_scenario"), load_inputs(BASE), "–")]
    for parameter_id, values in variants:
        parameter = parameter_set[parameter_id]
        decisions = [ref.id for ref in parameter.sources]
        for value in values:
            cases.append(
                Case(
                    f"{escape_cell(parameter.label)}: {format_plain(round(value, 4))}",
                    resolve(parameter_set, variant_scenario(parameter, value), tables),
                    source_cell([*decisions, VARIANT_SOURCE.id], registry),
                )
            )
    return cases


def cases_table(cases: list[Case], life_expectancy: bool = False) -> str:
    """Pay-as-you-go result and fund of comparison runs in the years :data:`CASE_YEARS`.

    Files ``longterm-structure.md``, ``longterm-demography.md`` and ``longterm-commuters.md`` of
    the chapters «Unsicherheit» and «Unklarheiten und Streitpunkte».

    Parameters
    ----------
    cases : list of Case
        The rows; the first is the base case.
    life_expectancy : bool
        Also show the life expectancy at birth in the last model year.

    Returns
    -------
    str
        Markdown table: life expectancy of men and women in years (if asked), pay-as-you-go
        result and fund in percent of the expenditure of the year, sources; with the note on the
        values after 2040 (Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)).
    """
    joined = " · ".join(str(year) for year in CASE_YEARS)
    years = text("cases_pay_as_you_go", years=joined)
    funds = text("cases_fund", years=joined)
    if life_expectancy:
        header = text("cases_header_life_expectancy", years=years, funds=funds)
    else:
        header = text("cases_header", years=years, funds=funds)
    numbers = 3 if life_expectancy else 2  # pay-as-you-go result and fund, each for all years
    lines = [
        header,
        "|---|" + "---:|" * numbers + "---|",
    ]
    for case in cases:
        yearly = run(case.parameters).yearly
        cells = []
        if life_expectancy:
            last = yearly.iloc[-1]
            cells.append(
                f"{format_number(float(last['life_expectancy_at_birth_men']), 1)} / "
                f"{format_number(float(last['life_expectancy_at_birth_women']), 1)}"
            )
        cells.append(
            " · ".join(
                format_number(_value(yearly, y, "pay_as_you_go_share"), 1) for y in CASE_YEARS
            )
        )
        cells.append(
            " · ".join(format_number(_value(yearly, y, "fund_ratio"), 0) for y in CASE_YEARS)
        )
        lines.append(f"| {case.label} | " + " | ".join([*cells, case.sources]) + " |")
    note = text("cases_note_life_expectancy") if life_expectancy else text("cases_note")
    note += " " + short_note_after_bsv_comparison()
    return "\n".join(lines) + "\n\n" + note + "\n"


def lever_variables(table: pd.DataFrame, year: int) -> dict[str, str]:
    """The largest levers on the fund in one year (Entscheid L-3.2 (Grösste Hebel)).

    The three widest ranges of the sensitivity, and the widest among the own assumptions after
    the official horizons (without the components of the scenarios of the BFS). Chapter
    «Unsicherheit», section «Sensitivität».

    Parameters
    ----------
    table : pandas.DataFrame
        From :func:`ahv_model.scenarios.sensitivity`, with ``year`` among its years.
    year : int
        The calendar year of the fund.

    Returns
    -------
    dict of str to str
        ``lever_first`` to ``lever_third`` and ``lever_assumption`` (labels of the assumptions),
        ``lever_first_span`` to ``lever_third_span`` (distance between the two effects, percentage
        points of the expenditure), ``lever_year``.
    """
    rows = table[(table["quantity"] == "fund_ratio") & (table["year"] == year)]
    span = (rows["effect_high"] - rows["effect_low"]).abs()
    ranked = rows.assign(span=span).sort_values("span", ascending=False)
    own = ranked[ranked["group"] != text("sensitivity_group_bfs_components")]
    values = {
        f"lever_{place}": str(ranked["label"].iloc[index])
        for index, place in enumerate(("first", "second", "third"))
    }
    for index, place in enumerate(("first", "second", "third")):
        values[f"lever_{place}_span"] = format_number(float(ranked["span"].iloc[index]))
    values["lever_assumption"] = str(own["label"].iloc[0])
    values["lever_year"] = str(year)
    return values


DRIFT_LABELS = {
    "old_age_pensions_switzerland": text("pension_item_old_age_switzerland"),
    "old_age_pensions_abroad": text("pension_item_old_age_abroad"),
    "survivor_pensions": text("drift_survivor_pensions"),
    "widow_pensions": text("drift_widow_pensions"),
    "widower_pensions": text("drift_widower_pensions"),
    "orphan_pensions": text("drift_orphan_pensions"),
    "child_pensions": text("drift_child_pensions"),
    "spouse_supplements": text("drift_spouse_supplements"),
    "ordinary_pensions": text("drift_ordinary_pensions"),
}
"""German row labels of the drift by item of pension (rows of the table, in this order)."""


def pension_drift_parts() -> tuple[str, str]:
    """Drift of the pension items in the rolling back-calculation, and the check of the factor.

    Chapter «Validierung», file ``pension-drift.md`` (Entscheid V-2.5 (Rollierende
    Rückrechnung), Entscheid C-2.9 (Drift der Hinterlassenen- und Kinderrenten)).

    Returns
    -------
    tuple of (str, str)
        The Markdown table of :func:`ahv_model.back_calculation.drift_by_pension_item` (slope in
        percentage points per year of horizon and its standard error) and the variables (YAML
        text, key ``drift``) of :func:`ahv_model.back_calculation.check_calibration`.
    """
    rolling = rolling_pensions()
    years = range(int(rolling["year"].min()), int(rolling["year"].max()) + 1)
    drift = drift_by_pension_item(rolling, pension_sums_of_the_year(december_pension_sums(), years))
    lines = [
        text("drift_header"),
        "|---|---:|---:|",
    ]
    for item, label in DRIFT_LABELS.items():
        slope, error = (float(x) for x in drift.loc[item, ["slope", "standard_error"]].to_numpy())
        lines.append(f"| {label} | {format_signed(slope, 2)} | {format_number(error, 2)} |")
    note = text("drift_note", points=len(rolling))
    factor = float(back_calculation_inputs().at_start("pension_calibration"))
    check = check_calibration(calibration_ratios(rolling), factor)
    values = {
        "calibration_within": str(check.within),
        "calibration_total": str(check.total),
        "calibration_slope": format_signed(check.slope, 3),
        "calibration_error": format_number(check.standard_error, 3),
    }
    variables = variables_block("drift", values)
    return "\n".join(lines) + "\n\n" + note + "\n", variables
