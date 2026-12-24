"""The result of a proposal (``src/ahv_model/web_result.py``): who pays, the pension, the whole.

The groups must add up to what the model says, for every example of the website, and no number may
be a formula of its own. Each rule is also tried against a broken version of itself, so a test that
could never fail does not count.
"""

from __future__ import annotations

import dataclasses
import json
import shutil
import subprocess
from collections.abc import Mapping
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np
import pytest

from ahv_model import paths, web_export, web_result
from ahv_model.model import run
from ahv_model.web_export import SliderError, resolved_settings
from ahv_model.yaml_io import read_yaml

WEB_DIR = paths.REPO_ROOT / "web"
EMPLOYEE, EMPLOYER = "contribution_rate_employee", "contribution_rate_employer"
VAT, INDEX = "vat_ahv_standard_rate_points", "pension_index_wage_weight"
AGES: tuple[str, ...] = ("reference_age_men", "reference_age_women")
FEDERAL = "federal_contribution_rate"


def reform(value: float, start: int = 2030, **more: Any) -> dict[str, Any]:
    """A reform as the calculator writes it; ``per_year`` and ``then`` on request."""
    return {"reform": {"value": value, "start": start, **more}}


HIGHER_AGE = reform(66, 2030, per_year=0.25, then=[{"value": 67, "start": 2036, "per_year": 0.25}])
PROPOSALS: dict[str, dict[str, Any]] = {
    "A": {
        EMPLOYEE: reform(0.0455),
        EMPLOYER: reform(0.0455),
        VAT: reform(1.9),
        INDEX: reform(0.4),
    },
    "B": dict.fromkeys(AGES, HIGHER_AGE),
    "C": {
        "couple_pension_cap_factor": reform(2.0),
        EMPLOYEE: reform(0.049),
        EMPLOYER: reform(0.049),
    },
    "D": {INDEX: reform(0.25), "full_pension_contribution_years": reform(45, per_year=0.25)},
    "E": {FEDERAL: reform(0.25)},
    "F": {"credit_effect_factor": reform(1.5)},
}
"""The six invented proposals of the design, each from another camp."""

LATE = {EMPLOYEE: reform(0.0455, 2051), EMPLOYER: reform(0.0455, 2051), VAT: reform(1.9, 2051)}
BIRTH = "birth_capital_amount"
SOLIDARITY = "solidarity_fund_amount"

EXAMPLES: dict[str, dict[str, Any]] = {
    example["id"]: web_export.site_settings(example["values"])
    for example in read_yaml(WEB_DIR / "examples.yaml")["examples"]
}
"""The prepared examples of the website."""

POT_CASES: dict[str, dict[str, Any]] = {
    "Topf, der Bund zahlt": {BIRTH: 30000, "birth_capital_financed_by_ahv": 0},
    "Topf, Bund und Kantone zahlen": {SOLIDARITY: 5000, "solidarity_fund_financed_by_ahv": 2},
    "Topf ohne Bundesbeitrag": {BIRTH: 30000, "birth_capital_in_federal_base": 0},
}
ALL_CASES = {**PROPOSALS, **EXAMPLES, **POT_CASES, "spät": LATE}


@pytest.fixture(scope="module")
def law() -> web_result.ProposalRun:
    """The run under current law."""
    return web_result.kept_run("base", {})


@pytest.fixture(scope="module")
def rules() -> dict[str, Any]:
    """The ways into law."""
    content: dict[str, Any] = read_yaml(WEB_DIR / "recht" / "huerden.yaml")
    return content


@cache
def _table(based_on: str, settings: str) -> Any:
    return run(resolved_settings(based_on, json.loads(settings))).yearly


def yearly_of(values: Mapping[str, Any], based_on: str = "base") -> Any:
    """The yearly table, straight from the core and past everything that is tested here."""
    return _table(based_on, json.dumps(values, sort_keys=True))


def mean_change(values: Mapping[str, Any], column: str, period: tuple[int, int]) -> float:
    """Mean change of a column at prices of 2025 against current law, in billion francs."""
    changed, before = (
        table[column] / table["price_index"] for table in (yearly_of(values), yearly_of({}))
    )
    first, last = period
    return float((changed - before).loc[first:last].mean()) / 1000


# --- who pays ------------------------------------------------------------------------------------


@pytest.mark.parametrize("name", ALL_CASES)
def test_the_groups_add_up_to_the_change_of_the_pay_as_you_go_result(name: str) -> None:
    who = web_result.who_pays("base", ALL_CASES[name])
    assert list(who) == list(web_result.PERIODS)
    for period, years in web_result.PERIODS.items():
        total = sum(who[period][group] for group in web_result.GROUPS)
        expected = mean_change(ALL_CASES[name], "pay_as_you_go_result", years)
        assert total == pytest.approx(expected, rel=1e-9, abs=1e-12), f"{name}, {period}"


def test_a_start_in_2051_gives_nothing_first_and_then_five_point_eight_billion() -> None:
    who = web_result.who_pays("base", LATE)
    assert set(who["2030_2050"].values()) == {0.0}
    later = who["2051_2070"]
    assert sum(later[group] for group in web_result.GROUPS) == pytest.approx(5.785, abs=0.001)
    assert later["employees"] == later["employers"] == pytest.approx(1.505, abs=0.001)
    assert later["consumption"] == pytest.approx(2.775, abs=0.001)


