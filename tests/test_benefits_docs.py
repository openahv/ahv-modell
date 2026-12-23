"""Generated documentation of module C: tables, chart and numbers for the text."""

import re
from dataclasses import replace
from functools import cache
from pathlib import Path
from typing import Any, NamedTuple

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.charts import SCENARIO_COLOURS, expenditure_chart
from ahv_model.docs_build import (
    ACCOUNTS_FILE,
    EFFECT_YEARS,
    INDENT,
    RESULT_YEARS,
    YEAR_UNITS,
    benefits_accounts_table,
    benefits_alternatives_table,
    benefits_gap_table,
    benefits_minimum_pension_table,
    benefits_results_table,
    benefits_variables,
    bsv_comparison_table,
    build_docs,
    format_number,
    format_percent,
    format_plain,
    yearly_results_table,
)
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import ParameterSet, ResolvedParameters, ValueSpec, load_parameter_set
from ahv_model.reference import load_reference
from ahv_model.sources import load_sources
from ahv_model.texts import text
from ahv_model.validation import (
    BASE_CASE,
    EXPENDITURE_ALTERNATIVES,
    HELPLESSNESS_ALTERNATIVE,
    START_FOR_BSV,
    YEARS_WITHIN,
    compare_contributions_with_bsv,
    compare_expenditure_with_bsv,
    compare_minimum_pension_with_bsv,
    expenditure_alternatives,
    explain_expenditure_gap_with_bsv,
)

SCENARIOS = ("base", "low", "high")
OFFICIAL_UNTIL = 2040
CREDITS_NOTE = text("credits_note")
BSV_YEARS = list(range(2025, 2041))
MODEL_YEARS = list(range(2025, 2131))
NEW_FILES = {
    "benefits-results.md",
    "benefits-bsv.md",
    "benefits-bsv-gap.md",
    "benefits-minimum-pension.md",
    "benefits-accounts.md",
    "benefits-alternatives.md",
    "benefits-expenditure.md",
}
VARIABLE_KEYS = [
    "calibration",
    "bsv_deviation_min",
    "bsv_deviation_min_year",
    "bsv_deviation_max",
    "bsv_deviation_max_year",
    "bsv_within",
    "bsv_years",
    "thirteenth_2026",
    "no_entitlement_2026",
    "supplement_max",
    "supplement_max_year",
    "full_pension_share_switzerland",
    "survivor_child_share_2025",
    "pension_index_2028",
    "minimum_pension_2028",
    "unrounded_2029",
    "unrounded_2035",
    "unrounded_2039",
    "rounded_2035",
    "rounded_2039",
    "rounding_limit_2039",
    "from_limit_2039",
    "without_lag_2029",
    "without_lag_2040",
    "bsv_mean_gap",
    "widows_men_67_2032",
    "widows_men_67_2032_percent",
    "widows_men_67_2040",
    "widows_men_67_2040_percent",
]


@cache
def inputs(scenario: str) -> ResolvedParameters:
    return load_inputs(scenario)


@cache
def results(scenario: str) -> Results:
    return run(inputs(scenario))


@cache
def all_results() -> dict[str, Results]:
    return {scenario: results(scenario) for scenario in SCENARIOS}


@cache
def expenditure_comparison(scenario: str) -> pd.DataFrame:
    return compare_expenditure_with_bsv(inputs(scenario))


@cache
def alternatives() -> pd.DataFrame:
    return expenditure_alternatives(inputs("base"), EFFECT_YEARS)


