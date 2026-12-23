"""Sentences of the website that name a direction or a verdict hold in a run of the model.

A number of a text comes from the export (tokens, ``web/README.md``). A sentence such as «am
stärksten», «hält die Schwelle» or «steigt danach wieder» holds no number, so a new computation
could make it wrong in silence. Each test here takes one claim: the sentence stands in the text, and
the run says the same. If a test fails, rewrite the sentence, not the test.
"""

import re
from functools import cache
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import pytest

from ahv_model import (
    back_calculation,
    bsv_reconstruction,
    hindcast,
    paths,
    stochastic,
    web_export,
    web_stochastic,
)
from ahv_model.docs_longterm import lever_variables
from ahv_model.model import load_inputs, run
from ahv_model.scenarios import sensitivity
from ahv_model.yaml_io import read_yaml

TEXTS_DIR = paths.REPO_ROOT / "web" / "texts" / "de"
TOKEN = re.compile(r"\[\[[^\]]*\]\]")


@cache
def page(name: str) -> str:
    return (TEXTS_DIR / "pages" / f"{name}.md").read_text(encoding="utf-8")


@cache
def interface() -> dict[str, str]:
    return read_yaml(TEXTS_DIR / "ui.yaml")


def yearly(**settings: Any) -> pd.DataFrame:
    """The yearly table of the base case with sliders set, as the website sets them."""
    return run(web_export.resolved_settings("base", web_export.site_settings(settings))).yearly


def lowest_year(ratio: pd.Series) -> int:
    """The year in which a line of the fund is lowest."""
    return int(ratio.index[int(ratio.to_numpy(dtype=float).argmin())])


@pytest.fixture(scope="module")
def base() -> pd.DataFrame:
    return yearly()


# --------------------------------------------------------------------------------------
# Which assumption acts most
# --------------------------------------------------------------------------------------


def test_the_largest_levers_the_texts_name_are_those_of_the_sensitivity() -> None:
    """The ranking is computed, not written (decision L-3.2): 2040 and 2070 immigration before life
    expectancy, both of the scenarios of the BFS; in the last year the structural factor after
    2040, an assumption of the project."""
    last_year = web_export.inputs().parameter_set.years.end
    table = sensitivity([2040, 2070, last_year])
    for year in (2040, 2070):
        levers = lever_variables(table, year)
        assert levers["lever_first"].startswith("Einwanderungen (BFS tief / hoch)"), year
        assert levers["lever_second"].startswith("Lebenserwartung (BFS tief / hoch)"), year
    levers = lever_variables(table, last_year)
    assert levers["lever_first"].startswith("Strukturfaktor nach")
    assert levers["lever_first"] == levers["lever_assumption"]
    limits, scenarios = page("grenzen"), page("szenarien")
    assert (
        "wirkt auf den Fonds 2040 und 2070 die Einwanderung der Szenarien «BFS tief» und «BFS hoch» "
        "am stärksten, danach ihre Lebenserwartung" in limits
    )
    assert "Auf den Fonds [[j last_year]] wirkt er nach der Sensitivität" in limits
    assert "die Einwanderung, danach die Lebenserwartung" in scenarios


def test_other_sources_let_people_live_longer_and_the_fund_ends_lower(base: pd.DataFrame) -> None:
    """The page calls the base case rather favourable for the AHV after 2075 (decision L-2.4): with
    the gains of the UN and Eurostat, or with the older tables of the BFS, the life expectancy is
    higher and the fund lower in the last year. Until 2075 the mortality comes from the BFS."""
    last = int(base.index[-1])
    for name in ("lebenserwartung_uno_eurostat", "lebenserwartung_bfs_periodentafeln"):
        other = run(load_inputs(paths.SCENARIOS_DIR / f"{name}.yaml")).yearly
        for sex in ("men", "women"):
            column = f"life_expectancy_at_birth_{sex}"
            assert other[column][last] > base[column][last], name
        assert other["fund_ratio"][last] < base["fund_ratio"][last], name
    constant_from = web_export.resolved_settings("base", {}).at_start(
        "mortality_decline_constant_from"
    )
    assert constant_from == 2076
    limits = page("grenzen")
    assert "aber langsamer als bei UNO und Eurostat und in älteren Tafeln des BFS" in limits
    assert "auf sehr lange Sicht eher günstig" in limits
    assert "Bei der Sterblichkeit nutzt es bis 2075 noch die Zahlen des BFS" in limits