@pytest.mark.parametrize(
    ("group", "column", "sign"),
    [
        ("federal", "federal_contribution", 1),
        ("consumption", "vat_revenue", 1),
        ("pensioners", "expenditure", -1),
    ],
)
def test_a_group_is_the_column_of_the_model_at_prices_of_2025(
    group: str, column: str, sign: int
) -> None:
    values = {**PROPOSALS["A"], "inflation": {"support": 0.03}}
    who = web_result.who_pays("base", values)
    for period, years in web_result.PERIODS.items():
        expected = sign * mean_change(values, column, years)
        assert who[period][group] == pytest.approx(expected, rel=1e-9)
        assert abs(expected) > 0.1  # the test says something


def test_the_contributions_are_split_by_the_two_rates() -> None:
    who = web_result.who_pays("base", {EMPLOYEE: reform(0.0535)})["2030_2050"]
    assert who["employers"] == pytest.approx(0, abs=1e-9)
    more = mean_change({EMPLOYEE: reform(0.0535)}, "contributions", (2030, 2050))
    assert who["employees"] == pytest.approx(more, rel=1e-9)
    shifted = web_result.who_pays("base", {EMPLOYEE: reform(0.04), EMPLOYER: reform(0.047)})
    assert shifted["2030_2050"]["employees"] < -2 < 2 < shifted["2030_2050"]["employers"]


def test_money_for_a_pot_is_no_money_for_pensioners() -> None:
    """The naive sum would say that pensioners get 2.9 billion more a year."""
    who = web_result.who_pays("base", EXAMPLES["kapital_pro_geburt"])["2030_2050"]
    assert who["pensioners"] == 0
    assert who["other"] == pytest.approx(-2.913, abs=0.001)
    assert who["federal"] == pytest.approx(0.588, abs=0.001)
    assert "outside" not in who


def test_a_pot_that_replaces_pensions_takes_nothing_from_pensioners() -> None:
    values = {BIRTH: 30000}
    parts = web_result.kept_run("base", values).parts
    before = web_result.kept_run("base", {}).parts
    late = web_result.kept_run("base", {}).years >= 2110
    relief = yearly_of(values)["birth_capital_relief"].to_numpy()[late]
    assert relief.min() > 10_000  # million francs: the pot pays pensions by then
    np.testing.assert_allclose(parts["pensioners"][late], before["pensioners"][late], rtol=1e-12)
    assert (parts["other"] - before["other"])[late].min() > 1000


def test_what_others_pay_for_a_pot_stands_outside_the_sum() -> None:
    who = web_result.who_pays("base", POT_CASES["Topf, der Bund zahlt"])["2030_2050"]
    assert {who[group] for group in web_result.GROUPS} == {0.0}
    assert who["outside"]["federal"] == pytest.approx(2.497, abs=0.001)
    assert who["outside"]["cantons"] == 0
    both = web_result.who_pays("base", POT_CASES["Topf, Bund und Kantone zahlen"])["2030_2050"]
    assert both["outside"]["cantons"] > both["outside"]["federal"] > 0.1


def test_vat_that_goes_to_the_confederation_still_comes_from_consumers() -> None:
    """The numbers in decision D-3.3: nobody buys more cheaply because the money goes elsewhere."""
    values = {"vat_demography_point_ahv_share": reform(0.0)}
    lost = mean_change(values, "vat_revenue", (2030, 2050))
    assert lost == pytest.approx(-4.34, abs=0.01)
    who = web_result.who_pays("base", values)["2030_2050"]
    assert who["consumption"] == pytest.approx(0, abs=1e-9)
    assert who["federal"] == pytest.approx(lost, rel=1e-9)
    more = {**values, VAT: reform(1.9)}
    dearer = web_result.who_pays("base", {VAT: reform(1.9)})["2030_2050"]["consumption"]
    paid = web_result.who_pays("base", more)["2030_2050"]["consumption"]
    assert paid == pytest.approx(dearer, rel=1e-9)


def test_a_fund_that_the_ahv_pays_relieves_confederation_and_cantons() -> None:
    values = {SOLIDARITY: 5000, "solidarity_fund_payout_after_years": 0}
    who = web_result.who_pays("base", values)["2030_2050"]
    assert who["outside"]["federal"] == pytest.approx(-0.13, abs=0.01)
    assert who["outside"]["cantons"] == pytest.approx(-0.29, abs=0.01)
    assert who["other"] < -0.3


def test_a_pot_that_pays_out_what_it_takes_relieves_as_much_as_it_costs() -> None:
    values = {
        SOLIDARITY: 20000,
        "solidarity_fund_financed_by_ahv": 2,
        "solidarity_fund_payout_after_years": 0,
    }
    assert "outside" not in web_result.who_pays("base", values)["2030_2050"]


def test_the_example_of_the_decision_on_who_pays() -> None:
    """The numbers in decision D-3.3."""
    who = web_result.who_pays("base", PROPOSALS["A"])["2030_2050"]
    rounded = {group: round(who[group], 1) for group in web_result.GROUPS}
    assert rounded == {
        "employees": 1.2,
        "employers": 1.2,
        "federal": -0.1,
        "consumption": 2.2,
        "pensioners": 0.5,
        "other": 0.0,
    }
    assert round(sum(who.values()), 1) == 4.9
    share = resolved_settings("base", {}).at_start("personal_contribution_share")
    assert share == pytest.approx(0.054, abs=0.0005)
    assert share * (who["employees"] + who["employers"]) / 2 == pytest.approx(0.06, abs=0.005)


