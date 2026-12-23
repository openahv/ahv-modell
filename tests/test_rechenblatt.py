"""Das Modell gegen das zweite Rechenblatt (``tests/rechenblatt.py``), das nur nach dem Methodenbericht geschrieben ist.

Beide rechnen dieselben Eingaben; weicht eine Zahl ab, stimmt der Code oder der Bericht nicht (Auftrag 116). Dazu
Vorzeichen, Neutralität und Stetigkeit der Hebel.
"""

import ast
import random
from collections.abc import Callable
from dataclasses import replace
from functools import cache
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

import tests.rechenblatt as sheet_module
from ahv_model import web_export
from ahv_model.model import load_inputs, run
from ahv_model.parameters import Override, Scenario, SourceRef, resolve
from ahv_model.reference_age_effect import (
    COUNT_OF_THE_BSV,
    FEDERAL_COUNCIL_AHV21_WOMEN,
    effect_without_thirteenth_pension,
    price_ratio_2025_over_2022,
)
from tests.rechenblatt import LAST, YEARS, Sheet, Value, reform

Settings = dict[str, Value]
CLOSE = 1e-6


def model(settings: Settings | None = None, based_on: str = "base") -> pd.DataFrame:
    """Jahrestabelle des Modells mit denselben Einstellungen wie das Rechenblatt."""
    data = web_export.inputs()
    if not settings:
        return run(resolve(data.parameter_set, based_on, data.tables)).yearly
    source = SourceRef(id="test", at="Tabelle T1, Zeile 2")
    overrides = {
        name: Override(
            path={int(y): float(v) for y, v in value.items()}, sources=[source], rationale="Test"
        )
        if isinstance(value, dict)
        else Override(value=float(value), sources=[source], rationale="Test")  # pyright: ignore[reportArgumentType]
        for name, value in settings.items()
    }
    scenario = Scenario(
        schema_version=1,
        id="test",
        label="Test",
        description="Test",
        based_on=based_on,  # pyright: ignore[reportArgumentType]
        overrides=overrides,
    )
    return run(resolve(data.parameter_set, scenario, data.tables)).yearly


@cache
def base(based_on: str = "base") -> pd.DataFrame:
    return model(None, based_on)


def assert_same(settings: Settings | None = None, based_on: str = "base") -> pd.DataFrame:
    """Das Modell und das Rechenblatt geben in jedem Jahr dieselben Posten."""
    settings = settings or {}
    yearly, sheet = model(settings, based_on), Sheet(based_on, **settings)
    columns = {
        "population_total": sheet.people.sum(axis=(0, 1)),
        "births": sheet.births.sum(axis=0),
        "ahv_income": sheet.income,
        "contributions": sheet.contributions,
        "minimum_pension": sheet.minimum,
        "pension_index": sheet.index,
        "transition_supplements": sheet.supplement,
        "helplessness_allowances": sheet.helplessness,
        "other_expenditure": sheet.other_expenditure,
        "expenditure": sheet.expenditure,
        "federal_contribution": sheet.federal,
        "vat_revenue": sheet.vat,
        "casino_levy": sheet.casino,
        "other_revenue": sheet.other_revenue,
        "investment_result": sheet.investment,
        "fund": sheet.fund,
        "el_ahv_total": sheet.supplementary,
        "solidarity_fund_fund": sheet.pot,
        "solidarity_fund_payouts": sheet.pot_payout,
    }
    if settings.get("birth_capital_amount"):
        columns |= {
            "birth_capital_fund": sheet.capital,
            "birth_capital_payouts": sheet.pot_pension,
            "birth_capital_relief": sheet.relief,
        }
    else:  # die Entlastung durch das Kapital pro Geburt steht in diesen zwei Posten
        columns |= {"ordinary_pensions": sheet.ordinary, "thirteenth_pension": sheet.thirteenth}
    for name, expected in columns.items():
        found = np.nan_to_num(yearly[name].to_numpy())
        # Mindestens 100 Mio. im Nenner: Fonds und Zins gehen durch null.
        scale = np.maximum(np.maximum(np.abs(found), np.abs(expected)), 100.0)
        gap = np.abs(found - expected) / scale
        worst = int(gap.argmax())
        assert gap[worst] < CLOSE, f"{name} {YEARS[worst]}: {found[worst]} gegen {expected[worst]}"
    return yearly


