"""Auftrag 111: Wirkung des Referenzalters 66 geprüft, zerlegt und mit dem Bundesrat abgeglichen.

Entscheid C-1.4. Die Tests zeigen: (1) Die Wirkung setzt sich ohne Rest aus fünf Teilen zusammen. (2) Eine
Handrechnung (ein Jahrgang mal Neurente, zusätzliche Vollzeitstellen mal Einkommen) trifft das Modell. (3) Das Modell
trifft mit den Voreinstellungen (Weitergabe 1 beim Bezug und 0,5 beim Erwerb, Vorbezug ab 63, Kürzung 6,8 Prozent je Jahr) die
Reihe des BSV vom Mai 2026 und mit der Annahme des Bundes von 2022 (0,66 für beides) Tabelle 5 der Botschaft zur
Renteninitiative, ohne an die Zahlen angepasst zu sein, und die Frauen von AHV 21 mit den Annahmen, die das BSV damals traf.
Verglichen wird in der Zählweise des Bundes, der Dezember für das ganze Jahr (Entscheid C-5.8). (4) Die Weitergabe, das
Mindestalter des Vorbezugs und die Kürzung verändern den Basisfall nicht. (5) Der Knopf «Rentenalter 66» steigt
stufenweise. (6) Die Empfindlichkeit gegenüber dem Satz der Kürzung (Gesetz 6,8, neutral 4,0, keine) und gegenüber dem ersten
Alter der Verschiebung der Erwerbsquoten ist ausgewiesen.
"""

from __future__ import annotations

import functools
import itertools
from dataclasses import replace
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths, web_export
from ahv_model.benefits.pension_level import early_drawing_reduction
from ahv_model.benefits.pensioners import early_share, take_up_rate
from ahv_model.model import Results, load_inputs, run
from ahv_model.reference_age import (
    behavioural_reference_ages,
    claiming_reference_ages,
    early_drawing_extension,
)
from ahv_model.reference_age_effect import (
    BSV_AGE_ABOVE_65,
    BSV_RESULT_GAIN,
    DRAFT_REDUCTION_RATE,
    FEDERAL_COUNCIL_AHV21_WOMEN,
    FEDERAL_COUNCIL_INITIATIVE,
    LOW_INCOME_REDUCTION_RATE,
    NEUTRAL_REDUCTION_RATE,
    PARTS,
    STAGED_FULL,
    check_parts,
    cohort_saving,
    compare_with_federal_council,
    compare_with_the_bsv,
    cumulative_parts,
    effect_in_prices_of_2022,
    effect_without_thirteenth_pension,
    expenditure_parts,
    extra_contributions,
    fund_floor,
    fund_parts,
    initiative_path,
    price_ratio_2025_over_2022,
    run_paths,
    run_settings,
    staged_reform,
    start_age_shift,
    with_rate_of_the_reform,
)
from ahv_model.yaml_io import read_yaml
from tests.helpers import load_script

PASS_THROUGH = "reference_age_pass_through"
PASS_THROUGH_LABOUR = "reference_age_pass_through_labour"
MINIMUM_AGE_SHIFT = "early_withdrawal_minimum_age_shift"
UPPER = {PASS_THROUGH: 1.0, PASS_THROUGH_LABOUR: 1.0, MINIMUM_AGE_SHIFT: 1.0}
"""Die obere Grenze: alle beziehen und arbeiten ein ganzes Jahr später, das Mindestalter des Vorbezugs wandert mit."""
UPPER_PATHS = {"pass_through": 1.0, "pass_through_labour": 1.0, "minimum_age_shift": 1.0}
OF_2022 = {"pass_through": 0.66, "pass_through_labour": 0.66}
"""Die Annahme des Bundes von 2022 (Ecoplan). Seit Mai 2026 rechnet das BSV mit 1 beim Bezug und 0,5 beim Erwerb."""
FEDERAL_CONTRIBUTION_RATE = 0.202
LAW = ("reference_age_men", "reference_age_women")


def now() -> Results:
    """Referenzalter 66 sofort ab 2026 (der frühere Knopf), obere Grenze: alle gehen später."""
    return run_settings({**{name: staged_reform(66.0, 2026, None) for name in LAW}, **UPPER})


def base() -> Results:
    return run_settings({})


def button_settings() -> dict[str, Any]:
    """Die Einstellungen des Knopfes «Rentenalter 66», wie die Webseite sie sendet."""
    listed = read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]
    example = next(entry for entry in listed if entry["id"] == "referenzalter_66")
    return web_export.site_settings(example["values"])


@functools.cache
def counted() -> Results:
    """Der Basisfall in der Zählweise des Bundes: der Dezember für das ganze Jahr (Entscheid C-5.8)."""
    return run_paths(count_of_the_bsv=True)


def initiative(**arguments: float) -> dict[int, dict[str, float]]:
    """Das Modell im Zeitplan der Renteninitiative neben Tabelle 5 der Botschaft, 2030 und 2032, gleich gezählt."""
    path = initiative_path()
    reform = run_paths(path, path, count_of_the_bsv=True, **arguments)
    rows = compare_with_federal_council(counted(), reform, FEDERAL_COUNCIL_INITIATIVE, (2030, 2032))
    return {int(row["year"]): row for row in rows}


def step_of_the_bsv(**arguments: float) -> pd.DataFrame:
    """Referenzalter 66 sofort ab 2030 neben der Reihe des BSV vom Mai 2026, gleich gezählt."""
    path = {2026: 65.0, 2030: 66.0}
    return compare_with_the_bsv(
        counted(), run_paths(path, path, count_of_the_bsv=True, **arguments)
    )


def full_time_equivalents(results: Results, year: int) -> float:
    yearly = results.yearly
    return float(
        yearly["labour_force_fte_men"].loc[year] + yearly["labour_force_fte_women"].loc[year]
    )


# ---- 1. die Zerlegung summiert sich -------------------------------------------------------------


@pytest.mark.parametrize("name", ["now", "button_upper", "button"])
def test_the_five_parts_add_up_to_the_effect_on_the_fund_to_the_last_year(name: str) -> None:
    results = {
        "now": now(),
        "button_upper": run_settings({**button_settings(), **UPPER}),
        "button": run_settings(button_settings()),
    }
    gap = check_parts(base().yearly, results[name].yearly)
    assert gap < 1e-9