# --------------------------------------------------------------------------------------
# Which thresholds hold
# --------------------------------------------------------------------------------------


def test_the_limits_page_names_the_missed_thresholds_against_the_bsv() -> None:
    """Expenditure, revenue and result hold in every year, the contributions miss the last year
    only, and the fund stays outside from one year on (decision D-4.1)."""
    missed = web_export.missed_thresholds()
    last = web_export.last_year_of_bsv_comparison()
    assert missed["expenditure"] == missed["revenue_excl_capital_income"] == []
    assert missed["pay_as_you_go_result"] == []
    assert missed["contributions"] == [last]
    assert missed["fund"] and missed["fund"] == list(range(missed["fund"][0], last + 1))
    limits = page("grenzen")
    for sentence in (
        "Einnahmen, Ausgaben und Umlageergebnis liegen in jedem Jahr innerhalb",
        "Die Beiträge allein verfehlen ihre Schwelle nur im letzten Jahr.",
        "Ab [[v fund]] liegt er ausserhalb der Schwelle",
        "OpenAHV rechnet für [[j last_year_of_bsv_comparison]] einen höheren Fonds als das BSV",
    ):
        assert sentence in limits, sentence


def test_the_gap_to_the_bsv_fits_into_the_rounding_of_its_assumptions() -> None:
    """Four assumptions of the BSV, each 0.02 percentage points lower from 2026 on, and the model
    holds every threshold, that of the fund too (decision D-4.5). The BSV publishes them rounded to
    0.1 points, so the shift lies within the rounding."""
    published = load_inputs("base")
    lower = load_inputs(paths.SCENARIOS_DIR / "bsv_nachbau.yaml")
    projected = published.years > published.years[0]
    moved = {
        name: (lower[name] - published[name])[projected]
        for name in published.values
        if not np.array_equal(lower[name], published[name], equal_nan=True)
    }
    assert {name.removesuffix("_after_2040") for name in moved} == {
        "inflation",
        "real_wage_growth",
        "structural_factor_men",
        "structural_factor_women",
    }
    for change in moved.values():
        assert change == pytest.approx(-0.0002, abs=1e-12)
    assert bsv_reconstruction.attempt(lower, {}).holds
    assert not bsv_reconstruction.attempt(published, {}).holds
    assert (
        "Liegen vier davon um je 0,02 Prozentpunkte tiefer, hält das Modell alle Schwellen, auch "
        "jene für den Fonds" in page("grenzen")
    )


def test_the_pages_name_the_verdicts_of_the_test_on_the_past() -> None:
    """Of the three thresholds of the forecasts with the knowledge of then (decision V-3.12), the
    expenditure misses its own, the revenue holds, and the comparison with the BSV holds narrowly:
    at a horizon of five years the error comes within a quarter of a point of the limit. The answer
    and the box of the start page say which of the two tests they mean."""
    plan = hindcast.load_plan()
    table = hindcast.errors_of_test_b(plan)
    results = {
        threshold.id: hindcast.check_threshold(threshold, table) for threshold in plan.thresholds
    }
    assert {name: bool(result.passed) for name, result in results.items()} == {
        "b1": False,
        "b2": True,
        "b3": True,
    }
    rows = results["b3"].rows.set_index("horizon")[["limit", "model"]].astype(float)
    limit, model = rows.loc[5].to_numpy(dtype=float)
    assert 0 < limit - model < 0.0025
    limits = page("grenzen")
    assert "sind zwei erfüllt und eine verfehlt" in limits
    assert "Verfehlt ist jene für die Ausgaben." in limits
    answer = "- **Prognose mit dem Wissen von damals.** Von drei Schwellen hält das Modell zwei. "
    (result,) = (line for line in page("fragen").splitlines() if line.startswith(answer))
    assert "bei Prognosen über fünf Jahre aber nur knapp" in result
    assert "Bei den Ausgaben hält es die Schwelle nicht ein." in result
    (box,) = (line for line in page("index").splitlines() if line.startswith("- **Vergangenheit."))
    assert "Hier steht der schwierigere von zwei Tests: Das Modell rechnet ab 2015 so, als" in box
    assert "Im Vergleich mit den Prognosen des BSV hält es sie knapp." in box
    assert "Bei den Ausgaben verfehlt es sie" in box