def ages(value: float, start: int = 2030, step: float | None = None) -> Settings:
    path = reform(65, value, start, step)
    return {"reference_age_men": path, "reference_age_women": path}


def minimum_pension(value: float, start: int) -> dict[int, float]:
    """The amounts of the ordinances up to the start year of a reform, then its amount."""
    law = {year: 1260.0 if year < 2027 else 1280.0 for year in YEARS}
    return {int(year): value if year >= start else law[year] for year in YEARS}


# ---- 1. dieselben Zahlen ------------------------------------------------------------------------------------------


def test_the_sheet_does_not_use_the_model() -> None:
    """Das Blatt ist nur dann eine Gegenrechnung, wenn es nichts aus ``ahv_model`` nimmt."""
    tree = ast.parse(Path(sheet_module.__file__).read_text(encoding="utf-8"))
    names = [node.module or "" for node in ast.walk(tree) if isinstance(node, ast.ImportFrom)]
    names += [
        alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.Import)
        for alias in node.names
    ]
    assert not [name for name in names if name.startswith("ahv_model")]


@pytest.mark.parametrize("based_on", ["base", "low", "high"])
def test_the_official_scenarios_are_the_same_in_every_year(based_on: str) -> None:
    assert_same(None, based_on)


LEVERS: dict[str, Settings] = {
    "Referenzalter 66 ab 2030, 3 Monate pro Jahr": ages(66, 2030, 0.25),
    "Referenzalter 67 sofort, alle folgen, Mindestalter wandert mit": {
        **ages(67, 2026),
        "reference_age_pass_through": 1.0,
        "reference_age_pass_through_labour": 1.0,
        "early_withdrawal_minimum_age_shift": 1.0,
    },
    "Referenzalter 70, niemand folgt, Mindestalter wandert mit": {
        **ages(70),
        "reference_age_pass_through": 0.0,
        "reference_age_pass_through_labour": 0.0,
        "early_withdrawal_minimum_age_shift": 1.0,
    },
    "Referenzalter 66, alle beziehen später, Erwerb zur Hälfte": {
        **ages(66, 2030, 0.25),
        "reference_age_pass_through": 1.0,
        "reference_age_pass_through_labour": 0.5,
    },
    "Kinderrenten bis 18, Referenzalter 66": {
        **ages(66),
        "child_pension_age_limit": reform(25, 18, 2030),
    },
    "Referenzalter 64 ab 2030": ages(64),
    "Referenzalter 62 ab 2030": ages(62),
    "Referenzalter 60 ab 2030": ages(60),
    "Referenzalter 63,5 in Schritten": ages(63.5, 2028, 0.25),
    "Referenzalter 67, Bezug und Mindestalter folgen zur Hälfte": {
        **ages(67),
        "reference_age_pass_through": 0.5,
        "early_withdrawal_minimum_age_shift": 0.5,
    },
    "Referenzalter 66 ab 2027, Kürzung 4 Prozent ab 2030": {
        **ages(66, 2027),
        "early_withdrawal_reduction_rate": reform(0.068, 0.04, 2030),
    },
    "Referenzalter 60, Neurenten an der Maximalrente": {
        **ages(60),
        "structural_factor_men": 0.015,
        "structural_factor_men_after_2040": 0.015,
    },
    "Minimalrente 1500 ab 2030": {"minimum_pension": minimum_pension(1500.0, 2030)},
    "Minimalrente 1500 ab 2027": {"minimum_pension": minimum_pension(1500.0, 2027)},
    "Minimalrente 1200 sofort": {"minimum_pension": minimum_pension(1200.0, 2026)},
    "Kürzung 4 Prozent bei 66": {**ages(66), "early_withdrawal_reduction_rate": 0.04},
    "Kürzung 4 Prozent ab 2030": {"early_withdrawal_reduction_rate": reform(0.068, 0.04, 2030)},
    "Keine Kürzung ab 2032, Referenzalter 64": {
        "early_withdrawal_reduction_rate": reform(0.068, 0.0, 2032),
        **ages(64),
    },
    "Mischindex 25/75 ab 2029": {"pension_index_wage_weight": reform(0.5, 0.25, 2029)},
    "Mischindex 25/75 sofort": {"pension_index_wage_weight": reform(0.5, 0.25, 2026)},
    "Mischindex nur Löhne, in Schritten": {
        "pension_index_wage_weight": reform(0.5, 1.0, 2028, 0.05)
    },
    "Renten jedes Jahr angepasst": {"pension_adjustment_interval_years": 1.0},
    "Teuerung über der Schwelle": {"inflation": 0.045, "inflation_after_2040": 0.02},
    "Plafond 200 Prozent": {"couple_pension_cap_factor": reform(1.5, 2.0, 2030)},
    "Plafond 200 Prozent, nur neue Renten": {
        "couple_pension_cap_factor": reform(1.5, 2.0, 2030, 0.1),
        "couple_cap_new_pensions_only": 1.0,
    },
    "Plafond 175 Prozent, keine Gutschriften": {
        "couple_pension_cap_factor": reform(1.5, 1.75, 2030),
        "credit_effect_factor": reform(1.0, 0.0, 2030),
    },
    "Plafond 200 Prozent nur für neue Renten, keine Gutschriften": {
        "couple_pension_cap_factor": reform(1.5, 2.0, 2030),
        "couple_cap_new_pensions_only": 1.0,
        "credit_effect_factor": reform(1.0, 0.0, 2030),
    },
    "Plafond 180 Prozent, halbe Gutschriften, Referenzalter 66": {
        "couple_pension_cap_factor": reform(1.5, 1.8, 2030),
        "credit_effect_factor": reform(1.0, 0.5, 2030),
        **ages(66),
    },
    "Beitragspflicht ab 21 Jahren ab 2030": {"contribution_first_age": reform(18, 21, 2030)},
    "45 Beitragsjahre ab 2030": {"full_pension_contribution_years": reform(44, 45, 2030, 0.25)},
    "45 Beitragsjahre ohne Jugendjahre, Referenzalter 64": {
        "full_pension_contribution_years": reform(44, 45, 2030),
        "youth_years_fill_share": 0.0,
        **ages(64),
    },
    "Beitragsjahre zählen früher": {"contribution_years_earlier": reform(0, 1, 2030)},
    "Weniger Geburten": {
        "total_fertility_rate": {2025: 1.4, 2026: 1.28},
        "total_fertility_rate_after_2055": 1.28,
    },
    "Gutschriften halb": {"credit_effect_factor": reform(1.0, 0.5, 2027)},
    "Plafond nur für neue Renten ab 2030, Referenzalter 66 ab 2028": {
        **ages(66, 2028),
        "couple_pension_cap_factor": reform(1.5, 2.0, 2030),
        "couple_cap_new_pensions_only": 1.0,
    },
    "45 Beitragsjahre und halbe Gutschriften ab 2030, Referenzalter 64 ab 2028": {
        **ages(64, 2028),
        "full_pension_contribution_years": reform(44, 45, 2030),
        "credit_effect_factor": reform(1.0, 0.5, 2030),
    },
    "Bundesbeitrag 26 Prozent": {"federal_contribution_rate": reform(0.202, 0.26, 2029)},
    "Mehrwertsteuer plus 1 Punkt": {"vat_ahv_standard_rate_points": reform(1.4, 2.4, 2028)},
    "Ohne Mehrwertsteuer ab 2036": {"vat_levied_until": 2035.0},
    "Lohnprozent": {"contribution_rate_employee": reform(0.0435, 0.0485, 2030)},
    "Ohne Freibetrag": {"pensioner_allowance": 0.0},
    "Ohne 13. Altersrente ab 2030": {
        "thirteenth_pension_twelfths": {2025: 0.0, 2026: 1.0, 2029: 1.0, 2030: 0.0}
    },
    "Schuldzins 4 Prozent": {"fund_debt_real_interest": 0.04},
    "Rendite 4 Prozent": {"fund_real_return": 0.04, "fund_real_return_after_2040": 0.04},
    "Die IV zahlt zurück": {"iv_debt_repayment": 500.0},
    "Reallohn": {"real_wage_growth": 0.012, "real_wage_growth_after_2040": 0.012},
    "Weniger Einwanderung": {"immigration": 130_000.0, "immigration_after_2055": 130_000.0},
    "Fast keine Einwanderung, die Obergrenze der Auswanderung greift": {
        "immigration": 0.0,
        "immigration_after_2055": 0.0,
    },
    "Mehr Auswanderung": {"emigration": 180_000.0, "emigration_after_2055": 180_000.0},
    "Weniger Einwanderung, Referenzalter 66": {
        "immigration": 120_000.0,
        "immigration_after_2055": 120_000.0,
        **ages(66),
    },
    "Mehr Auswanderung, Referenzalter 64": {
        "emigration": 180_000.0,
        "emigration_after_2055": 180_000.0,
        **ages(64),
    },
    "Keine Auswanderung": {"emigration": 0.0, "emigration_after_2055": 0.0},
    "Mehr Kommen und Gehen, Referenzalter 66": {
        "emigration": 180_000.0,
        "emigration_after_2055": 180_000.0,
        "immigration": 225_000.0,
        "immigration_after_2055": 225_000.0,
        "emigrant_claim_share": 0.5,
        **ages(66),
    },
    "Kapital pro Geburt": {"birth_capital_amount": 30_000.0},
    "Kapital pro Geburt, Auszahlung ab 60": {
        "birth_capital_amount": 30_000.0,
        "birth_capital_payout_shift": -5.0,
    },
    "Kapital pro Geburt, Auszahlung ab 71 bei Referenzalter 66": {
        "birth_capital_amount": 30_000.0,
        "birth_capital_payout_shift": 5.0,
        **ages(66),
    },
    "Solidaritätsfonds": {"solidarity_fund_amount": 5_000.0},
    "Solidaritätsfonds, bis er leer ist": {
        "solidarity_fund_amount": 20_000.0,
        "solidarity_fund_lasting_payout": 0.0,
        "solidarity_fund_payout_after_years": 30.0,
        "solidarity_fund_in_federal_base": 0.0,
    },
}