# --- the pension ---------------------------------------------------------------------------------


def test_the_pension_is_the_mean_over_men_and_women_with_the_13th_pension() -> None:
    """Nobody but the model multiplies a pension level by the minimum pension."""
    yearly = yearly_of({})
    kept = web_result.kept_run("base", {})
    men, women = (yearly[f"mean_pension_switzerland_{sex}"] for sex in ("men", "women"))
    weight = yearly["old_age_pensioners_switzerland_men"] / (
        yearly["old_age_pensioners_switzerland_men"]
        + yearly["old_age_pensioners_switzerland_women"]
    )
    parameters = resolved_settings("base", {})
    level = (men * weight + women * (1 - weight)) * yearly["minimum_pension"]
    monthly = level * parameters.at_start("pension_calibration") / yearly["price_index"]
    with_13th = monthly * (12 + parameters["thirteenth_pension_twelfths"]) / 12
    np.testing.assert_allclose(kept.columns[web_result.PENSION_COLUMN], with_13th, rtol=1e-12)
    assert kept.at(web_result.PENSION_COLUMN, 2050) == pytest.approx(2219.3, abs=0.1)


def test_without_the_13th_pension_the_mean_pension_falls_by_a_thirteenth(
    law: web_result.ProposalRun,
) -> None:
    kept = web_result.kept_run("base", {"thirteenth_pension_twelfths": 0})
    before, after = (one.at(web_result.PENSION_COLUMN, 2050) for one in (law, kept))
    assert before is not None and after is not None
    assert after / before == pytest.approx(12 / 13, rel=1e-12)


def test_the_pensions_of_the_decision(law: web_result.ProposalRun) -> None:
    """The numbers in decision D-3.4."""
    column = web_result.PENSION_COLUMN
    levels = [law.at(column, year) for year in (2026, 2050, 2070)]
    assert [round(level) for level in levels if level is not None] == [2126, 2219, 2401]
    before = law.columns[column][law.years == 2050][0]
    for values, change in (({"thirteenth_pension_twelfths": 0}, -171), (PROPOSALS["B"], -5)):
        kept = web_result.kept_run("base", values)
        assert round(kept.columns[column][kept.years == 2050][0] - before) == change


# --- the whole result ----------------------------------------------------------------------------


def content_of(values: Mapping[str, Any], *steps: list[str], **more: Any) -> dict[str, Any]:
    """The content of a proposal with one step per list of levers."""
    listed = [{"id": f"m{n}", "levers": levers} for n, levers in enumerate(steps, start=1)]
    return {
        "format": 1,
        "settings": {"scenario": "base", "values": dict(values)},
        "steps": listed,
        **more,
    }


def result_of(content: Mapping[str, Any], rules: Mapping[str, Any]) -> dict[str, Any]:
    """The whole result of a proposal."""
    return web_result.proposal_result(web_result.Proposal(content), rules)


A_STEPS = ([EMPLOYEE, EMPLOYER], [VAT], [INDEX])


def test_the_effects_are_those_of_the_calculator(rules: dict[str, Any]) -> None:
    """Decision L-3.5: the same runs, the same differences, to the last digit."""
    values = PROPOSALS["A"]
    result = result_of(content_of(values, *A_STEPS), rules)["result"]
    groups = {f"m{n}": levers for n, levers in enumerate(A_STEPS, start=1)}
    known = web_export.effects("base", values, groups, "fund_ratio")
    before = dict(zip(known["years"], known["reference"]["level"], strict=True))
    for lever in known["levers"]:
        level = dict(zip(known["years"], lever["level"], strict=True))
        mine = next(
            effect
            for effect in result["effects"]
            if groups.get(effect["step"]) == lever["parameters"]
        )
        for year in web_result.EFFECT_YEARS:
            assert mine["by_year"][str(year)] == level[year] - before[year]


def test_the_steps_and_what_they_do_together_give_the_whole(
    law: web_result.ProposalRun, rules: dict[str, Any]
) -> None:
    result = result_of(content_of(PROPOSALS["A"], *A_STEPS), rules)["result"]
    assert [effect["step"] for effect in result["effects"]] == ["m1", "m2", "m3", "together"]
    whole = web_result.kept_run("base", PROPOSALS["A"])
    for year in web_result.EFFECT_YEARS:
        total = sum(effect["by_year"][str(year)] for effect in result["effects"])
        after, before = whole.at("fund_ratio", year), law.at("fund_ratio", year)
        assert after is not None and before is not None
        assert total == pytest.approx(after - before, rel=1e-9)