def test_the_cumulative_parts_equal_the_change_of_the_fund_in_million_francs() -> None:
    b, r = base().yearly, now().yearly
    cumulative = cumulative_parts(fund_parts(b, r))
    change = r["fund"] - b["fund"]
    assert cumulative["operating_result"].loc[2100] == pytest.approx(change.loc[2100], rel=1e-9)
    assert list(cumulative.columns[:5]) == list(PARTS)


def test_the_items_of_the_expenditure_add_up_to_the_change_of_the_expenditure() -> None:
    b, r = base().yearly, now().yearly
    items = expenditure_parts(b, r)
    total = r["expenditure"] - b["expenditure"]
    assert np.allclose(items.sum(axis=1), total, rtol=0, atol=1e-6)


def test_the_federal_contribution_is_20_2_percent_of_the_saving_in_every_year() -> None:
    b, r = base().yearly, now().yearly
    federal = (r["federal_contribution"] - b["federal_contribution"]).iloc[1:]
    expenditure = (r["expenditure"] - b["expenditure"]).iloc[1:]
    assert np.allclose(federal, FEDERAL_CONTRIBUTION_RATE * expenditure, rtol=1e-9, atol=1e-6)


def test_the_interest_part_is_a_return_on_the_higher_fund() -> None:
    """Zinsen: Ertrag auf dem Mehr des Fonds; ohne höheren Fonds gibt es keine (erstes Jahr gleich null)."""
    parts = fund_parts(base().yearly, now().yearly)
    assert parts["interest"].loc[2026] == pytest.approx(
        0.0, abs=0.05 * abs(parts["pensions"].loc[2026])
    )
    assert parts["interest"].loc[2070] > 5 * abs(parts["contributions"].loc[2070])


# ---- 2. das Defizit des Basisfalls und die Ersparnis eines Jahrgangs ------------------------------


def test_the_saving_of_one_cohort_is_a_stable_share_of_the_expenditure() -> None:
    """Ein Jahr Referenzalter spart in jedem Jahr 3,5 bis 5,5 Prozent der Ausgaben, auch wenn die Bevölkerung altert."""
    b, r = base().yearly, now().yearly
    share = 100 * (b["expenditure"] - r["expenditure"]) / b["expenditure"]
    assert share.loc[2030:2130].between(3.5, 5.5).all()


def test_the_deficit_of_the_base_case_is_small_against_the_expenditure_until_2080() -> None:
    share = base().yearly["pay_as_you_go_share"]
    assert share.loc[2026:2080].between(-6.5, -1.0).all()
    assert share.loc[2100] > 0


def test_the_saving_of_one_cohort_is_of_the_size_of_the_deficit() -> None:
    """Verhältnis Ersparnis zu Defizit zwischen 0,65 und 2,5 in jedem Jahr von 2027 bis 2080. Im ersten Jahr 2026 zeigt das
    Mittel zweier Jahresenden nur die Hälfte der Ersparnis (Entscheid C-5.8)."""
    b, r = base().yearly, now().yearly
    saving = 100 * (b["expenditure"] - r["expenditure"]) / b["expenditure"]
    ratio = (saving / -b["pay_as_you_go_share"]).loc[2027:2080]
    assert ratio.between(0.65, 2.5).all()


def test_the_population_does_not_change_with_the_reference_age() -> None:
    b, r = base().yearly, now().yearly
    for column in ("population_total", "births", "deaths", "population_65_plus"):
        assert r[column].equals(b[column]), (
            column
        )  # births and deaths have no value in the base year


# ---- 3. Handrechnungen --------------------------------------------------------------------------


@pytest.mark.parametrize("year", [2030, 2040])
def test_one_cohort_times_the_new_pension_meets_the_saving_of_the_old_age_pensions(
    year: int,
) -> None:
    """Toleranz 6 Prozent: Die Handrechnung nimmt eine feste Bezugsquote und die Neurente für alle Alter. Sie kennt die
    spätere Kürzung der Ehemänner nicht (Entscheid C-3.12), darum ist diese im Vergleich aus. Mit ihr spart das Modell weniger."""
    parameters = load_inputs("base")
    ones = np.ones(len(parameters.years))
    law = {**parameters.values, "couple_cut_follows_wife": 0 * ones}
    raised = {name: np.where(parameters.years >= 2026, 66.0, law[name]) for name in LAW}
    reform = {**law, **raised, **{name: ones for name in UPPER}}

    def saving(before: Results, after: Results) -> float:
        column = "old_age_pensions_switzerland"
        return float(before.yearly[column].loc[year] - after.yearly[column].loc[year])

    hand = cohort_saving(base(), year)["total"]
    apart = saving(*(run(replace(parameters, values=values)) for values in (law, reform)))
    assert hand == pytest.approx(apart, rel=0.06)
    assert saving(base(), now()) < apart


@pytest.mark.parametrize("year", [2030, 2040])
def test_the_extra_full_time_equivalents_times_the_income_meet_the_extra_contributions(
    year: int,
) -> None:
    """Toleranz 12 Prozent: Die Handrechnung lässt den Freibetrag der arbeitenden Rentnerinnen und Rentner weg."""
    hand = extra_contributions(base(), year)["contributions"]
    model = float(
        now().yearly["contributions"].loc[year] - base().yearly["contributions"].loc[year]
    )
    assert hand == pytest.approx(model, rel=0.12)


def test_the_extra_workers_move_only_the_cohorts_that_the_reform_reaches() -> None:
    """2030 arbeiten Männer bis zum Alter 69 und Frauen bis 66 mehr (Jahrgänge ab 2026 und ab 1964)."""
    b, r = base(), now()
    position = list(b.yearly.index).index(2030)
    first_age = b.labour.first_age
    more = r.labour.participation[position] - b.labour.participation[position]
    men_ages = np.flatnonzero(more[0] > 1e-9) + first_age
    women_ages = np.flatnonzero(more[1] > 1e-9) + first_age
    assert men_ages.max() == 65 + 2030 - 2026
    assert women_ages.max() == 65 + 2030 - 2029


# ---- 4. Abgleich mit dem Bundesrat -------------------------------------------------------------