@pytest.mark.parametrize("name", list(LEVERS))
def test_every_lever_alone_is_the_same_in_every_year(name: str) -> None:
    assert_same(LEVERS[name])


def test_all_big_levers_together_count_nothing_twice() -> None:
    """Rentenalter 66, 45 Beitragsjahre, Plafond 200, Gutschriften, Mischindex, beide Töpfe, Bundesbeitrag, Schuldzins zugleich."""
    yearly = assert_same(
        {
            **ages(66, 2030, 0.25),
            "full_pension_contribution_years": reform(44, 45, 2030),
            "couple_pension_cap_factor": reform(1.5, 2.0, 2030),
            "credit_effect_factor": reform(1.0, 0.5, 2027),
            "pension_index_wage_weight": reform(0.5, 0.25, 2029),
            "federal_contribution_rate": reform(0.202, 0.26, 2029),
            "fund_debt_real_interest": 0.03,
            "birth_capital_amount": 30_000.0,
            "solidarity_fund_amount": 5_000.0,
        }
    )
    share = yearly["federal_contribution"] / yearly["expenditure"]
    assert np.allclose(
        share.loc[2029:], 0.26, atol=1e-12
    )  # der Bundesbeitrag geht mit jeder Ausgabe mit


CHOICES: list[Callable[[random.Random], Settings]] = [
    lambda r: ages(
        r.choice([60, 62, 64, 66, 68]), r.choice([2026, 2030, 2035]), r.choice([None, 0.25])
    ),
    lambda r: {
        "early_withdrawal_reduction_rate": reform(
            0.068, r.choice([0.0, 0.04, 0.1]), r.choice([2027, 2031])
        )
    },
    lambda r: {"reference_age_pass_through": r.choice([0.0, 0.3, 1.0])},
    lambda r: {"reference_age_pass_through_labour": r.choice([0.0, 0.5, 1.0])},
    lambda r: {"early_withdrawal_minimum_age_shift": r.choice([0.5, 1.0])},
    lambda r: {
        "pension_index_wage_weight": reform(
            0.5, r.choice([0.0, 0.25, 1.0]), r.choice([2026, 2028, 2033])
        )
    },
    lambda r: {"couple_pension_cap_factor": reform(1.5, r.choice([1.6, 2.0]), 2030)},
    lambda r: {"couple_cap_new_pensions_only": 1.0},
    lambda r: {"full_pension_contribution_years": reform(44, r.choice([45, 46]), 2030)},
    lambda r: {"contribution_years_earlier": reform(0, 1, 2028)},
    lambda r: {"contribution_first_age": reform(18, r.choice([16, 21]), r.choice([2027, 2033]))},
    lambda r: {
        "total_fertility_rate": {2025: 1.4, 2026: r.choice([1.1, 1.8])},
        "total_fertility_rate_after_2055": 1.3,
    },
    lambda r: {"credit_effect_factor": reform(1.0, r.choice([0.0, 1.5]), 2027)},
    lambda r: {"federal_contribution_rate": reform(0.202, r.choice([0.15, 0.26]), 2029)},
    lambda r: {"vat_ahv_standard_rate_points": reform(1.4, r.choice([0.9, 2.4]), 2028)},
    lambda r: {"fund_debt_real_interest": r.choice([0.0, 0.04])},
    lambda r: {
        "birth_capital_amount": r.choice([10_000.0, 80_000.0]),
        "birth_capital_financed_by_ahv": r.choice([0.0, 1.0, 2.0]),
        "birth_capital_in_federal_base": r.choice([0.0, 1.0]),
        "birth_capital_price_indexed": r.choice([0.0, 1.0]),
        "birth_capital_payout_shift": r.choice([-10.0, -5.0, 0.0, 5.0, 10.0]),
    },
    lambda r: {
        "solidarity_fund_amount": r.choice([5_000.0, 20_000.0]),
        "solidarity_fund_financed_by_ahv": r.choice([0.0, 1.0, 2.0]),
        "solidarity_fund_start_year": r.choice([2030.0, 2045.0]),
        "solidarity_fund_lasting_payout": r.choice([0.0, 1.0]),
    },
    lambda r: {"inflation": r.choice([0.0, 0.045]), "inflation_after_2040": r.choice([0.0, 0.02])},
    lambda r: {"real_wage_growth": r.choice([-0.005, 0.012]), "real_wage_growth_after_2040": 0.0},
    lambda r: {"pension_adjustment_interval_years": r.choice([1.0, 3.0])},
    lambda r: {
        "immigration": 220_000.0,
        "immigration_after_2055": r.choice([120_000.0, 220_000.0]),
    },
    lambda r: {
        "emigration": r.choice([60_000.0, 180_000.0]),
        "emigration_after_2055": r.choice([60_000.0, 180_000.0]),
    },
]