def test_the_pages_name_the_missed_years_of_the_back_calculation() -> None:
    """With the observed inputs the expenditure holds in all ten years (decision V-2.3) and the
    revenue in seven: it lies below the limit in 2022 to 2024, after two years in which the income
    of the insured grew much faster than the model computes."""
    parameters = back_calculation.back_calculation_inputs()
    table = back_calculation.compare_back_calculation(parameters)
    held = table[table["quantity"] == "expenditure"]
    assert held["within"].astype(bool).all() and len(held) == 10
    revenue = table[table["quantity"] == "revenue_excl_capital_income"]
    assert revenue["within"].astype(bool).sum() == 7 and len(revenue) == 10
    missed = revenue[~revenue["within"].astype(bool)]
    assert list(missed["year"]) == [2022, 2023, 2024] and (missed["deviation"] < 0).all()
    growth = back_calculation.ahv_income_growth(parameters)
    faster = growth["observed"] - growth["model"]
    assert list(faster.index[faster > 0.0125]) == [2021, 2022]
    assert (
        "liegen 2022 bis 2024 darunter, weil das AHV-pflichtige Einkommen 2021 und 2022 deutlich "
        "stärker wuchs" in page("grenzen")
    )
    assert (
        "- **Rückrechnung.** Die Ausgaben halten ihre Schwelle in allen zehn Jahren, die Einnahmen "
        "ohne Kapitalertrag in sieben. Für 2022 bis 2024 rechnet das Modell die Einnahmen zu tief"
        in page("fragen")
    )


# --------------------------------------------------------------------------------------
# The course of the fund
# --------------------------------------------------------------------------------------


def test_the_fund_recovers_only_with_the_mixed_index_and_the_structural_factor(
    base: pd.DataFrame,
) -> None:
    """The fund falls, then rises until the last year. Without the structural factor after 2040, or
    with pensions that follow the wages alone, it still falls in the last year."""
    last = int(base.index[-1])
    ratio = base["fund_ratio"].iloc[1:]
    assert lowest_year(ratio) < last - 10 and ratio[last] > ratio.min() + 50
    without = {
        "no structural factor": yearly(
            structural_factor_men_after_2040=0.0, structural_factor_women_after_2040=0.0
        ),
        "pensions follow the wages": yearly(
            pension_index_wage_weight={"reform": {"value": 1.0, "start": 2041}}
        ),
    }
    for name, table in without.items():
        assert lowest_year(table["fund_ratio"]) == last, name
    assert "Fehlt eines von beiden, erholt sich der Fonds" in page("grenzen")
    assert (
        "Fehlt eines von beiden, erholt sich der Fonds"
        in interface()["marke.fund_negative_first.erklaerung"]
    )


def test_the_fund_falls_in_steps_in_the_years_the_questions_name(base: pd.DataFrame) -> None:
    fall = -base["fund_ratio"].diff()
    assert fall[2026] == fall.loc[2026:2030].max()  # the first 13th pension
    assert min(fall[2027], fall[2029]) > fall[2028]
    assert "Darum fällt der Fonds 2027 und 2029 stärker und 2028 schwächer." in page("fragen")