def test_the_price_ratio_is_the_one_of_the_yearly_inflation_of_the_federal_statistics() -> None:
    assert price_ratio_2025_over_2022() == pytest.approx(1.021 * 1.011 * 1.002, rel=1e-12)


def women_of_ahv_21(**arguments: float) -> Results:
    """Ein ganzes Jahr der Frauen ab 2026: Referenzalter 66 statt 65, in der Zählweise des Bundes."""
    return run_paths(None, {2026: 66.0}, count_of_the_bsv=True, **arguments)


def test_the_model_meets_the_figure_of_the_federal_council_for_the_women_of_ahv_21() -> None:
    """Ein ganzes Jahr der Frauen 2030: Bund 1230 Mio. Fr. ohne 13. Altersrente, die es 2022 nicht gab.

    Der Bund bucht den leichteren Vorbezug in einer eigenen Spalte und zählt den Dezember für das ganze Jahr. Gleich
    gezählt wandert das Fenster des Vorbezugs mit, und alle gehen später: Das Modell spart 94 Prozent (Toleranz 8). Die
    Zahl prüft die spätere Kürzung der Ehemänner nicht (Entscheid C-3.12), ohne sie wären es 105 Prozent.
    """
    official = FEDERAL_COUNCIL_AHV21_WOMEN[2030]["expenditure"]
    b, r = counted().yearly, women_of_ahv_21(**UPPER_PATHS).yearly
    saved = effect_without_thirteenth_pension(b, r, "expenditure", 2030)
    assert saved / official == pytest.approx(0.94, abs=0.08)


def test_the_contributions_of_the_women_of_ahv_21_meet_the_federal_council_with_two_thirds() -> (
    None
):
    """Die Beiträge der Frauen: Bund 204 Mio. Fr. Mit der Annahme von 2022 (0,66) trifft sie das Modell auf 6 Prozent, mit 1
    liegt es 38 Prozent darüber und mit der Voreinstellung (0,5) 27 Prozent darunter."""
    official = FEDERAL_COUNCIL_AHV21_WOMEN[2030]["contributions"]

    def ratio(**arguments: float) -> float:
        reform = women_of_ahv_21(**arguments).yearly
        return effect_in_prices_of_2022(counted().yearly, reform, "contributions", 2030) / official

    assert ratio(**OF_2022) == pytest.approx(0.94, abs=0.1)
    assert ratio(**UPPER_PATHS) == pytest.approx(1.38, abs=0.1)
    assert ratio() == pytest.approx(0.73, abs=0.1)


def test_the_defaults_meet_the_series_of_the_bsv_of_2026() -> None:
    """Ein Jahr mehr für alle ab 2030 (BSV, Mai 2026, Grafiken G.2 und G.4): Ersparnis und Beiträge auf 10 Prozent in jedem
    Jahr ab 2032 und auf 3 Prozent über 2030 bis 2040. Mit der Annahme von 2022 fehlt rund ein Viertel der
    Ersparnis, und die Beiträge sind rund ein Viertel zu hoch."""
    step, before = step_of_the_bsv(), step_of_the_bsv(**OF_2022)
    for item in ("saving", "contributions"):
        ratio = step[f"model_{item}"] / step[f"bsv_{item}"]
        assert ratio.loc[2032:].between(0.9, 1.1).all(), ratio
        whole = step[f"model_{item}"].sum() / step[f"bsv_{item}"].sum()
        assert whole == pytest.approx(1.0, abs=0.03), item
    assert before["model_saving"].sum() / before["bsv_saving"].sum() < 0.85
    assert before["model_contributions"].sum() / before["bsv_contributions"].sum() > 1.2


def test_the_series_of_the_bsv_adds_up_to_the_number_in_its_text() -> None:
    """«Im Jahresdurchschnitt von 2030-2040 … etwas mehr als 2,8 Milliarden Franken» (S. 10): Probe der abgelesenen Werte."""
    step = step_of_the_bsv()
    assert (step["bsv_saving"] + step["bsv_contributions"]).mean() == pytest.approx(2833, abs=10)


def test_the_shares_of_2022_meet_table_5_of_the_federal_council() -> None:
    """Mit der Annahme des Bundes von 2022 (0,66), dem Mindestalter und der Kürzung des Gesetzes: Ausgaben ohne 13.
    Altersrente auf 10 Prozent, nichts angepasst. Die Beiträge liegen 2032 auf 25 und 2030 auf 60 Prozent genau, weil das Modell
    die Erwerbsquoten ganzer Jahrgänge ab 55 Jahren schon vor dem Referenzalter verschiebt (Entscheid B-2.2). Die neue
    Voreinstellung spart rund die Hälfte mehr, weil das BSV seit 2026 anders rechnet."""
    rows, default = initiative(**OF_2022), initiative()
    for year in (2030, 2032):
        assert rows[year]["ratio_expenditure_without_13th"] == pytest.approx(1.0, abs=0.10)
        assert rows[year]["ratio_expenditure"] < 1.2
        assert 1.35 < default[year]["ratio_expenditure_without_13th"] < 1.6
    assert rows[2032]["ratio_contributions"] == pytest.approx(1.0, abs=0.25)
    assert rows[2030]["ratio_contributions"] == pytest.approx(1.0, abs=0.60)


def test_every_step_to_table_5_comes_from_the_law_or_a_source() -> None:
    """Weitergabe des Bundes von 2022, Vorbezug ab 63 (Mindestalter bleibt), Kürzung. Die Richtung jedes Schritts ist die der
    Sache. Die letzte Zeile ist die Voreinstellung. Verglichen wird auf 8 Prozent genau. Einen Wert verfehlt das Modell seit dem 23.
    Dezember 2026 knapp: Mit der Weitergabe allein liegt es 2030 8,8 Prozent über dem Bund, weil Vorbezüger mit 65 Jahren nicht
    mehr die mittlere Rente ihres Jahrgangs bekommen (Entscheid C-1.7, Punkt 6)."""
    steps = load_script("rentenalter66").STEPS
    ratios = [
        [row["ratio_expenditure_without_13th"] for row in initiative(**arguments).values()]
        for _, arguments in steps
    ]
    everybody, share, window, cut, default = ratios
    assert all(1.4 < value < 1.75 for value in everybody)
    for later, value in ((share[1:], 1.0), (window, 0.9), (cut, 1.045)):
        assert later == pytest.approx([value] * len(later), abs=0.08)
    assert share[0] == pytest.approx(1.088, abs=0.005)  # verfehlt: mehr als 8 Prozent über dem Bund
    for before, after in zip(everybody, share, strict=True):
        assert after < before - 0.4  # die Weitergabe schliesst den grössten Teil der Lücke
    for before, after in zip(share, window, strict=True):
        assert after < before  # ein längeres Fenster des Vorbezugs kostet
    for before, after in zip(window, cut, strict=True):
        assert after > before  # die Kürzung spart
    assert steps[-1][1] == {}
    assert min(default) > max(cut)