@pytest.mark.parametrize("seed", range(20))
def test_random_combinations_of_levers_are_the_same_in_every_year(seed: int) -> None:
    draw = random.Random(seed)
    settings: Settings = {}
    for choice in draw.sample(CHOICES, draw.randint(3, 8)):
        settings |= choice(draw)
    assert_same(settings, draw.choice(["base", "low", "high"]))


# ---- 2. Vorzeichen, Neutralität, Stetigkeit -----------------------------------------------------------------------

RAISES_THE_FUND: dict[str, Settings] = {
    "höheres Referenzalter": ages(66),
    "tieferes Gewicht der Löhne": {"pension_index_wage_weight": reform(0.5, 0.25, 2029)},
    "höherer Bundesbeitrag": {"federal_contribution_rate": reform(0.202, 0.22, 2029)},
    "höhere Mehrwertsteuer": {"vat_ahv_standard_rate_points": reform(1.4, 1.8, 2029)},
    "höhere Beiträge": {"contribution_rate_employer": reform(0.0435, 0.0455, 2029)},
    "ohne Freibetrag": {"pensioner_allowance": 0.0},
    "kleinere Gutschriften": {"credit_effect_factor": 0.5},
}
LOWERS_THE_FUND: dict[str, Settings] = {
    "tieferes Referenzalter": ages(64),
    "höherer Plafond": {"couple_pension_cap_factor": 2.0},
    "höheres Gewicht der Löhne": {"pension_index_wage_weight": reform(0.5, 0.75, 2029)},
    "grössere Gutschriften": {"credit_effect_factor": 1.5},
    "tieferer Bundesbeitrag": {"federal_contribution_rate": reform(0.202, 0.19, 2029)},
}