def test_the_effects_name_the_year_of_the_goal_too(rules: dict[str, Any]) -> None:
    """A goal in 2040 needs bars for 2040. A year outside the model has no number."""
    tests = [{"quantity": "fund_ratio", "year": year, "min": 100} for year in (2040, 2200)]
    content = content_of(PROPOSALS["A"], *A_STEPS, goal={"text": "", "tests": tests})
    effects = result_of(content, rules)["result"]["effects"]
    fund = {name: yearly_of(PROPOSALS["A"] if name else {})["fund_ratio"] for name in (True, False)}
    for effect in effects:
        assert list(effect["by_year"]) == ["2040", "2050", "2070", "2200"]
        assert effect["by_year"]["2200"] is None
    for year in (2040, 2050, 2070):
        total = sum(effect["by_year"][str(year)] for effect in effects)
        assert total == pytest.approx(fund[True].loc[year] - fund[False].loc[year], rel=1e-9)


def test_two_other_ways_with_one_name_are_refused(rules: dict[str, Any]) -> None:
    """Otherwise one of them would vanish without a word."""
    way_out = {"id": "a1", "settings": {"scenario": "base", "values": {VAT: reform(1.7)}}}
    content = content_of(PROPOSALS["E"], [FEDERAL])
    content["steps"][0]["alternatives"] = [way_out, way_out]
    assert ask(content=content, rules=rules)["problems"] == [{"code": "bad_request"}]


def test_the_card_and_the_series_say_what_the_runs_say(rules: dict[str, Any]) -> None:
    values = PROPOSALS["B"]
    answer = result_of(content_of(values, list(AGES)), rules)
    card, result = answer["card"], answer["result"]
    tables = {scenario: yearly_of(values, scenario) for scenario in ("base", "low", "high")}
    for scenario, table in tables.items():
        short = result["runs"][scenario]
        assert short["years"] == {"from": 2025, "to": 2130}
        assert short["yearly"]["fund_ratio"] == table["fund_ratio"].tolist()
        assert short["landmarks"] == web_export.landmarks(table)
        assert (
            result["without"][scenario]["yearly"]["fund_ratio"]
            == yearly_of({}, scenario)["fund_ratio"].tolist()
        )
    for year in web_result.EFFECT_YEARS:
        months = {s: float(t["fund_ratio"].loc[year]) * 12 / 100 for s, t in tables.items()}
        assert card["fund_months"][str(year)] == months["base"]
        assert card["fund_low_high"][str(year)] == [months["low"], months["high"]]
    assert card["pension_2050"] == pytest.approx(
        result["pension"]["2050"]["with"] - result["pension"]["2050"]["without"], abs=1e-9
    )
    assert (card["starts"], card["latest_start"]) == (2030, 2036)
    assert card["measures"] == list(AGES)
    assert card["who_pays"] == result["who_pays"] == web_result.who_pays("base", values)
    assert "own" not in result["runs"]


def test_own_assumptions_never_reach_the_card(rules: dict[str, Any]) -> None:
    """All proposals stand on the same assumptions; those of the person have a run of their own."""
    plain = result_of(content_of(PROPOSALS["E"], [FEDERAL]), rules)
    values = {
        **PROPOSALS["E"],
        "real_wage_growth": {"support": 0.02},
        "assumption.neue_renten": "kurz",
    }
    content = content_of(values, [FEDERAL])
    content["settings"]["scenario"] = "base"
    own = result_of(content, rules)
    assert own["card"] == plain["card"]
    assert own["result"]["effects"] == plain["result"]["effects"]
    fund = own["result"]["runs"]["own"]["yearly"]["fund_ratio"]
    assert fund == yearly_of(values)["fund_ratio"].tolist()
    assumed = {name: setting for name, setting in values.items() if name != FEDERAL}
    without = own["result"]["without"]["own"]["yearly"]["fund_ratio"]
    assert without == yearly_of(assumed)["fund_ratio"].tolist()
    assert fund != plain["result"]["runs"]["base"]["yearly"]["fund_ratio"]


def test_the_return_of_a_pot_is_an_assumption_and_no_measure(rules: dict[str, Any]) -> None:
    """Two proposals with the same pot differ on their cards only if a law would differ."""
    plain = result_of(content_of({BIRTH: 30000}, [BIRTH]), rules)
    values = {
        BIRTH: 30000,
        "birth_capital_nominal_return": 0.08,
        "birth_capital_inflation": 0.02,
        "birth_capital_cost_rate": 0.0,
    }
    own = result_of(content_of(values, [BIRTH]), rules)
    assert own["card"] == plain["card"]
    assert own["result"]["effects"] == plain["result"]["effects"]
    fund = own["result"]["runs"]["own"]["yearly"]["fund_ratio"]
    assert fund == yearly_of(values)["fund_ratio"].tolist()
    assert fund[-1] > plain["result"]["runs"]["base"]["yearly"]["fund_ratio"][-1] + 100


def test_an_assumption_that_changes_nothing_gives_no_run_of_its_own(rules: dict[str, Any]) -> None:
    """The example «Referenzalter 66» of the website names the two values the model has anyway."""
    values = EXAMPLES["referenzalter_66"]
    assert set(values) - set(AGES)
    assert "own" not in result_of(content_of(values, list(AGES)), rules)["result"]["runs"]