@pytest.mark.parametrize(
    ("arguments", "low", "high", "missed"),
    [
        ({**OF_2022, "reduction_rate": NEUTRAL_REDUCTION_RATE}, 1.0, 1.15, {2030: 1.159}),
        (OF_2022, 1.05, 1.25, {}),
        ({}, 1.2, 1.5, {}),
    ],
    ids=["Annahme von 2022, neutrale Kürzung", "Annahme von 2022", "Voreinstellung"],
)
def test_the_pay_as_you_go_result_meets_the_report_of_the_bsv_to_2040(
    arguments: dict[str, float], low: float, high: float, missed: dict[int, float]
) -> None:
    """Bericht des BSV an die SGK-N von 2023: Umlageergebnis mit und ohne Renteninitiative, 2030 bis 2040, ohne 13.
    Altersrente. Er nahm 0,66 und angepasste Kürzungssätze an, damit liegt das Modell 8 bis 16 Prozent darüber. Die Schwelle von 15
    Prozent verfehlt es im ersten Jahr knapp, seit Vorbezüger mit 65 Jahren gekürzt sind (Entscheid C-1.7, Punkt 6)."""
    path = initiative_path(long=True)
    reform = run_paths(path, path, count_of_the_bsv=True, **arguments)
    for year in BSV_AGE_ABOVE_65:
        model = effect_without_thirteenth_pension(
            counted().yearly, reform.yearly, "pay_as_you_go_result", year
        )
        ratio = model / BSV_RESULT_GAIN[year]
        if year in missed:
            assert ratio == pytest.approx(missed[year], abs=0.005) and ratio > high, year
        else:
            assert low < ratio < high, (year, model, BSV_RESULT_GAIN[year])


def test_the_extra_workers_of_the_initiative_are_in_the_range_of_ecoplan() -> None:
    """Ecoplan, Szenario «Zentral» und seine Grenzen: 36 000 bis 90 000 Vollzeitstellen mehr im Jahr 2033."""
    path = initiative_path()
    for arguments in ({}, OF_2022, UPPER_PATHS):
        extra = full_time_equivalents(
            run_paths(path, path, count_of_the_bsv=False, **arguments), 2033
        ) - (full_time_equivalents(base(), 2033))
        assert 36_000 <= extra <= 90_000, (arguments, extra)


def test_the_age_path_of_the_report_is_the_one_the_model_runs() -> None:
    long = initiative_path(long=True)
    reform = run_paths(long, long)
    for year, above in BSV_AGE_ABOVE_65.items():
        position = list(reform.yearly.index).index(year)
        assert reform.benefits.reference_age[position, 0, 65] == pytest.approx(65 + above, abs=1e-9)


# ---- 5. das Verhalten, das Fenster des Vorbezugs und die Kürzung ---------------------------------------


def test_a_pass_through_of_one_leaves_the_array_of_the_law_exactly() -> None:
    rng = np.random.default_rng(1)
    current = np.full((5, 2, 8), 65.0)
    legal = current + rng.uniform(0, 3, size=current.shape)
    result = behavioural_reference_ages(legal, current, np.ones(5))
    assert result is not legal
    assert np.array_equal(result, legal)


def test_a_pass_through_between_zero_and_one_moves_the_reference_age_by_that_share() -> None:
    current = np.full((3, 2, 4), 65.0)
    legal = np.full((3, 2, 4), 66.0)
    result = behavioural_reference_ages(legal, current, np.array([0.0, 0.5, 0.66]))
    assert np.allclose(result[:, 0, 0], [65.0, 65.5, 65.66])


def test_the_window_of_early_drawing_grows_by_the_part_of_the_rise_that_the_minimum_age_does_not_follow() -> (
    None
):
    """Das Gesetz nennt das Mindestalter als Zahl (63): Es bleibt, das Fenster wird länger; ohne Erhöhung ist es 0."""
    current = np.full((3, 2, 4), 65.0)
    legal = current + np.array([0.0, 0.5, 1.0])[:, None, None]
    behaviour = behavioural_reference_ages(legal, current, np.full(3, 0.66))
    for shift, expected in (
        (0.0, [0.0, 0.33, 0.66]),
        (0.66, [0.0, 0.0, 0.0]),
        (1.0, [0.0, -0.17, -0.34]),
    ):
        claiming = claiming_reference_ages(behaviour, legal, current, np.full(3, shift), 2.0)
        assert np.array_equal(claiming, behaviour)  # das Mindestalter bindet nicht
        extension = early_drawing_extension(claiming, legal, current, np.full(3, shift), 2.0)
        assert np.allclose(extension[:, 0, 0], expected), shift


def test_nobody_claims_before_the_earliest_age_the_law_allows() -> None:
    """Niemand folgt der Erhöhung um 3 Jahre, das Mindestalter steigt mit (63 auf 66): Der Bezug beginnt mit 66."""
    current = np.full((1, 2, 4), 65.0)
    legal, shift = current + 3.0, np.ones(1)
    behaviour = behavioural_reference_ages(legal, current, np.zeros(1))
    claiming = claiming_reference_ages(behaviour, legal, current, shift, 2.0)
    assert np.allclose(claiming, 66.0)
    assert np.allclose(early_drawing_extension(claiming, legal, current, shift, 2.0), -2.0)