def test_a_reference_age_of_66_starts_below_the_gap_and_the_fund_turns_later(
    base: pd.DataFrame,
) -> None:
    """The gain does not cover the gap at first: the fund still falls to its low, then rises, and
    stays above zero, but below one yearly expenditure for decades."""
    examples = read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]
    example = next(entry for entry in examples if entry["id"] == "referenzalter_66")
    reform = yearly(**example["values"])
    ratio = reform["fund_ratio"].iloc[1:]
    low = lowest_year(ratio)
    assert 2035 < low < 2070 and ratio.min() > 0
    gain = (reform["pay_as_you_go_share"] - base["pay_as_you_go_share"]).loc[2033:low]
    gap = -base["pay_as_you_go_share"].loc[2033:low]
    assert gain.mean() < gap.mean()
    assert ratio[2070] - ratio[low] > 5 and ratio[2070] < 100
    questions = page("fragen")
    assert (
        "Der Fonds sinkt noch bis [[b tief_jahr]] auf [[b tief]] einer Jahresausgabe." in questions
    )
    assert "Erst danach steigt er langsam." in questions


# --------------------------------------------------------------------------------------
# What closes the gap
# --------------------------------------------------------------------------------------


def test_lower_expenditure_closes_the_gap_only_with_the_share_of_the_confederation(
    base: pd.DataFrame,
) -> None:
    """One franc less of expenditure brings the AHV one franc less the share of the Confederation
    (Art. 103 AHVG): shown with a lever that moves the expenditure alone. So the cut the start page
    names is the gap over one minus this share, 20.2 percent."""
    changed = yearly(couple_pension_cap_factor={"reform": {"value": 2.0, "start": 2030}})
    more = changed["expenditure"][2040] - base["expenditure"][2040]
    result = changed["pay_as_you_go_result"][2040] - base["pay_as_you_go_result"][2040]
    assert result == pytest.approx(-(1 - 0.202) * more, rel=1e-9)
    gaps = web_export.gap_columns(base)
    place = list(base.index).index(2040)
    gap = gaps["financing_gap_2025_prices"][place]
    cut = gaps["financing_gap_expenditure_cut_2025_prices"][place]
    assert gap == pytest.approx(-base["pay_as_you_go_result_2025_prices"][2040])
    assert cut == pytest.approx(gap / (1 - 0.202)) and cut > gap
    assert "Die Ausgaben müssten um mehr sinken als die Lücke" in page("index")


def test_the_cut_leaves_out_what_the_confederation_does_not_pay_on() -> None:
    """With payments into a pot on which the Confederation pays nothing (decision D-5.4), its share
    is still 20.2 percent of the rest, not less of the whole expenditure."""
    table = yearly(birth_capital_amount=30000, birth_capital_in_federal_base=0)
    gaps = web_export.gap_columns(table)
    gap = gaps["financing_gap_2025_prices"]
    cut = gaps["financing_gap_expenditure_cut_2025_prices"]
    place = list(table.index).index(2040)
    assert table["federal_contribution"][2040] < 0.202 * table["expenditure"][2040]
    assert cut[place] == pytest.approx(gap[place] / (1 - 0.202))


# --------------------------------------------------------------------------------------
# What a slider does
# --------------------------------------------------------------------------------------


def with_reference_age(age: float, **settings: Any) -> pd.DataFrame:
    reform = {"reform": {"value": age, "start": 2030}}
    return yearly(reference_age_men=reform, reference_age_women=reform, **settings)


