"""Auftrag 106: Wirkung der Hebel nachvollziehbar (Entscheide L-3.5 und C-4.6).

Punkt 1: der eigene Weg beginnt beim Messwert (Tests dazu in ``test_rueckmeldung_104.py`` und
``test_web_sliders.py``). Punkt 2: die Wirkung des Mischindexes reproduziert eine Handrechnung und
den Eichwert des Bundesrates; die Wirkung je Einstellung summiert sich zur Gesamtwirkung. Punkt 3:
die 100 Prozent enthalten die Rentenanpassung, und das Ausgabenwachstum zerfällt ohne Rest in seine
Ursachen.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from functools import cache
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import web_export
from ahv_model.effects import EFFECT_COLUMNS, LEVEL, REAL, lever_groups
from ahv_model.expenditure_growth import CAUSES, growth_causes, logarithmic_mean
from ahv_model.model import run
from ahv_model.parameters import resolve

WEIGHT = "pension_index_wage_weight"
FEDERAL = "federal_contribution_rate"
TFR = "total_fertility_rate"
MIXED_INDEX = {WEIGHT: {"reform": {"value": 0.25, "start": 2029}}}
"""Der Mischindex mit 25 Prozent Löhnen ab 2029, sofort (der Fall der Rückmeldung)."""
FIRST_YEAR = 2025
YEARS = list(range(2025, 2131))
START = f"{TFR}:measured_start"
"""Der Hebel «Start beim Messwert» der Geburtenziffer (Schalter der Karte)."""


@cache
def yearly(values_json: str) -> pd.DataFrame:
    """Jahrestabelle eines Laufs der Webseite (Ausgangsszenario «Basis»)."""
    data = web_export.inputs()
    values = json.loads(values_json)
    scenario = web_export.slider_scenario(data.parameter_set, "base", values)
    return run(resolve(data.parameter_set, scenario or "base", data.tables)).yearly


def table(values: dict[str, Any]) -> pd.DataFrame:
    return yearly(json.dumps(values, sort_keys=True))


def returns(values: dict[str, Any]) -> pd.Series:
    """Reale Rendite des Fonds je Jahr mit diesen Einstellungen, als Anteil."""
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, "base", values)
    resolved = resolve(data.parameter_set, scenario or "base", data.tables)
    return pd.Series(resolved["fund_real_return"], index=YEARS)


# --- Punkt 2: Mischindex ------------------------------------------------------------------------


def hand_pension_index(weight: float, year: int, base: pd.DataFrame) -> float:
    """Rentenindex von Hand: Mittel der Stände von Löhnen und Preisen (Art. 33ter Abs. 2 AHVG).

    Die Teilstände der Verordnung 2027 (261,0 und 204,4 Punkte) gehören zu den Indizes von 2026
    (Verzögerung ein Jahr); danach wachsen sie mit dem Lohn- und Preisindex des Vorjahres.
    """
    wages = 261.0 * base["wage_index"].loc[year - 1] / base["wage_index"].loc[2026]
    prices = 204.4 * base["price_index"].loc[year - 1] / base["price_index"].loc[2026]
    return weight * wages + (1 - weight) * prices


def hand_ratio(year: int, base: pd.DataFrame) -> float:
    """Rentenindex mit 25 Prozent Löhnen im Verhältnis zu dem mit 50 Prozent, von Hand.

    Der Index folgt in jedem Jahr ab dem Startjahr 2029 dem Wachstum des Mittels mit dem neuen
    Gewicht, ausgehend vom Stand des Vorjahres (kein Sprung).
    """
    old = hand_pension_index(0.5, year, base)
    new = hand_pension_index(0.5, 2028, base) * (
        hand_pension_index(0.25, year, base) / hand_pension_index(0.25, 2028, base)
    )
    return new / old


def test_the_pension_index_follows_the_hand_calculation() -> None:
    """Der Rentenindex mit 25 Prozent Löhnen hat den Stand, den das Mittel der Indexstände ergibt
    (Toleranz 0,1 Prozent: die Teilstände der Verordnung gelten für 2026, das Modell misst ab dem
    Stand der Verordnung)."""
    base, mixed = table({}), table(MIXED_INDEX)
    for year in (2030, 2040, 2070, 2100):
        model = mixed["pension_index"].loc[year] / base["pension_index"].loc[year]
        assert model == pytest.approx(hand_ratio(year, base), abs=1e-3)


def test_the_rule_of_thumb_of_the_yearly_gap_holds() -> None:
    """Die Renten wachsen pro Jahr um 0,25 mal (Lohnwachstum minus Teuerung) langsamer, die Wirkung
    summiert sich (Faustregel der Rückmeldung). Die Regel unterschätzt knapp, weil das Mittel der
    Indexstände den Löhnen mit der Zeit mehr Gewicht gibt: Toleranz 15 Prozent."""
    base, mixed = table({}), table(MIXED_INDEX)
    gap = (base["nominal_wage_growth"] - base["inflation"]).loc[2029:2039].mean()
    rule = 1 - (1 - 0.25 * gap) ** 11
    model = 1 - mixed["pension_index"].loc[2040] / base["pension_index"].loc[2040]
    assert model == pytest.approx(rule, rel=0.15)
    assert model > rule


def test_the_saving_of_the_mixed_index_reproduces_the_hand_calculation() -> None:
    """Die Ersparnis ist (1 - Verhältnis der Rentenindizes) mal die Ausgaben, die der Minimalrente
    folgen. Sie stimmt in den Jahren einer Anpassung (ungerade Jahre) auf 0,4 Prozent der
    Ausgaben: Die Minimalrente wird auf 5 Franken gerundet (zwei Beträge, je höchstens 2,5 von
    rund 1300 Franken, also 0,38 Prozent)."""
    base, mixed = table({}), table(MIXED_INDEX)
    for year in (2031, 2035, 2041, 2051, 2071, 2101):
        indexed = base["expenditure"].loc[year] - base["transition_supplements"].loc[year]
        by_hand = (1 - hand_ratio(year, base)) * indexed
        model = base["expenditure"].loc[year] - mixed["expenditure"].loc[year]
        assert abs(by_hand - model) <= 0.004 * indexed


def test_the_mixed_index_saves_about_a_billion_by_the_mid_thirties() -> None:
    """Die Zahlen zur Rückmeldung einer Fachperson (Entscheid L-3.5): 2031 rund 0,3, 2035 rund 0,8
    und 2040 rund 1,4 Milliarden Franken pro Jahr, laufende Preise; ohne Wirkung bis 2030.

    Von Hand für 2040: Die Minimalrente steht bei 1465 statt 1490 Franken, 1,68 Prozent tiefer, und
    um so viel sinken die Ausgaben. Ein Rundungsschritt von 5 Franken macht 0,3 Milliarden aus."""
    base, mixed = table({}), table(MIXED_INDEX)
    saving = (base["expenditure"] - mixed["expenditure"]) / 1000
    assert saving.loc[2030] == pytest.approx(0.0, abs=1e-9)
    assert saving.loc[2031] == pytest.approx(0.26, abs=0.01)
    assert saving.loc[2035] == pytest.approx(0.82, abs=0.01)
    assert saving.loc[2040] == pytest.approx(1.44, abs=0.01)
    assert saving.loc[2070] == pytest.approx(10.26, abs=0.05)
    real = (base["expenditure_2025_prices"] - mixed["expenditure_2025_prices"]) / 1000
    assert real.loc[2040] == pytest.approx(1.26, abs=0.01)
    assert real.loc[2070] == pytest.approx(6.63, abs=0.05)
    pensions = [float(run["minimum_pension"].loc[2040]) for run in (base, mixed)]
    assert pensions == [1490.0, 1465.0]
    by_hand = (1 - 1465 / 1490) * base["expenditure"].loc[2040] / 1000
    assert saving.loc[2040] == pytest.approx(by_hand, rel=0.01)


def test_the_cost_of_the_adjustment_2027_is_the_figure_of_the_federal_council() -> None:
    """Eichwert: Die Anpassung auf den 1. Januar 2027 (+1,59 Prozent) kostet die AHV 940 Millionen
    Franken, davon 190 Millionen der Bund (Medienmitteilung vom 2. Oktober 2026, Quelle
    ``bundesrat_mm_rentenanpassung_2027``). Das Modell rechnet 943 Millionen (Abweichung 0,3
    Prozent; Toleranz 2 Prozent), also dieselbe Grösse «Prozent Rente mal Ausgaben»."""
    base = table({})
    indexed = base["expenditure"].loc[2027] - base["transition_supplements"].loc[2027]
    cost = indexed * (1 - base["minimum_pension"].loc[2026] / base["minimum_pension"].loc[2027])
    assert cost == pytest.approx(940.0, rel=0.02)
    assert base["federal_contribution"].loc[2027] * cost / base["expenditure"].loc[2027] == (
        pytest.approx(190.0, rel=0.03)
    )


def test_the_federal_contribution_takes_a_fifth_of_the_saving_back() -> None:
    """Der Bund zahlt 20,2 Prozent der Ausgaben: Eine Ersparnis senkt die Einnahmen der AHV um
    denselben Anteil. Für den Fonds zählt der Unterschied (rund 80 Prozent der Ersparnis)."""
    effect = web_export.effects("base", MIXED_INDEX)["total"]["effect"]
    position = YEARS.index(2050)
    share = effect["revenue_excl_capital_income"][position] / effect["expenditure"][position]
    assert share == pytest.approx(0.202, abs=0.002)


# --- Wirkung je Einstellung ---------------------------------------------------------------------


def levers() -> dict[str, Any]:
    return {
        **MIXED_INDEX,
        FEDERAL: {"reform": {"value": 0.248, "start": 2028}},
        TFR: {"support": 1.2},
    }


def test_the_effects_of_the_levers_and_the_rest_add_up_to_the_total() -> None:
    """Zerlegung: Wirkung je Hebel allein plus Zusammenwirken ist die Gesamtwirkung (Entscheid L-3.5)."""
    result = web_export.effects("base", levers())
    assert result["years"] == YEARS
    assert [lever["id"] for lever in result["levers"]] == [WEIGHT, FEDERAL, TFR, START]
    assert set(result["total"]["effect"]) == set(EFFECT_COLUMNS)
    for column in EFFECT_COLUMNS:
        for position in range(len(YEARS)):
            parts = sum(lever["effect"][column][position] for lever in result["levers"])
            assert parts + result["together"][column][position] == pytest.approx(
                result["total"]["effect"][column][position], abs=1e-5
            )


def test_the_total_is_the_run_with_all_settings_minus_the_reference() -> None:
    result = web_export.effects("base", levers())
    base, own = table({}), table(levers())
    position = YEARS.index(2050)
    assert result["total"]["effect"]["expenditure"][position] == pytest.approx(
        own["expenditure"].loc[2050] - base["expenditure"].loc[2050]
    )
    assert result["quantity"] == "fund_ratio"
    assert result["reference"]["level"][position] == pytest.approx(base["fund_ratio"].loc[2050])
    assert result["total"]["level"][position] == pytest.approx(own["fund_ratio"].loc[2050])


def test_one_lever_has_no_rest() -> None:
    """Mit einem Hebel gibt es kein Zusammenwirken: seine Wirkung ist die Gesamtwirkung."""
    result = web_export.effects("base", MIXED_INDEX)
    assert len(result["levers"]) == 1
    for column in EFFECT_COLUMNS:
        assert result["levers"][0]["effect"][column] == result["total"]["effect"][column]
        assert result["together"][column] == [0.0] * len(YEARS)


def test_independent_levers_have_a_small_rest_and_dependent_ones_a_visible_one() -> None:
    """Die Geburtenziffer und der Mischindex wirken fast unabhängig (Rest klein); der Bundesbeitrag
    folgt den Ausgaben und wirkt darum mit dem Mischindex zusammen."""
    result = web_export.effects("base", {**MIXED_INDEX, TFR: {"support": 1.2}})
    position = YEARS.index(2070)
    rest = result["together"]["expenditure_2025_prices"][position]
    total = result["total"]["effect"]["expenditure_2025_prices"][position]
    assert abs(rest) < 0.02 * abs(total)
    both = web_export.effects(
        "base", {**MIXED_INDEX, FEDERAL: {"reform": {"value": 0.248, "start": 2028}}}
    )
    revenue = both["together"]["revenue_excl_capital_income_2025_prices"][position]
    assert revenue != 0.0
    assert revenue < 0  # der höhere Anteil des Bundes greift auf tiefere Ausgaben


def test_the_start_at_the_measured_value_is_a_lever_of_its_own() -> None:
    """Der Messwert-Start eines Stützpunkts ist ein eigener Hebel: Die Karte rechnet mit dem
    amtlichen Start, der Schalter allein mit dem Start beim Messwert, und beide ergeben mit dem
    Zusammenwirken die Gesamtwirkung (Entscheid Q-2.12, Punkt 6, und L-3.5)."""
    result = web_export.effects("base", {TFR: {"support": 1.2}})
    assert [lever["id"] for lever in result["levers"]] == [TFR, START]
    card, switch = result["levers"]
    assert switch["parameters"] == [TFR]
    alone = web_export.effects("base", {TFR: {"from_measured": True}})
    assert [lever["id"] for lever in alone["levers"]] == [START]
    assert switch["effect"] == alone["levers"][0]["effect"]  # genau die Wirkung des Messwert-Starts
    official_start = web_export.effects("base", {TFR: {"support": 1.2, "from_measured": False}})
    assert card["effect"] == official_start["levers"][0]["effect"]
    assert official_start["total"]["effect"] == official_start["levers"][0]["effect"]
    for column in EFFECT_COLUMNS:
        for position in range(len(YEARS)):
            parts = sum(lever["effect"][column][position] for lever in result["levers"])
            assert parts + result["together"][column][position] == pytest.approx(
                result["total"]["effect"][column][position], abs=1e-5
            )


def test_the_switch_alone_is_the_whole_effect_of_the_start_at_the_measured_value() -> None:
    result = web_export.effects("base", {TFR: {"from_measured": True}})
    assert len(result["levers"]) == 1
    for column in EFFECT_COLUMNS:
        assert result["levers"][0]["effect"][column] == result["total"]["effect"][column]
        assert result["together"][column] == [0.0] * len(YEARS)
    births = result["total"]["effect"]["expenditure"]
    assert births != [0.0] * len(YEARS)  # der Messwert 1,28 liegt unter 1,40


def test_the_switch_off_leaves_one_lever() -> None:
    result = web_export.effects("base", {TFR: {"support": 1.2, "from_measured": False}})
    assert [lever["id"] for lever in result["levers"]] == [TFR]


def test_the_continuation_alone_has_no_switch_lever_and_the_switch_comes_on_its_own() -> None:
    only = web_export.effects(
        "base", {f"{TFR}_after_2055": {"support": 1.2}}, {TFR: [TFR, f"{TFR}_after_2055"]}
    )
    assert [lever["id"] for lever in only["levers"]] == [TFR]
    both = web_export.effects(
        "base",
        {f"{TFR}_after_2055": {"support": 1.2}, TFR: {"from_measured": True}},
        {TFR: [TFR, f"{TFR}_after_2055"]},
    )
    assert [lever["id"] for lever in both["levers"]] == [TFR, START]
    assert both["levers"][0]["parameters"] == [f"{TFR}_after_2055"]
    assert set(both["levers"][1]["effect"]) == set(EFFECT_COLUMNS)


def test_the_lines_of_the_card_add_up_in_both_price_bases() -> None:
    """Pro Jahr: Einnahmen minus Ausgaben plus Zinsen ist das Ergebnis. Zusammengezählt ergeben die
    Ergebnisse genau die Änderung des Fonds, zu laufenden Preisen und zu Preisen von 2025."""
    base = table({})
    cases: tuple[dict[str, Any], ...] = (
        MIXED_INDEX,
        {FEDERAL: {"reform": {"value": 0.26, "start": 2029}}},
        {"inflation": {"support": 0.02}},
        {"fund_start": 55000.0},
    )
    for values in cases:
        own = table(values)
        effect = web_export.effects("base", values)["levers"][0]["effect"]
        for suffix in ("", REAL):
            lines = {
                name.removesuffix(REAL): np.array(effect[name])
                for name in EFFECT_COLUMNS
                if name.endswith(REAL) == bool(suffix)
            }
            before_interest = lines["revenue_excl_capital_income"] - lines["expenditure"]
            assert lines["result"] == pytest.approx(before_interest + lines["interest"], abs=1e-4)
            assert lines["sum_before_interest"] == pytest.approx(
                np.cumsum(before_interest), abs=1e-3
            )
            assert lines["sum_interest"] == pytest.approx(np.cumsum(lines["interest"]), abs=1e-3)
            change = (own[f"fund{suffix}"] - base[f"fund{suffix}"]).to_numpy()
            assert lines["sum_result"] == pytest.approx(change, abs=1e-3)
            assert lines["sum_start"] == pytest.approx(change[0], abs=1e-3)
            after_the_start = change - change[0]
            assert np.cumsum(lines["result"]) == pytest.approx(after_the_start, abs=1e-3)
        investment = (own["investment_result"] - base["investment_result"]).to_numpy()[1:]
        assert np.array(effect["interest"])[1:] == pytest.approx(investment, abs=1e-4)


def test_the_federal_contribution_of_26_percent_explains_itself() -> None:
    """Das Beispiel der Rückmeldung: 26 Prozent ab 2029. 2030 bringt 3,7 Milliarden, 2029 und 2030
    zusammen 7,3 (3,63 und 3,68), mit Zinsen 7,5; der Fonds steht bei 99,0 statt 87,2 Prozent.
    Von Hand: 26 statt 20,2 Prozent der Ausgaben, also 5,8 Prozent davon."""
    values = {FEDERAL: {"reform": {"value": 0.26, "start": 2029}}}
    result = web_export.effects("base", values)
    lever = result["levers"][0]
    assert lever["since"] == 2029
    position = YEARS.index(2030)

    def billions(name: str) -> float:
        return float(lever["effect"][f"{name}{REAL}"][position]) / 1000

    assert billions("expenditure") == 0.0
    assert billions("revenue_excl_capital_income") == pytest.approx(3.68, abs=0.01)
    by_hand = (0.26 - 0.202) * table({})["expenditure_2025_prices"].loc[2030] / 1000
    assert billions("revenue_excl_capital_income") == pytest.approx(by_hand, rel=1e-6)
    assert billions("sum_before_interest") == pytest.approx(7.31, abs=0.01)
    assert billions("sum_result") == pytest.approx(7.49, abs=0.01)
    assert result["reference"]["level"][position] == pytest.approx(87.2, abs=0.05)
    assert lever["level"][position] == pytest.approx(99.0, abs=0.05)


def test_a_better_return_shows_in_the_interest_and_never_hurts() -> None:
    """Das zweite Beispiel: Rendite 2,2 statt 2 Prozent bis 2130. Die ganze Wirkung steht in der Zeile
    der Zinsen, und der Fonds liegt in keinem Jahr tiefer (Entscheid D-2.5).

    Von Hand bis 2030: der Unterschied der Rendite jedes Jahres mal das angelegte Geld in der Mitte
    des Jahres. Das Darlehen an die IV und das Geld im laufenden Betrieb bringen keine Rendite."""
    values = {
        "fund_real_return": {"support": 0.022},
        "fund_real_return_after_2040": {"support": 0.022},
    }
    result = web_export.effects("base", values, {"fund_real_return": list(values)})
    assert [lever["id"] for lever in result["levers"]] == ["fund_real_return"]
    lever = result["levers"][0]
    assert lever["since"] == 2026
    assert lever["effect"]["expenditure"] == [0.0] * len(YEARS)
    assert lever["effect"]["revenue_excl_capital_income"] == [0.0] * len(YEARS)
    assert lever["effect"]["sum_result"] == pytest.approx(lever["effect"]["sum_interest"])
    assert all(value >= 0 for value in lever["effect"]["sum_result"])
    pairs = zip(lever["level"], result["reference"]["level"], strict=True)
    assert all(own >= without for own, without in pairs)
    until_2030 = lever["effect"][f"sum_result{REAL}"][YEARS.index(2030)]
    assert until_2030 == pytest.approx(151, abs=2)
    invested = table({})["fund_invested"]
    higher = returns(values) - returns({})
    by_hand = sum(
        higher.loc[year] * (invested.loc[year - 1] + invested.loc[year]) / 2
        for year in range(2026, 2031)
    )
    assert until_2030 == pytest.approx(by_hand, rel=0.02)


def test_the_level_is_the_quantity_the_figure_shows() -> None:
    """Zeigt die Grafik eine andere Grösse, wechselt der Stand mit, auch bei der Finanzierungslücke;
    eine unbekannte Grösse ist eine Anfrage, die nicht gilt."""
    own, base = table(MIXED_INDEX), table({})
    for quantity in ("expenditure_2025_prices", "financing_gap_2025_prices"):
        result = web_export.effects("base", MIXED_INDEX, None, quantity)
        assert result["quantity"] == quantity
        position = YEARS.index(2060)
        column = "pay_as_you_go_result_2025_prices" if "gap" in quantity else quantity
        for level, frame in (
            (result["levers"][0]["level"], own),
            (result["reference"]["level"], base),
        ):
            value = float(frame[column].loc[2060])
            assert level[position] == pytest.approx(
                max(0.0, -value) if "gap" in quantity else value
            )
    request = {"based_on": "base", "values": MIXED_INDEX, "quantity": "nicht_da"}
    answer = json.loads(web_export.effects_json(json.dumps(request)))
    assert answer["problems"] == [{"code": "bad_request"}]


def test_levers_are_the_cards_of_the_website() -> None:
    """Parameter, die zusammengehören (Stützpunkt am Horizont und 2130), sind ein Hebel."""
    values = {
        TFR: {"support": 1.2},
        f"{TFR}_after_2055": {"support": 1.3},
        WEIGHT: 0.25,
    }
    grouped = lever_groups(values, {TFR: [TFR, f"{TFR}_after_2055"], "nicht_da": ["x"]})
    assert list(grouped) == [TFR, WEIGHT]
    assert set(grouped[TFR]) == {TFR, f"{TFR}_after_2055"}


def test_a_lever_the_model_refuses_alone_gives_no_effect_and_no_rest() -> None:
    """Ein Hebel, den das Modell allein nicht rechnet, bleibt ohne Wirkung (``None``)."""
    calls: list[dict[str, Any]] = []

    def columns(settings: Mapping[str, Any]) -> dict[str, np.ndarray]:
        calls.append(dict(settings))
        if settings == {"a": 1}:
            raise ValueError("passt nicht")
        size = len(YEARS)
        return {column: np.full(size, float(len(settings))) for column in (*EFFECT_COLUMNS, LEVEL)}

    from ahv_model.effects import lever_effects

    result = lever_effects(columns, {"a": 1, "b": 2}, YEARS)
    assert [lever["effect"] is None for lever in result["levers"]] == [True, False]
    assert result["together"] is None
    assert result["total"]["effect"]["expenditure"] == [2.0] * len(YEARS)
    assert result["levers"][0]["level"] is None and result["levers"][0]["since"] is None
    assert result["levers"][1]["since"] == 2025


def test_the_browser_asks_step_by_step_and_then_gets_the_result_from_the_cache() -> None:
    """Jeder Schritt rechnet einen Lauf (Ausgangsszenario, alle Einstellungen, je ein Hebel); die
    Antwort ohne Schritt findet alle Läufe im Gedächtnis und rechnet nichts mehr."""
    values = {**MIXED_INDEX, TFR: {"support": 1.2}}
    groups = {TFR: [TFR]}
    web_export._effect_cache.clear()
    steps = web_export.effect_steps(values, groups)
    assert steps[0] == {} and steps[1] == values and len(steps) == 5
    for number in range(len(steps)):
        request = {"based_on": "base", "values": values, "groups": groups, "step": number}
        answer = json.loads(web_export.effects_json(json.dumps(request)))
        assert answer == {"ok": True, "steps": 5}
    assert len(web_export._effect_cache) == 5
    again = json.loads(
        web_export.effects_json(
            json.dumps({"based_on": "base", "values": values, "groups": groups})
        )
    )
    assert again["ok"] is True
    assert len(web_export._effect_cache) == 5  # kein weiterer Lauf
    outside = json.dumps({"based_on": "base", "values": values, "step": 9})
    assert json.loads(web_export.effects_json(outside))["problems"] == [{"code": "bad_request"}]


def test_the_run_of_the_page_fills_the_cache_for_the_total() -> None:
    """``calculate`` merkt sich den Lauf aller Einstellungen: Der Schritt «alle» kostet nichts."""
    web_export._effect_cache.clear()
    web_export.calculate("base", MIXED_INDEX)
    assert (("base", json.dumps(MIXED_INDEX, sort_keys=True))) in web_export._effect_cache


def test_effects_for_the_browser_are_json_and_name_a_bad_request() -> None:
    answer = json.loads(
        web_export.effects_json(json.dumps({"based_on": "base", "values": MIXED_INDEX}))
    )
    assert answer["ok"] is True
    assert answer["effects"]["levers"][0]["id"] == WEIGHT
    outside = {"based_on": "base", "values": {WEIGHT: {"reform": {"value": 2.0, "start": 2029}}}}
    refused = json.loads(web_export.effects_json(json.dumps(outside)))
    assert refused["ok"] is False
    assert refused["problems"][0]["code"] == "outside_range"
    assert json.loads(web_export.effects_json("{"))["problems"] == [{"code": "bad_request"}]
    wrong = json.loads(web_export.effects_json(json.dumps({"values": [1]})))
    assert wrong["problems"] == [{"code": "bad_request"}]


# --- Fonds in Prozent: Zähler und Nenner ---------------------------------------------------------


def test_the_fund_ratio_gains_more_than_the_fund_alone_because_the_denominator_falls() -> None:
    """«Fonds in % einer Jahresausgabe» ist der Bestand dividiert durch die Ausgaben desselben
    Jahres. Der Mischindex erhöht den Bestand (Zähler, die Ersparnisse aller Jahre mit Zins) und
    senkt die Ausgaben (Nenner). Von den 2040 gewonnenen 9,8 Punkten kommen 9,2 vom Zähler und 0,7
    vom Nenner."""
    base, mixed = table({}), table(MIXED_INDEX)
    year = 2040
    fund_before, fund_after = base["fund"].loc[year], mixed["fund"].loc[year]
    spend_before, spend_after = base["expenditure"].loc[year], mixed["expenditure"].loc[year]
    numerator = (fund_after - fund_before) / spend_before * 100
    denominator = fund_after * (1 / spend_after - 1 / spend_before) * 100
    total = mixed["fund_ratio"].loc[year] - base["fund_ratio"].loc[year]
    assert numerator + denominator == pytest.approx(total)
    assert numerator == pytest.approx(9.2, abs=0.1)
    assert denominator == pytest.approx(0.66, abs=0.05)
    assert denominator / total == pytest.approx(0.07, abs=0.02)


def test_the_saving_of_one_year_is_not_the_gain_of_the_fund() -> None:
    """Der Fonds sammelt: Der Gewinn 2040 ist die Summe der Ersparnisse der Jahre davor (ohne Zins
    gerechnet nur wenig kleiner), nicht die Ersparnis eines Jahres."""
    base, mixed = table({}), table(MIXED_INDEX)
    net = (mixed["pay_as_you_go_result"] - base["pay_as_you_go_result"]).loc[2029:2040].sum()
    gain = mixed["fund"].loc[2040] - base["fund"].loc[2040]
    assert gain >= net
    assert gain == pytest.approx(net, rel=0.15)  # Zins auf den angesparten Beträgen
    one_year = (mixed["pay_as_you_go_result"] - base["pay_as_you_go_result"]).loc[2040]
    assert gain > 4 * one_year


# --- Punkt 3: Was steckt in den 100 Prozent? -----------------------------------------------------


def test_the_growth_of_the_expenditure_splits_without_a_rest() -> None:
    """Die Ursachen ergeben in jedem Jahr genau das Wachstum seit 2025 (Basis und Mischindex)."""
    for values in (
        {},
        MIXED_INDEX,
        {"reference_age_men": {"reform": {"value": 67, "start": 2030}}},
    ):
        frame = table(values)
        causes = growth_causes(frame)
        total = frame["expenditure"].to_numpy() - frame["expenditure"].iloc[0]
        assert causes["total"] == pytest.approx(total)
        assert sum(causes[name] for name in CAUSES) == pytest.approx(total, abs=1e-6)
        assert not causes["pots"].any()


def test_the_payments_into_the_pots_are_a_cause_of_their_own() -> None:
    """Töpfe eingeschaltet: Einlagen minus Entlastung stehen unter «pots». Solange die Töpfe nur Einlagen haben (bis 2090),
    bleiben die übrigen Ursachen genau die ohne Töpfe, danach entlasten sie auch die 13. Altersrente. Der Export für die
    Seite führt den Posten als eigene Zeile, nicht unter «other»."""
    pots = {"birth_capital_amount": 25000.0, "solidarity_fund_amount": 500.0}
    with_pots, without = table(pots), table({})
    causes, plain = growth_causes(with_pots), growth_causes(without)
    until = YEARS.index(2090)
    for name in CAUSES:
        assert causes[name][:until] == pytest.approx(plain[name][:until], abs=1e-6), name
    added = (with_pots["expenditure"] - without["expenditure"]).to_numpy()
    assert causes["pots"][:until] == pytest.approx(added[:until], abs=1e-3)
    assert causes["pots"][YEARS.index(2030)] > 1000
    assert sum(causes[n] for n in (*CAUSES, "pots")) == pytest.approx(causes["total"], abs=1e-6)
    shown = web_export.growth(with_pots)
    assert shown["other"] == pytest.approx(causes["other"], abs=1e-2)
    assert shown["pots"] == pytest.approx(causes["pots"], abs=1e-2)


def test_the_hundred_percent_contain_the_pension_adjustment() -> None:
    """Die 100 Prozent sind alle Ausgaben des Jahres: Zum Wachstum 2025 bis 2050 tragen die
    Anpassung der Renten (Teuerung und Rest des Mischindexes), die Zahl der Renten und die 13.
    Altersrente bei (Basisfall: 32 und 9, 40 und 14 Prozent, der Rest 5 Prozent)."""
    frame = table({})
    causes = growth_causes(frame)
    position = list(frame.index).index(2050)
    share = {name: float(causes[name][position] / causes["total"][position]) for name in CAUSES}
    assert share["prices"] == pytest.approx(0.322, abs=0.005)
    assert share["beyond_prices"] == pytest.approx(0.093, abs=0.005)
    assert share["pensioners"] == pytest.approx(0.403, abs=0.005)
    assert share["thirteenth_pension"] == pytest.approx(0.140, abs=0.005)
    assert share["mean_pension"] + share["other"] == pytest.approx(0.042, abs=0.005)


def test_a_lower_weight_of_wages_shrinks_only_the_part_beyond_prices() -> None:
    """Mit 25 Prozent Löhnen sinkt der Anteil «über die Teuerung hinaus» (2050: 9,3 auf 4,7 Prozent
    des Wachstums); Teuerung und Zahl der Renten ändern sich in Franken kaum."""
    base, mixed = growth_causes(table({})), growth_causes(table(MIXED_INDEX))
    year = list(table({}).index).index(2050)
    assert mixed["beyond_prices"][year] < 0.6 * base["beyond_prices"][year]
    assert mixed["prices"][year] == pytest.approx(base["prices"][year], rel=0.03)
    assert mixed["pensioners"][year] == pytest.approx(base["pensioners"][year], rel=0.03)
    saved = base["total"][year] - mixed["total"][year]
    assert saved == pytest.approx(
        (base["beyond_prices"][year] - mixed["beyond_prices"][year])
        + (base["prices"][year] - mixed["prices"][year])
        + (base["pensioners"][year] - mixed["pensioners"][year])
        + (base["other"][year] - mixed["other"][year])
        + (base["thirteenth_pension"][year] - mixed["thirteenth_pension"][year])
        + (base["mean_pension"][year] - mixed["mean_pension"][year])
    )


def test_the_13th_pension_is_its_own_cause_from_2026() -> None:
    causes = growth_causes(table({}))
    assert causes["thirteenth_pension"][0] == 0.0
    assert causes["thirteenth_pension"][1] > 0.0


def test_the_logarithmic_mean_lies_between_its_arguments() -> None:
    now = np.array([100.0, 150.0, 80.0, 100.0])
    mean = logarithmic_mean(now, 100.0)
    assert mean[3] == pytest.approx(100.0)  # L(a, a) = a
    assert 100.0 < mean[1] < 150.0
    assert 80.0 < mean[2] < 100.0
    assert mean[1] == pytest.approx(50.0 / np.log(1.5))


def test_the_export_has_the_growth_of_every_run() -> None:
    result = web_export.calculate("base", {})
    growth = result["growth"]
    assert set(growth) == {"total", *CAUSES, "pots"}
    assert len(growth["total"]) == len(result["yearly"]["expenditure"])
    assert growth["total"][0] == 0.0
    runs = web_export.run_entry(web_export.site_runs()[0])
    assert runs["growth"]["total"][5] == pytest.approx(growth["total"][5])