@pytest.mark.parametrize("name", [*RAISES_THE_FUND, *LOWERS_THE_FUND])
def test_a_lever_moves_the_fund_in_its_direction_in_every_year(name: str) -> None:
    sign = 1 if name in RAISES_THE_FUND else -1
    settings = RAISES_THE_FUND.get(name) or LOWERS_THE_FUND[name]
    change = sign * (model(settings)["fund"] - base()["fund"])
    assert (change >= -CLOSE).all()
    assert (change.loc[2040:] > 0).all()


def test_a_number_on_a_law_leaves_the_base_year_and_acts_afterwards() -> None:
    """Entscheid Q-2.13, Punkt 4: Auch in einer Szenariodatei behält 2025 das Gesetz (früher ohne Wirkung oder verkehrt)."""
    for name, value in (("couple_pension_cap_factor", 2.0), ("pensioner_allowance", 0.0)):
        plain = model({name: value})
        pd.testing.assert_frame_equal(plain, model({name: reform(base_value(name), value, 2026)}))
        assert plain["fund"].loc[2025] == base()["fund"].loc[2025]
        assert plain["fund"].loc[2030] != base()["fund"].loc[2030]


def base_value(name: str) -> float:
    value = web_export.inputs().parameter_set[name].value
    assert value is not None
    return value