def test_a_pot_keeps_its_settings_and_starts_with_its_first_payment(rules: dict[str, Any]) -> None:
    values = {BIRTH: 30000, "birth_capital_start_year": 2035, INDEX: reform(0.4)}
    answer = result_of(content_of(values, [INDEX], [BIRTH]), rules)
    pot = next(effect for effect in answer["result"]["effects"] if effect["step"] == "m2")
    alone = web_result.kept_run("base", {BIRTH: 30000, "birth_capital_start_year": 2035})
    before = web_result.kept_run("base", {})
    difference = alone.columns["fund_ratio"] - before.columns["fund_ratio"]
    assert pot["by_year"]["2050"] == difference[before.years == 2050][0]
    assert (answer["card"]["starts"], answer["card"]["latest_start"]) == (2030, 2035)
    assert answer["card"]["measures"] == [INDEX, BIRTH]


def test_a_measure_without_a_step_and_a_step_without_a_measure(rules: dict[str, Any]) -> None:
    values = {VAT: reform(1.9), INDEX: reform(0.4), "real_wage_growth": {"support": 0.02}}
    result = result_of(content_of(values, [VAT], ["real_wage_growth"], []), rules)["result"]
    effects = {effect["step"]: effect for effect in result["effects"]}
    assert list(effects) == ["m1", "m2", "m3", "other", "together"]
    nothing = {"by_year": {"2050": None, "2070": None}}
    assert effects["m2"] == {"step": "m2", **nothing}
    assert effects["m3"] == {"step": "m3", **nothing}
    assert effects["other"]["by_year"]["2050"] > 5
    assert effects["together"]["by_year"]["2050"] is not None