@cache
def bsv_expenditure() -> pd.DataFrame:
    reference = load_reference(paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv")
    return reference[
        (reference["quantity"] == "expenditure")
        & (reference["variant"] == "geltende_ordnung")
        & (reference["price_basis"] == "konstante Preise 2025")
    ]


def lines_of(text: str) -> list[str]:
    """The lines of the Markdown table (header, separator, rows), without the note."""
    return text.split("\n\n")[0].splitlines()


def rows_of(text: str) -> list[list[str]]:
    """The body of the Markdown table as lists of cells."""
    return [line[2:-2].split(" | ") for line in lines_of(text)[2:]]


def yearly(scenario: str = "base") -> pd.DataFrame:
    return results(scenario).yearly


def value(table: pd.DataFrame, column: str, year: int) -> float:
    """One number of a yearly table."""
    return float(table[column].loc[year])


def deviation_of(alternative: str, year: int) -> float:
    """The deviation of the expenditure under one alternative, in one year."""
    rows = alternatives().to_dict(orient="records")
    return float(next(row for row in rows if row["alternative"] == alternative)[year])


# --------------------------------------------------------------------------------------
# Tables
# --------------------------------------------------------------------------------------


def test_results_table_shows_the_columns_of_module_c_per_scenario_and_year() -> None:
    text = benefits_results_table(all_results())
    assert lines_of(text)[0] == (
        "| Szenario | Jahr | Minimalrente (Fr.) | Altersrenten Schweiz, Männer"
        " | Altersrenten Schweiz, Frauen | Ordentliche Renten (Mio. Fr.)"
        " | 13. Altersrente (Mio. Fr.) | Ausgaben (Mio. Fr.)"
        " | Ausgaben zu Preisen 2025 (Mio. Fr.) |"
    )
    rows = rows_of(text)
    assert len(rows) == len(SCENARIOS) * len(RESULT_YEARS)
    high = next(row for row in rows if row[:2] == ["Hoch", "2040"])
    table = yearly("high")
    assert high[2:] == [
        format_number(value(table, name, 2040))
        for name in (
            "minimum_pension",
            "old_age_pensioners_switzerland_men",
            "old_age_pensioners_switzerland_women",
            "ordinary_pensions",
            "thirteenth_pension",
            "expenditure",
            "expenditure_2025_prices",
        )
    ]


def test_results_table_marks_the_years_after_the_official_horizon() -> None:
    text = benefits_results_table(all_results())
    rows = rows_of(text)
    years = [row[1] for row in rows if row[0] == "Basis"]
    assert years == ["2025", "2040", "2055\\*", "2075\\*", "2100\\*", "2130\\*"]
    assert "Nach 2040: eigene Fortschreibung" in text and "Entscheid " in text


def test_bsv_table_shows_model_and_bsv_expenditure_per_year() -> None:
    comparisons = {scenario: expenditure_comparison(scenario) for scenario in SCENARIOS}
    text = bsv_comparison_table(comparisons)
    assert lines_of(text)[0] == (
        "| Jahr | Modell | BSV | Abweichung | Innerhalb ±1,0 % | Abweichung Tief |"
        " Abweichung Hoch |"
    )
    rows = rows_of(text)
    base = comparisons["base"]
    assert [row[0] for row in rows] == [str(year) for year in range(2026, 2041)]
    for row, line in zip(rows, base.to_dict(orient="records"), strict=True):
        assert row[1] == format_number(float(line["model"]))
        assert row[2] == format_number(float(line["reference"]))
        assert row[3] == format_percent(float(line["deviation"]))
        assert row[4] == ("ja" if line["within"] else "**nein**")
    last_low = comparisons["low"]["deviation"].iloc[-1]
    last_high = comparisons["high"]["deviation"].iloc[-1]
    assert rows[-1][5:] == [format_percent(float(last_low)), format_percent(float(last_high))]
    assert text.rstrip().endswith("Szenarien «tief» und «hoch» ohne Toleranz.")


def test_the_same_table_function_serves_the_contributions() -> None:
    comparisons = {
        scenario: compare_contributions_with_bsv(inputs(scenario)) for scenario in SCENARIOS
    }
    text = bsv_comparison_table(comparisons)
    base = comparisons["base"]
    assert len(rows_of(text)) == len(base)
    assert rows_of(text)[0][1] == format_number(float(base["model"].iloc[0]))


def test_gap_table_splits_the_deviation_into_the_13th_pension_and_the_rest() -> None:
    gap = explain_expenditure_gap_with_bsv(inputs("base"))
    text = benefits_gap_table(gap)
    assert lines_of(text)[0] == (
        "| Jahr | Modell | BSV | Abweichung | davon 13. Altersrente | davon übrige Ausgaben |"
        " 13. Altersrente: Modell gegen BSV (Prozent) |"
    )
    rows = rows_of(text)
    assert len(rows) == len(gap) == 15
    first = rows[0]
    row = gap.iloc[0]
    assert first[0] == str(gap.index[0])
    assert first[1:3] == [
        format_number(float(row["model"])),
        format_number(float(row["reference"])),
    ]
    assert first[6] == format_percent(float(row["thirteenth_deviation"]))
    for line in rows:
        assert line[3].startswith(("+", "−", "0"))
    assert "laufenden Preisen" in text


def test_gap_table_parts_add_up_to_the_deviation() -> None:
    gap = explain_expenditure_gap_with_bsv(inputs("base"))
    assert np.allclose(gap["gap_thirteenth"] + gap["gap_other"], gap["gap"])
    signs = [row[3][0] for row in rows_of(benefits_gap_table(gap))]
    assert signs == [("+" if value > 0 else "−") for value in gap["gap"].round(0)]


def test_minimum_pension_table_lists_the_years_and_the_period_of_the_bsv() -> None:
    comparison = compare_minimum_pension_with_bsv(inputs("base"))
    text = benefits_minimum_pension_table(comparison)
    assert lines_of(text)[0] == "| Jahr oder Periode | Modell | BSV | Differenz |"
    rows = rows_of(text)
    assert len(rows) == len(comparison)
    assert [row[0] for row in rows][:5] == ["2026", "2027", "2028", "2029", "2040"]
    period = next(row for row in rows if row[0] == "2030–2039 (Mittel)")
    line = comparison[comparison["period"] == "2030-2039"].iloc[0]
    assert period[1] == format_number(float(line["model"]), 1)  # the mean of ten years: 1396.5
    assert period[2] == format_number(float(line["reference"]))
    assert period[3].startswith("+")
    year = next(row for row in rows if row[0] == "2040")
    assert year[1] == format_number(value(yearly(), "minimum_pension", 2040))
    # As the BSV, since the index is measured from the fixed start in the law (decision C-4.3);
    # from the stand of the last ordinance it was one rounding step above.
    assert year[3] == "0"


def test_accounts_table_compares_the_items_of_2025_with_the_accounts() -> None:
    accounts = load_reference(ACCOUNTS_FILE)
    text = benefits_accounts_table(yearly(), accounts)
    assert lines_of(text)[0] == "| Posten | Modell | Betriebsrechnung | Differenz |"
    rows = rows_of(text)
    assert [row[0] for row in rows] == [
        "Ordentliche Renten",
        f"{INDENT}davon Altersrenten in der Schweiz",
        f"{INDENT}davon Altersrenten ins Ausland",
        f"{INDENT}davon Witwen-, Witwer- und Waisenrenten",
        f"{INDENT}davon Kinderrenten und Zusatzrenten",
        f"{INDENT}davon Rentenzuschläge der Übergangsgeneration",
        "Hilflosenentschädigungen",
        "Übrige Ausgaben",
        "Ausgaben total",
    ]
    assert all(row[2:] == ["–", "–"] for row in rows[1:6])
    booked = accounts[(accounts["year"] == 2025) & (accounts["accounting"] == "ab 2025")]
    booked = booked.set_index("quantity")["value"]
    total = rows[-1]
    assert total[1] == format_number(value(yearly(), "expenditure", 2025), 2)
    assert total[2] == format_number(float(booked["expenditure"]), 2)
    other = rows[7]
    other_items = [
        "extraordinary_pensions",
        "contribution_refunds",
        "welfare_abroad",
        "repayment_claims",
        "individual_measures",
        "institution_contributions",
        "administration_costs",
    ]
    assert other[2] == format_number(float(booked[other_items].sum()), 2)
    assert rows[0][2] == format_number(float(booked["ordinary_pensions"]), 2)
    assert "Betriebsrechnung" in text and "ab 2025" in text


def test_the_model_reproduces_the_total_of_the_accounts_2025() -> None:
    """Up to the rounding of the calibration factor to six decimals (decision C-5.2): half of its
    last digit is 0.026 million of the 52 092 million francs of ordinary pensions."""
    accounts = load_reference(ACCOUNTS_FILE)
    total = rows_of(benefits_accounts_table(yearly(), accounts))[-1]
    assert total[3] == "+0,02"
    booked = accounts[(accounts["year"] == 2025) & (accounts["accounting"] == "ab 2025")]
    amounts = booked.set_index("quantity")["value"]
    rounding = 0.5e-6 * float(amounts["ordinary_pensions"])
    assert abs(value(yearly(), "expenditure", 2025) - float(amounts["expenditure"])) < rounding


def test_alternatives_table_shows_the_deviation_for_each_alternative() -> None:
    frame = alternatives()
    text = benefits_alternatives_table(frame)
    assert lines_of(text)[0] == (
        "| Alternative | Ausgaben 2040 | Ausgaben 2070 | Ausgaben 2130 | Jahre innerhalb ±1 % |"
    )
    rows = rows_of(text)
    assert len(rows) == len(EXPENDITURE_ALTERNATIVES) + 2
    assert rows[0][0] == BASE_CASE and rows[0][1:4] == ["–", "–", "–"]
    calibration = next(row for row in rows if row[0] == "Ohne Kalibrierungsfaktor")
    line = frame[frame["alternative"] == "Ohne Kalibrierungsfaktor"].iloc[0]
    assert calibration[1:4] == [format_percent(float(line[year])) for year in EFFECT_YEARS]
    assert calibration[4] == f"{int(line[YEARS_WITHIN])} von 15"
    assert "Prüfschwelle von ±1 Prozent" in text


@pytest.mark.parametrize(
    "text",
    [
        benefits_results_table(all_results()),
        bsv_comparison_table({s: expenditure_comparison(s) for s in SCENARIOS}),
        benefits_gap_table(explain_expenditure_gap_with_bsv(inputs("base"))),
        benefits_minimum_pension_table(compare_minimum_pension_with_bsv(inputs("base"))),
        benefits_accounts_table(yearly(), load_reference(ACCOUNTS_FILE)),
        benefits_alternatives_table(alternatives()),
    ],
)
def test_no_table_contains_a_line_break_tag(text: str) -> None:
    assert "<br>" not in text
    assert text.startswith("| ") and text.endswith("\n")


# --------------------------------------------------------------------------------------
# Alternatives of the expenditure
# --------------------------------------------------------------------------------------


def test_alternatives_have_one_row_per_alternative_and_the_helplessness_row() -> None:
    frame = alternatives()
    assert list(frame.columns) == ["alternative", *EFFECT_YEARS, YEARS_WITHIN]
    assert list(frame["alternative"]) == [
        BASE_CASE,
        *(text for text, _ in EXPENDITURE_ALTERNATIVES),
        HELPLESSNESS_ALTERNATIVE,
    ]
    assert len(frame) == 15
    assert not frame.isna().any().any()


def test_alternatives_count_the_years_within_the_threshold_like_the_comparison() -> None:
    """The base run and the run without a trend of the pensions abroad: the number of years
    within the threshold is that of the comparison with the BSV for the same parameters."""
    frame = alternatives()
    names = [str(name) for name in frame["alternative"]]
    within = dict(zip(names, [int(count) for count in frame[YEARS_WITHIN]], strict=True))
    parameters = inputs("base")
    assert within[BASE_CASE] == int(compare_expenditure_with_bsv(parameters)["within"].sum())
    assert all(deviation_of(BASE_CASE, year) == 0 for year in EFFECT_YEARS)
    text, changes = next(
        entry for entry in EXPENDITURE_ALTERNATIVES if entry[0].startswith("Renten ins Ausland")
    )
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    without_trend = compare_expenditure_with_bsv(replace(parameters, values=values))
    assert within[text] == int(without_trend["within"].sum())
    assert within[text] < within[BASE_CASE]


def test_without_the_calibration_factor_the_expenditure_is_lower_in_every_year() -> None:
    """The factor is 1.003481: the accounts book a little more than the mean of two year ends says.
    Measured on the December it was 0.9946 and held the growth of the year (decision C-5.2)."""
    years = list(range(2025, 2131))
    frame = expenditure_alternatives(inputs("base"), years).set_index("alternative")
    deviation = frame.loc["Ohne Kalibrierungsfaktor", years].to_numpy(dtype=float)
    assert (deviation < 0).all()
    assert (deviation > -0.0035).all()


def test_helplessness_row_follows_the_formula_of_the_text() -> None:
    # the alternatives are run like the comparison with the BSV, from the start population of the BFS
    table = run(inputs("base"), START_FOR_BSV).yearly
    allowances = table["helplessness_allowances"]
    pensions = table["old_age_pensions_switzerland"]
    frame = alternatives().set_index("alternative")
    for year in EFFECT_YEARS:
        alternative = allowances[2025] * pensions[year] / pensions[2025]
        expected = (alternative - allowances[year]) / table.loc[year, "expenditure"]
        assert frame.loc[HELPLESSNESS_ALTERNATIVE, year] == pytest.approx(expected)


def test_alternatives_move_the_expenditure_in_the_expected_direction() -> None:
    # the transition supplement of 50 francs is below the base value, 160 francs is above
    assert deviation_of("Mittlerer Grundzuschlag 50 Franken", 2040) < 0
    lower_mean = (
        "Mittlerer Grundzuschlag 105 Franken (10 Prozentpunkte mehr in der untersten Stufe)"
    )
    assert (
        deviation_of("Mittlerer Grundzuschlag 50 Franken", 2040)
        < deviation_of(lower_mean, 2040)
        < 0
    )
    assert deviation_of("Mittlerer Grundzuschlag 160 Franken", 2040) > 0
    # a trend that ends in 2055 instead of 2040 leaves the first years alone; its label says that the
    # same year also starts the structural factor of the new pensions and the commuters
    longer = "Trends bis 2055 statt bis 2040, Strukturfaktor und Grenzgänger erst ab 2056"
    assert deviation_of(longer, 2040) == pytest.approx(0, abs=1e-12)
    assert deviation_of(longer, 2070) == pytest.approx(-0.0461, abs=5e-4)
    # fixed new pensions cost more than the base trend; fixed pensions abroad cost less
    assert deviation_of("Neurenten ab 2025 fest (kein Trend)", 2040) > 0
    assert (
        deviation_of("Renten ins Ausland: Rentensumme im festen Verhältnis (kein Trend)", 2040) < 0
    )


def test_alternatives_leave_the_parameters_of_the_caller_unchanged() -> None:
    parameters = load_inputs("base")
    before = {name: values.copy() for name, values in parameters.values.items()}
    expenditure_alternatives(parameters, [2040])
    assert all(
        np.array_equal(parameters.values[name], before[name], equal_nan=True) for name in before
    )


# --------------------------------------------------------------------------------------
# Chart
# --------------------------------------------------------------------------------------


def figure_dict(bsv: pd.DataFrame | None = None) -> dict[str, Any]:
    reference = bsv_expenditure() if bsv is None else bsv
    return expenditure_chart(all_results(), reference, OFFICIAL_UNTIL).to_dict()


def trace(name: str) -> dict[str, Any]:
    return next(trace for trace in figure_dict()["data"] if trace["name"] == name)


def test_chart_has_three_model_lines_and_one_bsv_series() -> None:
    data = figure_dict()["data"]
    assert [item["name"] for item in data] == [
        "Modell Tief",
        "Modell Basis",
        "BSV Referenz",
        "Modell Hoch",
    ]
    assert [item["mode"] for item in data if item["name"] == "BSV Referenz"] == ["markers"]


def test_chart_draws_the_bsv_of_the_reference_scenario_only() -> None:
    data = figure_dict(bsv_expenditure())["data"]
    assert sum(item["mode"] == "markers" for item in data) == 1
    assert {item["name"] for item in data if "lines" in item["mode"]} == {
        "Modell Tief",
        "Modell Basis",
        "Modell Hoch",
    }


def test_model_lines_cover_2025_to_2130_and_bsv_markers_2025_to_2040() -> None:
    assert list(trace("Modell Basis")["x"]) == MODEL_YEARS
    assert list(trace("Modell Tief")["x"]) == MODEL_YEARS
    assert list(trace("BSV Referenz")["x"]) == BSV_YEARS


def test_model_lines_show_the_expenditure_at_prices_of_2025_in_billion_francs() -> None:
    for scenario, name in (
        ("base", "Modell Basis"),
        ("low", "Modell Tief"),
        ("high", "Modell Hoch"),
    ):
        expected = yearly(scenario)["expenditure_2025_prices"].loc[2025:2130] / 1000
        assert np.allclose(trace(name)["y"], expected.to_numpy())
    assert 30 < min(trace("Modell Basis")["y"]) < 100  # billions, not millions


def test_bsv_markers_show_the_reference_scenario_in_billion_francs() -> None:
    rows = bsv_expenditure()
    rows = rows[rows["scenario"] == "base"].sort_values("year")
    assert np.allclose(trace("BSV Referenz")["y"], rows["value"].to_numpy() / 1000)


def test_bsv_markers_have_the_colour_of_the_reference_scenario() -> None:
    marker = trace("BSV Referenz")["marker"]
    assert marker["color"] == SCENARIO_COLOURS["base"]
    assert trace("Modell Basis")["line"]["color"] == SCENARIO_COLOURS["base"]
    assert trace("Modell Basis")["line"]["width"] > trace("Modell Tief")["line"]["width"]


def test_chart_marks_the_continuation_after_the_official_horizon() -> None:
    layout = figure_dict()["layout"]
    shaded = next(shape for shape in layout["shapes"] if shape["type"] == "rect")
    assert (shaded["x0"], shaded["x1"]) == (OFFICIAL_UNTIL, 2130)
    note = next(item for item in layout["annotations"] if item["text"] == "eigene Fortschreibung")
    assert note["x"] == OFFICIAL_UNTIL
    base = trace("Modell Basis")
    custom = dict(zip(base["x"], base["customdata"], strict=True))
    assert custom[OFFICIAL_UNTIL] == "" and custom[OFFICIAL_UNTIL + 1] == ", eigene Fortschreibung"


def test_chart_has_german_titles_and_axes() -> None:
    layout = figure_dict()["layout"]
    assert layout["title"]["text"].startswith("Ausgaben der AHV")
    assert "konstanten Preisen 2025" in layout["title"]["text"]
    assert layout["xaxis"]["title"]["text"] == "Jahr"
    assert layout["yaxis"]["title"]["text"] == "Mrd. Franken, Preise 2025"
    assert list(layout["xaxis"]["range"]) == [2025, 2130]


def test_the_credits_note_has_the_short_wording_of_the_decision() -> None:
    assert CREDITS_NOTE == (
        "Erziehungs- und Betreuungsgutschriften: im Rentenniveau 2025 enthalten, "
        "als Teil der Neurente ausgewiesen und an die Geburtenziffer gebunden."
    )
    decision = (paths.DOCS_DIR / "entscheidungen" / "C-3-hoehe-der-altersrenten.md").read_text(
        encoding="utf-8"
    )
    assert CREDITS_NOTE in " ".join(decision.split())


def test_chapters_carry_the_long_wording_of_the_decision_on_the_credits() -> None:
    """The long wording of decision C-3.4 stands word for word in the chapters on the limits and
    on the open points; the latter adds what the model does not link: the work of the parents."""
    chapters = paths.DOCS_DIR / "methodenbericht"
    decision = " ".join(
        (paths.DOCS_DIR / "entscheidungen" / "C-3-hoehe-der-altersrenten.md")
        .read_text("utf-8")
        .split()
    )
    wording = decision.split("Langform: «")[1].split("»")[0]
    assert wording.startswith("Erziehungs- und Betreuungsgutschriften sind im Rentenniveau von")
    assert wording.endswith("weder nach Geschlecht noch als Zeitreihe aus.")
    limits = " ".join((chapters / "grenzen.qmd").read_text("utf-8").split())
    open_points = " ".join((chapters / "unklarheiten.qmd").read_text("utf-8").split())
    assert wording in limits
    assert wording in open_points
    assert "Mehr Erwerbsarbeit der Mütter schwächt die Wirkung der Gutschriften" in open_points
    assert "ohne amtliche Verteilung der Einkommen nicht beziffern" in open_points


def test_chart_shows_the_credits_note_once_under_the_legend() -> None:
    layout = figure_dict()["layout"]
    notes = [item for item in layout["annotations"] if item["text"] == CREDITS_NOTE]
    assert len(notes) == 1
    note = notes[0]
    assert (note["xref"], note["yref"], note["xanchor"]) == ("paper", "paper", "left")
    assert note["yshift"] < 0 and not note["showarrow"]
    assert layout["margin"]["b"] > -note["yshift"]  # the bottom margin holds the note


# --------------------------------------------------------------------------------------
# Numbers for the text
# --------------------------------------------------------------------------------------


def variables() -> dict[str, str]:
    text = benefits_variables(all_results(), expenditure_comparison("base"), inputs("base"))
    lines = text.splitlines()
    assert lines[0] == "benefits:"
    pairs = [line.strip().split(": ", 1) for line in lines[1:]]
    return {key: value.strip('"') for key, value in pairs}


def test_variables_have_every_key_as_text() -> None:
    assert list(variables()) == VARIABLE_KEYS


def test_variables_come_from_the_base_run() -> None:
    values = variables()
    table = yearly()
    comparison = expenditure_comparison("base")
    assert values["calibration"] == format_number(inputs("base").at_start("pension_calibration"), 6)
    assert values["bsv_years"] == str(len(comparison)) == "15"
    assert values["bsv_within"] == str(int(comparison["within"].sum()))
    years = [int(year) for year in comparison["year"]]
    deviation = [float(share) for share in comparison["deviation"]]
    assert values["bsv_deviation_min"] == format_percent(min(deviation))
    assert values["bsv_deviation_min_year"] == str(years[deviation.index(min(deviation))])
    assert values["bsv_deviation_max"] == format_percent(max(deviation))
    assert values["bsv_deviation_max_year"] == str(years[deviation.index(max(deviation))])
    assert values["thirteenth_2026"] == format_number(value(table, "thirteenth_pension", 2026))
    assert values["no_entitlement_2026"] == format_number(
        value(table, "thirteenth_pension_no_entitlement", 2026) * 100, 1
    )
    peak = int(table.index[int(table["transition_supplements"].to_numpy().argmax())])
    assert values["supplement_max_year"] == str(peak)
    assert values["supplement_max"] == format_number(value(table, "transition_supplements", peak))


def test_variables_give_the_shares_of_the_pensions() -> None:
    values = variables()
    table = yearly()
    switzerland = (
        table["old_age_pensioners_switzerland_men"] + table["old_age_pensioners_switzerland_women"]
    )
    full = table.loc[2025, "pensions_scale_44_switzerland"] / switzerland[2025]
    assert values["full_pension_share_switzerland"] == format_number(float(full) * 100, 1)
    others = value(table, "survivor_pensions", 2025) + value(table, "child_pensions", 2025)
    share = others / value(table, "ordinary_pensions", 2025)
    assert values["survivor_child_share_2025"] == format_number(share * 100, 1)


def test_variables_use_the_swiss_format() -> None:
    values = variables()
    assert "," in values["calibration"] and len(values["calibration"].split(",")[1]) == 6
    assert values["bsv_deviation_min"][0] in "+−" and values["bsv_deviation_min"].endswith(" %")
    for name in ("no_entitlement_2026", "survivor_child_share_2025"):
        assert "%" not in values[name] and len(values[name].split(",")[1]) == 1
    assert "’" in values["thirteenth_2026"]


def chapter_texts() -> str:
    """The text of every chapter (``docs/**/*.qmd``) and of the README."""
    files = [*sorted(paths.DOCS_DIR.rglob("*.qmd")), paths.REPO_ROOT / "README.md"]
    return "\n".join(file.read_text(encoding="utf-8") for file in files)


def test_every_variable_of_module_c_is_used_in_a_chapter() -> None:
    text = chapter_texts()
    unused = [
        key for key in variables() if not re.search(rf"var\s+benefits\.{key}(?![A-Za-z0-9_])", text)
    ]
    assert unused == []


# --------------------------------------------------------------------------------------
# build-docs
# --------------------------------------------------------------------------------------


class BuiltDocs(NamedTuple):
    """Result of one ``build_docs`` run in a temporary folder."""

    generated: Path
    variables: Path
    written: list[Path]

    def text(self, name: str) -> str:
        return (self.generated / name).read_text(encoding="utf-8")


@pytest.fixture(scope="module")
def built_docs(tmp_path_factory: pytest.TempPathFactory) -> BuiltDocs:
    folder = tmp_path_factory.mktemp("docs")
    variables_file = folder / "_variables.yml"
    written = build_docs(folder / "_generated", variables_file)
    return BuiltDocs(folder / "_generated", variables_file, written)


def test_build_docs_writes_the_files_of_module_c(built_docs: BuiltDocs) -> None:
    assert {path.name for path in built_docs.written} >= NEW_FILES
    for name in NEW_FILES - {"benefits-expenditure.md"}:
        text = built_docs.text(name)
        assert text.startswith("| ") and "<br>" not in text, name
    chart = built_docs.text("benefits-expenditure.md")
    assert chart.startswith("```{=html}") and 'id="benefits-expenditure"' in chart
    assert CREDITS_NOTE in chart
    text = built_docs.variables.read_text(encoding="utf-8")
    assert "\nbenefits:\n" in text
    block = text.split("\nbenefits:\n")[1]
    assert all(f"  {key}: " in block for key in VARIABLE_KEYS)


# --------------------------------------------------------------------------------------
# Years and empty values in the generated tables
# --------------------------------------------------------------------------------------


@cache
def base_parameter_set() -> ParameterSet:
    return load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))