@pytest.mark.parametrize("start", [2026, 2028, 2029, 2040])
def test_a_tiny_change_of_the_weight_of_wages_changes_the_index_only_a_little(start: int) -> None:
    """Der Index holt 2028 den Unterschied zur Schätzung der Verordnung auch bei einem neuen Gewicht nach."""
    more = model({"pension_index_wage_weight": reform(0.5, 0.501, start)})["pension_index"]
    less = model({"pension_index_wage_weight": reform(0.5, 0.499, start)})["pension_index"]
    index = base()["pension_index"]
    after = slice(max(start, 2028), 2050)
    assert (more.loc[after] > index.loc[after]).all()
    assert (less.loc[after] < index.loc[after]).all()
    assert np.allclose(more.loc[after] / index.loc[after], 1, atol=2e-4)


# ---- 3. tieferes Referenzalter (Entscheid C-1.5) ------------------------------------------------------------------


@pytest.mark.parametrize("age", [64.0, 62.0, 60.0])
def test_a_lower_reference_age_acts_from_its_start_year_on(age: float) -> None:
    change = (
        model(ages(age))[["expenditure", "contributions"]]
        - base()[["expenditure", "contributions"]]
    )
    assert np.allclose(change.loc[:2029], 0, atol=1e-9)
    assert (change["expenditure"].loc[2030:] > 0).all()
    assert (change["contributions"].loc[2030:] < 0).all()


def test_the_pass_through_moves_only_the_labour_force_when_the_reference_age_falls() -> None:
    all_follow = model({**ages(64), "reference_age_pass_through_labour": 1.0})
    some_follow = model({**ages(64), "reference_age_pass_through_labour": 0.66})
    # Bis 2063: Der Zuschlag für die Grenzgänger folgt ihrem Anteil am Erwerbsvolumen 34 Jahre später.
    pd.testing.assert_series_equal(
        all_follow["expenditure"].loc[:2063], some_follow["expenditure"].loc[:2063]
    )
    assert (all_follow["contributions"].loc[2030:] < some_follow["contributions"].loc[2030:]).all()


def test_claiming_and_working_have_a_share_of_their_own() -> None:
    """Zwei Weitergaben: Der Bezug bewegt nur die Ausgaben, der Erwerb nur die Beiträge (bis 2055, danach folgt der
    Zuschlag für die Grenzgänger dem Erwerb). Verglichen mit 0,66 für beides, der Annahme des Bundes von 2022: Beziehen
    alle später, sinken die Ausgaben zuerst. Ab etwa 2047 sind sie höher, weil weniger Renten lebenslang gekürzt sind."""
    claiming, working = "reference_age_pass_through", "reference_age_pass_through_labour"
    of_2022: Settings = {**ages(66), claiming: 0.66, working: 0.66}
    both = model(of_2022)
    claim = model({**of_2022, claiming: 1.0})
    work = model({**of_2022, working: 1.0})
    pd.testing.assert_series_equal(both["contributions"], claim["contributions"])
    change = claim["expenditure"] - both["expenditure"]
    assert (change.loc[2030:2045] < 0).all()
    assert (change.loc[2050:] > 0).all()
    pd.testing.assert_series_equal(both["expenditure"].loc[:2055], work["expenditure"].loc[:2055])
    assert (work["contributions"].loc[2030:] > both["contributions"].loc[2030:]).all()


