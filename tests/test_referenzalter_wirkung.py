"""Auftrag 111: Wirkung des Referenzalters 66 geprüft, zerlegt und mit dem Bundesrat abgeglichen.

Entscheid C-1.4. Die Tests zeigen: (1) Die Wirkung setzt sich ohne Rest aus fünf Teilen zusammen. (2) Eine
Handrechnung (ein Jahrgang mal Neurente, zusätzliche Vollzeitstellen mal Einkommen) trifft das Modell. (3) Das Modell
liegt bei einem ganzen Jahr der Frauen nahe an der Rechnung des Bundes zu AHV 21, bei der Renteninitiative mit der
Weitergabe 1 deutlich über der Rechnung des Bundes und mit der Weitergabe 0,66 nahe daran. (4) Die Weitergabe
verändert den Basisfall nicht. (5) Der Knopf «Rentenalter 66» steigt stufenweise.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths, web_export
from ahv_model.model import Results
from ahv_model.reference_age import behavioural_reference_ages
from ahv_model.reference_age_effect import (
    BSV_AGE_ABOVE_65,
    BSV_RESULT_GAIN,
    FEDERAL_COUNCIL_AHV21_WOMEN,
    FEDERAL_COUNCIL_INITIATIVE,
    PARTS,
    check_parts,
    cohort_saving,
    compare_with_federal_council,
    cumulative_parts,
    effect_in_prices_of_2022,
    expenditure_parts,
    extra_contributions,
    fund_parts,
    initiative_path,
    price_ratio_2025_over_2022,
    run_paths,
    run_settings,
    staged_reform,
)
from ahv_model.yaml_io import read_yaml
from tests.helpers import load_script

PASS_THROUGH = "reference_age_pass_through"
FEDERAL_COUNCIL_SHARE = 0.66
FEDERAL_CONTRIBUTION_RATE = 0.202
LAW = ("reference_age_men", "reference_age_women")


def now() -> Results:
    """Referenzalter 66 sofort ab 2026 (der frühere Knopf), alle gehen später."""
    return run_settings({name: staged_reform(66.0, 2026, None) for name in LAW})


def base() -> Results:
    return run_settings({})


def button_settings() -> dict[str, Any]:
    """Die Einstellungen des Knopfes «Rentenalter 66», wie die Webseite sie sendet."""
    listed = read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]
    example = next(entry for entry in listed if entry["id"] == "referenzalter_66")
    return web_export.site_settings(example["values"])


# ---- 1. die Zerlegung summiert sich -------------------------------------------------------------


@pytest.mark.parametrize("name", ["now", "button", "two_thirds"])
def test_the_five_parts_add_up_to_the_effect_on_the_fund_to_the_last_year(name: str) -> None:
    results = {
        "now": now(),
        "button": run_settings({**button_settings(), PASS_THROUGH: 1.0}),
        "two_thirds": run_settings(button_settings()),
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
    """Verhältnis Ersparnis zu Defizit zwischen 0,7 und 4 in jedem Jahr von 2026 bis 2080."""
    b, r = base().yearly, now().yearly
    saving = 100 * (b["expenditure"] - r["expenditure"]) / b["expenditure"]
    ratio = (saving / -b["pay_as_you_go_share"]).loc[2026:2080]
    assert ratio.between(0.7, 4.0).all()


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
    """Toleranz 6 Prozent: Die Handrechnung nimmt eine feste Bezugsquote und die Neurente für alle Alter."""
    hand = cohort_saving(base(), year)["total"]
    model = float(
        base().yearly["old_age_pensions_switzerland"].loc[year]
        - now().yearly["old_age_pensions_switzerland"].loc[year]
    )
    assert hand == pytest.approx(model, rel=0.06)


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


def test_the_model_meets_the_figure_of_the_federal_council_for_the_women_of_ahv_21() -> None:
    """Ein ganzes Jahr der Frauen 2030: Bund 1230 Mio. Fr. Das Modell liegt ohne die 13. Altersrente 8 Prozent darüber.

    Toleranz 15 Prozent ohne und 25 Prozent mit der 13. Altersrente, die es 2022 nicht gab (sie macht 8 Prozent der
    Ausgaben aus); die Jahrgänge und die Renten des Modells sind die von 2026, nicht die der Rechnung von 2022.
    """
    women = run_settings({"reference_age_women": staged_reform(66.0, 2026, None)})
    official = FEDERAL_COUNCIL_AHV21_WOMEN[2030]["expenditure"]
    expenditure = effect_in_prices_of_2022(base().yearly, women.yearly, "expenditure", 2030)
    thirteenth = effect_in_prices_of_2022(base().yearly, women.yearly, "thirteenth_pension", 2030)
    assert expenditure / official == pytest.approx(1.17, abs=0.08)
    assert (expenditure - thirteenth) / official == pytest.approx(1.08, abs=0.07)
    assert 1.0 < (expenditure - thirteenth) / official < 1.15


def test_the_model_with_all_going_later_is_the_upper_limit_of_the_figures_of_the_federal_council() -> (
    None
):
    path = initiative_path()
    rows = compare_with_federal_council(
        base(), run_paths(path, path), FEDERAL_COUNCIL_INITIATIVE, (2030, 2032)
    )
    for row in rows:
        assert 1.5 < row["ratio_expenditure"] < 2.1, row
        assert 1.5 < row["ratio_contributions"] < 2.5, row


def test_the_model_with_two_thirds_going_later_meets_the_figures_of_the_federal_council() -> None:
    """Weitergabe 0,66, der Zeitplan der Botschaft: Ausgaben auf 25 Prozent, Beiträge 2032 auf 25 und 2030 auf 70 Prozent.

    Die Beiträge liegen 2030 weiter darüber, weil das Modell die Erwerbsquoten ganzer Jahrgänge ab 55 Jahren schon
    vor dem Rentenalter verschiebt, der Bund erst im Jahr der Erhöhung.
    """
    path = initiative_path()
    rows = compare_with_federal_council(
        base(),
        run_paths(path, path, FEDERAL_COUNCIL_SHARE),
        FEDERAL_COUNCIL_INITIATIVE,
        (2030, 2032),
    )
    by_year = {int(row["year"]): row for row in rows}
    for year in (2030, 2032):
        assert by_year[year]["ratio_expenditure"] == pytest.approx(1.0, abs=0.25)
    assert by_year[2032]["ratio_contributions"] == pytest.approx(1.0, abs=0.25)
    assert by_year[2030]["ratio_contributions"] == pytest.approx(1.0, abs=0.70)


@pytest.mark.parametrize(
    ("share", "low", "high"), [(1.0, 1.4, 2.1), (FEDERAL_COUNCIL_SHARE, 0.9, 1.35)]
)
def test_the_pay_as_you_go_result_meets_the_report_of_the_bsv_to_2040(
    share: float, low: float, high: float
) -> None:
    """Bericht des BSV an die SGK-N: Umlageergebnis mit und ohne Renteninitiative, 2030 bis 2040."""
    path = initiative_path(long=True)
    reform = run_paths(path, path, share)
    for year in BSV_AGE_ABOVE_65:
        model = effect_in_prices_of_2022(base().yearly, reform.yearly, "pay_as_you_go_result", year)
        assert low < model / BSV_RESULT_GAIN[year] < high, (year, model, BSV_RESULT_GAIN[year])


def test_the_age_path_of_the_report_is_the_one_the_model_runs() -> None:
    long = initiative_path(long=True)
    reform = run_paths(long, long)
    for year, above in BSV_AGE_ABOVE_65.items():
        position = list(reform.yearly.index).index(year)
        assert reform.benefits.reference_age[position, 0, 65] == pytest.approx(65 + above, abs=1e-9)


# ---- 5. die Weitergabe ----------------------------------------------------------------------------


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


@pytest.mark.parametrize("share", [0.0, 0.3, 0.66])
def test_the_base_case_is_the_same_whatever_the_pass_through(share: float) -> None:
    assert run_settings({PASS_THROUGH: share}).yearly.equals(base().yearly)


def test_a_pass_through_of_zero_changes_no_behaviour_only_the_law() -> None:
    """Ohne Weitergabe arbeiten und beziehen alle wie bisher. Nur das Gesetz folgt dem Referenzalter: Die
    Hinterlassenenrenten dauern länger, und wer bis 66 arbeitet, hat bis dahin keinen Freibetrag (wenige Prozent der
    Beiträge, die eine Weitergabe von 1 bringt)."""
    zero = run_settings(
        {**{name: staged_reform(66.0, 2026, None) for name in LAW}, PASS_THROUGH: 0.0}
    )
    b, z, full = base().yearly, zero.yearly, now().yearly
    assert (z["old_age_pensions_switzerland"] == b["old_age_pensions_switzerland"]).all()
    assert (z["labour_force_fte_men"] == b["labour_force_fte_men"]).all()
    assert (z["survivor_pensions"].loc[2030:] > b["survivor_pensions"].loc[2030:]).all()
    extra = (z["contributions"] - b["contributions"]).loc[2030]
    assert 0 < extra < 0.15 * (full["contributions"] - b["contributions"]).loc[2030]


def test_two_thirds_act_between_nothing_and_everything_and_about_two_thirds() -> None:
    b = base().yearly
    full = now().yearly
    two_thirds = run_settings(
        {**{name: staged_reform(66.0, 2026, None) for name in LAW}, PASS_THROUGH: 0.66}
    ).yearly
    for year in (2030, 2040, 2070):
        part = (b["expenditure"][year] - two_thirds["expenditure"][year]) / (
            b["expenditure"][year] - full["expenditure"][year]
        )
        assert 0.55 < part < 0.75, (year, part)


def test_the_parameter_is_an_assumption_with_the_state_of_the_base_case_and_a_slider() -> None:
    entry = web_export.inputs().parameter_set[PASS_THROUGH]
    assert entry.kind == "assumption"
    assert entry.value == 1.0
    assert entry.slider is not None
    assert (entry.slider.min, entry.slider.max) == (0.0, 1.0)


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
    assert "ab sofort" not in text


def test_the_button_is_slower_than_the_earlier_button_and_still_keeps_the_fund_up() -> None:
    button = run_settings(button_settings()).yearly
    earlier = now().yearly
    b = base().yearly
    assert button["fund_ratio"].loc[2040] < earlier["fund_ratio"].loc[2040]
    assert button["fund_ratio"].loc[2040] > b["fund_ratio"].loc[2040] + 20
    assert (button["fund"] > 0).all()


def test_the_button_is_the_upper_limit_of_the_two_thirds_and_the_card_shows_both() -> None:
    listed = read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]
    example = next(entry for entry in listed if entry["id"] == "referenzalter_66")
    assert example["values"][PASS_THROUGH] == FEDERAL_COUNCIL_SHARE
    assert example["upper"] == {PASS_THROUGH: 1.0}
    assert example["explain"]["year"] == 2040


# ---- 7. zusammen mit 45 Beitragsjahren -----------------------------------------------------------


def test_66_at_once_with_45_years_from_2030_is_66_alone() -> None:
    """Ab 2030 hat jeder Jahrgang, der 65 wird, 45 mögliche Beitragsjahre: Die Kürzung durch 45 Jahre bleibt aus.

    Gleich bis auf die Rundung der Bruchzahl 44/45 mal 45/44 (Toleranz 1e-12); Basis ist das Beispiel von C-3.9.
    """
    both = run_settings(
        {
            **{name: staged_reform(66.0, 2026, None) for name in LAW},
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
        assert both[column].loc[2030] == pytest.approx(
            only[column].loc[2030] * 44.25 / 45, rel=1e-3
        )
        assert both[column].loc[2033] == pytest.approx(only[column].loc[2033], rel=1e-12)
    assert both["expenditure"].loc[2040] < only["expenditure"].loc[2040]
    assert both["fund_ratio"].loc[2040] - only["fund_ratio"].loc[2040] < 5


# ---- 8. das Dokument ----------------------------------------------------------------------------


def test_the_page_of_the_numbers_matches_a_new_run() -> None:
    script = load_script("rentenalter66")
    current = script.OUTPUT.read_text(encoding="utf-8")
    assert current == script.render(), "Seite veraltet: uv run python scripts/rentenalter66.py"