def test_a_lower_reference_age_is_claimed_in_full_and_the_window_of_early_drawing_shrinks() -> None:
    """Entscheid C-1.5: Die volle Rente steht ab dem tieferen Alter zu; das Mindestalter 63 bleibt (Art. 40 AHVG)."""
    current = np.full((3, 2, 4), 65.0)
    legal = current - np.array([1.0, 2.0, 5.0])[:, None, None]
    behaviour = behavioural_reference_ages(legal, current, np.full(3, 0.66))
    claiming = claiming_reference_ages(behaviour, legal, current, np.zeros(3), 2.0)
    assert np.array_equal(claiming, legal)
    extension = early_drawing_extension(claiming, legal, current, np.zeros(3), 2.0)
    assert np.allclose(extension[:, 0, 0], [-1.0, -2.0, -2.0])  # höchstens geschlossen


def test_a_longer_window_gives_the_rate_of_early_drawing_where_the_old_window_gives_nothing() -> (
    None
):
    results = base()
    profile, first = results.benefits.take_up_profile, results.benefits.first_offset
    early = profile[:, 1]
    offset = np.broadcast_to(
        np.array([-4.0, -3.0, -2.0, -1.5, -1.0, -0.5, 0.0, 1.0, 5.0]), (1, 2, 9)
    )
    plain = take_up_rate(profile, first, offset)
    longer = take_up_rate(profile, first, offset, np.full(offset.shape, 1.0))
    assert np.allclose(plain[0, :, 1], 0.0)  # drei Jahre vor dem Referenzalter: kein Vorbezug
    assert np.allclose(longer[0, :, 1], early)  # mit dem längeren Fenster schon
    assert np.allclose(longer[0, :, 2:5], early[:, None])  # im Fenster gilt der Satz des Vorbezugs
    assert (longer[0, :, 0] == 0.0).all()
    assert np.array_equal(
        longer[..., 6:], plain[..., 6:]
    )  # ab dem Referenzalter ändert sich nichts


def test_no_extension_leaves_the_take_up_to_the_last_bit() -> None:
    results = base()
    profile, first = results.benefits.take_up_profile, results.benefits.first_offset
    offset = np.random.default_rng(2).uniform(-5, 10, size=(7, 2, 30))
    plain = take_up_rate(profile, first, offset)
    assert np.array_equal(take_up_rate(profile, first, offset, np.zeros(offset.shape)), plain)
    assert np.array_equal(take_up_rate(profile, first, offset, None), plain)


def test_the_cut_of_early_drawing_is_the_rate_times_the_years_before_the_reference_age() -> None:
    rate = np.array([0.068, 0.068])
    wedge = np.array([[0.34, 0.34], [0.0, 0.0]])
    extension = np.array([[0.66, 0.66], [0.0, 0.0]])
    share = np.array([0.15, 0.20])
    cut = early_drawing_reduction(rate, wedge, extension, share)
    assert cut[0] == pytest.approx(0.068 * (0.34 + share * 0.66 / 2), rel=1e-12)
    assert not cut[1].any()  # ohne Erhöhung des Referenzalters keine zusätzliche Kürzung


@pytest.mark.parametrize("share", [0.66, 1.0], ids=["Annahme von 2022", "Voreinstellung"])
def test_the_new_pensions_of_a_cohort_with_a_higher_reference_age_are_cut_by_the_rate_times_the_years(
    share: float,
) -> None:
    """Referenzalter 66 sofort, Weitergabe w beim Bezug: Alle beziehen im Mittel 1 − w Jahre vor dem Referenzalter, die
    Vorbezügerinnen w Jahre länger als bisher. Ihre Rente ist vor der Kürzung 0,861 der Neurente (Entscheid C-1.7).
    Bei den Männern kommt dazu, dass die Kürzung als Ehemann später kommt (Entscheid C-3.12)."""
    b = base()
    reform = run_settings(
        {**{name: staged_reform(66.0, 2026, None) for name in LAW}, PASS_THROUGH: share}
    )
    omega = early_share(b.benefits.take_up_profile, b.benefits.first_offset)
    cut = 0.068 * (1 - share + 0.8614 * omega * share)
    ratio = {
        sex: float(reform.yearly[f"new_pension_level_{sex}"][2040])
        / float(b.yearly[f"new_pension_level_{sex}"][2040])
        for sex in ("men", "women")
    }
    assert ratio["women"] == pytest.approx(1 - cut[1], rel=1e-5)
    assert ratio["men"] > 1 - cut[0]


def test_a_cut_of_zero_and_a_pass_through_of_one_with_a_following_window_cut_nothing() -> None:
    """Wer genau im Referenzalter bezieht und das Mindestalter mitwandert, wird nicht gekürzt."""
    upper = now().yearly
    b = base().yearly
    assert np.array_equal(upper["new_pension_level_women"], b["new_pension_level_women"])


@pytest.mark.parametrize("share", [0.0, 0.3, 1.0])
@pytest.mark.parametrize("minimum_age_shift", [0.0, 0.5, 1.0])
def test_the_base_case_is_the_same_whatever_the_pass_through_and_the_minimum_age(
    share: float, minimum_age_shift: float
) -> None:
    settings = {
        PASS_THROUGH: share,
        PASS_THROUGH_LABOUR: share,
        MINIMUM_AGE_SHIFT: minimum_age_shift,
    }
    assert run_settings(settings).yearly.equals(base().yearly)


def test_the_rate_of_the_cut_costs_also_without_a_higher_reference_age() -> None:
    """Der Satz trifft jeden neuen Vorbezug (Entscheid C-1.7). Ohne höheres Referenzalter gilt er ab 2026: Ganz ohne
    Kürzung fehlen dem Fonds 2070 rund 17 Prozent einer Jahresausgabe. Der Satz des Gesetzes ändert nichts."""
    fund = run_paths(reduction_rate=0.0).yearly["fund_ratio"] - base().yearly["fund_ratio"]
    assert fund.loc[2025] == 0
    assert (fund.loc[2026:] < 0).all()
    assert fund.loc[2070] == pytest.approx(-17, abs=3)
    assert run_paths(reduction_rate=0.068).yearly.equals(base().yearly)


def test_another_rate_starts_with_the_reform() -> None:
    """Der Satz gilt ab dem ersten Jahr mit einem anderen Referenzalter, davor gilt das Gesetz."""
    law = load_inputs("base")
    for first in (2026, 2028, 2030):
        ages = np.where(law.years >= first, 65.5, 65.0)
        later = replace(law, values={**law.values, "reference_age_women": ages})
        rate = with_rate_of_the_reform(later, 0.04)["early_withdrawal_reduction_rate"]
        assert rate.tolist() == np.where(law.years >= first, 0.04, 0.068).tolist(), first