def test_a_year_less_costs_about_what_a_year_more_saves() -> None:
    """Gegenprobe ohne eigene Zahl: 64 kostet 2035 so viel, wie 66 spart, wenn alle folgen (auf 5 Prozent). Das Fenster des
    Vorbezugs bleibt dafür in beiden Richtungen zwei Jahre lang. Mit dem Mindestalter 63 des Gesetzes würde es bei 64
    kürzer und bei 66 länger."""
    same_window: Settings = {"early_withdrawal_minimum_age_shift": 1.0}
    cost = (model({**ages(64), **same_window})["expenditure"] - base()["expenditure"]).loc[2035]
    saving = (base()["expenditure"] - model({**ages(66), **same_window})["expenditure"]).loc[2035]
    assert cost == pytest.approx(saving, rel=0.05)


def test_women_back_to_64_cost_what_the_step_to_65_saved() -> None:
    """Gegenprobe amtlich: AHV 21 (Frauen 64 auf 65) spart 2030 1230 Mio. Franken zu Preisen von 2022.

    Botschaft zur Renteninitiative, BBl 2022 1711, Tabelle 5. Gezählt wie der Bund: der Dezember für das ganze Jahr, ohne die
    13. Altersrente, die es 2022 nicht gab, und ohne den leichteren Vorbezug der Jahrgänge 1961 bis 1969, der beim Bund in einer eigenen
    Spalte steht. Das Modell kommt auf 1127 Mio. Beim Bund wandert das Fenster des Vorbezugs mit, im Modell bleibt das Mindestalter
    bei 63 Jahren (Entscheid C-1.5). Darum kommen hier von Hand dazu: Vorbezüge mit 62, gekürzt für zwei Jahre, und das zweite
    Jahr Kürzung mit 63. Zusammen sind es 1177 Mio. Bis zum 23. Dezember 2026 wanderte das Fenster in dieser Probe im Modell
    mit, und 10 Prozent der Frauen bezogen dabei schon mit 61 vor, was das Gesetz nicht erlaubt (damals 1185 Mio.).
    """
    settings = {**COUNT_OF_THE_BSV, "early_withdrawal_transition_last_cohort": 1960.0}
    inputs = load_inputs("base")
    fixed = {name: np.full(len(inputs.years), value) for name, value in settings.items()}
    lower = np.where(inputs.years >= 2030, 64.0, inputs["reference_age_women"])
    before = run(replace(inputs, values={**inputs.values, **fixed}))
    after = run(replace(inputs, values={**inputs.values, **fixed, "reference_age_women": lower}))
    saved_by_ahv_21 = -FEDERAL_COUNCIL_AHV21_WOMEN[2030]["expenditure"]
    assert saved_by_ahv_21 == 1230
    cost = effect_without_thirteenth_pension(before.yearly, after.yearly, "expenditure", 2030)
    assert cost == pytest.approx(1127, abs=2)
    women = after.demography.population.population[2030 - 2025, 1]
    two_years = Sheet().men_drawing_early()  # gekürzt für zwei Jahre, gemessen an der Neurente
    one_year = two_years / (1 - 2 * 0.068) * (1 - 0.068)
    drawn = women[62] * two_years + women[63] * (two_years - one_year)
    of_the_year = after.yearly.loc[2030]
    pension = of_the_year["new_pension_level_women"] * of_the_year["minimum_pension"] * 12 / 1e6
    more = inputs.at_start("early_withdrawal_rate_women") * drawn * pension
    more /= float(before.yearly["price_index"].loc[2030]) * price_ratio_2025_over_2022()
    assert 40 < more < 55
    assert cost + more == pytest.approx(saved_by_ahv_21, rel=0.05)


def test_last_year_is_the_horizon_of_the_sheet() -> None:
    assert web_export.inputs().parameter_set.years.end == LAST