def table_row(text: str, parameter_id: str) -> list[str]:
    """The cells of the row of a parameter in a generated table."""
    line = next(line for line in text.splitlines() if f"(`{parameter_id}`)" in line)
    return line[2:-2].split(" | ")


def year_of(spec: ValueSpec) -> str:
    """The year of a parameter in years, as whole number text."""
    assert not isinstance(spec, dict)
    return str(int(spec))


def year_parameters() -> list[str]:
    parameters = base_parameter_set().parameters.values()
    return [parameter.id for parameter in parameters if parameter.unit in YEAR_UNITS]


def test_the_model_has_parameters_in_years() -> None:
    assert "pension_trend_last_year" in year_parameters()


def test_assumptions_write_a_year_without_thousands_separator(built_docs: BuiltDocs) -> None:
    text = built_docs.text("assumptions.md")
    parameter = base_parameter_set().parameters["pension_trend_last_year"]
    # the table of all assumptions names them by their label; the identifiers stand in the appendix
    line = next(line for line in text.splitlines() if line.startswith(f"| {parameter.label} | "))
    cells = line[2:-2].split(" | ")
    assert cells[1] == year_of(parameter.base_spec)
    assert "’" not in "".join(cells[1:3])


def test_parameter_table_writes_years_and_the_slider_range_without_separator(
    built_docs: BuiltDocs,
) -> None:
    text = built_docs.text("parameters-base.md")
    for parameter_id in year_parameters():
        parameter = base_parameter_set().parameters[parameter_id]
        cells = table_row(text, parameter_id)
        assert cells[2] == year_of(parameter.base_spec)
        if parameter.slider is None:  # law of the base year (decision Q-2.10)
            assert cells[6] == "fest (Recht des Basisjahres)"
        else:
            low, high = int(parameter.slider.min), int(parameter.slider.max)
            assert cells[6] == f"{low}–{high}, {int(parameter.slider.step)}"
        assert "’" not in "".join(cells[2:7])


def test_a_table_of_2025_shows_an_empty_value_as_a_dash() -> None:
    column = "thirteenth_pension_no_entitlement"
    assert np.isnan(value(yearly(), column, 2025))  # no 13th pension in 2025
    text = yearly_results_table(
        all_results(), {column: "Anteil ohne Anspruch"}, 3, OFFICIAL_UNTIL, "Entscheid C-5.3"
    )
    rows = rows_of(text)
    first = next(row for row in rows if row[:2] == ["Basis", "2025"])
    later = next(row for row in rows if row[:2] == ["Basis", "2040"])
    assert first[2] == "–"
    assert later[2] == format_number(value(yearly(), column, 2040), 3) != "–"
    assert "nan" not in text.lower()


def test_the_results_table_with_the_year_2025_has_no_nan() -> None:
    text = benefits_results_table(all_results())
    assert "2025" in text and "nan" not in text.lower()


def test_an_empty_parameter_value_is_written_as_a_dash() -> None:
    assert format_plain(float("nan")) == "–"
    assert format_plain(2040) == "2040"