def test_the_cards_say_what_the_two_pass_throughs_do(base: pd.DataFrame) -> None:
    """The claim and the work have a slider each (decision C-1.4): by default all claim a year later
    and work half a year longer. A higher pass-through of the claim saves more; a lower reference
    age lets all pensions begin earlier, whatever the slider says (decision C-1.5)."""
    values = web_export.resolved_settings("base", {})
    assert values.at_start("reference_age_pass_through") == 1.0
    assert values.at_start("reference_age_pass_through_labour") == 0.5
    texts = interface()
    note = texts["karte.hinweis.reference_age"]
    assert "beziehen in der Vorgabe alle ihre Rente ein Jahr später" in note
    assert "im Mittel nur ein halbes Jahr" in note
    assert f"«{texts['rechner.gruppe.alle']}»" in note
    higher = {
        share: with_reference_age(66, reference_age_pass_through=share) for share in (0.5, 1.0)
    }
    spent = {share: table["expenditure"][2040] for share, table in higher.items()}
    assert spent[1.0] < spent[0.5] < base["expenditure"][2040]
    # Whole cohorts from 55 on work longer (decision B-2.2), so the effect begins before the reform.
    before = (higher[1.0] - base)[["expenditure", "contributions"]].loc[2026:2029]
    assert (before["expenditure"] == 0).all() and (before["contributions"] > 0).all()
    first_age = values.at_start("participation_shift_first_age")
    assert first_age == 55 and "Wer über 55 ist, arbeitet in der Rechnung schon vor" in note
    lower = [
        with_reference_age(64, reference_age_pass_through=share)["expenditure"][2040]
        for share in (0.0, 1.0)
    ]
    assert lower[0] == lower[1] > base["expenditure"][2040]
    claim = texts["karte.heisst.reference_age_pass_through"]
    assert "Sinkt das Referenzalter, beginnen alle Renten früher, auch wenn hier weniger" in claim


def test_the_structural_factor_raises_the_contributions_and_a_part_of_the_new_pensions(
    base: pd.DataFrame,
) -> None:
    """A higher factor before 2040 moved the contributions only, until the check of December 2026:
    now the new pensions follow with their elasticity (decision C-3.7), so the expenditure rises by
    less than that part of the contributions."""
    higher = yearly(
        structural_factor_men={"support": 0.005}, structural_factor_women={"support": 0.008}
    )
    elasticity = web_export.resolved_settings("base", {}).at_start(
        "new_pension_structure_elasticity"
    )
    for year in (2040, 2070, 2130):
        more = {
            name: higher[name][year] / base[name][year] - 1
            for name in ("contributions", "expenditure")
        }
        assert 0 < more["expenditure"] < elasticity * more["contributions"], year
    text = interface()["karte.heisst.structural_factor"]
    assert "Ein höherer Wert hebt die Beiträge. Er hebt auch die neuen Renten, aber nur" in text


def test_the_pots_need_a_higher_return_if_the_debt_costs_more() -> None:
    """The gain of the pots is made on credit (08-G2): the return from which on the fund ends higher
    rises with the interest on its debt. The text names the amounts of the card."""
    examples = read_yaml(paths.REPO_ROOT / "web" / "examples.yaml")["examples"]
    pots = next(entry for entry in examples if entry["id"] == "kapital_pro_geburt")["values"]
    assert pots == {"birth_capital_amount": 30000, "solidarity_fund_amount": 5000}
    text = interface()["toepfe.schwelle"]
    assert "30’000 Franken in diesen Topf und 5’000 Franken in den Solidaritätsfonds" in text
    assert "müssen die Töpfe noch mehr bringen" in text
    interest = web_export.resolved_settings("base", {})["fund_debt_real_interest"][25]
    dearer = web_export.pot_break_even_return(
        "base", {**pots, "fund_debt_real_interest": float(interest) + 0.01}
    )
    assert dearer > web_export.pot_break_even_return("base", pots)


# --------------------------------------------------------------------------------------
# Chance
# --------------------------------------------------------------------------------------


def test_the_ten_past_forecasts_were_all_too_gloomy() -> None:
    """With the wages and prices that occurred, the ten forecasts behind the fan erred on the same
    side (decision L-4.3): the expenditure was too high in all ten. The contributions were too high
    as well in two of them, but by less. The slope of each error through zero counts."""
    errors = stochastic.rest_errors()
    used = errors[errors["used"] & (errors["horizon"] <= stochastic.RESIDUAL_FIRST_HOLD)]
    slopes: dict[str, dict[int, float]] = {}
    for quantity in ("expenditure", "contributions"):
        part = used[used["quantity"] == quantity]
        slopes[quantity] = {
            int(start): float(
                (part["error"] * part["horizon"])[part["start_year"] == start].sum()
                / (part["horizon"] ** 2)[part["start_year"] == start].sum()
            )
            for start in sorted(set(part["start_year"]))
        }
    starts = list(slopes["expenditure"])
    assert len(starts) == 10 and starts[0] == 2004  # the version of 2005 starts from 2004
    covered = 0.75  # contributions per franc of expenditure, about three quarters
    for start in starts:
        spent, earned = slopes["expenditure"][start], slopes["contributions"][start]
        assert spent > 0 and covered * earned - spent < 0, start
    for text in (page("fragen"), interface()["faecher.hinweis_grenzen"]):
        assert re.search(r"zehn (geprüften )?Prognosen seit 2005", text)
        assert re.search(r"alle etwas zu düster", text)


