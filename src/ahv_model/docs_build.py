"""Generated parts of the method report: tables, charts and numbers (``uv run ahv build-docs``).

Every number in the report comes from a run of the model; none is typed by hand (Entscheid G-4.6
(Jede Zahl aus einem Lauf)). Quarto calls :func:`build_docs` before every render
(``docs/_prerender.py``, the ``pre-render`` step of ``docs/_quarto.yml``). It writes

* tables as Markdown to ``docs/_generated/``: sources, data status, parameter schema,
  parameters, tables by age, tolerances, results of module A and its comparison with the BFS,
  results of modules B and C and their comparison with the BSV, and the tables of all
  assumptions and parameter sets. The chapters insert them with ``{{< generated NAME.md >}}``
  (shortcode in ``docs/_extensions/generated``, which reads the file at render time). The
  tables of module D and of the back-calculation come from :mod:`ahv_model.docs_finance`, those
  of the long term and the sensitivity from :mod:`ahv_model.docs_longterm`, those of the test
  against past forecasts from :mod:`ahv_model.docs_hindcast`;
* the charts (population pyramid, deviation from the BFS, contributions, expenditure, tornado
  charts) as raw HTML blocks in the same folder;
* the numbers for the text to ``docs/_variables.yml``, used as ``{{< var demography.… >}}``,
  ``{{< var labour.… >}}``, ``{{< var benefits.… >}}`` and so on.
"""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass, replace
from pathlib import Path

import numpy as np
import pandas as pd
import plotly.graph_objects as go

from ahv_model import paths
from ahv_model.age_groups import AGE_GROUP_COLUMNS
from ahv_model.charts import (
    bfs_deviation_chart,
    contributions_chart,
    expenditure_chart,
    population_pyramid_chart,
    scenario_name,
    tornado_chart,
)
from ahv_model.decisions import anchor, code_of_source_id
from ahv_model.demography import YEARLY_COLUMNS
from ahv_model.demography.mortality import life_expectancy
from ahv_model.demography.projection import WOMEN
from ahv_model.docs_claims import check_claims
from ahv_model.finance_comparison import short_note_after_bsv_comparison
from ahv_model.formatting import (
    escape_cell,
    format_number,
    format_percent,
    format_plain,
    format_signed,
    format_spec,
    variables_block,
)
from ahv_model.labour.decomposition import FACTORS, contribution_growth_factors
from ahv_model.model import Results, run
from ahv_model.parameters import (
    BASE,
    OFFICIAL_SCENARIOS,
    SAME_AS_BASE,
    Parameter,
    ParameterKind,
    ParameterSet,
    ResolvedParameters,
    Table,
    ValueSpec,
    load_parameter_set,
    load_scenario,
    resolve,
    schema_fields,
)
from ahv_model.reference import load_reference
from ahv_model.scenarios import (
    SENSITIVITY_FILE,
    key_quantities,
    range_scenarios,
    sensitivity,
    with_one_parameter_of,
)
from ahv_model.sources import Source, SourceKind, SourceRegistry, load_sources
from ahv_model.tables import load_tables
from ahv_model.texts import text
from ahv_model.validation import (
    BASE_CASE,
    BSV_PRICE_BASIS,
    BSV_REFERENCE_FILE,
    YEARS_WITHIN,
    Measure,
    Tolerance,
    compare_contributions_with_bsv,
    compare_expenditure_with_bsv,
    compare_fte_growth_with_bsv,
    compare_minimum_pension_with_bsv,
    compare_population_with_bfs,
    compare_wage_bill_with_bsv,
    contribution_gap_consequences,
    expenditure_alternatives,
    explain_contribution_gap_with_bsv,
    explain_expenditure_gap_with_bsv,
    implied_structural_factor_of_bsv,
    load_tolerances,
)
from ahv_model.yaml_io import read_yaml

VARIABLES_HEADER = text("variables_header")
"""First line of ``docs/_variables.yml``."""

KIND_LABELS = {
    "official": text("kind_official"),
    "assumption": text("kind_assumption"),
    "calibration": text("kind_calibration"),
}
SOURCE_KIND_LABELS = {
    "dataset": text("source_kind_dataset"),
    "publication": text("source_kind_publication"),
    "law": text("source_kind_law"),
    "decision": text("source_kind_decision"),
}


def yes_or_bold_no(value: bool) -> str:
    """«ja», or «nein» in bold: a table cell that says whether a threshold holds.

    Parameters
    ----------
    value : bool
        Whether the threshold holds.

    Returns
    -------
    str
        Cell text from the text catalogue, Markdown.
    """
    return text("answer_yes") if value else f"**{text('answer_no')}**"


def _format_date(value: dt.date | None) -> str:
    """Date as ``DD.MM.YYYY``; ``–`` if there is none."""
    return value.strftime("%d.%m.%Y") if value else "–"


def _linked_title(source: Source) -> str:
    """Title of a source, as a link to its address if it has one."""
    title = escape_cell(source.title)
    return f"[{title}]({source.url})" if source.url else title


def sources_table(registry: SourceRegistry) -> str:
    """Markdown table of all sources of ``data/sources.yaml``.

    Chapter «Datenquellen», file ``sources.md``: identifier, title (linked to its address),
    publisher, kind (Entscheid Q-1.4 (Arten von Quellen)), table or article, retrieval date,
    licence and the original file with its checksum (Entscheid Q-1.5 (Originaldateien und
    Prüfsummen)). Examples are marked as such.

    Parameters
    ----------
    registry : SourceRegistry
        All sources, as read by :func:`ahv_model.sources.load_sources`.

    Returns
    -------
    str
        Markdown table, one row per source; dates as ``DD.MM.YYYY``.
    """
    lines = [
        text("sources_header"),
        "|---|---|---|---|---|---|---|---|",
    ]
    for source in registry.sources.values():
        title = _linked_title(source)
        if source.example:
            title = text("sources_example", title=title)
        lines.append(
            f"| `{source.id}` | {title} | {escape_cell(source.publisher)} "
            f"| {SOURCE_KIND_LABELS[source.kind]} | {escape_cell(source.table or '–')} "
            f"| {_format_date(source.retrieved)} "
            f"| {escape_cell(source.license or '–')} | {_file_cell(source)} |"
        )
    return "\n".join(lines) + "\n"


def _file_cell(source: Source) -> str:
    """Where the original file lies and its checksum (first 12 characters)."""
    if source.file is None:
        return "–"
    where = f"`{source.file}`"
    if not source.redistributable:
        where = text("file_not_redistributable", where=where)
    return f"{where}, SHA-256 `{source.sha256[:12]}…`" if source.sha256 else where


DATA_KINDS = (SourceKind.DATASET, SourceKind.PUBLICATION)
"""Kinds of sources that show a retrieval date on the page «Datenstand»."""


def data_status_table(registry: SourceRegistry) -> str:
    """Markdown body of the page «Datenstand»: when each source was retrieved.

    File ``datenstand.md``. A sentence with the number of sources and the span of retrieval
    dates, a table of the datasets and publications (no examples), sorted by publisher, with
    whether the original file lies in the repository or only locally (Entscheid Q-1.6
    (Nutzungsbedingungen)), and, if there are any, a table of the laws with the date of the
    version used.

    Parameters
    ----------
    registry : SourceRegistry
        All sources, as read by :func:`ahv_model.sources.load_sources`.

    Returns
    -------
    str
        Markdown text and tables; dates as ``DD.MM.YYYY``.
    """
    sources = sorted(
        (s for s in registry.sources.values() if s.kind in DATA_KINDS and not s.example),
        key=lambda s: (s.publisher.casefold(), s.id),
    )
    blocks = [_data_status_sentence(sources)]
    if sources:
        blocks.append(_data_rows(sources))
    laws = sorted(
        (s for s in registry.sources.values() if s.kind == SourceKind.LAW and not s.example),
        key=lambda s: s.id,
    )
    if laws:
        blocks.append(text("data_status_laws") + "\n\n" + _law_rows(laws))
    return "\n\n".join(blocks) + "\n"


def _data_status_sentence(sources: list[Source]) -> str:
    """Sentence with the number of sources and their first and last retrieval date."""
    dates = [s.retrieved for s in sources if s.retrieved is not None]
    if not dates:
        return text("data_status_none")
    return text(
        "data_status_sentence",
        count=len(sources),
        first=_format_date(min(dates)),
        last=_format_date(max(dates)),
    )


def _data_rows(sources: list[Source]) -> str:
    """Table of datasets and publications: publisher, source, kind, retrieval date, original."""
    lines = [
        text("data_status_header"),
        "|---|---|---|---|---|",
    ]
    for source in sources:
        lines.append(
            f"| {escape_cell(source.publisher)} | {_linked_title(source)} `{source.id}` "
            f"| {SOURCE_KIND_LABELS[source.kind]} | {_format_date(source.retrieved)} "
            f"| {_original_cell(source)} |"
        )
    return "\n".join(lines)


def _original_cell(source: Source) -> str:
    """Whether the original file lies in the repository, only locally, or there is none."""
    if source.file is None:
        return "–"
    return text("original_in_repo") if source.redistributable else text("original_local_only")


def _law_rows(laws: list[Source]) -> str:
    """Table of the laws: act, articles and the date of the version used."""
    lines = [text("law_header"), "|---|---|---|"]
    for law in laws:
        lines.append(
            f"| {_linked_title(law)} `{law.id}` | {escape_cell(law.table or '–')} "
            f"| {_format_date(law.retrieved)} |"
        )
    return "\n".join(lines)


def schema_table() -> str:
    """Markdown table of the fields of a parameter, generated from the pydantic schema.

    Chapter «Parameter», section «Aufbau eines Parameters», file ``parameter-schema.md``. The
    fields ``value`` and ``path`` are marked as alternatives: a parameter has exactly one of them.

    Returns
    -------
    str
        Markdown table: field, whether it is required, meaning.
    """
    lines = [text("schema_header"), "|---|---|---|"]
    for name, required, description in schema_fields():
        if name in ("value", "path"):
            mark = text("schema_one_of")
        else:
            mark = text("answer_yes") if required else text("answer_no")
        lines.append(f"| `{name}` | {mark} | {escape_cell(description)} |")
    return "\n".join(lines) + "\n"


def _scenario_cell(parameter: Parameter, scenario: str) -> str:
    """Value of a scenario; ``= Basis`` if the parameter gives none or says ``base`` for it."""
    values = {name: value for name, value in parameter.scenarios.items()}
    if isinstance(values.get(scenario, SAME_AS_BASE), str):
        return text("scenario_same_as_base")
    return format_spec(parameter.spec_for(scenario))


SCENARIO_LABELS = {
    "base": text("scenario_short_base"),
    "low": text("scenario_short_low"),
    "high": text("scenario_short_high"),
}


def _sources_cell(parameter: Parameter) -> str:
    """Source IDs with location and the values it is for, e.g. ``bfs_x`` (Tief, Hoch: Blatt T2)."""
    cells = []
    for ref in parameter.sources:
        values = ", ".join(SCENARIO_LABELS[v] for v in ("base", "low", "high") if v in ref.coverage)
        location = f"{values}: {escape_cell(ref.at)}" if ref.at else values
        cells.append(f"`{ref.id}` ({location})")
    return "; ".join(cells)