def test_a_result_has_the_form_the_server_accepts(tmp_path: Path, rules: dict[str, Any]) -> None:
    """``Card`` and ``Result`` in ``server/schnittstelle.yaml``, checked by the server's own code."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    own = {**PROPOSALS["A"], "real_wage_growth": {"support": 0.02}}
    marks = {"goal": {"text": "[[need vat_points m1 2050]] [[m fund_used_up_first alles]]"}}
    contents = [
        content_of(own, *A_STEPS, **marks),
        content_of(POT_CASES["Topf, Bund und Kantone zahlen"], [SOLIDARITY]),
        content_of({}),
    ]
    contents[0]["steps"][0]["alternatives"] = [
        {"id": "a1", "settings": {"scenario": "base", "values": {VAT: reform(2.4)}}}
    ]
    answers = [json.loads(web_export.to_json(result_of(content, rules))) for content in contents]
    model = {"version": "2.0.0", "commit": "a" * 40, "data_as_of": "2025-12-31"}
    for answer in answers:  # the website adds these (ergebnis.js)
        answer["card"]["model"] = answer["result"]["model"] = model
        answer["result"]["computed_at"] = "2026-12-24T12:00:00.000Z"
    (tmp_path / "answers.json").write_text(json.dumps(answers), encoding="utf-8")
    frame = (paths.REPO_ROOT / "server" / "src" / "rahmen").as_uri()
    (tmp_path / "check.mjs").write_text(
        'import { readFileSync } from "node:fs";\n'
        f'import {{ FORMS }} from "{frame}/aufrufe.js";\n'
        f'import {{ answerProblems }} from "{frame}/formen.js";\n'
        'const answers = JSON.parse(readFileSync(process.argv[2], "utf8"));\n'
        "const wrong = ({ card, result }) =>\n"
        "  [...answerProblems(FORMS.Card, card), ...answerProblems(FORMS.Result, result)];\n"
        "const broken = structuredClone(answers[0]);\n"
        "broken.result.who_pays['2030_2050'].kantone = 1;\n"
        "console.log(JSON.stringify([...answers, broken].map(wrong)));\n",
        encoding="utf-8",
    )
    done = subprocess.run(
        [node, str(tmp_path / "check.mjs"), str(tmp_path / "answers.json")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    *found, broken = json.loads(done.stdout)
    assert found == [[], [], []]
    assert broken, "die Prüfung findet nichts, auch wenn etwas falsch ist"


def test_a_reform_that_starts_after_2070_says_so(rules: dict[str, Any]) -> None:
    values = {VAT: reform(1.9, 2080)}
    card = result_of(content_of(values, [VAT]), rules)["card"]
    assert (card["starts"], card["latest_start"]) == (2080, 2080)
    assert set(card["who_pays"]["2051_2070"].values()) == {0.0}


# --- marks, other ways, other assumptions --------------------------------------------------------


def test_every_mark_in_a_text_gets_the_value_of_its_run(rules: dict[str, Any]) -> None:
    text = (
        "Ohne Änderung ist das Geld [[m fund_used_up_first ohne]] aufgebraucht. Mit allem steht der "
        "Fonds bei [[q fund_ratio alles 2050]], mit dem ersten Schritt bei [[q fund_ratio m1 2050]]. "
        "Dann fehlen noch [[need vat_points m1 2050]] Punkte. Die Rente ist "
        "[[q mean_pension_2025_prices alles 2050]]. Nie: [[m fund_used_up_first alles]]. "
        "Unbekannt: [[q gibt_es_nicht alles 2050]] [[q fund_ratio m9 2050]] [[q fund_ratio alles 2900]]"
    )
    values = {**dict.fromkeys(AGES, reform(66, per_year=0.25)), VAT: reform(1.7)}
    content = content_of(values, list(AGES), [VAT], goal={"text": text})
    marks = result_of(content, rules)["result"]["placeholders"]
    first = dict.fromkeys(AGES, reform(66, per_year=0.25))
    assert marks["m fund_used_up_first ohne"] == 2045
    assert marks["m fund_used_up_first alles"] is None
    assert marks["q fund_ratio alles 2050"] == yearly_of(values)["fund_ratio"].loc[2050]
    assert marks["q fund_ratio m1 2050"] == yearly_of(first)["fund_ratio"].loc[2050]
    unknown = ("q gibt_es_nicht alles 2050", "q fund_ratio m9 2050", "q fund_ratio alles 2900")
    assert [marks[name] for name in unknown] == [None, None, None]
    need = web_export.calculate("base", first, {"year": 2050})["financing_need"]
    assert marks["need vat_points m1 2050"] == need["vat_points"]
    assert len(marks) == 9


def test_the_need_aims_at_the_goal_of_the_proposal(rules: dict[str, Any]) -> None:
    goal = {
        "text": "Es fehlen [[need vat_points ohne 2050]].",
        "tests": [{"quantity": "fund_ratio", "year": 2050, "min": 50}],
    }
    content = content_of(PROPOSALS["E"], [FEDERAL], goal=goal)
    points = result_of(content, rules)["result"]["placeholders"]["need vat_points ohne 2050"]
    assert 0.1 < points < 1
    parameters = resolved_settings(
        "base", {}
    )  # the calculator takes whole tenths, the core any value
    path = parameters[VAT] + points * (parameters.years >= 2030)
    more = dataclasses.replace(parameters, values={**parameters.values, VAT: path})
    assert run(more).yearly["fund_ratio"].loc[2050] == pytest.approx(50, abs=0.01)


def test_other_ways_and_other_assumptions_are_runs_of_their_own(rules: dict[str, Any]) -> None:
    other = {"scenario": "low", "values": {VAT: reform(2.4), "real_wage_growth": {"support": 0.0}}}
    content = content_of(
        PROPOSALS["B"],
        list(AGES),
        goal={"text": "", "tests": [{"quantity": "fund_ratio", "year": 2060, "min": 100}]},
    )
    content["steps"][0]["alternatives"] = [{"id": "a1", "settings": other}, {"id": "a2"}]
    result = result_of(content, rules)["result"]
    fund = yearly_of({VAT: reform(2.4)})["fund_ratio"]  # like the proposal: measures only, base
    assert result["alternatives"] == {"a1": {str(y): fund.loc[y] for y in (2050, 2060, 2070)}}
    points = result["turning_points"]
    known = web_export.inputs().assumptions.assumptions
    assert set(points) == {
        "szenario:bevoelkerung",
        *(f"annahme:{key}" for key in known),
        "regler:reference_age_pass_through_labour",
    }
    shorter = yearly_of({**PROPOSALS["B"], "assumption.neue_renten": "kurz"})["fund_ratio"]
    assert points["annahme:neue_renten"]["kurz"]["2060"] == shorter.loc[2060]
    low = yearly_of(PROPOSALS["B"], "low")["fund_ratio"]
    assert points["szenario:bevoelkerung"]["low"]["2050"] == low.loc[2050]


def test_how_long_people_work_only_matters_with_another_reference_age() -> None:
    cases = web_result.Proposal(content_of(PROPOSALS["E"], [FEDERAL])).other_assumptions()
    assert "regler:reference_age_pass_through_labour" not in cases


# --- the way into law ----------------------------------------------------------------------------


def way(values: Mapping[str, Any], rules: Mapping[str, Any], *levers: str) -> Any:
    """The way of some levers inside a proposal, by default of all of them."""
    changed, before = web_result.kept_run("base", values), web_result.kept_run("base", {})
    return web_result.way_into_law(levers or values, changed, before, rules)


@pytest.mark.parametrize(
    ("values", "path"),
    [
        ({EMPLOYEE: reform(0.046), EMPLOYER: reform(0.046)}, "law"),
        ({EMPLOYEE: reform(0.046)}, "constitution"),
        ({EMPLOYEE: reform(0.046), EMPLOYER: reform(0.046, 2032)}, "constitution"),
        ({VAT: reform(1.9)}, "constitution"),
        ({VAT: reform(1.0)}, "law"),
        ({VAT: reform(0.4)}, "law"),
        ({VAT: reform(0.3)}, "constitution"),
        ({FEDERAL: reform(0.3)}, "law"),
        ({"thirteenth_pension_twelfths": 0}, "constitution"),
        ({"thirteenth_pension_twelfths": reform(2.0)}, "law"),
        ({"pensioner_allowance": reform(0.0222)}, "ordinance"),
        ({"pensioner_allowance": reform(0.024)}, "law"),
        ({"pensioner_allowance": reform(0.0228)}, "ordinance"),  # 18 pensions of 1280 francs
        ({"pensioner_allowance": reform(0.022), "minimum_pension": reform(1100)}, "law"),
        ({"early_withdrawal_reduction_rate": reform(0.05)}, "ordinance"),
        ({"early_withdrawal_reduction_rate": reform(0.0)}, "law"),
        ({BIRTH: 30000}, "unclear"),
    ],
)
def test_the_way_depends_on_the_value_and_on_the_other_half(
    values: dict[str, Any], path: str, rules: dict[str, Any]
) -> None:
    assert way(values, rules)["path"] == path


def test_the_highest_way_counts_and_what_is_unclear_stands_next_to_it(
    rules: dict[str, Any],
) -> None:
    both = way({INDEX: reform(0.4), VAT: reform(1.9), SOLIDARITY: 5000}, rules)
    assert (both["path"], both["unclear"]) == ("constitution", True)
    assert both["articles"][0].startswith("Art. 130")
    assert both["articles"][1].startswith("Art. 33ter")
    assert "Art. 112a BV" in both["articles"][-1]
    ages = way({"reference_age_men": reform(66)}, rules)
    assert (ages["path"], ages["unclear"]) == ("law", True)


def test_a_way_passed_through_on_the_transition_counts(rules: dict[str, Any]) -> None:
    """VAT goes to 1.2 points in the end, but over more than 1.4 points on its way."""
    values = {VAT: reform(1.9, then=[{"value": 1.2, "start": 2040}])}
    assert way(values, rules)["path"] == "constitution"
    # It rises by 0.1 points a year and turns back in the second year. It never gets to 1.9 points.
    turning = reform(1.9, 2030, per_year=0.1, then=[{"value": 1.2, "start": 2031}])
    path = web_result.kept_run("base", {VAT: turning}).levers[VAT]
    assert path.max() == pytest.approx(1.5) and path[-1] == pytest.approx(1.2)
    assert way({VAT: turning}, rules)["path"] == "constitution"


def test_the_bound_of_the_allowance_is_that_of_every_year(rules: dict[str, Any]) -> None:
    """Prices lift the minimum pension, so a sum that is too high in 2030 is allowed later."""
    minimum = yearly_of({})["minimum_pension"]
    sums = {year: 18 * float(minimum.loc[year]) / 1e6 for year in (2030, 2060)}
    assert sums[2030] < 0.0246 < sums[2060]
    assert way({"pensioner_allowance": reform(0.0246, 2060)}, rules)["path"] == "ordinance"
    assert way({"pensioner_allowance": reform(0.0246, 2030)}, rules)["path"] == "law"


def test_two_steps_that_raise_both_halves_need_a_law_only(rules: dict[str, Any]) -> None:
    values = {EMPLOYEE: reform(0.046), EMPLOYER: reform(0.046)}
    assert way(values, rules, EMPLOYEE)["path"] == "law"
    assert way({EMPLOYEE: reform(0.046)}, rules, EMPLOYEE)["path"] == "constitution"
    assert way({EMPLOYEE: reform(0.046), VAT: reform(1.2)}, rules, VAT)["path"] == "law"


def test_a_setting_equal_to_the_law_is_no_measure(rules: dict[str, Any]) -> None:
    values = {VAT: reform(1.4), INDEX: reform(0.4)}
    assert way(values, rules, VAT) is None
    card = result_of(content_of(values, [VAT], [INDEX]), rules)["card"]
    assert card["measures"] == [INDEX]
    assert card["legal_path"] == ["law"]


# --- the way through the browser -----------------------------------------------------------------


def ask(**request: Any) -> dict[str, Any]:
    """One question of the browser."""
    answer: dict[str, Any] = json.loads(web_result.proposal_json(json.dumps(request)))
    return answer


def test_step_by_step_gives_the_same_as_at_once(rules: dict[str, Any]) -> None:
    """With everything that needs a run: own assumptions, marks, other ways, another age."""
    values = {**PROPOSALS["D"], **PROPOSALS["B"], "real_wage_growth": {"support": 0.01}}
    text = "[[need vat_points m1 2050]] [[q fund_ratio m2 2060]] [[need contribution_points ohne 2060]]"
    content = content_of(values, [INDEX], [*AGES], goal={"text": text})
    content["steps"][0]["alternatives"] = [{"id": "a1", "settings": {"values": {VAT: reform(1.7)}}}]
    steps = ask(content=content, rules=rules, step=0)["steps"]
    assert steps == len(web_result.Proposal(content).work())
    for step in range(1, steps):
        assert ask(content=content, rules=rules, step=step) == {"ok": True, "steps": steps}
    kept = (web_result._outcome, web_result._need)
    before = [one.cache_info().misses for one in kept]
    answer = ask(content=content, rules=rules)
    assert [one.cache_info().misses for one in kept] == before, "ein Lauf fehlte in den Schritten"
    assert answer["card"] == json.loads(json.dumps(result_of(content, rules)["card"]))


def test_what_the_model_refuses_comes_back_as_words(rules: dict[str, Any]) -> None:
    outside = ask(content=content_of({VAT: reform(9)}, [VAT]), rules=rules)
    assert outside["problems"][0]["code"] == "outside_range"
    unknown = ask(content=content_of({"gibt_es_nicht": 1}, []), rules=rules)
    assert unknown["problems"][0]["code"] == "unknown_parameter"
    assert ask(content={"steps": []}, rules=rules)["problems"] == [{"code": "bad_request"}]
    assert json.loads(web_result.proposal_json("{"))["ok"] is False


@pytest.mark.parametrize("name", sorted(web_result.RESERVED))
def test_no_step_takes_the_name_of_something_else(name: str, rules: dict[str, Any]) -> None:
    """A step «together» would look like the effect of the measures on each other."""
    content = content_of(PROPOSALS["A"], [VAT], [INDEX])
    content["steps"][0]["id"] = name
    assert ask(content=content, rules=rules)["problems"] == [{"code": "bad_request"}]
    content["steps"][0]["id"] = "m2"  # the name of the other one
    assert ask(content=content, rules=rules)["problems"] == [{"code": "bad_request"}]


@pytest.mark.parametrize(
    ("tests", "fits"),
    [
        ([{"quantity": "fund_ratio", "year": 2050, "min": None}], True),  # not filled in yet
        ([{"quantity": "fund_ratio", "year": "", "min": 100}], True),
        ([{"quantity": "fund_ratio"}], True),
        ([1], False),
        (["fund_ratio"], False),
    ],
)
def test_a_goal_may_be_unfinished_but_not_of_another_form(
    tests: list[Any], fits: bool, rules: dict[str, Any]
) -> None:
    content = content_of(PROPOSALS["E"], [FEDERAL], goal={"text": "", "tests": tests})
    answer = ask(content=content, rules=rules)
    assert answer["ok"] is fits
    assert fits or answer["problems"] == [{"code": "bad_request"}]


def test_a_text_full_of_marks_does_not_keep_the_browser_busy(rules: dict[str, Any]) -> None:
    marks = " ".join(f"[[need vat_points alles {year}]]" for year in range(2031, 2130))
    text = marks + " ".join(f"[[need contribution_points m1 {year}]]" for year in range(2031, 2130))
    answer = ask(content=content_of(PROPOSALS["E"], [FEDERAL], summary=text), rules=rules, step=0)
    assert answer["problems"][0]["code"] == "too_much_work"


def test_a_step_the_model_refuses_alone_has_no_number(
    monkeypatch: pytest.MonkeyPatch, rules: dict[str, Any]
) -> None:
    real = web_result.compute_run

    def refusing(based_on: str, values: Mapping[str, Any]) -> web_result.ProposalRun:
        if set(values) == {VAT} or (based_on == "low" and values):
            raise ValueError("passt nur zusammen")
        return real(based_on, values)

    monkeypatch.setattr(web_result, "compute_run", refusing)
    web_result._outcome.cache_clear()
    values = {VAT: reform(1.6), INDEX: reform(0.45)}
    answer = result_of(content_of(values, [VAT], [INDEX]), rules)
    web_result._outcome.cache_clear()
    alone, other, together = answer["result"]["effects"]
    assert alone["by_year"] == together["by_year"] == {"2050": None, "2070": None}
    assert alone["legal"]["path"] == "constitution" and "who_pays" not in alone
    assert other["by_year"]["2050"] > 1
    assert answer["card"]["fund_low_high"]["2050"][0] is None
    assert "low" not in answer["result"]["runs"]


def test_a_mistake_in_the_code_is_no_bad_request(
    monkeypatch: pytest.MonkeyPatch, rules: dict[str, Any]
) -> None:
    def broken(*_: Any) -> None:
        raise KeyError("Tippfehler")

    monkeypatch.setattr(web_result, "_card", broken)
    with pytest.raises(KeyError):
        web_result.proposal_json(
            json.dumps({"content": content_of(PROPOSALS["E"], [FEDERAL]), "rules": rules})
        )


# --- the calibration -----------------------------------------------------------------------------


def test_the_calibration_notices_a_change_in_the_ninth_place(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    cases = [{"scenario": "base", "values": PROPOSALS["C"]}]
    right = web_result.calibration(cases)
    assert len(right) == 6 + 4 + 2 * (6 + 2) + 1
    assert right == web_result.calibration(cases)
    real = web_result.compute_run

    def nearly(based_on: str, values: Mapping[str, Any]) -> web_result.ProposalRun:
        kept = real(based_on, values)
        columns = {name: column * (1 + 1e-8) for name, column in kept.columns.items()}
        return web_result.ProposalRun(**{**kept.__dict__, "columns": columns})

    monkeypatch.setattr(web_result, "compute_run", nearly)
    wrong = web_result.calibration(cases)
    assert any(abs(a - b) > 1e-9 * max(1, abs(b)) for a, b in zip(wrong, right, strict=True))


def test_the_calibration_never_reads_a_kept_run(monkeypatch: pytest.MonkeyPatch) -> None:
    cases = [{"scenario": "base", "values": PROPOSALS["E"]}]
    web_result.kept_run("base", PROPOSALS["E"])
    seen = []
    real = web_result.compute_run
    monkeypatch.setattr(web_result, "compute_run", lambda *one: (seen.append(one), real(*one))[1])
    web_result.calibration(cases)
    assert ("base", PROPOSALS["E"]) in seen


def test_the_calibration_refuses_what_the_model_refuses() -> None:
    with pytest.raises(SliderError):
        web_result.calibration([{"scenario": "base", "values": {VAT: reform(9)}}])
    answer = json.loads(web_result.calibration_json('{"cases": [{"scenario": "base"}]}'))
    assert answer["ok"] is False


def test_neither_the_calculator_nor_a_report_loads_the_module() -> None:
    """Without the platform nothing of it is there (``web/build.py`` leaves the module out)."""
    package = Path(web_result.__file__).parent
    users = [
        path.name
        for path in package.rglob("*.py")
        if "web_result" in path.read_text(encoding="utf-8") and path.name != "web_result.py"
    ]
    assert users == []