def test_the_words_on_chance_fit_the_stored_simulation() -> None:
    """«gut der Hälfte der Läufe» until 2050 with the reference, more with «tief», less with
    «hoch», and money to the end in fewer runs than not."""
    stored = web_stochastic.for_site()["scenarios"]
    until = 2050 - web_export.inputs().parameter_set.years.start + 1
    share = {name: sum(entry["empty"]["by_year"][:until]) for name, entry in stored.items()}
    assert 0.5 < share["base"] < 0.6 and share["high"] < 0.5 < share["base"] < share["low"]
    assert stored["base"]["empty"]["never"] < 0.5
    questions = page("fragen")
    assert (
        "Dass es mit der Referenz in gut der Hälfte der Läufe bis 2050 so weit kommt" in questions
    )
    assert "Die wahre Unsicherheit ist darum eher grösser." in questions


# --------------------------------------------------------------------------------------
# No result typed by hand
# --------------------------------------------------------------------------------------

LATE_YEARS = {
    "2042": "first cohort whose credits follow fewer births (decision C-3.10)",
    "2050": "year of a question or of the target of the financing need",
    "2055": "horizon of the BFS",
    "2070": "year of a comparison",
    "2075": "last year of the table of the BFS on mortality (decision A-3.3)",
    "2076": "the year after it",
    "2095": "first payout of the pots with their defaults",
    "2100": "last year of the projections of the UN and Eurostat",
    "2130": "last year of the model",
}
"""Years after 2040 that a text may name by hand, with what they mean. Any other late year is most
likely a result of a run and belongs in a token."""


def typed_texts() -> dict[str, str]:
    """Every text of the site without its tokens and placeholders."""
    texts = {
        path.relative_to(TEXTS_DIR).as_posix(): path.read_text(encoding="utf-8")
        for path in sorted(TEXTS_DIR.rglob("*.md"))
    }
    texts |= {f"ui.yaml {key}": value for key, value in interface().items()}
    examples = read_yaml(TEXTS_DIR / "beispiele.yaml")["examples"]
    texts |= {
        f"beispiele.yaml {name}": " ".join(entry.values()) for name, entry in examples.items()
    }
    return {name: TOKEN.sub("", text) for name, text in texts.items()}


def test_no_text_types_a_late_year_or_a_negative_percentage_by_hand() -> None:
    """The run of December 2026 moved the low of the fund from 2095 to 2102 and from −150 to −215
    percent; both stood typed in two texts."""
    problems = []
    for name, text in typed_texts().items():
        plain = re.sub(r"\]\([^)]*\)|href=\"[^\"]*\"", "", text)
        for year in re.findall(r"(?<![\d.’])(20[4-9]\d|21\d\d)(?![\d.’])", plain):
            if year not in LATE_YEARS and year != "2040":
                problems.append(f"{name}: {year}")
        problems += [f"{name}: {found}" for found in re.findall(r"[−-]\d+(?:,\d+)? ?%", plain)]
    assert not problems, "\n".join(problems)


def test_every_exempt_late_year_still_stands_in_a_text() -> None:
    together = "\n".join(typed_texts().values())
    assert [year for year in LATE_YEARS if year not in together] == []


def test_the_texts_folder_is_the_one_the_build_reads() -> None:
    assert Path(TEXTS_DIR, "ui.yaml").is_file() and Path(TEXTS_DIR, "pages", "index.md").is_file()
