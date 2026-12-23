"""Child-raising and care credits in the new pensions (decisions C-3.4 and C-3.10)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits.credits import credit_shift, fertility_exposure
from ahv_model.model import Results, run
from ahv_model.parameters import ResolvedParameters, load_scenario, resolve
from ahv_model.web_export import calculate, inputs, slider_scenario
from tests.helpers import load_script

SCRIPT = load_script("gutschriften")
ENTRY_AGE = 65


@cache
def base_parameters() -> ResolvedParameters:
    data = inputs()
    return resolve(data.parameter_set, "base", data.tables)


@cache
def base_results() -> Results:
    return run(base_parameters())


def with_values(parameters: ResolvedParameters, **changes: np.ndarray) -> ResolvedParameters:
    """The same parameters with other values per year for some of them."""
    return replace(parameters, values={**parameters.values, **changes})


@cache
def factors_after_the_credits() -> dict[str, np.ndarray]:
    """What multiplies the whole new pension, credits included, per year.

    Men: their wives draw later since AHV 21, so the cut of the couple comes later (decision
    C-3.12); the base case over the same run without it. Women: the cohorts up to 1969 have smaller
    cuts for early drawing (decision C-1.6).
    """
    parameters = base_parameters()
    without = run(with_values(parameters, couple_cut_follows_wife=np.zeros(len(parameters.years))))
    level = "new_pension_level_men"
    years = parameters.years
    last = ENTRY_AGE + parameters.at_start("early_withdrawal_transition_last_cohort")
    transition = (years > years[0]) & (years <= last)
    return {
        "men": (base_results().yearly[level] / without.yearly[level]).to_numpy(),
        "women": np.where(transition, parameters.at_start("transition_new_pension_factor"), 1.0),
    }


def scenario_file_results(name: str) -> Results:
    data = inputs()
    file = paths.REPO_ROOT / "parameters" / "scenarios" / f"{name}.yaml"
    scenario = load_scenario(file, data.parameter_set, data.sources)
    return run(resolve(data.parameter_set, scenario, data.tables))


def fewer_births(share: float, elasticity: float | None = None) -> Results:
    """The base case with ``share`` fewer births per woman in every year after the base year."""
    parameters = base_parameters()
    rate = parameters["total_fertility_rate"].copy()
    rate[1:] *= 1 - share
    changes = {"total_fertility_rate": rate}
    if elasticity is not None:
        changes["credit_fertility_elasticity"] = np.full(len(rate), elasticity)
    return run(with_values(parameters, **changes))


# ---- the size of the credits: the numbers behind the parameters -------------------------------


def test_the_part_of_the_new_pension_is_the_share_times_the_francs_over_the_minimum_pension() -> (
    None
):
    share = 69_000 / 91_000
    assert share == pytest.approx(0.7582, abs=1e-4)
    by_hand = share * 75 / 1225
    assert SCRIPT.credit_effect(share, 75, 1225) == pytest.approx(by_hand)
    assert base_parameters().at_start("credit_effect_new_pension") == pytest.approx(
        by_hand, abs=5e-5
    )


def test_the_range_of_the_federal_administration_gives_the_limits_of_the_part() -> None:
    low = SCRIPT.credit_effect(69_000 / 91_000, 50, 1225)
    high = SCRIPT.credit_effect(69_000 / 91_000, 100, 1225)
    assert (round(low, 3), round(high, 3)) == (0.031, 0.062)
    assert low < base_parameters().at_start("credit_effect_new_pension") < high


def test_the_part_is_about_three_percent_of_the_new_pension() -> None:
    yearly = base_results().yearly
    for sex in ("men", "women"):
        part = yearly[f"new_pension_credits_{sex}"] / yearly[f"new_pension_level_{sex}"]
        assert part.min() > 0.025 and part.max() < 0.035


def test_the_elasticity_is_the_middle_of_the_two_limits_of_the_law() -> None:
    fertility = SCRIPT.completed_fertility()
    lower, upper = SCRIPT.elasticity_bounds(SCRIPT.CHILDLESS_SHARE, fertility, SCRIPT.SPACING)
    assert lower < 0.35 and upper == pytest.approx(1.0, abs=0.01)
    middle = base_parameters().at_start("credit_fertility_elasticity")
    assert middle == pytest.approx((lower + upper) / 2, abs=0.01)


def test_years_of_credit_by_hand() -> None:
    """One child gives 16 years, each further child 3 more; 23 percent childless, 1.49 children."""
    by_hand = 13 * 0.77 + 3 * 1.486
    assert SCRIPT.years_of_credit(0.23, 1.486, 3.0) == pytest.approx(by_hand)
    assert by_hand == pytest.approx(14.47, abs=0.01)


# ---- hand examples of the pension formula ------------------------------------------------------


def test_a_single_parent_with_sixteen_years_of_credit_by_the_pension_formula() -> None:
    """Hand example, 2025: minimum pension 1260 francs, 44 contribution years, income 30 000 francs.

    16 credits of 45 360 francs are 725 760 francs, divided by 44 years: 16 494.55 francs more
    income, 46 494.55 in all. Without credits the pension is 0.74 * 1260 + 13/600 * 30 000 = 1582.40;
    with them, above the kink of 45 360 francs, 1.04 * 1260 + 8/600 * 46 494.55 = 1930.33.
    """
    assert SCRIPT.credit_income(16, 44, 1260) == pytest.approx(16_494.545, abs=0.01)
    assert SCRIPT.monthly_pension(30_000, 1260) == pytest.approx(1582.40, abs=0.005)
    assert SCRIPT.monthly_pension(46_494.545, 1260) == pytest.approx(1930.33, abs=0.005)
    assert SCRIPT.pension_gain(30_000, 16, 44, 1260) == pytest.approx(347.93, abs=0.01)


def test_the_example_of_the_federal_council_of_2005() -> None:
    """16 half credits of 38 700 francs raise the income by 7036 francs (minimum pension 1075)."""
    assert SCRIPT.credit_income(16 / 2, 44, 1075) == pytest.approx(7036, abs=0.5)
    assert 3 * 12 * 1075 == 38_700


def test_credits_have_no_effect_at_the_minimum_and_at_the_maximum_pension() -> None:
    minimum = 1260
    assert SCRIPT.pension_gain(2_000, 1, 44, minimum) == 0  # 3031 francs: still the minimum pension
    assert SCRIPT.pension_gain(90_720, 16, 44, minimum) == 0  # already at the maximum pension
    assert SCRIPT.pension_gain(80_000, 16, 44, minimum) == pytest.approx(
        2 * minimum - SCRIPT.monthly_pension(80_000, minimum)
    )  # only up to the maximum


def test_the_pension_formula_meets_the_minimum_the_kink_and_the_maximum_pension() -> None:
    minimum = 1260
    assert SCRIPT.monthly_pension(12 * minimum, minimum) == pytest.approx(minimum)
    assert SCRIPT.monthly_pension(36 * minimum, minimum) == pytest.approx(1.52 * minimum)
    assert SCRIPT.monthly_pension(72 * minimum, minimum) == pytest.approx(2 * minimum)


# ---- the base case stays as it is ---------------------------------------------------------------


def test_without_a_deviation_the_shift_is_exactly_zero_in_every_year() -> None:
    parameters = base_parameters()
    demography = base_results().demography
    shift = credit_shift(
        parameters,
        demography.inputs.fertility_profile[0],
        demography.inputs.first_fertile_age,
        ENTRY_AGE,
    )
    assert np.array_equal(shift, np.zeros(len(shift)))


@pytest.mark.parametrize("scenario", ["low", "high"])
def test_the_official_scenarios_have_no_deviation_either(scenario: str) -> None:
    data = inputs()
    parameters = resolve(data.parameter_set, scenario, data.tables)
    assert np.array_equal(
        parameters["total_fertility_rate"], parameters.scenario_paths["total_fertility_rate"]
    )
    levels = run(parameters).yearly["new_pension_credits_men"]
    assert np.all(levels == parameters.at_start("credit_effect_new_pension"))


def test_the_new_pension_of_the_base_case_does_not_depend_on_the_size_of_the_credits() -> None:
    """If the part is part of the new pension and the base case is unchanged, the size cancels."""
    parameters = base_parameters()
    bigger = with_values(parameters, credit_effect_new_pension=np.full(len(parameters.years), 0.09))
    base, other = base_results().yearly, run(bigger).yearly
    assert np.array_equal(base["new_pension_level_men"], other["new_pension_level_men"])
    assert np.array_equal(base["expenditure"], other["expenditure"])
    assert not np.array_equal(base["new_pension_credits_men"], other["new_pension_credits_men"])


def test_the_scenario_of_the_birth_rate_is_the_path_of_its_official_scenario() -> None:
    parameters = base_parameters()
    path = parameters.scenario_paths["total_fertility_rate"]
    assert np.array_equal(path, parameters["total_fertility_rate"])
    assert not np.isnan(path).any()  # joined with the continuation after 2055


def test_a_slider_on_the_birth_rate_does_not_move_the_scenario_path() -> None:
    data = inputs()
    scenario = slider_scenario(
        data.parameter_set, "base", {"total_fertility_rate": {"support": 1.2}}
    )
    assert scenario is not None
    moved = resolve(data.parameter_set, scenario, data.tables)
    assert moved["total_fertility_rate"][-1] != base_parameters()["total_fertility_rate"][-1]
    assert np.array_equal(
        moved.scenario_paths["total_fertility_rate"],
        base_parameters().scenario_paths["total_fertility_rate"],
    )


# ---- fewer births, later fewer credits ----------------------------------------------------------


def uniform_profile() -> tuple[np.ndarray, int]:
    """Births evenly at the ages 20 to 39."""
    return np.ones(20), 20


def test_exposure_without_a_deviation_is_exactly_one() -> None:
    profile, first = uniform_profile()
    rate = np.full(106, 1.4)
    assert np.array_equal(
        fertility_exposure(rate, rate.copy(), profile, first, ENTRY_AGE, 0.65), np.ones(106)
    )


def test_exposure_falls_when_the_births_of_the_cohort_fall_and_not_before() -> None:
    """A cohort retires 65 years after its birth and had its children 20 to 39 years after it.

    Births that fall from the year with index 1 reach the pensions from index 1 + 65 - 39 = 27
    (the oldest mothers) and fully from index 1 + 65 - 20 = 46 (all mothers).
    """
    profile, first = uniform_profile()
    scenario = np.full(106, 1.4)
    rate = scenario.copy()
    rate[1:] = 1.4 * 0.9
    exposure = fertility_exposure(rate, scenario, profile, first, ENTRY_AGE, 0.65)
    assert np.all(exposure[:27] == 1.0)
    assert exposure[27] < 1.0
    assert np.all(np.diff(exposure) <= 1e-15)  # never rises again
    assert np.allclose(exposure[46:], 1 - 0.65 * 0.1)


def test_exposure_is_proportional_to_the_elasticity_and_never_negative() -> None:
    profile, first = uniform_profile()
    scenario = np.full(106, 1.4)
    rate = np.where(np.arange(106) >= 1, 0.2, 1.4)
    none = fertility_exposure(rate, scenario, profile, first, ENTRY_AGE, 0.0)
    full = fertility_exposure(rate, scenario, profile, first, ENTRY_AGE, 1.0)
    assert np.all(none == 1.0)
    assert np.all(full >= 0.0)
    assert full[-1] == pytest.approx(1 - (1.4 - 0.2) / 1.4)


def test_fewer_births_give_lower_new_pensions_only_after_the_first_affected_cohort() -> None:
    """Weaker births from 2026 reach the new pensions of 2041 at the earliest (mothers of 49).

    From 2046 on the children of the youngest mothers (age 20) count, and from about 2090 on all
    children of the cohort are born in 2026 or later. The credits of men and women are the same, but
    the pension of the husbands is cut later since their wives draw later (decision C-3.12), so the
    change of the men is that of the women times the same factor as their whole pension.
    """
    base, fewer = base_results().yearly, fewer_births(0.2).yearly
    years = base.index.to_numpy()
    men, difference = (
        (fewer[column] - base[column]).to_numpy()
        for column in ("new_pension_level_men", "new_pension_level_women")
    )
    assert np.all(difference[years <= 2040] == 0.0)
    assert np.all(difference[years >= 2046] < 0.0)
    assert np.all(np.diff(difference[years >= 2041]) <= 1e-12)  # the effect only grows
    expected = -base["new_pension_credits_women"].iloc[0] * 0.65 * 0.2
    assert difference[years >= 2095] == pytest.approx(expected, rel=0.05)
    assert men == pytest.approx(difference * factors_after_the_credits()["men"], abs=1e-12)


def test_without_the_link_fewer_births_do_not_change_the_new_pensions() -> None:
    base, fewer = base_results().yearly, fewer_births(0.2, elasticity=0.0).yearly
    assert np.array_equal(base["new_pension_level_men"], fewer["new_pension_level_men"])
    assert np.array_equal(base["new_pension_credits_men"], fewer["new_pension_credits_men"])


def test_the_credit_part_of_the_new_pension_falls_with_fewer_births() -> None:
    base, fewer = base_results().yearly, fewer_births(0.2).yearly
    assert fewer["new_pension_credits_men"].iloc[-1] < base["new_pension_credits_men"].iloc[-1]
    assert fewer["new_pension_credits_men"].iloc[0] == base["new_pension_credits_men"].iloc[0]


def test_more_births_give_higher_new_pensions_later() -> None:
    base, more = base_results().yearly, fewer_births(-0.2).yearly
    assert more["new_pension_level_men"].iloc[-1] > base["new_pension_level_men"].iloc[-1]


# ---- the height of the credits -------------------------------------------------------------------


@pytest.mark.parametrize(
    ("name", "sign"),
    [("gutschriften_halbe_hoehe", -1), ("gutschriften_anderthalbfache_hoehe", 1)],
)
def test_credits_of_another_height_from_2027_move_the_new_pension_by_half_the_part(
    name: str, sign: int
) -> None:
    """Half as high or one and a half times: the new pension moves by half the part of the credits,
    times what multiplies the whole new pension afterwards (:func:`factors_after_the_credits`),
    about one percent for the men and 0.2 percent for the women up to 2034."""
    base, other = base_results().yearly, scenario_file_results(name).yearly
    part = base["new_pension_credits_men"].iloc[0]
    factors = factors_after_the_credits()
    for sex, factor in factors.items():
        difference = other[f"new_pension_level_{sex}"] - base[f"new_pension_level_{sex}"]
        assert np.all(difference.loc[:2026] == 0.0)
        expected = sign * part / 2 * factor[2027 - int(base.index[0]) :]
        assert difference.loc[2027:].to_numpy() == pytest.approx(expected)
        credits = other[f"new_pension_credits_{sex}"].loc[2027:].to_numpy()
        assert credits == pytest.approx(part * (1 + sign / 2))
    assert factors["men"][0] == factors["women"][0] == factors["women"][-1] == 1.0
    assert factors["men"][-1] == pytest.approx(1.0095, abs=5e-5)
    assert factors["women"].max() == pytest.approx(1.002, abs=5e-4)


def test_halved_credits_lower_the_expenditure_by_about_half_of_their_share() -> None:
    """Credits are 2.9 percent of the new pension; half of that, 1.5 percent, in the long run."""
    base = base_results().yearly
    halved = scenario_file_results("gutschriften_halbe_hoehe").yearly
    change = halved["expenditure"] / base["expenditure"] - 1
    assert change.loc[2026] == 0.0
    assert -0.0155 < change.loc[2070] < -0.0135
    assert np.all(change.loc[2027:].to_numpy() < 0)


def test_the_range_of_the_federal_administration_moves_the_effect_by_a_third() -> None:
    """Halved credits with 50, 75 and 100 francs: the expenditure of 2070 falls by 1.0, 1.5 and 2.0 percent."""
    share = 69_000 / 91_000
    base = base_results().yearly["expenditure"].loc[2070]
    changes = []
    for francs in (50, 75, 100):
        parameters = base_parameters()
        years = len(parameters.years)
        factor = np.where(np.arange(years) >= 2, 0.5, 1.0)
        size = np.full(years, SCRIPT.credit_effect(share, francs, 1225))
        result = run(
            with_values(parameters, credit_effect_factor=factor, credit_effect_new_pension=size)
        )
        changes.append(100 * (result.yearly["expenditure"].loc[2070] / base - 1))
    assert changes == pytest.approx([-0.98, -1.47, -1.96], abs=0.02)


@pytest.mark.parametrize("factor", [0.0, 2.0])
@pytest.mark.parametrize("rate", [0.8, 2.5])
def test_the_ends_of_the_sliders_run_without_a_stop(factor: float, rate: float) -> None:
    values = {
        "credit_effect_factor": {"reform": {"value": factor, "start": 2027}},
        "total_fertility_rate": {"support": rate},
    }
    assert calculate("base", values)["yearly"]


def test_the_new_pension_stays_below_the_maximum_pension_with_double_credits() -> None:
    parameters = base_parameters()
    factor = np.full(len(parameters.years), 2.0)
    factor[0] = 1.0
    yearly = run(with_values(parameters, credit_effect_factor=factor)).yearly
    assert (yearly["new_pension_level_men"] <= parameters["maximum_pension_factor"]).all()


# ---- the rejected alternative: follow the births inside the scenario ---------------------------


def test_the_rejected_alternative_would_change_the_base_case_a_little() -> None:
    """Following the births inside the scenario lowers the credits by about 5 percent by 2060."""
    base, alternative = SCRIPT.alternative_results()
    level = alternative["new_pension_level_men"] / base["new_pension_level_men"] - 1
    assert level.loc[2025] == 0.0
    assert -0.0016 < level.loc[2070] < -0.0012
    assert (alternative["expenditure"] / base["expenditure"] - 1).loc[2100] == pytest.approx(
        -0.0013, abs=0.0002
    )
    assert alternative["new_pension_credits_men"].iloc[0] == base["new_pension_credits_men"].iloc[0]


def test_the_link_to_the_births_in_the_scenario_with_a_constant_birth_rate() -> None:
    """Birth rate 1.28 instead of 1.40: the new pension is 0.17 percent lower in 2070, and the
    expenditure 0.09 percent (2070) and 0.18 percent (2130)."""
    with_link, without = SCRIPT.link_effect()
    level = with_link["new_pension_level_men"] / without["new_pension_level_men"] - 1
    spent = with_link["expenditure"] / without["expenditure"] - 1
    assert level.loc[2040] == 0.0
    assert level.loc[2070] == pytest.approx(-0.0017, abs=0.0001)
    assert spent.loc[2070] == pytest.approx(-0.0009, abs=0.0001)
    assert spent.loc[2130] == pytest.approx(-0.0018, abs=0.0001)


# ---- the words of the decision, the chapters and the website carry the numbers of the model ----


def decision_text() -> str:
    path = paths.DOCS_DIR / "entscheidungen" / "C-3-hoehe-der-altersrenten.md"
    return " ".join(path.read_text(encoding="utf-8").split())


def test_the_long_wording_names_the_range_of_the_federal_administration_and_the_part() -> None:
    wording = decision_text().split("Langform: «")[1].split("»")[0]
    low, high = SCRIPT.EFFECT_RANGE
    assert f"von {low:.0f} bis {high:.0f} Franken im Monat" in wording
    yearly = base_results().yearly
    part = yearly["new_pension_credits_men"].iloc[0] / yearly["new_pension_level_men"].iloc[0]
    assert f"rund {part * 100:.0f} Prozent" in wording


def test_the_decision_names_the_size_of_the_part_and_its_range() -> None:
    text = decision_text()
    effect = base_parameters().at_start("credit_effect_new_pension")
    assert f"$g_0$ = {effect:.4f}".replace(".", ",") in text
    assert "0,031 und 0,062" in text


def test_the_website_names_the_range_and_the_part_of_the_new_pension() -> None:
    page = (paths.REPO_ROOT / "web" / "texts" / "de" / "pages" / "annahmen.md").read_text("utf-8")
    low, high = SCRIPT.EFFECT_RANGE
    assert f"{low:.0f} bis {high:.0f} Franken im Monat" in page
    assert "[[p credit_effect_new_pension base 2025 3]]" in page
    assert "rund 3 Prozent der Neurente" in page


def test_the_credit_factor_is_a_law_of_the_sheet_and_a_card_of_the_group_law() -> None:
    import yaml

    sliders = yaml.safe_load((paths.REPO_ROOT / "web" / "sliders.yaml").read_text("utf-8"))
    law = next(group for group in sliders["groups"] if group["id"] == "gesetz")
    assert "credit_effect_factor" in law["parameters"]