def test_a_pass_through_of_zero_changes_no_behaviour_only_the_law() -> None:
    """Ohne Weitergabe arbeiten und beziehen alle wie bisher. Nur das Gesetz folgt dem Referenzalter: Die
    Hinterlassenenrenten dauern länger, wer bis 66 arbeitet, hat bis dahin keinen Freibetrag (wenige Prozent der
    Beiträge, die eine Weitergabe von 1 bringt), und wer wie bisher mit 65 bezieht, bezieht ein Jahr vor dem
    Referenzalter und wird gekürzt."""
    zero = run_settings(
        {
            **{name: staged_reform(66.0, 2026, None) for name in LAW},
            PASS_THROUGH: 0.0,
            PASS_THROUGH_LABOUR: 0.0,
        }
    )
    b, z, full = base().yearly, zero.yearly, now().yearly
    for column in ("old_age_pensioners_switzerland_men", "old_age_pensioners_switzerland_women"):
        assert (z[column] == b[column]).all()
    assert (z["old_age_pensions_switzerland"] < b["old_age_pensions_switzerland"]).loc[2030:].all()
    assert (z["labour_force_fte_men"] == b["labour_force_fte_men"]).all()
    assert (z["survivor_pensions"].loc[2030:] > b["survivor_pensions"].loc[2030:]).all()
    extra = (z["contributions"] - b["contributions"]).loc[2030]
    assert 0 < extra < 0.15 * (full["contributions"] - b["contributions"]).loc[2030]


def test_two_thirds_act_between_nothing_and_everything_and_more_as_the_cut_builds_up() -> None:
    """Mit der Weitergabe 0,66 spart das Modell 2030 etwa zwei Drittel der oberen Grenze. Die lebenslange Kürzung gehört
    zu jedem neuen Jahrgang und baut sich im Bestand auf, darum steigt der Anteil mit den Jahren (2040 rund 90 Prozent)."""
    b = base().yearly
    full = now().yearly
    two_thirds = run_settings(
        {
            **{name: staged_reform(66.0, 2026, None) for name in LAW},
            PASS_THROUGH: 0.66,
            PASS_THROUGH_LABOUR: 0.66,
        }
    ).yearly
    part = {
        year: (b["expenditure"][year] - two_thirds["expenditure"][year])
        / (b["expenditure"][year] - full["expenditure"][year])
        for year in (2030, 2040)
    }
    assert 0.5 < part[2030] < 0.8, part
    assert part[2030] < part[2040] < 1.0, part


def test_the_start_of_the_pension_moves_by_nine_tenths_of_a_year_with_the_defaults() -> None:
    """Der Rentenbeginn rückt je Jahr Referenzalter um 0,9 Jahre: Wer vorbezieht, tut es weiter ab 63 und darum länger. Mit der
    Annahme von 2022 sind es 0,6 Jahre, an der oberen Grenze 1."""
    default = start_age_shift(base(), 1.0, 0.0)
    of_2022 = start_age_shift(base(), 0.66, 0.0)
    upper = start_age_shift(base(), 1.0, 1.0)
    for sex in ("men", "women"):
        assert 0.85 < default[sex] < 0.97, sex
        assert 0.55 < of_2022[sex] < 0.7, sex
        assert 0.9 < upper[sex] < 1.05, sex
        assert default[sex] < upper[sex], sex


def test_the_parameters_are_the_assumptions_of_the_bsv_and_the_law() -> None:
    parameters = web_export.inputs().parameter_set
    for name, value in ((PASS_THROUGH, 1.0), (PASS_THROUGH_LABOUR, 0.5)):
        share = parameters[name]
        assert share.kind == "assumption"
        assert share.value == value
        assert "bsv_hintergrund_referenzalter_2026" in {source.id for source in share.sources}
        assert share.slider is not None
        assert (share.slider.min, share.slider.max) == (0.0, 1.0)
    minimum = parameters[MINIMUM_AGE_SHIFT]
    assert minimum.kind == "official"
    assert minimum.value == 0.0
    assert minimum.slider is not None
    cut = parameters["early_withdrawal_reduction_rate"]
    assert cut.kind == "official"
    assert cut.value == 0.068
    assert cut.slider is not None  # die grösste Unsicherheit der langen Frist ist einstellbar
    assert (cut.slider.min, cut.slider.max) == (0.0, 0.1)


# ---- 6. der Knopf --------------------------------------------------------------------------------


def test_the_button_raises_the_reference_age_by_three_months_a_year_from_2030_to_66_in_2033() -> (
    None
):
    results = run_settings(button_settings())
    for sex in (0, 1):
        by_year = {
            year: float(
                results.benefits.reference_age[list(results.yearly.index).index(year), sex, 65]
            )
            for year in (2026, 2029, 2030, 2031, 2032, 2033, 2060)
        }
        if sex == 0:
            assert by_year == {
                2026: 65.0,
                2029: 65.0,
                2030: 65.25,
                2031: 65.5,
                2032: 65.75,
                2033: 66.0,
                2060: 66.0,
            }
        else:
            assert by_year[2033] == by_year[2060] == 66.0
            assert by_year[2029] == 65.0


def test_the_button_says_in_its_text_when_it_starts_and_what_it_assumes() -> None:
    texts = read_yaml(paths.REPO_ROOT / "web" / "texts" / "de" / "beispiele.yaml")["examples"]
    text = texts["referenzalter_66"]["text"]
    for placeholder in (
        "{start:reference_age_men}",
        "{schritt:reference_age_men}",
        "{erreicht:reference_age_men}",
    ):
        assert placeholder in text
    assert "{wert:reference_age_pass_through}" in text
    assert "{wert:reference_age_pass_through_labour}" in text
    assert "Vorbezug" in text
    assert "ab sofort" not in text


def test_the_button_is_slower_than_the_earlier_button_and_still_keeps_the_fund_up() -> None:
    button = run_settings(button_settings()).yearly
    earlier = now().yearly
    b = base().yearly
    assert button["fund_ratio"].loc[2040] < earlier["fund_ratio"].loc[2040]
    assert button["fund_ratio"].loc[2040] > b["fund_ratio"].loc[2040] + 20
    assert (button["fund"] > 0).all()