def parameters_table(parameter_set: ParameterSet) -> str:
    """Markdown table and explanations of all parameters of a set.

    Chapter «Parameter», section «Parameter der geltenden Ordnung», file ``parameters-base.md``.
    One row per parameter: label and identifier, kind (:func:`kind_cell`), values of the base
    case and of the scenarios «tief» and «hoch» (Entscheid Q-2.4 (Szenariowerte im Parameter)),
    unit, slider range (Entscheid Q-2.10 (Regler und Reglerbereiche)) and the sources with the
    location of each value (Entscheid Q-1.7 (Fundstelle je Wert)). Below the table, the
    description and the rationale of each parameter.

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters as read by :func:`ahv_model.parameters.load_parameter_set`.

    Returns
    -------
    str
        Markdown; values in the unit of each parameter, written as in the YAML file.
    """
    if not parameter_set.parameters:
        return text("parameters_none")
    lines = [
        text("parameters_header"),
        "|---|---|---|---|---|---|---|---|",
    ]
    for p in parameter_set.parameters.values():
        if p.slider is None:
            slider = text("parameters_slider_fixed")
        else:
            low, high = format_plain(p.slider.min), format_plain(p.slider.max)
            slider = f"{low}–{high}, {format_plain(p.slider.step)}"
        cells = [
            f"{escape_cell(p.label)} (`{p.id}`)",
            kind_cell(p),
            format_spec(p.spec_for(BASE)),
            _scenario_cell(p, OFFICIAL_SCENARIOS[0]),
            _scenario_cell(p, OFFICIAL_SCENARIOS[1]),
            escape_cell(p.unit),
            slider,
            _sources_cell(p),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    lines.append("")
    for p in parameter_set.parameters.values():
        lines.append(f"`{p.id}`")
        lines.append(
            text(
                "explanation_with_rationale",
                description=escape_cell(p.description),
                rationale=escape_cell(p.rationale),
            )
        )
        lines.append("")
    return "\n".join(lines)


def kind_cell(parameter: Parameter) -> str:
    """Kind of a parameter, with its official horizon or the parameter it continues.

    Entscheid Q-2.1 (Arten von Parametern) and Entscheid Q-2.6 (Amtlicher Horizont und
    Fortsetzung).

    Parameters
    ----------
    parameter : Parameter
        One parameter of a set.

    Returns
    -------
    str
        Cell text, e.g. «amtlich bis 2055».
    """
    kind = KIND_LABELS[parameter.kind]
    if parameter.horizon is not None:
        return text("kind_until", kind=kind, horizon=parameter.horizon)
    if parameter.continues is not None:
        return text("kind_continues", kind=kind, parameter=parameter.continues)
    return kind


def tables_table(parameter_set: ParameterSet) -> str:
    """Markdown table and explanations of the tables by age and sex of a parameter set.

    Chapter «Parameter», section «Tabellen nach Alter und Geschlecht», file ``tables-base.md``
    (Entscheid Q-2.8 (Altersprofile als Tabellen)). One row per table: label and identifier,
    unit, scenarios, the years it gives, its official horizon and the decision that keeps it
    after the horizon, ages, sources and file. Below the table, the description and the rationale
    of each table.

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters and tables as read by :func:`ahv_model.parameters.load_parameter_set`.

    Returns
    -------
    str
        Markdown; ages in years.
    """
    if not parameter_set.tables:
        return text("tables_none")
    lines = [
        text("tables_header"),
        "|---|---|---|---|---|---|---|---|",
    ]
    for t in parameter_set.tables.values():
        scenarios = ", ".join(
            SCENARIO_LABELS.get(s, text("scenario_actual_value")) for s in t.scenarios
        )
        if t.scenarios == [BASE]:
            scenarios = text("tables_scenarios_base_only")
        if t.after_horizon is None:
            status = text("table_status_official", horizon=t.horizon)
        else:
            status = text(
                "table_status_continued", horizon=t.horizon, after_horizon=t.after_horizon
            )
        cells = [
            f"{escape_cell(t.label)} (`{t.id}`)",
            escape_cell(t.unit),
            scenarios,
            ", ".join(str(year) for year in t.years),
            status,
            f"{t.ages.first}–{t.ages.last}",
            ", ".join(f"`{source_id}`" for source_id in t.sources),
            f"`{t.file}`",
        ]
        lines.append("| " + " | ".join(cells) + " |")
    lines.append("")
    for t in parameter_set.tables.values():
        lines.append(f"`{t.id}`")
        lines.append(
            text(
                "explanation_with_rationale",
                description=escape_cell(t.description),
                rationale=escape_cell(t.rationale),
            )
        )
        lines.append("")
    return "\n".join(lines)


def tolerance_limit_cell(tolerance: Tolerance) -> str:
    """Permitted deviation per year, e.g. ``±1 %`` or ``±5 % einer Jahresausgabe``.

    Parameters
    ----------
    tolerance : Tolerance
        One tolerance of ``validation/tolerances.yaml``; its limit as a share.

    Returns
    -------
    str
        Cell text in percent; for :attr:`Measure.SHARE_OF_EXPENDITURE` in percent of the
        expenditure of a year.
    """
    percent = format_number(tolerance.limit * 100, 1).removesuffix(",0")
    if tolerance.measure == Measure.SHARE_OF_EXPENDITURE:
        return text("tolerance_limit_share", percent=percent)
    return f"±{percent} %"


def tolerances_table() -> str:
    """Markdown table of the tolerances in ``validation/tolerances.yaml``.

    Chapter «Validierung», section «Toleranzen», file ``tolerances.md``. Each tolerance names the
    decision that set it and its date (Entscheid V-1.1 (Prüfschwellen vorab festgelegt)).

    Returns
    -------
    str
        Markdown table: quantity, reference, scenarios, years, permitted deviation per year in
        percent, decision with date.
    """
    tolerances = load_tolerances(paths.TOLERANCES_FILE)
    lines = [
        text("tolerances_header"),
        "|---|---|---|---|---|---|",
    ]
    for t in tolerances.tolerances:
        scenarios = ", ".join(SCENARIO_LABELS[s] for s in t.scenarios)
        decision = f"{t.decision} ({_format_date(t.decided)})"
        lines.append(
            f"| {escape_cell(t.quantity)} | {escape_cell(t.reference)} | {scenarios} "
            f"| {t.first_year}–{t.last_year} | {tolerance_limit_cell(t)} | {decision} |"
        )
    return "\n".join(lines) + "\n"


def bfs_comparison_table(comparison: pd.DataFrame, with_verdict: bool) -> str:
    """Markdown table of the deviation of the population from the scenarios of the BFS.

    Chapter «Demografie», section «Abgleich mit dem BFS»: file ``demography-bfs.md`` (start with
    the population of the scenario of the BFS, with verdict) and file
    ``demography-bfs-observed.md`` (start with the observed population, without verdict)
    (Entscheid A-4.1 (Prüfschwellen gegen die Bevölkerungsszenarien) and Entscheid A-4.2
    (Startbestand für den Abgleich mit dem BFS)). One row per scenario and quantity: the
    deviation in 2030, 2040 and 2055, the largest deviation with its year and the tolerance.

    Parameters
    ----------
    comparison : pandas.DataFrame
        Rows of :func:`ahv_model.validation.compare_population_with_bfs` for the three
        scenarios; ``deviation`` and ``limit`` as shares.
    with_verdict : bool
        Add the column «Eingehalten» (only for the run the tolerances apply to).

    Returns
    -------
    str
        Markdown table; deviations and tolerance in percent.
    """
    labels = YEARLY_COLUMNS | AGE_GROUP_COLUMNS
    header = text("bfs_comparison_header")
    if with_verdict:
        header = text("bfs_comparison_header_verdict")
    lines = [header, "|---|---|---:|---:|---:|---:|---:|"]
    if with_verdict:
        lines[1] += "---|"
    for scenario in (BASE, *OFFICIAL_SCENARIOS):
        of_scenario = comparison[comparison["scenario"] == scenario]
        for quantity, rows in of_scenario.groupby("quantity", sort=False):
            by_year = rows.set_index("year")["deviation"]
            worst_year = int(by_year.index[int(by_year.abs().to_numpy().argmax())])
            cells = [
                SCENARIO_LABELS[scenario],
                labels[str(quantity)][0],
                *(format_percent(float(by_year[year])) for year in (2030, 2040, 2055)),
                f"{format_percent(float(by_year[worst_year]))} ({worst_year})",
                f"±{format_number(float(rows['limit'].iloc[0]) * 100, 1)} %",
            ]
            if with_verdict:
                cells.append(yes_or_bold_no(bool(rows["within"].all())))
            lines.append("| " + " | ".join(cells) + " |")
    return "\n".join(lines) + "\n"


RESULT_YEARS = (2025, 2040, 2055, 2075, 2100, 2130)
"""Years shown in the result tables of modules A, B and C."""


def yearly_results_table(
    results: dict[str, Results],
    columns: dict[str, str],
    decimals: int,
    horizon: int,
    decision: str,
    after_comparison: bool = False,
) -> str:
    """Markdown table of columns of the yearly results in selected years, per scenario.

    Years after the official horizon of the inputs carry a ``*`` and a note: they are our own
    continuation, not a scenario of the Confederation. Quantities compared with the BSV add the
    note of Entscheid D-4.7 (``after_comparison``).

    Parameters
    ----------
    results : dict[str, Results]
        Results of the three official scenarios.
    columns : dict[str, str]
        Column of the yearly table -> heading in the Markdown table.
    decimals : int
        Decimals of the numbers.
    horizon : int
        Last year in which the inputs of the shown quantities are official.
    decision : str
        The decisions that fix the continuation, e.g. «Entscheide A-3.3 und A-3.6».
    after_comparison : bool
        Add the note of Entscheid D-4.7 on the values after the comparison.
    """
    lines = [text("results_header", columns=" | ".join(columns.values()))]
    lines.append("|---|---" + "|---:" * len(columns) + "|")
    for scenario in (BASE, *OFFICIAL_SCENARIOS):
        yearly = results[scenario].yearly
        first = int(yearly.index[0])
        for year in RESULT_YEARS:
            cells = " | ".join(
                format_number(float(yearly[c].to_numpy()[year - first]), decimals) for c in columns
            )
            mark = "" if year <= horizon else "\\*"
            lines.append(f"| {SCENARIO_LABELS[scenario]} | {year}{mark} | {cells} |")
    note = text("results_note_after_horizon", horizon=horizon, decision=decision)
    if after_comparison:
        note += " " + short_note_after_bsv_comparison()
    return "\n".join([*lines, "", note]) + "\n"


def demography_results_table(results: dict[str, Results]) -> str:
    """Markdown table of the main results of module A in selected years, per scenario.

    Chapter «Demografie», section «Ergebnisse». Years after the official horizon are marked with
    a note on the continuation; it names Entscheid A-3.1 (Geburten, Wanderung und
    Geschlechterverhältnis nach 2055), Entscheid A-3.2 (Altersprofile nach 2055), Entscheid A-3.3
    (Lebenserwartung 2056 bis 2075) and Entscheid A-3.6 (Sterblichkeit nach 2075: feste
    Rückgangsraten).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown table; population, births, deaths and net migration in persons.
    """
    columns = {
        "population_total": text("demography_column_population"),
        "population_20_64": text("demography_column_population_20_64"),
        "population_65_plus": text("demography_column_population_65_plus"),
        "births": text("demography_column_births"),
        "deaths": text("demography_column_deaths"),
        "net_migration": text("demography_column_net_migration"),
    }
    horizon = results[BASE].demography.official_until
    numbers = text("separator_and").join(
        [text("range_from_to", first="A-3.1", last="A-3.3"), "A-3.6"]
    )
    decision = text("decisions_reference", numbers=numbers)
    return yearly_results_table(results, columns, 0, horizon, decision)


def life_expectancy_table(results: dict[str, Results]) -> str:
    """Markdown table of life expectancy at birth and remaining life expectancy, per scenario.

    Chapter «Demografie», section «Lebenserwartung und Restlebenserwartung». Years after the
    official horizon are marked with a note on the continuation; it names Entscheid A-3.3
    (Lebenserwartung 2056 bis 2075) for the years up to 2075 and Entscheid A-3.6 (Sterblichkeit
    nach 2075: feste Rückgangsraten) for the years after.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown table, values in years with two decimals.
    """
    columns = {
        "life_expectancy_at_birth_men": text("life_column_at_birth_men"),
        "life_expectancy_at_birth_women": text("life_column_at_birth_women"),
        "remaining_life_expectancy_men": text("life_column_remaining_men"),
        "remaining_life_expectancy_women": text("life_column_remaining_women"),
    }
    horizon = results[BASE].demography.official_until
    numbers = text("separator_and").join(["A-3.3", "A-3.6"])
    decision = text("decisions_reference", numbers=numbers)
    return yearly_results_table(results, columns, 2, horizon, decision)


def labour_results_table(results: dict[str, Results]) -> str:
    """Markdown table of the main results of module B in selected years, per scenario.

    Chapter «Erwerb und Lohnsumme», section «Ergebnisse», file ``labour-results.md``. Years after
    the official horizon are marked (Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)),
    and the note on the values after the comparison with the BSV follows the table (Entscheid
    D-4.7 (Hinweis bei Ergebnissen nach 2040)).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown table; labour volume of men and women in FTE, AHV income and contributions in
        million francs at current prices, contributions also at prices of 2025.
    """
    columns = {
        "labour_volume_men": text("labour_column_volume_men"),
        "labour_volume_women": text("labour_column_volume_women"),
        "ahv_income": text("labour_column_ahv_income"),
        "contributions": text("labour_column_contributions"),
        "contributions_2025_prices": text("labour_column_contributions_2025_prices"),
    }
    horizon = results[BASE].labour.official_until
    decision = text("decision_reference", number="L-1.5")
    return yearly_results_table(results, columns, 0, horizon, decision, True)


def bsv_comparison_table(comparisons: dict[str, pd.DataFrame]) -> str:
    """Markdown table of a quantity of the model and of the BSV, 2026 to 2040.

    File ``labour-bsv.md`` (contributions; chapter «Erwerb und Lohnsumme», section «Abgleich mit
    dem BSV») and file ``benefits-bsv.md`` (expenditure; chapter «Leistungen», section «Abgleich
    mit dem BSV»). One row per year: model and BSV in the reference scenario, the deviation,
    whether it lies within the tolerance, and the deviations in «tief» and «hoch», which have no
    tolerance (Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)).

    Parameters
    ----------
    comparisons : dict of str to pandas.DataFrame
        Scenario -> rows of :func:`ahv_model.validation.compare_contributions_with_bsv`
        (contributions) or of :func:`ahv_model.validation.compare_expenditure_with_bsv`
        (expenditure); ``deviation`` and ``limit`` as shares.

    Returns
    -------
    str
        Markdown table; model and BSV in million francs at constant prices of 2025, deviations
        in percent.
    """
    base = comparisons[BASE]
    low, high = (comparisons[name]["deviation"].to_numpy() for name in OFFICIAL_SCENARIOS)
    limit = format_number(float(base["limit"].iloc[0]) * 100, 1)
    lines = [
        text("bsv_comparison_header", limit=limit),
        "|---|---:|---:|---:|---|---:|---:|",
    ]
    rows = zip(
        base["year"],
        base["model"],
        base["reference"],
        base["deviation"],
        base["within"],
        low,
        high,
        strict=True,
    )
    for year, model, reference, deviation, within, low_deviation, high_deviation in rows:
        cells = [
            str(year),
            format_number(float(model)),
            format_number(float(reference)),
            format_percent(float(deviation)),
            yes_or_bold_no(bool(within)),
            format_percent(float(low_deviation)),
            format_percent(float(high_deviation)),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("bsv_comparison_note")
    return "\n".join([*lines, "", note]) + "\n"


def labour_wage_bill_table(comparisons: dict[str, pd.DataFrame]) -> str:
    """Markdown table of the wage bill of the model and the one implied by the BSV, 2026 to 2040.

    Chapter «Erwerb und Lohnsumme», section «Woher die Abweichung kommt», file
    ``labour-wage-bill.md``; part of the reconciliation with the BSV (Entscheid D-4.4
    (Überleitung je Jahr)). No tolerance applies.

    Parameters
    ----------
    comparisons : dict of str to pandas.DataFrame
        Scenario -> rows of :func:`ahv_model.validation.compare_wage_bill_with_bsv`.

    Returns
    -------
    str
        Markdown table; wage bills in million francs at prices of 2025, deviations and the
        rounding band of the BSV in percent.
    """
    base = comparisons[BASE]
    low, high = (comparisons[name]["deviation"].to_numpy() for name in OFFICIAL_SCENARIOS)
    lines = [
        text("wage_bill_header"),
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    rows = zip(
        base["year"],
        base["model"],
        base["reference"],
        base["deviation"],
        base["rounding"],
        low,
        high,
        strict=True,
    )
    for year, model, reference, deviation, rounding, low_deviation, high_deviation in rows:
        cells = [
            str(year),
            format_number(float(model)),
            format_number(float(reference)),
            format_percent(float(deviation)),
            f"±{format_number(float(rounding) * 100, 2)} %",
            format_percent(float(low_deviation)),
            format_percent(float(high_deviation)),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("wage_bill_note")
    return "\n".join([*lines, "", note]) + "\n"


def labour_fte_table(comparisons: dict[str, pd.DataFrame]) -> str:
    """Markdown table of the growth of the labour volume in FTE against the assumption of the BSV.

    Chapter «Erwerb und Lohnsumme», section «Woher die Abweichung kommt», file ``labour-fte.md``
    (Entscheid D-4.4 (Überleitung je Jahr)). One row per scenario and period; «tief» and «hoch»
    against the scenarios of the BSV, without tolerance.

    Parameters
    ----------
    comparisons : dict of str to pandas.DataFrame
        Scenario -> rows of :func:`ahv_model.validation.compare_fte_growth_with_bsv`.

    Returns
    -------
    str
        Markdown table; growth on the previous year in percent (2030–2039 the mean of the yearly
        rates), difference in percentage points.
    """
    lines = [
        text("fte_header"),
        "|---|---|---:|---:|---:|---:|",
    ]
    for scenario in (BASE, *OFFICIAL_SCENARIOS):
        rows = comparisons[scenario]
        for period, volume, resident, reference, difference in zip(
            rows["period"],
            rows["volume"],
            rows["resident"],
            rows["reference"],
            rows["difference"],
            strict=True,
        ):
            cells = [
                SCENARIO_LABELS[scenario],
                str(period).replace("-", "–"),
                format_percent(float(volume)),
                format_percent(float(resident)),
                format_percent(float(reference)),
                format_number(float(difference), 2),
            ]
            lines.append("| " + " | ".join(cells) + " |")
    note = text("fte_note")
    return "\n".join([*lines, "", note]) + "\n"


def labour_decomposition_table(factors: pd.DataFrame, contributions: pd.Series) -> str:
    """Markdown table of the growth of the contributions by driver: 2025–2040, 2040–2130, 2025–2130.

    Chapter «Erwerb und Lohnsumme», section «Woher das Wachstum der Beiträge kommt», file
    ``labour-decomposition.md``. For a factor :math:`f` and a span from :math:`t_0` to
    :math:`t_1` the table shows the total growth :math:`f(t_1) / f(t_0) - 1` and the mean yearly
    growth :math:`(f(t_1) / f(t_0))^{1 / (t_1 - t_0)} - 1`; the factors multiply to the growth of
    the contributions. The note on the values after 2040 follows the table (Entscheid D-4.7
    (Hinweis bei Ergebnissen nach 2040)).

    Parameters
    ----------
    factors : pandas.DataFrame
        Rows of :func:`ahv_model.labour.decomposition.contribution_growth_factors`, by year, one
        column per driver of :data:`ahv_model.labour.decomposition.FACTORS`.
    contributions : pandas.Series
        The contributions of the same run by year, in million francs. The last row shows their
        growth, not the product of the factors (a test checks that both agree).

    Returns
    -------
    str
        Markdown table; growth in percent.
    """
    spans = ((2025, 2040), (2040, 2130), (2025, 2130))
    columns = " | ".join(
        text("decomposition_span_columns", first=first, last=last) for first, last in spans
    )
    header = text("decomposition_header", columns=columns)
    lines = [header, "|---" + "|---:|---:" * len(spans) + "|"]
    for name, label in FACTORS.items():
        column = factors[name].to_dict()
        cells = [label]
        for first, last in spans:
            ratio = float(column[last]) / float(column[first])
            cells += [format_percent(ratio - 1), format_percent(ratio ** (1 / (last - first)) - 1)]
        lines.append("| " + " | ".join(cells) + " |")
    paid = contributions.to_dict()
    cells = [text("decomposition_contributions")]
    for first, last in spans:
        ratio = float(paid[last]) / float(paid[first])
        cells += [format_percent(ratio - 1), format_percent(ratio ** (1 / (last - first)) - 1)]
    lines.append("| " + " | ".join(cells) + " |")
    note = text("decomposition_note") + " " + short_note_after_bsv_comparison()
    return "\n".join([*lines, "", note]) + "\n"


def labour_gap_table(gap: pd.DataFrame) -> str:
    """Markdown table of the parts of the deviation of the contributions from the BSV, per year.

    Chapter «Erwerb und Lohnsumme», section «Woher die Abweichung kommt», file
    ``labour-bsv-gap.md`` (Entscheid D-4.4 (Überleitung je Jahr)). The parts start, labour
    volume, own assumptions of the BSV and rest, each plus one, multiply to one plus the
    deviation.

    Parameters
    ----------
    gap : pandas.DataFrame
        Rows of :func:`ahv_model.validation.explain_contribution_gap_with_bsv` for the
        reference scenario, all columns as shares.

    Returns
    -------
    str
        Markdown table; deviation, parts and rounding band in percent.
    """
    lines = [
        text("gap_header"),
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for row in gap.to_dict(orient="records"):
        cells = [
            str(row["year"]),
            *(format_percent(float(row[name])) for name in ("deviation", "start", "volume")),
            *(format_percent(float(row[name])) for name in ("bsv", "rest")),
            f"±{format_number(float(row['rounding']) * 100, 2)} %",
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("gap_note")
    return "\n".join([*lines, "", note]) + "\n"


def labour_consequences_table(consequences: pd.DataFrame) -> str:
    """Markdown table of what the deviation of the contributions means for the result and the fund.

    Chapter «Erwerb und Lohnsumme», section «Woher die Abweichung kommt», file
    ``labour-bsv-consequences.md``. Each year is checked against the tolerances of the
    pay-as-you-go result and of the fund (Entscheid D-4.1 (Prüfschwellen gegen die
    Finanzperspektiven)).

    Parameters
    ----------
    consequences : pandas.DataFrame
        Rows of :func:`ahv_model.validation.contribution_gap_consequences` for the reference
        scenario.

    Returns
    -------
    str
        Markdown table; difference in million francs at current prices, its share and the sum
        since 2026 in percent of the expenditure of the BSV in the same year.
    """
    result_limit = format_number(float(consequences["limit_result"].iloc[0]) * 100, 0)
    fund_limit = format_number(float(consequences["limit_fund"].iloc[0]) * 100, 0)
    lines = [
        text("consequences_header", result_limit=result_limit, fund_limit=fund_limit),
        "|---|---:|---:|---|---:|---|",
    ]
    for row in consequences.to_dict(orient="records"):
        share, cumulated = float(row["share"]), float(row["cumulated_share"])
        cells = [
            str(row["year"]),
            format_number(float(row["difference"])),
            format_percent(share),
            yes_or_bold_no(abs(share) <= float(row["limit_result"])),
            format_percent(cumulated),
            yes_or_bold_no(abs(cumulated) <= float(row["limit_fund"])),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("consequences_note")
    return "\n".join([*lines, "", note]) + "\n"


def benefits_results_table(results: dict[str, Results]) -> str:
    """Markdown table of the main results of module C in selected years, per scenario.

    Chapter «Leistungen», at its start, file ``benefits-results.md``. Years after the official
    horizon are marked (Entscheid L-1.5 (Annahmen nach den amtlichen Horizonten)), and the note
    on the values after the comparison with the BSV follows the table (Entscheid D-4.7 (Hinweis
    bei Ergebnissen nach 2040)).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown table; minimum pension in francs per month, old-age pensions in Switzerland of
        men and women in December as numbers of pensions, ordinary pensions, 13th old-age pension
        and expenditure in million francs at current prices, expenditure also at prices of 2025.
    """
    columns = {
        "minimum_pension": text("benefits_column_minimum_pension"),
        "old_age_pensioners_switzerland_men": text("benefits_column_pensioners_men"),
        "old_age_pensioners_switzerland_women": text("benefits_column_pensioners_women"),
        "ordinary_pensions": text("benefits_column_ordinary_pensions"),
        "thirteenth_pension": text("benefits_column_thirteenth_pension"),
        "expenditure": text("benefits_column_expenditure"),
        "expenditure_2025_prices": text("benefits_column_expenditure_2025_prices"),
    }
    horizon = results[BASE].benefits.official_until
    decision = text("decision_reference", number="L-1.5")
    return yearly_results_table(results, columns, 0, horizon, decision, True)


def benefits_gap_table(gap: pd.DataFrame) -> str:
    """Markdown table of the parts of the deviation of the expenditure from the BSV, per year.

    Chapter «Leistungen», section «Woher die Abweichung kommt», file ``benefits-bsv-gap.md``
    (Entscheid D-4.4 (Überleitung je Jahr)). The deviation splits into the 13th old-age pension,
    which the BSV publishes on its own, and all other expenditure.

    Parameters
    ----------
    gap : pandas.DataFrame
        Rows of :func:`ahv_model.validation.explain_expenditure_gap_with_bsv` for the
        reference scenario, indexed by year.

    Returns
    -------
    str
        Markdown table; amounts in million francs at current prices, model minus BSV; the
        deviation of the 13th old-age pension in percent.
    """
    lines = [
        text("benefits_gap_header"),
        "|---|---:|---:|---:|---:|---:|---:|",
    ]
    for year, row in gap.iterrows():
        cells = [
            str(year),
            format_number(float(row["model"])),
            format_number(float(row["reference"])),
            *(format_signed(float(row[name])) for name in ("gap", "gap_thirteenth", "gap_other")),
            format_percent(float(row["thirteenth_deviation"])),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("benefits_gap_note")
    return "\n".join([*lines, "", note]) + "\n"


def _francs(value: float, signed: bool = False) -> str:
    """Francs per month: whole francs, or one decimal if the value is not a whole number."""
    decimals = 0 if round(value, 1) % 1 == 0 else 1
    return format_signed(value, decimals) if signed else format_number(value, decimals)


def benefits_minimum_pension_table(comparison: pd.DataFrame) -> str:
    """Markdown table of the minimum pension of the model and of the BSV.

    Chapter «Leistungen», section «Rentenanpassung (Mischindex)», file
    ``benefits-minimum-pension.md``; the rule is @eq-minimalrente (Art. 33ter AHVG; Entscheid
    C-4.2 (Rentenindex) and Entscheid C-4.5 (Rundung der Minimalrente)). For 2030 to 2039 the BSV
    names one mean, and the model is averaged over the same years.

    Parameters
    ----------
    comparison : pandas.DataFrame
        Rows of :func:`ahv_model.validation.compare_minimum_pension_with_bsv`.

    Returns
    -------
    str
        Markdown table; francs per month at current prices, difference model minus BSV.
    """
    lines = [text("minimum_pension_header"), "|---|---:|---:|---:|"]
    for period, model, reference in zip(
        comparison["period"], comparison["model"], comparison["reference"], strict=True
    ):
        if "-" in str(period):
            label = text("minimum_pension_period_mean", period=str(period).replace("-", "–"))
        else:
            label = str(period)
        cells = [
            label,
            _francs(float(model)),
            _francs(float(reference)),
            _francs(float(model) - float(reference), signed=True),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("minimum_pension_note")
    return "\n".join([*lines, "", note]) + "\n"


ACCOUNTS_FILE = paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv"
"""Detailed accounts of the AHV 2015 to 2025 (reference values)."""

ACCOUNTS_YEAR = 2025
"""Year of the comparison of the items with the accounts."""

ACCOUNTS_ACCOUNTING = "ab 2025"
"""Accounting rules of the accounts that the comparison uses (rules in force since 2025)."""

OTHER_ACCOUNT_ITEMS = (
    "extraordinary_pensions",
    "contribution_refunds",
    "welfare_abroad",
    "repayment_claims",
    "individual_measures",
    "institution_contributions",
    "administration_costs",
)
"""Items of the accounts that the model summarises in ``other_expenditure``."""

PENSION_ITEMS = {
    "old_age_pensions_switzerland": text("pension_item_old_age_switzerland"),
    "old_age_pensions_abroad": text("pension_item_old_age_abroad"),
    "survivor_pensions": text("pension_item_survivors"),
    "child_pensions": text("pension_item_children"),
    "transition_supplements": text("pension_item_transition_supplements"),
}
"""Parts of the ordinary pensions of the model; the accounts show no value for them."""

INDENT = "\u2003\u2003"
"""Two em spaces: they indent the first cell of a row that belongs to the row above."""


def benefits_accounts_table(yearly: pd.DataFrame, accounts: pd.DataFrame) -> str:
    """Markdown table of the items of the expenditure 2025: model against the accounts.

    Chapter «Leistungen», section «Renten eines Jahres und Kalibrierung», file
    ``benefits-accounts.md``. The ordinary pensions meet the accounts through the calibration
    factor (@eq-rentensumme; Entscheid C-5.2 (Kalibrierungsfaktor der Renten)); helplessness
    allowances and other expenditure start with their booked amounts (Entscheid C-7.1
    (Hilflosenentschädigung) and Entscheid C-7.2 (Übrige Ausgaben)). The accounts show no value
    for the parts of the ordinary pensions.

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of the base run, indexed by year.
    accounts : pandas.DataFrame
        The detailed accounts, as read by :func:`ahv_model.reference.load_reference` from
        :data:`ACCOUNTS_FILE`; the table uses the rows of :data:`ACCOUNTS_YEAR` with the
        accounting rules :data:`ACCOUNTS_ACCOUNTING`.

    Returns
    -------
    str
        Markdown table; million francs at current prices with two decimals, difference model
        minus accounts.
    """
    lines = accounts[
        (accounts["year"] == ACCOUNTS_YEAR) & (accounts["accounting"] == ACCOUNTS_ACCOUNTING)
    ]
    booked = lines.set_index("quantity")["value"].astype(float)

    def modelled(column: str) -> float:
        """Value of a column of the yearly table in :data:`ACCOUNTS_YEAR`."""
        return float(yearly[column].loc[ACCOUNTS_YEAR])

    rows: list[tuple[str, float, float | None]] = [
        (
            text("item_ordinary_pensions"),
            modelled("ordinary_pensions"),
            booked["ordinary_pensions"],
        ),
        *(
            (text("accounts_part_of", indent=INDENT, label=label), modelled(name), None)
            for name, label in PENSION_ITEMS.items()
        ),
        (
            text("accounts_helplessness_allowances"),
            modelled("helplessness_allowances"),
            booked["helplessness_allowances"],
        ),
        (
            text("accounts_other_expenditure"),
            modelled("other_expenditure"),
            float(sum(booked[name] for name in OTHER_ACCOUNT_ITEMS)),
        ),
        (text("accounts_expenditure_total"), modelled("expenditure"), booked["expenditure"]),
    ]
    table = [text("accounts_header"), "|---|---:|---:|---:|"]
    for label, value, reference in rows:
        cells = [label, format_number(value, 2), "–", "–"]
        if reference is not None:
            cells[2] = format_number(reference, 2)
            cells[3] = format_signed(value - reference, 2)
        table.append("| " + " | ".join(cells) + " |")
    sources = ", ".join(f"`{source}`" for source in sorted(set(lines["source_id"])))
    note = text(
        "accounts_note", year=ACCOUNTS_YEAR, accounting=ACCOUNTS_ACCOUNTING, sources=sources
    )
    return "\n".join([*table, "", note]) + "\n"


def benefits_alternatives_table(alternatives: pd.DataFrame) -> str:
    """Markdown table of what the expenditure does under another assumption, in selected years.

    File ``benefits-alternatives.md``, shown in the chapter «Leistungen» (section «Woher die
    Abweichung kommt») and in the chapter «Unklarheiten und Streitpunkte» (section «Streitpunkt:
    Höhe der Neurenten und Wirkung der Zuwanderung»). The last column counts the years 2026 to
    2040 in which the expenditure would lie within the tolerance of the comparison with the BSV
    (Entscheid D-4.1 (Prüfschwellen gegen die Finanzperspektiven)); the note on the values after
    2040 follows the table (Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)).

    Parameters
    ----------
    alternatives : pandas.DataFrame
        Rows of :func:`ahv_model.validation.expenditure_alternatives`: the column
        ``alternative``, one column per year (deviation from the base run as a share of its
        expenditure) and the column :data:`ahv_model.validation.YEARS_WITHIN`.

    Returns
    -------
    str
        Markdown table; deviations in percent, years within the tolerance out of
        :data:`COMPARED_YEARS`.
    """
    years = [column for column in alternatives.columns if isinstance(column, int)]
    columns = " | ".join(text("alternatives_expenditure_year", year=year) for year in years)
    lines = [
        text("alternatives_header", columns=columns),
        "|---" + "|---:" * (len(years) + 1) + "|",
    ]
    for row in alternatives.to_dict(orient="records"):
        effects = [format_percent(float(row[year])) for year in years]
        if row["alternative"] == BASE_CASE:
            effects = ["–"] * len(years)
        cells = [
            str(row["alternative"]),
            *effects,
            text("count_of_total", count=int(row[YEARS_WITHIN]), total=COMPARED_YEARS),
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("alternatives_note") + " " + short_note_after_bsv_comparison()
    return "\n".join([*lines, "", note]) + "\n"


COMPARED_YEARS = 15
"""Number of years of the comparison with the BSV (2026 to 2040)."""


EFFECT_YEARS = [2040, 2070, 2130]
"""Years of the table of the alternatives of module C (:func:`benefits_alternatives_table`)."""


YEAR_UNITS = (text("unit_year"), text("unit_birth_year"))
"""Units of a parameter whose value is a calendar year or a birth year. Such a value has no
thousands separator: «2040», not «2’040»."""


SHOWN_DIGITS = 4
"""Significant digits of a value below 1000 in the table of all assumptions; its unit says how to
read it."""


def shown_spec(spec: ValueSpec) -> ValueSpec:
    """A value or time path with each value below 1000 rounded to :data:`SHOWN_DIGITS` digits.

    Parameters
    ----------
    spec : float or dict of int to float
        Constant or time path (year -> value) of a parameter.

    Returns
    -------
    float or dict of int to float
        The same shape; values of 1000 and more unchanged.
    """

    def rounded(number: float) -> float:
        """The number with :data:`SHOWN_DIGITS` significant digits if it is below 1000."""
        return float(f"{number:.{SHOWN_DIGITS}g}") if abs(number) < 1000 else number

    if isinstance(spec, dict):
        return {year: rounded(number) for year, number in spec.items()}
    return rounded(spec)


def short_spec(spec: ValueSpec, unit: str = "") -> str:
    """A value or time path in brief: large numbers rounded, long paths by first and last year.

    Parameters
    ----------
    spec : float or dict of int to float
        Constant or time path (year -> value).
    unit : str, optional
        Unit of the parameter. A value in :data:`YEAR_UNITS` is a year, never rounded.

    Returns
    -------
    str
        Cell text, e.g. ``2026: 0,03 → … → 2130: 0,025``; numbers of 1000 and more as whole
        numbers with thousands separator.
    """

    def value(number: float) -> str:
        """One number: as written in the YAML file, or rounded with thousands separator."""
        if unit in YEAR_UNITS or abs(number) < 1000:
            return format_plain(number)
        return format_number(number)

    if not isinstance(spec, dict):
        return value(spec)
    years = sorted(spec)
    if len(years) == 1:
        return text("spec_from_year", year=years[0], value=value(spec[years[0]]))
    shown = years if len(years) <= 3 else [years[0], years[-1]]
    joiner = " → " if len(years) <= 3 else " → … → "
    return joiner.join(f"{year}: {value(spec[year])}" for year in shown)


def decision_cell(source_ids: list[str], registry: SourceRegistry) -> str:
    """Links to the decisions of the catalogue among some sources, e.g. ``[C-2.1](…#c-2-1)``.

    Parameters
    ----------
    source_ids : list of str
        Source identifiers of a parameter or a table. Only sources of kind ``decision`` with a
        file and a code count, each once.
    registry : SourceRegistry
        All sources.

    Returns
    -------
    str
        Markdown links into ``docs/entscheidungen/``, joined with commas; ``–`` if there is none.
    """
    links = []
    for source_id in source_ids:
        source = registry.sources.get(source_id)
        code = code_of_source_id(source_id)
        if source is None or source.kind != SourceKind.DECISION or source.file is None or not code:
            continue
        link = f"[{code}](../entscheidungen/{Path(source.file).name}#{anchor(code)})"
        if link not in links:
            links.append(link)
    return ", ".join(links) or "–"


def source_cell(source_ids: list[str], registry: SourceRegistry) -> str:
    """Source identifiers, each once; decisions of the catalogue as links to their files.

    Parameters
    ----------
    source_ids : list of str
        Source identifiers; one that is not in the registry stays as plain code.
    registry : SourceRegistry
        All sources.

    Returns
    -------
    str
        Cell text: the other sources as code, then the links of :func:`decision_cell`; ``–`` if
        there is none.
    """
    plain = [
        f"`{source_id}`"
        for source_id in dict.fromkeys(source_ids)
        if source_id not in registry.sources
        or registry.sources[source_id].kind != SourceKind.DECISION
    ]
    decisions = decision_cell(source_ids, registry)
    return ", ".join([*plain, *([] if decisions == "–" else [decisions])]) or "–"


def alternative_source_cell(parameter: Parameter, registry: SourceRegistry) -> str:
    """The sources of the values «tief» and «hoch» of a parameter.

    Only the references that say ``for: [low]`` or ``for: [high]`` count: the value of the base
    case may come from somewhere else.

    Parameters
    ----------
    parameter : Parameter
        A parameter with values for «tief» and «hoch».
    registry : SourceRegistry
        All sources.

    Returns
    -------
    str
        Cell text of :func:`source_cell`.
    """
    ids = [ref.id for ref in parameter.sources if ref.coverage & set(OFFICIAL_SCENARIOS)]
    return source_cell(ids, registry)


ALTERNATIVE_YEARS = [2040, 2070, 2130]
"""Years of the effects in the table «Wirkung der Alternativen» (Entscheid L-2.1 (Wirkung der
Parametersätze und Tabelle «Alle Annahmen»))."""

SET_EFFECT_YEARS = [2070, 2130]
"""Years of the effect of a parameter set against the scenario it starts from (Entscheid L-2.1
(Wirkung der Parametersätze und Tabelle «Alle Annahmen»))."""

SIDE_NAMES = {"low": text("side_low"), "high": text("side_high")}
"""The sides of a value or a range in the tables of assumptions."""


@dataclass(frozen=True)
class Alternative:
    """Another value of one or more assumptions, run against the scenario it starts from.

    It gives a row of the table «Wirkung der Alternativen» under each assumption it changes
    (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)).

    Attributes
    ----------
    label : str
        Name in the table, without the assumption it belongs to.
    parameter_ids : tuple of str
        The assumptions it changes.
    sources : str
        Cell with the sources of the other values.
    against : str
        The scenario it starts from (``base``, ``low`` or ``high``).
    parameters : ResolvedParameters
        The resolved parameters of the run.
    """

    label: str
    parameter_ids: tuple[str, ...]
    sources: str
    against: str
    parameters: ResolvedParameters


def key_effect(
    reference: ResolvedParameters, other: ResolvedParameters, years: list[int]
) -> pd.DataFrame:
    """Pay-as-you-go result and fund of ``other`` minus those of ``reference``.

    The key quantities of :func:`ahv_model.scenarios.key_quantities` (Entscheid D-3.1
    (Kennzahlen)); the effect of an alternative against the scenario it starts from (Entscheid
    L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen»)).

    Parameters
    ----------
    reference : ResolvedParameters
        The scenario the alternative starts from.
    other : ResolvedParameters
        The alternative.
    years : list of int
        Calendar years to report.

    Returns
    -------
    pandas.DataFrame
        One row per year; ``pay_as_you_go_share`` and ``fund_ratio`` in percentage points of the
        expenditure of the year.
    """
    return key_quantities(other, years) - key_quantities(reference, years)


def _effect_cells(effect: pd.DataFrame) -> list[str]:
    """Two cells, pay-as-you-go result and fund, the years joined with «·»."""
    return [
        " · ".join(format_signed(float(value), 1) for value in effect[quantity].to_numpy())
        for quantity in ("pay_as_you_go_share", "fund_ratio")
    ]


SHIFTED_BY = {
    "life_expectancy_at_birth_men_after_2055": "life_expectancy_shift_men",
    "life_expectancy_at_birth_women_after_2055": "life_expectancy_shift_women",
}
"""Paths whose values «tief» and «hoch» the table shows as a shift, with the shift parameter of the
same sex (Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)): the path of another
scenario alone after 2055 would jump in 2056, and the fixed rates of decline after 2075 would run
the jump on as a trend."""

MORTALITY_TABLE = "mortality_rates"
"""The table of the death probabilities; after its horizon it does not stay as it is (Entscheid
A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten))."""


def _as_shift(
    parameter: Parameter,
    shift_id: str,
    side: str,
    inputs: dict[str, ResolvedParameters],
    registry: SourceRegistry,
) -> Alternative:
    """The value of a scenario as a shift of the life expectancy after 2055.

    The shift reaches the life expectancy of that scenario in the last steered year from the base
    case (@eq-verschiebung-lebenserwartung; Entscheid A-3.4 (Verschiebung der Lebenserwartung nach
    2055)).
    """
    base = inputs[BASE]
    last = int(base.at_start("mortality_decline_constant_from")) - 1
    at = int(np.flatnonzero(base.years == last)[0])
    continued = parameter.continues or parameter.id
    shift = float(inputs[side].values[continued][at] - base.values[continued][at])
    values = {**base.values, shift_id: np.full(len(base.years), shift)}
    return Alternative(
        label=text(
            "alternative_value_shift",
            side=SIDE_NAMES[side],
            year=last,
            shift=format_signed(shift, 2),
        ),
        parameter_ids=(parameter.id, shift_id),
        sources=alternative_source_cell(parameter, registry),
        against=BASE,
        parameters=replace(base, values=values),
    )


def alternatives(
    parameter_set: ParameterSet,
    registry: SourceRegistry,
    tables: dict[str, pd.DataFrame],
    inputs: dict[str, ResolvedParameters],
) -> list[Alternative]:
    """Every alternative of an assumption.

    Its values «tief» and «hoch», the ranges of the sensitivity (``parameters/sensitivity.yaml``),
    the parameter sets in ``parameters/scenarios/`` (without the back-calculation, which has its
    own years) and the variants of single values of the chapter «Unklarheiten»
    (:data:`ahv_model.docs_longterm.TREND_AND_WIDOWER_VARIANTS` and
    :data:`ahv_model.docs_longterm.CALIBRATION_AND_RULE_VARIANTS`), all with the source
    :data:`ahv_model.docs_longterm.VARIANT_SOURCE`.

    Each becomes rows of the table «Wirkung der Alternativen» (Entscheid L-2.1 (Wirkung der
    Parametersätze und Tabelle «Alle Annahmen»)). A path of :data:`SHIFTED_BY` comes as a shift
    of the life expectancy after 2055 (:func:`_as_shift`).

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters and tables of the base case.
    registry : SourceRegistry
        All sources.
    tables : dict of str to pandas.DataFrame
        Tables by age and sex, as read by :func:`ahv_model.tables.load_tables`.
    inputs : dict of str to ResolvedParameters
        Resolved parameters of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    list of Alternative
        Values «tief» and «hoch», ranges, parameter sets and variants, in this order.
    """
    # imported here: the module of the long-term tables imports this one
    from ahv_model.docs_longterm import (
        CALIBRATION_AND_RULE_VARIANTS,
        TREND_AND_WIDOWER_VARIANTS,
        VARIANT_SOURCE,
        variant_scenario,
    )

    found: list[Alternative] = []
    own = (ParameterKind.ASSUMPTION, ParameterKind.CALIBRATION)
    for parameter in parameter_set.parameters.values():
        specs = parameter.own_specs()
        if parameter.kind not in own or not all(side in specs for side in OFFICIAL_SCENARIOS):
            continue
        for side in OFFICIAL_SCENARIOS:
            shift = SHIFTED_BY.get(parameter.id)
            if shift is not None:
                found.append(_as_shift(parameter, shift, side, inputs, registry))
                continue
            found.append(
                Alternative(
                    label=text("alternative_value", side=SIDE_NAMES[side]),
                    parameter_ids=(parameter.id,),
                    sources=alternative_source_cell(parameter, registry),
                    against=BASE,
                    parameters=with_one_parameter_of(
                        parameter_set, inputs[BASE], inputs[side], parameter.id
                    ),
                )
            )
    for item, *sides in range_scenarios(SENSITIVITY_FILE, parameter_set, registry).values():
        for side, scenario in zip(OFFICIAL_SCENARIOS, sides, strict=True):
            found.append(
                Alternative(
                    label=text("alternative_range", side=SIDE_NAMES[side]),
                    parameter_ids=tuple(scenario.overrides),
                    sources=source_cell([ref.id for ref in item.sources], registry),
                    against=scenario.based_on,
                    parameters=resolve(parameter_set, scenario, tables),
                )
            )
    for path in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        scenario = load_scenario(path, parameter_set, registry)
        if scenario.years is not None:
            continue
        ids = [ref.id for override in scenario.overrides.values() for ref in override.sources]
        found.append(
            Alternative(
                label=escape_cell(scenario.label),
                parameter_ids=tuple(scenario.overrides),
                sources=source_cell(ids, registry),
                against=scenario.based_on,
                parameters=resolve(parameter_set, scenario, tables),
            )
        )
    for parameter_id, values in (*TREND_AND_WIDOWER_VARIANTS, *CALIBRATION_AND_RULE_VARIANTS):
        parameter = parameter_set[parameter_id]
        for value in values:
            scenario = variant_scenario(parameter, value, VARIANT_SOURCE)
            found.append(
                Alternative(
                    label=text("alternative_variant", value=format_plain(round(value, 4))),
                    parameter_ids=(parameter_id,),
                    sources=source_cell([VARIANT_SOURCE.id], registry),
                    against=BASE,
                    parameters=resolve(parameter_set, scenario, tables),
                )
            )
    return found


def _without_effect(cells: list[str]) -> bool:
    """Whether every shown effect of an alternative rounds to zero."""
    zero = format_signed(0.0, 1)
    return all(part == zero for cell in cells for part in cell.split(" · "))


def _alternative_rows(
    label: str,
    parameter_id: str,
    reason: str | None,
    found: list[Alternative],
    effects: dict[int, list[str]],
) -> list[str]:
    """Rows of the table «Wirkung der Alternativen» for one assumption.

    Each alternative with its sources and effect, or why it has none; the name of the assumption
    stands only in the first row. An alternative whose shown effects are all zero says so: the
    assumption acts only under a condition the scenario it starts from does not meet.

    Raises
    ------
    ValueError
        If the assumption has no alternative and no reason (``no_alternative`` in
        ``parameters/base.yaml``).
    """
    own = [index for index, item in enumerate(found) if parameter_id in item.parameter_ids]
    if not own:
        if reason is None:
            raise ValueError(text("error_no_alternative", parameter=parameter_id))
        cells = [label, text("alternatives_none", reason=escape_cell(reason)), "–", "–", "–"]
        return ["| " + " | ".join(cells) + " |"]
    rows = []
    for position, index in enumerate(own):
        item = found[index]
        name = item.label
        if item.against != BASE:
            name = text("alternative_against", label=name, scenario=scenario_name(item.against))
        if _without_effect(effects[index]):
            name = text("alternative_without_effect", label=name)
        cells = [label if position == 0 else "", name, item.sources, *effects[index]]
        rows.append("| " + " | ".join(cells) + " |")
    return rows


def _slider_cell(parameter: Parameter) -> str:
    """Cell «Regler» of table A: range and step of the slider of a parameter.

    Entscheid Q-2.10 (Regler und Reglerbereiche). The numbers are written in full, without
    exponent and with a minus sign, so that a step of ``1e-06`` reads ``0,000001``.

    Parameters
    ----------
    parameter : Parameter
        An assumption or calibration factor of the base case.

    Returns
    -------
    str
        Cell text, e.g. ``−5,35 bis 8,9 (Schritt 0,05)``; ``–`` for a parameter without slider.
    """
    if parameter.slider is None:
        return "–"

    def number(value: float) -> str:
        """A number in full: at most twelve decimals, trailing zeros dropped."""
        written = f"{value:.12f}".rstrip("0").rstrip(".")
        return written.replace("-", "−").replace(".", ",")

    slider = parameter.slider
    return text(
        "assumptions_slider",
        low=number(slider.min),
        high=number(slider.max),
        step=number(slider.step),
    )


def _assumption_value(parameter: Parameter, fixed_from: int) -> str:
    """Cell «Wert (Basis)» of table A: the value or time path of the base case.

    A path of :data:`SHIFTED_BY` steers the mortality only up to the year before ``fixed_from``
    (parameter ``mortality_decline_constant_from``); the cell shows it up to that year and names
    its last value as what it is afterwards, a check (Entscheid A-3.3 (Lebenserwartung 2056 bis
    2075) and Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075)).

    Parameters
    ----------
    parameter : Parameter
        An assumption or calibration factor of the base case.
    fixed_from : int
        First year with fixed rates of decline of the mortality.

    Returns
    -------
    str
        Cell text in the unit of the parameter.
    """
    spec = shown_spec(parameter.base_spec)
    if parameter.id not in SHIFTED_BY or not isinstance(spec, dict) or fixed_from > max(spec):
        return short_spec(spec, parameter.unit)
    end = max(spec)
    steered = {year: value for year, value in spec.items() if year < fixed_from}
    return text(
        "assumptions_steered_until",
        path=short_spec(steered, parameter.unit),
        year=fixed_from,
        end=end,
        value=short_spec(spec[end], parameter.unit),
    )


def _table_after_horizon(table: Table, fixed_from: int) -> str:
    """Cell «Wert (Basis)» of table A for a table after its official horizon.

    The tables stay as in their horizon (Entscheid A-3.2 (Altersprofile nach 2055)). The death
    probabilities (:data:`MORTALITY_TABLE`) do not: the model continues them from their two
    years along the path of the life expectancy and from ``fixed_from`` on with fixed rates of
    decline (Entscheid A-3.6 (Sterblichkeit nach 2075: feste Rückgangsraten)).

    Parameters
    ----------
    table : Table
        A table with ``after_horizon``.
    fixed_from : int
        First year with fixed rates of decline of the mortality.

    Returns
    -------
    str
        Cell text.
    """
    if table.id != MORTALITY_TABLE:
        return text("assumptions_same_as_horizon", horizon=table.horizon)
    return text(
        "assumptions_mortality_after_horizon",
        first=table.years[0],
        horizon=table.horizon,
        last=fixed_from - 1,
        year=fixed_from,
    )


def assumptions_table(
    parameter_set: ParameterSet,
    registry: SourceRegistry,
    tables: dict[str, pd.DataFrame],
    inputs: dict[str, ResolvedParameters],
) -> str:
    """Markdown tables of every assumption and of its alternatives.

    Chapter «Unklarheiten und Streitpunkte», section «Alle Annahmen», file ``assumptions.md``
    (Entscheid L-2.1 (Wirkung der Parametersätze und Tabelle «Alle Annahmen») and Entscheid L-3.4
    (Unklarheiten und Streitpunkte)). The first table has one row per parameter of kind
    ``assumption`` or ``calibration`` and per table with a rule after its official horizon
    (``after_horizon``): value (:func:`_assumption_value`, :func:`_table_after_horizon`), unit,
    slider range (:func:`_slider_cell`; tables have none), who set it (Entscheid Q-2.9 (Herkunft
    und Markierung der Annahmen)) and the decision. The second, «Wirkung der Alternativen», has per
    assumption each alternative (:func:`alternatives`) with its sources and its effect on the
    pay-as-you-go result and the fund against the scenario it starts from (:func:`key_effect`),
    or the reason why there is none. The identifiers in the code stand in :func:`identifiers_table`.

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters and tables of the base case.
    registry : SourceRegistry
        All sources.
    tables : dict of str to pandas.DataFrame
        Tables by age and sex, as read by :func:`ahv_model.tables.load_tables`.
    inputs : dict of str to ResolvedParameters
        Resolved parameters of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown; values in the unit of each parameter, effects in percentage points of the
        expenditure of the years :data:`ALTERNATIVE_YEARS`, and the note on the values after
        2040 (Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040)).

    Raises
    ------
    ValueError
        If an assumption has no alternative and no reason (``no_alternative``).
    """
    found = alternatives(parameter_set, registry, tables, inputs)
    effects = {
        index: _effect_cells(key_effect(inputs[item.against], item.parameters, ALTERNATIVE_YEARS))
        for index, item in enumerate(found)
    }
    fixed_from = int(inputs[BASE].at_start("mortality_decline_constant_from"))
    lines = [text("assumptions_header"), "|---|---|---|---|---|---|"]
    years = " · ".join(str(year) for year in ALTERNATIVE_YEARS)
    rows = [text("effects_header", years=years), "|---|---|---|---|---|"]
    own = (ParameterKind.ASSUMPTION, ParameterKind.CALIBRATION)
    for parameter in parameter_set.parameters.values():
        if parameter.kind not in own:
            continue
        label = escape_cell(parameter.label)
        cells = [
            label,
            _assumption_value(parameter, fixed_from),
            escape_cell(parameter.unit),
            _slider_cell(parameter),
            parameter.set_by or "–",
            decision_cell([ref.id for ref in parameter.sources], registry),
        ]
        lines.append("| " + " | ".join(cells) + " |")
        rows += _alternative_rows(label, parameter.id, parameter.no_alternative, found, effects)
    for table in parameter_set.tables.values():
        if table.after_horizon is None:
            continue
        label = text(
            "assumptions_table_label", label=escape_cell(table.label), horizon=table.horizon
        )
        cells = [
            label,
            _table_after_horizon(table, fixed_from),
            escape_cell(table.unit),
            "–",
            table.set_by or "–",
            decision_cell([table.after_horizon], registry),
        ]
        lines.append("| " + " | ".join(cells) + " |")
        rows += _alternative_rows(label, table.id, table.no_alternative, found, effects)
    note = text("assumptions_note") + " " + short_note_after_bsv_comparison()
    return "\n".join([*lines, "", text("assumptions_effects_title"), "", *rows, "", note]) + "\n"


def identifiers_table(parameter_set: ParameterSet, registry: SourceRegistry) -> str:
    """The identifiers in the code of the assumptions and of the parameter sets.

    Chapter «Unklarheiten und Streitpunkte», section «Anhang: Bezeichner im Code», file
    ``identifiers.md``: two tables, so that the wide tables of the chapter name assumptions and
    sets only by their labels. Sets with their own years (the back-calculation) are left out.

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters and tables of the base case.
    registry : SourceRegistry
        All sources; needed to load the parameter sets.

    Returns
    -------
    str
        Markdown: label and identifier of each assumption; label, file and changed parameters of
        each parameter set.
    """
    lines = [text("identifiers_assumptions_header"), "|---|---|"]
    own = (ParameterKind.ASSUMPTION, ParameterKind.CALIBRATION)
    for parameter in parameter_set.parameters.values():
        if parameter.kind in own:
            lines.append(f"| {escape_cell(parameter.label)} | `{parameter.id}` |")
    for table in parameter_set.tables.values():
        if table.after_horizon is not None:
            label = text(
                "assumptions_table_label", label=escape_cell(table.label), horizon=table.horizon
            )
            lines.append(f"| {label} | `{table.id}` |")
    sets = [text("identifiers_sets_header"), "|---|---|---|"]
    for path in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        scenario = load_scenario(path, parameter_set, registry)
        if scenario.years is not None:
            continue
        changed = ", ".join(f"`{name}`" for name in scenario.overrides)
        sets.append(f"| {escape_cell(scenario.label)} | `{path.name}` | {changed} |")
    return "\n".join([*lines, "", *sets]) + "\n"


def scenario_files_table(
    parameter_set: ParameterSet,
    registry: SourceRegistry,
    tables: dict[str, pd.DataFrame],
    inputs: dict[str, ResolvedParameters],
) -> str:
    """Markdown tables of the additional parameter sets in ``parameters/scenarios/``.

    Chapter «Unklarheiten und Streitpunkte», section «Streitpunkt: Strukturfaktor», file
    ``scenario-files.md`` (Entscheid Q-2.5 (Szenariodateien) and Entscheid L-2.1 (Wirkung der
    Parametersätze und Tabelle «Alle Annahmen»)). The first row of each table is the base case.
    The first table shows for each set who set it and its effect on the pay-as-you-go result and
    the fund against the scenario it starts from (``based_on``); the second the deviation of the
    contributions from the BSV 2026–2040, the years within the tolerance and the part of the
    contributions in the fund in 2040. Sets with their own years (the back-calculation) are not
    projections and are left out; the chapter «Validierung» shows them.

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters and tables of the base case.
    registry : SourceRegistry
        All sources.
    tables : dict of str to pandas.DataFrame
        Tables by age and sex, as read by :func:`ahv_model.tables.load_tables`.
    inputs : dict of str to ResolvedParameters
        Resolved parameters of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        Markdown; effects in percentage points of the expenditure of the years
        :data:`SET_EFFECT_YEARS`, deviations of the contributions and their part in the fund in
        percent, and the note on the values after 2040 (Entscheid D-4.7 (Hinweis bei Ergebnissen
        nach 2040)).
    """
    years = " · ".join(str(year) for year in SET_EFFECT_YEARS)
    lines = [text("scenario_files_header", years=years), "|---|---|---|---|---|"]
    contributions = [text("scenario_files_contributions_header"), "|---|---:|---:|---:|"]
    base = inputs[BASE]
    cases: list[tuple[str, str, str, ResolvedParameters]] = [
        (text("scenario_files_base"), "–", BASE, base)
    ]
    for path in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        scenario = load_scenario(path, parameter_set, registry)
        if scenario.years is not None:
            continue
        who = sorted({o.set_by for o in scenario.overrides.values() if o.set_by})
        cases.append(
            (
                escape_cell(scenario.label),
                ", ".join(who) or "–",
                scenario.based_on,
                resolve(parameter_set, scenario, tables),
            )
        )
    for label, who, against, case in cases:
        comparison = compare_contributions_with_bsv(case)
        fund = contribution_gap_consequences(case)["cumulated_share"].iloc[-1]
        if case is base:
            effect = ["–", "–", "–"]
        else:
            effect = [
                scenario_name(against),
                *_effect_cells(key_effect(inputs[against], case, SET_EFFECT_YEARS)),
            ]
        lines.append("| " + " | ".join([label, who, *effect]) + " |")
        cells = [
            label,
            text(
                "range_from_to",
                first=format_percent(float(comparison["deviation"].min())),
                last=format_percent(float(comparison["deviation"].max())),
            ),
            text("count_of_total", count=int(comparison["within"].sum()), total=len(comparison)),
            format_percent(float(fund)),
        ]
        contributions.append("| " + " | ".join(cells) + " |")
    note = text("scenario_files_note") + " " + short_note_after_bsv_comparison()
    return "\n".join([*lines, "", *contributions, "", note]) + "\n"


def structural_factor_table(implied: pd.DataFrame) -> str:
    """Markdown table of the structural factor implied by the BSV against the published one.

    Chapter «Unklarheiten und Streitpunkte», section «Streitpunkt: Strukturfaktor», file
    ``structural-factor.md``; the implied factor is @eq-strukturfaktor-bsv (Entscheid B-1.2
    (Strukturfaktor je Geschlecht bis 2040)).

    Parameters
    ----------
    implied : pandas.DataFrame
        Rows of :func:`ahv_model.validation.implied_structural_factor_of_bsv`, as shares.

    Returns
    -------
    str
        Markdown table; implied and weighted factor in percent per year.
    """
    lines = [
        text("structural_factor_header"),
        "|---|---:|---:|",
    ]
    for row in implied.to_dict(orient="records"):
        cells = [
            str(row["year"]),
            f"{format_number(float(row['implied']) * 100, 2)} %",
            f"{format_number(float(row['weighted']) * 100, 2)} %",
        ]
        lines.append("| " + " | ".join(cells) + " |")
    note = text("structural_factor_note")
    return "\n".join([*lines, "", note]) + "\n"


def labour_variables(results: dict[str, Results], comparison: pd.DataFrame) -> str:
    """Numbers of module B for the text of the method report (YAML text, key ``labour``).

    Used in the chapter «Erwerb und Lohnsumme» (sections «Grenzgänger, Kurzaufenthalter und
    Erwerbsvolumen» and «Abgleich mit dem BSV»), in the chapter «Grenzen des Modells» and in the
    summary.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.
    comparison : pandas.DataFrame
        Rows of :func:`ahv_model.validation.compare_contributions_with_bsv` for the reference
        scenario.

    Returns
    -------
    str
        Block of ``docs/_variables.yml``, all values as text: contributions and AHV income 2025
        in million francs, deviations from the BSV in percent with sign (the last one also per
        year since the base year), the years within and outside the tolerance, cross-border
        commuters in persons.
    """
    yearly = results[BASE].yearly
    years = [int(year) for year in comparison["year"]]
    deviation = [float(share) for share in comparison["deviation"]]
    worst = max(range(len(years)), key=lambda i: abs(deviation[i]))
    commuters = yearly["cross_border_commuters_men"] + yearly["cross_border_commuters_women"]
    values = {
        "official_until": str(results[BASE].labour.official_until),
        "contributions_2025": format_number(float(yearly["contributions"].iloc[0])),
        "ahv_income_2025": format_number(float(yearly["ahv_income"].iloc[0])),
        "bsv_deviation_first": format_percent(deviation[0]),
        "bsv_deviation_max": format_percent(deviation[worst]),
        "bsv_deviation_max_year": str(years[worst]),
        "bsv_deviation_last": format_percent(deviation[-1]),
        "bsv_deviation_yearly": format_signed(
            100 * deviation[-1] / (years[-1] - int(yearly.index[0])), 2
        ),
        "bsv_within": str(int(comparison["within"].sum())),
        "bsv_outside": ", ".join(
            str(int(year)) for year in comparison.loc[~comparison["within"], "year"]
        ),
        "bsv_years": str(len(comparison)),
        "commuters_2025": format_number(float(commuters[2025])),
        "commuters_2040": format_number(float(commuters[2040])),
        "commuters_2055": format_number(float(commuters[2055])),
    }
    return variables_block("labour", values)


def benefits_variables(
    results: dict[str, Results], comparison: pd.DataFrame, parameters: ResolvedParameters
) -> str:
    """Numbers of module C for the text of the method report (YAML text, key ``benefits``).

    Used in the chapters «Leistungen» and «Unklarheiten und Streitpunkte».
    ``bsv_deviation_min`` and ``bsv_deviation_max`` are the smallest and the largest signed
    deviation of the expenditure from the BSV, each with its year. Percentages carry no sign
    unless the key names a deviation. ``survivor_child_share_2025`` is the share of the survivors'
    and children's pensions in the ordinary pensions. The numbers of
    :func:`minimum_pension_variables` and :func:`survivors_abroad_variables` join the block.

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.
    comparison : pandas.DataFrame
        Rows of :func:`ahv_model.validation.compare_expenditure_with_bsv` for the reference
        scenario.
    parameters : ResolvedParameters
        Resolved parameters of the reference scenario.

    Returns
    -------
    str
        Block of ``docs/_variables.yml``, all values as text: amounts in million francs, the
        minimum pension in francs per month, shares in percent.
    """
    yearly = results[BASE].yearly

    def at(column: str, year: int) -> float:
        """Value of a column of the base run in a year."""
        return float(yearly[column].loc[year])

    years = [int(year) for year in comparison["year"]]
    deviation = [float(share) for share in comparison["deviation"]]
    lowest = min(range(len(years)), key=lambda i: deviation[i])
    highest = max(range(len(years)), key=lambda i: deviation[i])
    supplement_year = int(yearly.index[int(yearly["transition_supplements"].to_numpy().argmax())])
    pensions_switzerland_2025 = at("old_age_pensioners_switzerland_men", 2025) + at(
        "old_age_pensioners_switzerland_women", 2025
    )
    ordinary_2025 = at("ordinary_pensions", 2025)
    calibration = parameters.at_start("pension_calibration")
    values = {
        "calibration": format_number(calibration, 6),
        "bsv_deviation_min": format_percent(deviation[lowest]),
        "bsv_deviation_min_year": str(years[lowest]),
        "bsv_deviation_max": format_percent(deviation[highest]),
        "bsv_deviation_max_year": str(years[highest]),
        "bsv_within": str(int(comparison["within"].sum())),
        "bsv_years": str(len(comparison)),
        "thirteenth_2026": format_number(at("thirteenth_pension", 2026)),
        "no_entitlement_2026": format_number(
            at("thirteenth_pension_no_entitlement", 2026) * 100, 1
        ),
        "supplement_max": format_number(at("transition_supplements", supplement_year)),
        "supplement_max_year": str(supplement_year),
        "full_pension_share_switzerland": format_number(
            at("pensions_scale_44_switzerland", 2025) / pensions_switzerland_2025 * 100, 1
        ),
        "survivor_child_share_2025": format_number(
            (at("survivor_pensions", 2025) + at("child_pensions", 2025)) / ordinary_2025 * 100, 1
        ),
    }
    values.update(minimum_pension_variables(parameters, yearly))
    values.update(survivors_abroad_variables(parameters, yearly))
    return variables_block("benefits", values)


SURVIVOR_REFORM_AGE = 67.0
"""Reference age of men in the run that shows the drivers of the survivors' pensions abroad."""
SURVIVOR_REFORM_FROM = 2030
"""First year of that reference age."""


def survivors_abroad_variables(
    parameters: ResolvedParameters, yearly: pd.DataFrame
) -> dict[str, str]:
    """Widows' pensions with a reference age of men of 67 from 2030, against the base case.

    Chapter «Unklarheiten und Streitpunkte», section «Treiber der Hinterlassenen-, Kinder- und
    Zusatzrenten». The drivers in Switzerland follow the reference age of the survivor; abroad
    the driver is the number of old-age pensions abroad of the other sex, which follows the
    reference age of the deceased (Entscheid C-2.4 (Hinterlassenenrenten im Ausland)).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the reference scenario.
    yearly : pandas.DataFrame
        Yearly results of the run of ``parameters``, indexed by year.

    Returns
    -------
    dict of str to str
        For 2032 and 2040: ``widows_men_67_<year>``, the change in million francs, and
        ``widows_men_67_<year>_percent``, the change in percent, both with sign.
    """
    path = parameters["reference_age_men"].copy()
    path[parameters.years >= SURVIVOR_REFORM_FROM] = SURVIVOR_REFORM_AGE
    other = run(replace(parameters, values={**parameters.values, "reference_age_men": path})).yearly
    values = {}
    for year in (2032, 2040):
        change = float(other["widow_pensions"].loc[year] - yearly["widow_pensions"].loc[year])
        values[f"widows_men_67_{year}"] = format_signed(change, 0)
        values[f"widows_men_67_{year}_percent"] = format_signed(
            change / float(yearly["widow_pensions"].loc[year]) * 100, 1
        )
    return values


UNROUNDED_STEP = 0.01
"""Rounding step of a run that shows the unrounded minimum pension (to the centime)."""


def minimum_pension_variables(
    parameters: ResolvedParameters, yearly: pd.DataFrame
) -> dict[str, str]:
    """Numbers on the pension index and the minimum pension for the chapter «Leistungen».

    Section «Rentenanpassung (Mischindex)» (@eq-mischindex and @eq-minimalrente; Art. 33ter AHVG;
    Entscheid C-4.4 (Verzögerung des Rentenindexes) and Entscheid C-4.5 (Rundung der
    Minimalrente)). The pension index of 2028, the minimum pension without rounding (a run with a
    rounding step of one centime, adjusted in the same years) in 2029, 2035 and 2039, the
    rounding limit next to the target of 2039, the minimum pension without lag in 2029 and 2040,
    and the mean 2030–2039 against the BSV.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the reference scenario.
    yearly : pandas.DataFrame
        Yearly results of the run of ``parameters``, indexed by year.

    Returns
    -------
    dict of str to str
        Keys of the block ``benefits``: the pension index in points, amounts in francs per
        month.
    """

    def with_value(name: str, value: float) -> pd.DataFrame:
        """Yearly results of a run in which one parameter takes the value in every year."""
        values = {**parameters.values, name: np.full(len(parameters.years), value)}
        return run(replace(parameters, values=values)).yearly

    unrounded = with_value("minimum_pension_rounding", UNROUNDED_STEP)["minimum_pension"]
    without_lag = with_value("pension_index_lag_years", 0)["minimum_pension"]
    step = float(parameters.at_start("minimum_pension_rounding"))
    pension = yearly["minimum_pension"]
    in_2039, rounded = float(unrounded.loc[2039]), float(pension.loc[2039])
    limit = rounded + (step / 2 if in_2039 > rounded else -step / 2)  # the nearest one
    comparison = compare_minimum_pension_with_bsv(parameters)
    mean = comparison[comparison["period"].str.contains("-")].iloc[0]
    return {
        "pension_index_2028": format_number(float(yearly["pension_index"].loc[2028]), 3),
        "minimum_pension_2028": format_number(float(pension.loc[2028])),
        "unrounded_2029": format_number(float(unrounded.loc[2029]), 2),
        "unrounded_2035": format_number(float(unrounded.loc[2035]), 2),
        "unrounded_2039": format_number(float(unrounded.loc[2039]), 2),
        "rounded_2035": format_number(float(pension.loc[2035])),
        "rounded_2039": format_number(float(pension.loc[2039])),
        "rounding_limit_2039": format_number(limit, 1),
        "from_limit_2039": format_number(abs(in_2039 - limit), 2),
        "without_lag_2029": format_number(float(without_lag.loc[2029])),
        "without_lag_2040": format_number(float(without_lag.loc[2040])),
        "bsv_mean_gap": format_signed(float(mean["model"] - mean["reference"]), 1),
    }


LAST_COHORT_OF_SUPPLEMENT_YEAR = 2034
"""The year in which the last cohort of the transition (1969) reaches the age of 65: the share of
the base supplement of that year is the one of the cohort 1969."""


def _supplements_with(parameters: ResolvedParameters, name: str, value: float) -> pd.Series:
    """The pension supplements of a run in which one parameter takes the value in every year."""
    values = {**parameters.values, name: np.full(len(parameters.years), value)}
    return run(replace(parameters, values=values)).yearly["transition_supplements"]


def supplement_variables(parameters: ResolvedParameters) -> str:
    """Numbers on the pension supplement of the transition generation for the text of the report.

    Chapter «Leistungen», section «Rentenzuschlag der Übergangsgeneration (AHV 21)»
    (@eq-rentenzuschlag; Art. 34bis AHVG), and chapter «Unklarheiten und Streitpunkte», section
    «Weitere Annahmen von Modul C» (Entscheid C-5.4 (Anspruch auf den Rentenzuschlag: Vorbezug
    und Jahrgänge), Entscheid C-5.6 (Mittlerer Grundzuschlag) and Entscheid C-5.7 (Kürzung des
    Rentenzuschlags bei unvollständiger Beitragsdauer)). Runs of the base case in which one
    assumption changes; the supplements and the expenditure are those of the base run.
    ``peak_year`` is the year in which the supplements of the base run are highest.
    ``cohort_1969_lost`` is the largest yearly fall from 2036 on when the cohort 1969 gets no
    supplement, ``cohort_1969_share`` the largest such fall in percent of the expenditure of its
    year. ``no_early_higher`` and ``no_cut_higher`` are the rise of the supplements in the peak
    year in percent when nobody draws early and when no supplement is cut for an incomplete
    contribution period; ``no_cut_peak`` is the rise in million francs. ``mean_105_peak`` and
    ``mean_105_share`` are the fall in the peak year with a mean base supplement of 105 francs,
    in million francs and in percent of the expenditure.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the base case.

    Returns
    -------
    str
        Block of ``docs/_variables.yml`` under the key ``supplement``, all values as text.
    """
    base = run(parameters).yearly
    supplements = base["transition_supplements"]
    peak = int(supplements.index[int(supplements.to_numpy().argmax())])
    years = list(parameters.years)
    no_cohort_1969 = parameters["transition_supplement_share"].copy()
    no_cohort_1969[years.index(LAST_COHORT_OF_SUPPLEMENT_YEAR)] = 0.0
    values = {**parameters.values, "transition_supplement_share": no_cohort_1969}
    without_1969 = run(replace(parameters, values=values)).yearly["transition_supplements"]
    no_early = _supplements_with(parameters, "transition_supplement_early_share", 0.0)
    no_cut = _supplements_with(parameters, "transition_supplement_contribution_ratio", 1.0)
    mean_105 = _supplements_with(parameters, "transition_supplement_mean", 105.0)
    later = [year for year in years if year >= LAST_COHORT_OF_SUPPLEMENT_YEAR + 2]
    fall = (supplements - without_1969).loc[later]
    expenditure = base["expenditure"]
    result = {
        "cohort_1969_lost": format_number(float(fall.max())),
        "cohort_1969_share": format_number(float((fall / expenditure.loc[later]).max()) * 100, 2),
        "no_early_higher": format_number(float(no_early[peak] / supplements[peak] - 1) * 100),
        "no_cut_higher": format_number(float(no_cut[peak] / supplements[peak] - 1) * 100),
        "no_cut_peak": format_number(float(no_cut[peak] - supplements[peak])),
        "mean_105_peak": format_number(float(supplements[peak] - mean_105[peak])),
        "mean_105_share": format_number(
            float(supplements[peak] - mean_105[peak]) / float(expenditure[peak]) * 100, 2
        ),
        "peak_year": str(peak),
    }
    return variables_block("supplement", result)


SLIDER_PARAMETERS = (
    "minimum_pension",
    "commuter_pension_lag",
    "life_expectancy_shift_men",
    "life_expectancy_shift_women",
)
"""Parameters whose slider range the text of the method report names."""


def slider_variables(parameter_set: ParameterSet) -> str:
    """Slider ranges for the text of the method report (YAML text, key ``sliders``).

    Used in the chapters «Demografie», «Leistungen» and «Unklarheiten und Streitpunkte»
    (Entscheid Q-2.10 (Regler und Reglerbereiche)). For each parameter of
    :data:`SLIDER_PARAMETERS` the keys ``<parameter>_min`` and ``<parameter>_max``, with as many
    decimals as the step of the slider has; and the tolerance of the guard of the life
    expectancy after the steered years (``life_expectancy_tolerance``; Entscheid A-3.8 (Wächter
    der Lebenserwartung nach 2075)).

    Parameters
    ----------
    parameter_set : ParameterSet
        Parameters of the base case.

    Returns
    -------
    str
        Block of ``docs/_variables.yml``, all values as text: slider limits in the unit of each
        parameter, the tolerance in years.

    Raises
    ------
    ValueError
        If a parameter of :data:`SLIDER_PARAMETERS` has no slider or the tolerance is not one
        number.
    """
    values = {}
    for name in SLIDER_PARAMETERS:
        slider = parameter_set[name].slider
        if slider is None:
            raise ValueError(text("error_no_slider", parameter=name))
        decimals = max(0, -int(np.floor(np.log10(float(slider.step)))))
        values[f"{name}_min"] = format_number(slider.min, decimals)
        values[f"{name}_max"] = format_number(slider.max, decimals)
    tolerance = parameter_set["life_expectancy_tolerance_after_steering"].base_spec
    if not isinstance(tolerance, (int, float)):
        raise ValueError(
            text("error_no_slider", parameter="life_expectancy_tolerance_after_steering")
        )
    values["life_expectancy_tolerance"] = format_number(float(tolerance))
    return variables_block("sliders", values)


def demography_variables(results: dict[str, Results]) -> str:
    """Numbers of module A for the text of the method report (YAML text, key ``demography``).

    They describe the far end of the scenario «hoch», where the continuation after 2075 pushes
    mortality far beyond the tables of the BFS (chapter «Demografie», section «Sterblichkeit»;
    Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)), and the remaining life expectancy of the
    women in the base case while their reference age rises to 65 (section «Lebenserwartung und
    Restlebenserwartung»; Entscheid A-1.8 (Restlebenserwartung als Periodenwert)).

    Parameters
    ----------
    results : dict of str to Results
        Runs of the scenarios ``base``, ``low`` and ``high``.

    Returns
    -------
    str
        YAML text with the key ``demography``.
    """
    high = results[OFFICIAL_SCENARIOS[1]]
    last = high.demography.population.population[-1]
    yearly = high.yearly.iloc[-1]
    centenarians = float(last[:, 100:].sum())
    values = {
        "official_until": str(high.demography.official_until),
        "end_year": str(int(high.yearly.index[-1])),
        "mortality_factor_men_high_end": format_number(float(yearly["mortality_factor_men"]), 1),
        "mortality_factor_women_high_end": format_number(
            float(yearly["mortality_factor_women"]), 1
        ),
        "centenarians_high_end": format_number(centenarians),
        "centenarians_share_high_end": format_number(100 * centenarians / float(last.sum()), 1),
        "open_class_high_end": format_number(float(last[:, -1].sum())),
    }
    base = results[BASE]
    remaining = base.yearly["remaining_life_expectancy_women"]
    first_year = int(base.yearly.index[0])
    # The base year and the first year in which the reference age of the women is 65 (2029, end of
    # the transition of AHV 21; chapter «Leistungen»). The keys carry the year, so a shifted base
    # year shows up as a missing key (test of the method report of module A).
    for year in (first_year, first_year + 4):
        values[f"remaining_life_expectancy_women_{year}"] = format_number(
            float(remaining.loc[year]), 2
        )
    at_65 = life_expectancy(base.demography.inputs.death_probability[0, WOMEN], 65)
    values[f"life_expectancy_at_65_women_{first_year}"] = format_number(float(at_65), 2)
    return variables_block("demography", values)


def _html_block(figure: go.Figure, div_id: str, with_plotly: bool) -> str:
    """A chart as a raw HTML block for Quarto.

    Parameters
    ----------
    figure : plotly.graph_objects.Figure
        The chart.
    div_id : str
        ID of the element that holds the chart.
    with_plotly : bool
        Load the Plotly library from its CDN with this block (once per page, in the first
        chart).

    Returns
    -------
    str
        Markdown raw block ``{=html}`` with the chart.
    """
    library = "cdn" if with_plotly else False
    html = figure.to_html(full_html=False, include_plotlyjs=library, div_id=div_id)
    return f"```{{=html}}\n{html}\n```\n"


def build_docs(
    out_dir: Path = paths.GENERATED_DOCS_DIR,
    variables_file: Path = paths.DOCS_DIR / "_variables.yml",
) -> list[Path]:
    """Write all generated parts of the method report.

    Resolves and runs the scenarios ``base``, ``low`` and ``high`` and passes them to the tables,
    charts and blocks of numbers of this module and of :mod:`ahv_model.docs_finance`,
    :mod:`ahv_model.docs_longterm` and :mod:`ahv_model.docs_hindcast`.

    Parameters
    ----------
    out_dir : pathlib.Path, optional
        Folder of the Markdown files, ``docs/_generated/`` by default.
    variables_file : pathlib.Path, optional
        File of the numbers for the text, ``docs/_variables.yml`` by default.

    Returns
    -------
    list of pathlib.Path
        The files written, in UTF-8 with Unix line ends.

    Raises
    ------
    ahv_model.docs_claims.ClaimError
        If a sentence of a chapter does not fit the numbers beside it any more. The files are
        written before, so that the numbers can be looked up.
    """
    # imported here: docs_finance, docs_longterm and docs_hindcast import helpers of this module
    from ahv_model import docs_hindcast as hindcast_report
    from ahv_model.back_calculation import casino_levy_left_out
    from ahv_model.docs_decisions import decision_index
    from ahv_model.docs_finance import (
        DRIVER_YEARS,
        ahv_income_growth_table,
        back_calculation_accounting_table,
        back_calculation_table,
        calibration_alternatives_table,
        calibration_factors_table,
        compute_finance_data,
        compute_validation_data,
        december_ratio_table,
        finance_alternatives_table,
        finance_assumptions_table,
        finance_bsv_tables,
        finance_drivers_table,
        finance_fund_gap_causes_table,
        finance_fund_gap_table,
        finance_reconstruction_table,
        finance_results_table,
        finance_variables,
        finance_vat_variant_table,
        investment_alternative_table,
        rolling_back_calculation_table,
        validation_bsv_summary,
        validation_variables,
        vat_yield_table,
        without_calibration_table,
    )
    from ahv_model.docs_longterm import (
        DEMOGRAPHY_FILES,
        SENSITIVITY_YEARS,
        STRUCTURE_FILES,
        TORNADOS,
        additional_sets_table,
        cases_table,
        commuter_and_widower_variants,
        file_cases,
        longterm_variables,
        oldest_table,
        pension_drift_parts,
        ranges_table,
        sensitivity_markdown,
        share_drivers_table,
        value_cases,
    )

    out_dir.mkdir(parents=True, exist_ok=True)
    hindcast = hindcast_report.compute_hindcast_data()
    last_actual = hindcast.plan.last_actual_year
    registry = load_sources(paths.SOURCES_FILE)
    base_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, registry)
    tables = load_tables(base_set, registry, paths.REPO_ROOT)
    inputs: dict[str, ResolvedParameters] = {
        name: resolve(base_set, name, tables) for name in (BASE, *OFFICIAL_SCENARIOS)
    }
    model_results = {name: run(parameters) for name, parameters in inputs.items()}
    comparison = {
        start: pd.concat(
            [compare_population_with_bfs(parameters, start) for parameters in inputs.values()]
        )
        for start in ("bfs_scenario", "observed")
    }
    population = model_results[BASE].demography.population
    pyramid = population_pyramid_chart(
        population.years, population.population, model_results[BASE].demography.official_until
    )
    deviation = bfs_deviation_chart(comparison["bfs_scenario"])
    contributions = {name: compare_contributions_with_bsv(p) for name, p in inputs.items()}
    wage_bill = {name: compare_wage_bill_with_bsv(p) for name, p in inputs.items()}
    fte_growth = {name: compare_fte_growth_with_bsv(p) for name, p in inputs.items()}
    gap = explain_contribution_gap_with_bsv(inputs[BASE])
    consequences = contribution_gap_consequences(inputs[BASE])
    factors = contribution_growth_factors(
        inputs[BASE],
        model_results[BASE].demography.population.population,
        model_results[BASE].labour,
    )
    bsv = load_reference(BSV_REFERENCE_FILE)
    bsv = bsv[
        (bsv["quantity"] == "contributions")
        & (bsv["variant"] == "geltende_ordnung")
        & (bsv["price_basis"] == BSV_PRICE_BASIS)
    ]
    contributions_figure = contributions_chart(
        model_results,
        bsv,
        model_results[BASE].labour.official_until,
        short_note_after_bsv_comparison(),
    )
    expenditure = {name: compare_expenditure_with_bsv(p) for name, p in inputs.items()}
    bsv_expenditure = load_reference(BSV_REFERENCE_FILE)
    bsv_expenditure = bsv_expenditure[
        (bsv_expenditure["quantity"] == "expenditure")
        & (bsv_expenditure["variant"] == "geltende_ordnung")
        & (bsv_expenditure["price_basis"] == BSV_PRICE_BASIS)
    ]
    expenditure_figure = expenditure_chart(
        model_results,
        bsv_expenditure,
        model_results[BASE].benefits.official_until,
        short_note_after_bsv_comparison(),
    )
    finance = compute_finance_data(inputs[BASE], model_results[BASE].yearly)
    validation = compute_validation_data(inputs[BASE], model_results[BASE].yearly)
    sensitivity_rows = sensitivity(list(SENSITIVITY_YEARS))
    tornados = {
        f"sensitivity-tornado-{quantity}-{year}": tornado_chart(sensitivity_rows, quantity, year)
        for quantity, year in TORNADOS
    }
    drift_table, drift_variables = pension_drift_parts()

    files = {
        out_dir / "sources.md": sources_table(registry),
        out_dir / "datenstand.md": data_status_table(registry),
        out_dir / "parameter-schema.md": schema_table(),
        out_dir / "parameters-base.md": parameters_table(base_set),
        out_dir / "tables-base.md": tables_table(base_set),
        out_dir / "demography-results.md": demography_results_table(model_results),
        out_dir / "demography-life-expectancy.md": life_expectancy_table(model_results),
        out_dir / "demography-bfs.md": bfs_comparison_table(comparison["bfs_scenario"], True),
        out_dir / "demography-deviation.md": _html_block(deviation, "demography-deviation", True),
        out_dir / "demography-pyramid.md": _html_block(pyramid, "demography-pyramid", False),
        out_dir / "demography-bfs-observed.md": bfs_comparison_table(comparison["observed"], False),
        out_dir / "labour-results.md": labour_results_table(model_results),
        out_dir / "labour-bsv.md": bsv_comparison_table(contributions),
        out_dir / "labour-wage-bill.md": labour_wage_bill_table(wage_bill),
        out_dir / "labour-fte.md": labour_fte_table(fte_growth),
        out_dir / "labour-decomposition.md": labour_decomposition_table(
            factors, model_results[BASE].yearly["contributions"]
        ),
        out_dir / "labour-bsv-gap.md": labour_gap_table(gap),
        out_dir / "labour-bsv-consequences.md": labour_consequences_table(consequences),
        out_dir / "labour-contributions.md": _html_block(
            contributions_figure, "labour-contributions", True
        ),
        out_dir / "benefits-results.md": benefits_results_table(model_results),
        out_dir / "benefits-bsv.md": bsv_comparison_table(expenditure),
        out_dir / "benefits-bsv-gap.md": benefits_gap_table(
            explain_expenditure_gap_with_bsv(inputs[BASE])
        ),
        out_dir / "benefits-minimum-pension.md": benefits_minimum_pension_table(
            compare_minimum_pension_with_bsv(inputs[BASE])
        ),
        out_dir / "benefits-accounts.md": benefits_accounts_table(
            model_results[BASE].yearly, load_reference(ACCOUNTS_FILE)
        ),
        out_dir / "benefits-alternatives.md": benefits_alternatives_table(
            expenditure_alternatives(inputs[BASE], EFFECT_YEARS)
        ),
        out_dir / "benefits-expenditure.md": _html_block(
            expenditure_figure, "benefits-expenditure", True
        ),
        out_dir / "tolerances.md": tolerances_table(),
        out_dir / "assumptions.md": assumptions_table(base_set, registry, tables, inputs),
        out_dir / "scenario-files.md": scenario_files_table(base_set, registry, tables, inputs),
        out_dir / "identifiers.md": identifiers_table(base_set, registry),
        out_dir / "structural-factor.md": structural_factor_table(
            implied_structural_factor_of_bsv(inputs[BASE])
        ),
        out_dir / "finance-results.md": finance_results_table(finance.yearly),
        out_dir / "finance-assumptions.md": finance_assumptions_table(base_set, registry),
        out_dir / "finance-bsv.md": finance_bsv_tables(
            finance.bsv, finance.bsv_observed, finance.tolerances
        ),
        out_dir / "finance-fund-gap.md": finance_fund_gap_table(
            finance.fund_gap, finance.tolerances["fund"].limit
        ),
        out_dir / "finance-reconstruction.md": finance_reconstruction_table(finance.reconstruction),
        out_dir / "finance-drivers.md": finance_drivers_table(
            finance.drivers, finance.yearly, DRIVER_YEARS
        ),
        out_dir / "validation-bsv-summary.md": validation_bsv_summary(finance, contributions[BASE]),
        out_dir / "back-calculation.md": back_calculation_table(
            finance.back_calculation, casino_levy_left_out()
        ),
        out_dir / "back-calculation-accounting.md": back_calculation_accounting_table(
            finance.accounting_break
        ),
        out_dir / "calibration-factors.md": calibration_factors_table(
            base_set, inputs[BASE], finance.residuals, finance.last_actual_year
        ),
        out_dir / "back-calculation-rolling.md": rolling_back_calculation_table(finance.rolling),
        out_dir / "finance-fund-gap-causes.md": finance_fund_gap_causes_table(
            finance.causes, finance.causes_observed
        ),
        out_dir / "finance-vat-variant.md": finance_vat_variant_table(finance.vat_variant),
        out_dir / "finance-investment-alternative.md": investment_alternative_table(
            finance.investment_fits
        ),
        out_dir / "finance-alternatives.md": finance_alternatives_table(
            finance.alternatives, model_results[BASE].yearly
        ),
        out_dir / "without-calibration.md": without_calibration_table(
            finance.residuals, finance.last_actual_year
        ),
        out_dir / "income-growth.md": ahv_income_growth_table(validation.income_growth),
        out_dir / "calibration-alternatives.md": calibration_alternatives_table(
            validation.factor_alternatives
        ),
        out_dir / "vat-yield.md": vat_yield_table(validation.vat_yield),
        out_dir / "december-ratio.md": december_ratio_table(validation.december),
        out_dir / "longterm-oldest.md": oldest_table(model_results),
        out_dir / "longterm-sets.md": additional_sets_table(),
        out_dir / "longterm-structure.md": cases_table(file_cases(STRUCTURE_FILES)),
        out_dir / "longterm-demography.md": cases_table(file_cases(DEMOGRAPHY_FILES), True),
        out_dir / "longterm-commuters.md": cases_table(
            value_cases(commuter_and_widower_variants(base_set))
        ),
        out_dir / "longterm-drivers.md": share_drivers_table(model_results[BASE].yearly),
        out_dir / "sensitivity-ranges.md": ranges_table(),
        out_dir / "sensitivity.md": sensitivity_markdown(sensitivity_rows),
        **{
            out_dir / f"{name}.md": _html_block(figure, name, index == 0)
            for index, (name, figure) in enumerate(tornados.items())
        },
        out_dir / "pension-drift.md": drift_table,
        out_dir / "hindcast-plan.md": hindcast_report.plan_table(hindcast.plan),
        out_dir / "hindcast-trends.md": hindcast_report.trends_table(hindcast.plan),
        out_dir / "hindcast-base-rule.md": hindcast_report.base_rule_table(hindcast),
        out_dir / "hindcast-minimum-pension-rule.md": hindcast_report.rule_table(
            hindcast.rule_of_plan, hindcast.rule_of_base_case
        ),
        out_dir / "decision-index.md": decision_index(),
        out_dir / "hindcast-statistics-unjudged.md": hindcast_report.unjudged_statistics_table(
            hindcast
        ),
        out_dir / "hindcast-thresholds.md": hindcast_report.thresholds_table(hindcast),
        out_dir / "hindcast-statistics.md": hindcast_report.statistics_table(
            hindcast.statistics, "vintage"
        ),
        out_dir / "hindcast-statistics-current.md": hindcast_report.statistics_table(
            hindcast.statistics, "current"
        ),
        out_dir / "hindcast-by-year.md": hindcast_report.by_year_table(hindcast.errors, "vintage"),
        out_dir / "hindcast-decomposition.md": hindcast_report.decomposition_table(
            hindcast.decomposition, "vintage", last_actual
        ),
        out_dir / "hindcast-decomposition-current.md": hindcast_report.decomposition_table(
            hindcast.decomposition, "current", last_actual
        ),
        out_dir / "hindcast-decomposition-cells.md": hindcast_report.decomposition_cells_table(
            hindcast
        ),
        out_dir / "hindcast-side-levers.md": hindcast_report.levers_table(),
        out_dir / "hindcast-fund.md": hindcast_report.fund_split_table(
            hindcast.fund_split, last_actual
        ),
        out_dir / "hindcast-c.md": hindcast_report.test_c_table(hindcast.test_c),
        out_dir / "hindcast-c3.md": hindcast_report.new_pension_table(
            hindcast.new_pensions, hindcast_report.c3_last_year(hindcast.plan)
        ),
        out_dir / "hindcast-chart.md": _html_block(
            hindcast_report.error_chart(hindcast.statistics), "hindcast-chart", True
        ),
        variables_file: VARIABLES_HEADER
        + demography_variables(model_results)
        + labour_variables(model_results, contributions[BASE])
        + benefits_variables(model_results, expenditure[BASE], inputs[BASE])
        + validation_variables(validation, finance)
        + finance_variables(inputs[BASE], finance)
        + supplement_variables(inputs[BASE])
        + slider_variables(base_set)
        + longterm_variables(model_results, inputs[BASE], sensitivity_rows)
        + drift_variables
        + hindcast_report.hindcast_variables(hindcast),
    }
    for path, content in files.items():
        path.write_text(content, encoding="utf-8", newline="\n")
    check_claims(read_yaml(variables_file))
    return list(files)