def test_the_button_is_the_default_and_the_card_shows_the_upper_limit_next_to_it() -> None:
    listed = read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]
    example = next(entry for entry in listed if entry["id"] == "referenzalter_66")
    parameters = web_export.inputs().parameter_set
    for name in (PASS_THROUGH, PASS_THROUGH_LABOUR):
        assert example["values"][name] == parameters[name].value
    assert (
        MINIMUM_AGE_SHIFT not in example["values"]
    )  # das Gesetz: das Mindestalter bleibt bei 63 Jahren
    assert {**example["values"], **example["upper"]}.items() >= UPPER.items()
    assert example["explain"]["year"] == 2040


# ---- 7. zusammen mit 45 Beitragsjahren -----------------------------------------------------------


def test_66_at_once_with_45_years_from_2030_is_66_alone() -> None:
    """Ab 2030 hat jeder Jahrgang, der 65 wird, 45 mögliche Beitragsjahre: Die Kürzung durch 45 Jahre bleibt aus.

    Gleich bis auf die Rundung der Bruchzahl 44/45 mal 45/44 (Toleranz 1e-12); Basis ist das Beispiel von C-3.9.
    """
    both = run_settings(
        {
            **{name: staged_reform(66.0, 2026, None) for name in LAW},
            **UPPER,
            "full_pension_contribution_years": staged_reform(45.0, 2030, None),
        }
    )
    pd.testing.assert_frame_equal(both.yearly, now().yearly, rtol=1e-12, atol=0)


def test_the_staged_66_with_45_years_cuts_only_the_new_pensions_of_the_cohorts_in_between() -> None:
    """Wer 2030 bis 2032 mit 65,25 bis 65,75 in Rente geht, hat höchstens 44,25 bis 44,75 Jahre; ab 2033 keine Kürzung."""
    only = run_settings(button_settings()).yearly
    both = run_settings(
        {**button_settings(), "full_pension_contribution_years": staged_reform(45.0, 2030, None)}
    ).yearly
    for column in ("new_pension_level_men", "new_pension_level_women"):
        filled = web_export.inputs().parameter_set["youth_years_fill_share"].value
        assert filled is not None
        cut = (1 - float(filled)) * (1 - 44.25 / 45)
        assert both[column].loc[2030] == pytest.approx(only[column].loc[2030] * (1 - cut), rel=1e-3)
        assert both[column].loc[2033] == pytest.approx(only[column].loc[2033], rel=1e-12)
    assert both["expenditure"].loc[2040] < only["expenditure"].loc[2040]
    assert both["fund_ratio"].loc[2040] - only["fund_ratio"].loc[2040] < 5


# ---- 8. Empfindlichkeit: die Kürzung und das erste Alter der Verschiebung --------------------------


def knob(**arguments: float) -> pd.DataFrame:
    """Der Knopf (66 ab 2033, ab 2030 in Schritten von drei Monaten) mit den Voreinstellungen und den gegebenen Änderungen."""
    path = load_script("rentenalter66").STAGED_PATH
    return run_paths(path, path, count_of_the_bsv=False, **arguments).yearly


def test_the_staged_path_of_the_sensitivity_is_the_button_of_the_website() -> None:
    pd.testing.assert_frame_equal(
        knob(), run_settings(button_settings()).yearly, rtol=1e-12, atol=0
    )


def test_the_rates_of_the_cut_are_the_law_and_the_sources() -> None:
    """6,8 Prozent: AHVV Art. 56bis Abs. 1, 2022, 2026 und am 1.1.2027 gleich; 4,0 Prozent: BBl 2019 6305, Tabelle 4-7;
    2,4 Prozent: um 40 Prozent tiefer (Art. 40a Abs. 3 AHVG), die tiefste Einkommensklasse des Vorentwurfs AHV 2030."""
    cut = web_export.inputs().parameter_set["early_withdrawal_reduction_rate"]
    assert cut.value is not None
    assert cut.value == 0.068
    cited = {ref.id for ref in cut.sources}
    assert {"ahvv_2026", "ahvv_2027", "ahvg_2026", "bbl_2019_6305"} <= cited
    assert "bsv_ahv2030_erlaeuternder_bericht_2026" in cited
    assert NEUTRAL_REDUCTION_RATE == 0.040
    assert pytest.approx(0.6 * NEUTRAL_REDUCTION_RATE) == LOW_INCOME_REDUCTION_RATE
    assert cut.value / NEUTRAL_REDUCTION_RATE == pytest.approx(1.7)
    # Vorentwurf AHV 2030: drei Sätze, Altersrenten vom Dezember 2025 nach Einkommen (T9.1 Total, T9.2 Total, T9.3 Total)
    low = (
        6224 + 13857 + 32967 + 68898 + 9466 + 27163 + 91689 + 165535 + 3587 + 16205 + 88252 + 251375
    )
    middle = 88757 + 134366 + 243615
    high = 59220 + 97391 + 66879 + 72240 + 120963 + 151077
    mean = (2.4 * low + 6.8 * middle + 7.5 * high) / (low + middle + high)
    assert pytest.approx(mean / 100, abs=5e-4) == DRAFT_REDUCTION_RATE


def test_each_lower_rate_of_the_cut_saves_less_and_the_difference_grows_with_the_years() -> None:
    """Fonds in Prozent einer Jahresausgabe: Die Kürzung nach Gesetz macht 2040 2 und 2070 29 Prozentpunkte aus, rund ein
    Siebtel der ganzen Wirkung des Knopfes. Kommt nur zwei Drittel der Erhöhung beim Bezug an, ist es viel mehr."""
    funds = {
        "law": knob()["fund_ratio"],
        "neutral": knob(reduction_rate=NEUTRAL_REDUCTION_RATE)["fund_ratio"],
        "low": knob(reduction_rate=LOW_INCOME_REDUCTION_RATE)["fund_ratio"],
        "none": knob(reduction_rate=0.0)["fund_ratio"],
    }
    for year in (2040, 2070, 2100):
        assert (
            funds["none"][year] < funds["low"][year] < funds["neutral"][year] < funds["law"][year]
        )
    spread = {year: funds["law"][year] - funds["none"][year] for year in (2040, 2070, 2100)}
    assert spread[2040] < 5 < spread[2070] < spread[2100]
    whole = funds["law"][2070] - base().yearly["fund_ratio"][2070]
    assert 0.1 < spread[2070] / whole < 0.2
    of_2022 = knob(**OF_2022)["fund_ratio"] - knob(**OF_2022, reduction_rate=0.0)["fund_ratio"]
    assert of_2022[2070] > 2 * spread[2070]


def test_table_5_does_not_tell_the_rates_of_the_cut_apart() -> None:
    """Tabelle 5 reicht bis 2032, die Kürzung baut sich erst mit den Jahrgängen auf: Die Ausgaben liegen mit jedem Satz
    bei 0,85 bis 1,1 des Bundes, mit seiner Annahme von 2022 und ohne die 13. Altersrente."""
    ratios = [
        row["ratio_expenditure_without_13th"]
        for rate in (None, NEUTRAL_REDUCTION_RATE, LOW_INCOME_REDUCTION_RATE, 0.0)
        for row in initiative(
            **OF_2022, **({} if rate is None else {"reduction_rate": rate})
        ).values()
    ]
    assert min(ratios) > 0.85 and max(ratios) < 1.1
    assert max(ratios) - min(ratios) < 0.2


def test_a_lifelong_cut_saves_more_than_one_year_later_in_the_long_run() -> None:
    """6,8 Prozent sind das 1,7fache einer Jahresrente (neutral wären 4,0 Prozent). Im Modell: Gehen alle wie bisher mit 65
    und sind gekürzt, liegen die Altersrenten in der Schweiz 2070 um 6,8 Prozent unter dem Basisfall, gehen alle ein Jahr
    später (ohne Kürzung), um 4,2 Prozent. 2040 ist es umgekehrt, weil die Kürzung sich erst mit den Jahrgängen aufbaut."""
    column = "old_age_pensions_switzerland"
    reference = base().yearly[column]
    nobody = {"pass_through": 0.0, "pass_through_labour": 0.0, "minimum_age_shift": 0.0}
    only_cut = 1 - knob(**nobody)[column] / reference
    one_year_later = 1 - knob(**UPPER_PATHS)[column] / reference
    assert only_cut[2070] == pytest.approx(0.068, abs=0.002)
    assert one_year_later[2070] == pytest.approx(0.042, abs=0.004)
    assert only_cut[2070] > 1.4 * one_year_later[2070]
    assert only_cut[2040] < one_year_later[2040]


def test_a_later_first_age_leaves_the_base_case_as_it_is() -> None:
    """Die Verschiebung ist null, solange das Referenzalter dem Recht folgt: Das erste Alter wirkt nur in einer Reform."""
    for age in (58.0, 62.0, 64.0):
        assert run_paths(first_shifting_age=age).yearly.equals(base().yearly)


def test_a_later_first_age_meets_the_first_year_and_misses_the_others() -> None:
    """Bekannte Grenze (Entscheid C-1.4): Im ersten Jahr liegen die zusätzlichen Beiträge 28 Prozent über dem BSV. Ein höheres erstes
    Alter senkt sie (62: 5 Prozent), dafür fehlen über 2030 bis 2040 14 Prozent. 55 trifft alle Jahre zusammen am besten."""
    rows = {}
    for age in (55.0, 58.0, 60.0, 62.0):
        step = step_of_the_bsv(first_shifting_age=age)
        model, official = step["model_contributions"], step["bsv_contributions"]
        rows[age] = (model[2030] / official[2030], model.sum() / official.sum())
    assert rows[55.0] == pytest.approx((1.28, 1.00), abs=0.03)
    assert rows[62.0] == pytest.approx((1.05, 0.86), abs=0.03)
    for earlier, later in itertools.pairwise(sorted(rows)):
        assert rows[later][0] < rows[earlier][0]
        assert rows[later][1] < rows[earlier][1]


def test_is_it_enough_the_fund_stays_above_zero_but_long_below_one_yearly_expenditure() -> None:
    """«Reicht das?» (Karte und Fragen-Seite): über null in jedem Jahr, aber bis 2079 unter dem Richtwert von Art. 107 Abs. 3
    AHVG. Mit dem neutralen Satz und ohne Kürzung dauert es länger; der Basisfall fällt unter null."""
    settings = button_settings()
    floors = {
        rate: fund_floor(run_settings(settings, reduction_rate=rate))
        for rate in (None, NEUTRAL_REDUCTION_RATE, 0.0)
    }
    assert all(floor.lowest > 0 for floor in floors.values())
    assert [floor.last_year_below for floor in floors.values()] == [2079, 2086, 2095]
    law = floors[None]
    assert (law.lowest_year, law.lowest) == (2045, pytest.approx(67.5, abs=0.1))
    assert fund_floor(base()).lowest < 0


def test_another_rate_of_the_cut_gives_the_same_run_from_the_settings_and_from_the_path() -> None:
    pd.testing.assert_frame_equal(
        run_settings(button_settings(), reduction_rate=NEUTRAL_REDUCTION_RATE).yearly,
        knob(reduction_rate=NEUTRAL_REDUCTION_RATE),
        rtol=1e-12,
        atol=0,
    )
    pd.testing.assert_frame_equal(
        run_settings({}, reduction_rate=0.0).yearly,
        run_paths(reduction_rate=0.0).yearly,
        rtol=1e-12,
        atol=0,
    )


def test_the_yearly_gain_of_the_button_is_about_as_large_as_the_gap_of_the_base_case() -> None:
    """Warum die Kurve steigt: Gewinn 3 bis 5 Prozent der Ausgaben, Lücke ohne Reform 2 bis 6 Prozent (2033 bis 2070)."""
    share = base().yearly["pay_as_you_go_share"].loc[STAGED_FULL:2070]
    gain = run_settings(button_settings()).yearly["pay_as_you_go_share"].loc[STAGED_FULL:2070]
    gain = gain - share
    assert 2.5 < gain.min() < gain.max() < 5.5
    assert 1.5 < (-share).min() < (-share).max() < 6.5


# ---- 9. das Dokument ----------------------------------------------------------------------------


def test_the_page_of_the_numbers_matches_a_new_run() -> None:
    script = load_script("rentenalter66")
    current = script.OUTPUT.read_text(encoding="utf-8")
    assert current == script.render(), "Seite veraltet: uv run python scripts/rentenalter66.py"
