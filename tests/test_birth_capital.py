"""Tests of the lever «Kapital pro Geburt» (Entscheide D-5.1 to D-5.4)."""

from __future__ import annotations

import dataclasses

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths
from ahv_model.demography.mortality import life_expectancy
from ahv_model.finance.fund import EXPENDITURE_ITEMS, LEVER_EXPENDITURE_ITEMS
from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.px import read_px
from ahv_model.reforms import YEARLY_COLUMNS, pot_real_return
from ahv_model.reforms.capital import (
    annuity_factor,
    capital_fund,
    own_real_return,
    payments_per_birth,
    survival_of_cohort,
)

_cache: dict[str, ResolvedParameters] = {}


def base() -> ResolvedParameters:
    if "base" not in _cache:
        _cache["base"] = load_inputs("base")
    return _cache["base"]


def with_values(**changes: float) -> ResolvedParameters:
    """The base parameters with some values set in every year, as a slider does."""
    parameters = base()
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    return dataclasses.replace(parameters, values=values)


def test_lever_is_off_in_the_base_case() -> None:
    yearly = run(base()).yearly
    for name in YEARLY_COLUMNS:
        assert (yearly[name] == 0.0).all(), name


def test_capital_balance_closes_every_year() -> None:
    """Payments + return - payouts = change of the stock, for both ways of financing and an earlier
    or later payout."""
    for from_ahv, shift in ((0.0, 0.0), (1.0, 0.0), (1.0, -10.0), (1.0, 10.0)):
        yearly = run(
            with_values(
                birth_capital_amount=30000.0,
                birth_capital_financed_by_ahv=from_ahv,
                birth_capital_payout_shift=shift,
            )
        ).yearly
        change = yearly["birth_capital_fund"].diff().to_numpy()[1:]
        flows = (
            yearly["birth_capital_payments"]
            + yearly["birth_capital_yield"]
            - yearly["birth_capital_payouts"]
        ).to_numpy()[1:]
        scale = np.maximum(1.0, np.abs(yearly["birth_capital_fund"].to_numpy()[1:]))
        assert np.all(np.abs(change - flows) / scale < 1e-9)


def test_payouts_begin_at_the_reference_age_of_the_first_cohort() -> None:
    yearly = run(with_values(birth_capital_amount=30000.0)).yearly
    paid = yearly["birth_capital_payouts"]
    assert paid.loc[:2094].sum() == 0.0
    assert paid.loc[2095] > 0.0
    assert yearly["birth_capital_payments"].loc[:2029].sum() == 0.0
    assert yearly["birth_capital_payments"].loc[2030] > 0.0


def test_payouts_replace_ahv_pensions_one_to_one_below_the_cap() -> None:
    """In the first year half: the cohort reaches the reference age in the course of 2095, and the
    AHV would pay it half a year (Entscheid C-5.8). From 2096 on one to one."""
    yearly = run(with_values(birth_capital_amount=30000.0)).yearly
    relief, payouts = yearly["birth_capital_relief"], yearly["birth_capital_payouts"]
    assert relief.loc[2095] == pytest.approx(payouts.loc[2095] / 2)
    # the cohort of 2030 one to one, and the one that starts in 2096 half: between half and all
    assert payouts.loc[2096] / 2 < relief.loc[2096] < payouts.loc[2096]
    assert (yearly["birth_capital_relief"] <= yearly["birth_capital_payouts"] + 1e-9).all()


def test_ahv_financing_is_an_expenditure_the_federal_way_is_not() -> None:
    reference = run(base()).yearly
    federal = run(
        with_values(birth_capital_amount=30000.0, birth_capital_financed_by_ahv=0.0)
    ).yearly
    from_ahv = run(with_values(birth_capital_amount=30000.0)).yearly  # the default: the AHV pays
    assert (federal["birth_capital_payments_ahv"] == 0.0).all()
    assert federal["birth_capital_payments_federal"].loc[2030] > 0.0
    assert from_ahv["birth_capital_payments_ahv"].loc[2030] == pytest.approx(
        from_ahv["birth_capital_payments"].loc[2030]
    )
    assert from_ahv["fund"].loc[2100] < federal["fund"].loc[2100]
    assert federal["fund"].loc[2100] > reference["fund"].loc[2100]
    for table in (federal, from_ahv):
        items = table[[*EXPENDITURE_ITEMS, *LEVER_EXPENDITURE_ITEMS]].sum(axis=1)
        assert np.allclose(items, table["expenditure"], rtol=1e-9)


@pytest.mark.parametrize("pot", ["birth_capital", "solidarity_fund"])
def test_confederation_and_cantons_pay_like_the_el(pot: str) -> None:
    """The third payer: 5/8 of the 48.9 percent for the cost of living is 30.5 percent for the
    Confederation, the cantons pay 69.5 percent (Art. 13 ELG, Entscheid D-6.3).

    The AHV sees no difference to payments of the Confederation alone, and the pot neither.
    """
    amount = {f"{pot}_amount": 30000.0}
    like_el = run(with_values(**amount, **{f"{pot}_financed_by_ahv": 2.0})).yearly
    federal = run(with_values(**amount, **{f"{pot}_financed_by_ahv": 0.0})).yearly
    paid = like_el[f"{pot}_payments"]
    assert like_el[f"{pot}_payments_federal"].loc[2030] / paid.loc[2030] == pytest.approx(
        0.625 * 0.48866, rel=1e-4
    )
    both = like_el[f"{pot}_payments_federal"] + like_el[f"{pot}_payments_cantons"]
    assert both.to_numpy() == pytest.approx(paid.to_numpy())
    ratio = like_el["el_ahv_federal"] / like_el["el_ahv_total"]
    assert (like_el[f"{pot}_payments_federal"] / paid).loc[2030:].to_numpy() == pytest.approx(
        ratio.loc[2030:].to_numpy()
    )
    split = [f"{pot}_payments_federal", f"{pot}_payments_cantons"]
    pd.testing.assert_frame_equal(like_el.drop(columns=split), federal.drop(columns=split))
    assert (federal[f"{pot}_payments_cantons"] == 0.0).all()
    assert (like_el[f"{pot}_payments_ahv"] == 0.0).all()


def test_federal_contribution_follows_the_payments_of_the_ahv_unless_switched_off() -> None:
    """Art. 103 AHVG: 20.2 percent of the yearly expenditure of the insurance, without exception.

    The default counts the payments of the AHV to that expenditure; the setting takes them out, and
    then the federal contribution is the one of a run in which the Confederation pays outside.
    """
    share = base()["federal_contribution_rate"][-1]
    default = run(with_values(birth_capital_amount=30000.0)).yearly
    outside = run(
        with_values(birth_capital_amount=30000.0, birth_capital_in_federal_base=0.0)
    ).yearly
    federal = run(
        with_values(birth_capital_amount=30000.0, birth_capital_financed_by_ahv=0.0)
    ).yearly
    assert default["federal_contribution"].loc[2050] == pytest.approx(
        share * default["expenditure"].loc[2050]
    )
    assert outside["federal_contribution"].loc[2050] == pytest.approx(
        federal["federal_contribution"].loc[2050]
    )
    paid = default["birth_capital_payments_ahv"].loc[2050]
    assert default["federal_contribution"].loc[2050] - outside["federal_contribution"].loc[
        2050
    ] == pytest.approx(share * paid)
    assert outside["fund"].loc[2070] < default["fund"].loc[2070]


def test_annuity_factor_by_hand() -> None:
    """Three survivors' years at 2 % with half-year flows, prices constant.

    factor = 1.01 * (1/1.02 + 1/1.02^2 + 1/1.02^3) = 2.91272...
    """
    rate = np.full(6, 0.02)
    growth = np.cumprod(1 + rate)
    weight = (1 + rate / 2) / growth
    survivors = np.array([1.0, 1.0, 1.0, 1.0, 0.0, 0.0])  # start 1: years 1, 2, 3 paid
    price = np.ones(6)
    expected = 1.01 * (1 / 1.02 + 1 / 1.02**2 + 1 / 1.02**3)
    assert annuity_factor(survivors, price, weight, growth, 1) == pytest.approx(expected)


def test_annuity_factor_without_return_is_the_expected_number_of_pension_years() -> None:
    rate = np.zeros(6)
    growth = np.ones(6)
    weight = np.ones(6)
    survivors = np.array([1.0, 1.0, 0.5, 0.25, 0.0, 0.0])
    factor = annuity_factor(survivors, np.ones(6), weight, growth, 1)
    assert factor == pytest.approx(1.0 + 0.5 + 0.25)
    assert rate.sum() == 0.0


def test_capital_of_one_cohort_is_used_up_exactly() -> None:
    """One deposit, a short life after the reference age: the capital is zero after the last pension."""
    years = np.arange(2025, 2065)
    n = len(years)
    n_ages = 8
    q = np.zeros((n, 2, n_ages))
    q[:, :, 5:] = 1.0  # nobody lives beyond age 4
    reference_age = np.full((n, 2, n_ages), 2.0)
    births = np.full((n, 2), 1000.0)
    per_birth = np.zeros(n)
    per_birth[3] = 5000.0  # one cohort, born 2028
    rate = np.full(n, 0.03)
    result = capital_fund(
        years=years,
        births=births,
        death_probability=q,
        reference_age=reference_age,
        nominal_return=rate,
        price_index=np.ones(n),
        per_birth=per_birth,
        mean_pension=np.full((n, 2), 1e9),
    )
    assert result.payments.sum() == pytest.approx(2 * 1000.0 * 5000.0 / 1e6)
    assert result.fund[-1] == pytest.approx(0.0, abs=1e-9)
    assert result.fund.max() > 9.0
    discount = 1.0 / np.cumprod(1 + rate)
    weight = (1 + rate / 2) * discount
    assert np.sum(result.payouts * weight) == pytest.approx(
        result.payments.sum() * weight[3], rel=1e-9
    )
    # pensions in the ages 2, 3 and 4 (years 2030 to 2032)
    assert np.flatnonzero(result.payouts).tolist() == [5, 6, 7]


def test_survival_of_a_cohort_follows_the_death_probabilities() -> None:
    q = np.zeros((10, 2, 4))
    q[:, 0, :] = [0.1, 0.2, 0.5, 1.0]
    survival = survival_of_cohort(q, 2, 0, 4)
    assert survival[:4] == pytest.approx([0.9, 0.72, 0.36, 0.0])


def test_payments_per_birth_follow_prices_or_stay_fixed() -> None:
    years = np.arange(2025, 2035)
    prices = 1.02 ** np.arange(10)
    indexed = payments_per_birth(years, 30000.0, 2030, prices, True)
    fixed = payments_per_birth(years, 30000.0, 2030, prices, False)
    assert indexed[:5].tolist() == [0.0] * 5
    assert indexed[5] == pytest.approx(30000.0)
    assert indexed[9] == pytest.approx(30000.0 * 1.02**4)
    assert fixed[5:].tolist() == [30000.0] * 5


def test_real_return_comes_from_nominal_return_inflation_and_cost() -> None:
    """The calculation of the expert feedback: 1.05 / 1.01 - 1 - 0.003 = 3.66 percent."""
    assert own_real_return(0.05, 0.01, 0.003) == pytest.approx(0.0366, abs=5e-5)
    assert own_real_return(0.05, 0.0, 0.0) == pytest.approx(0.05)
    for pot in ("birth_capital", "solidarity_fund"):
        assert pot_real_return(base(), pot) == pytest.approx(1.05 / 1.01 - 1 - 0.003)
        changed = with_values(
            **{f"{pot}_nominal_return": 0.06, f"{pot}_inflation": 0.02, f"{pot}_cost_rate": 0.005}
        )
        assert pot_real_return(changed, pot) == pytest.approx(1.06 / 1.02 - 1 - 0.005)


def test_the_pots_do_not_depend_on_the_return_of_the_ahv_fund() -> None:
    """Pots of their own (Entscheid D-5.2): another return of the AHV fund changes nothing in them."""
    on = {"birth_capital_amount": 30000.0, "solidarity_fund_amount": 5000.0}
    default = run(with_values(**on)).yearly
    other = run(with_values(**on, fund_real_return=0.04)).yearly
    assert other["fund"].loc[2100] != default["fund"].loc[2100]
    for column in ("birth_capital_fund", "birth_capital_payouts", "solidarity_fund_fund"):
        assert (other[column] == default[column]).all(), column


def test_the_real_return_holds_with_another_inflation_of_the_model() -> None:
    """The inflation of the pot only turns the nominal into the real return; the model carries the
    real return forward with its own prices, so both never contradict each other."""
    real = pot_real_return(base(), "birth_capital")
    yearly = run(with_values(birth_capital_amount=30000.0, inflation=0.02)).yearly
    before = yearly["birth_capital_fund"].shift(1)
    net = yearly["birth_capital_payments"] - yearly["birth_capital_payouts"]
    rate = (yearly["birth_capital_yield"] / (before + net / 2.0)).loc[2031:]
    prices = yearly["price_index"] / yearly["price_index"].shift(1)
    assert rate.to_numpy() == pytest.approx(((1.0 + real) * prices - 1.0).loc[2031:].to_numpy())


def test_the_years_of_birth_add_up_to_the_pot() -> None:
    results = run(with_values(birth_capital_amount=30000.0))
    pools = results.birth_capital
    assert pools is not None
    stock = results.yearly["birth_capital_fund"].to_numpy()
    assert pools.by_cohort.sum(axis=0) == pytest.approx(stock)
    start = 2030 - 2025
    assert (pools.by_cohort[:start] == 0.0).all()
    assert (np.tril(pools.by_cohort, k=-1) == 0.0).all()  # nothing before the birth
    assert (pools.first_pension_year[start] == 2095 - 2025).all()
    assert run(base()).birth_capital is None


def test_each_sex_replaces_at_most_its_own_mean_pension() -> None:
    """5000 francs per birth without return give 1000 men and 1000 women three pensions of 1666.67
    francs a year. The AHV pays men 2000 and women 1000 francs on average: men save it the whole
    pension of the pot, women only their 1000 francs, 1.667 + 1.0 million a year together."""
    years = np.arange(2025, 2065)
    n, n_ages = len(years), 8
    q = np.zeros((n, 2, n_ages))
    q[:, :, 5:] = 1.0  # nobody lives beyond age 4
    per_birth = np.zeros(n)
    per_birth[3] = 5000.0  # one cohort, born 2028
    result = capital_fund(
        years=years,
        births=np.full((n, 2), 1000.0),
        death_probability=q,
        reference_age=np.full((n, 2, n_ages), 2.0),
        nominal_return=np.zeros(n),
        price_index=np.ones(n),
        per_birth=per_birth,
        mean_pension=np.tile([2000.0, 1000.0], (n, 1)),
    )
    ages_2_to_4 = slice(5, 8)  # the years 2030 to 2032
    np.testing.assert_allclose(result.payouts[ages_2_to_4], 2 * 5.0 / 3)
    np.testing.assert_allclose(result.relief[ages_2_to_4], 5.0 / 3 + 1.0)
    assert result.relief.sum() == pytest.approx(3 * (5.0 / 3 + 1.0))


def pension_by_hand(alive: list[float], age: int = 65) -> float:
    """Yearly pension for the children of 2030 at prices of 2030, by a textbook formula.

    30 000 francs in the middle of 2030 grow at 3.66 percent, and the pension R of every survivor,
    paid in the middle of each year from the age a on (65: from 2095), uses up the capital:

        R = 30000 v^-a / sum_k S(a + k) v^k,   v = 1 / 1.0366

    ``alive`` is S(x), the share of the births that is alive at age x and gets the pension.
    """
    v = 1.0 / 1.0366
    weights = 0.0
    for k in range(len(alive) - age):
        weights += alive[age + k] * v**k
    return 30000.0 * v**-age / weights


@pytest.mark.parametrize("age", [60, 65, 70])
def test_pension_of_the_first_cohort_by_hand(age: int) -> None:
    """The annuity of the model against the textbook formula, with the same mortality.

    The survivors at the end of each year are multiplied up age by age here, without a function of
    the model; the two agree to a thousandth (linear against exact half years), also with a payout
    five years before or after the reference age.
    """
    results = run(with_values(birth_capital_amount=30000.0, birth_capital_payout_shift=age - 65))
    pools = results.birth_capital
    assert pools is not None
    prices = results.yearly["price_index"]
    q = results.demography.inputs.death_probability
    for sex in (0, 1):
        alive, share = [], 1.0
        for lived in range(121):
            year = min(2030 + lived, 2130)
            share *= 1.0 - q[year - 2025, sex, min(lived, q.shape[2] - 1)]
            alive.append(share)
        model = pools.first_pension[5, sex] / prices.loc[2030 + age] * prices.loc[2030]
        assert model == pytest.approx(pension_by_hand(alive, age), rel=1e-3)


@pytest.mark.parametrize(("years", "by_hand"), [(60, 259_295.0), (65, 310_348.0), (70, 371_454.0)])
def test_capital_per_child_after_60_65_and_70_years_by_hand(years: int, by_hand: float) -> None:
    """30 000 francs at 3.66 percent real: 30 000 · 1.0366^years, by hand (Entscheid D-5.3).

    The model holds the capital per birth at the end of the year before the payout; half a year of
    return takes it to the middle of the payout year, as the calculation by hand counts. It is half
    a percent higher, because the first half year also earns the inflation (prices step once a year).
    """
    assert by_hand == pytest.approx(30000.0 * 1.0366**years, abs=1.0)
    results = run(with_values(birth_capital_amount=30000.0, birth_capital_payout_shift=years - 65))
    pools = results.birth_capital
    assert pools is not None
    payout = 2030 + years
    assert (pools.first_pension_year[5] == payout - 2025).all()
    births = results.demography.population.births[5].sum()
    prices = results.yearly["price_index"]
    capital = pools.by_cohort[5, payout - 1 - 2025] * 1e6 / births
    at_prices_of_2030 = capital / prices.loc[payout - 1] * prices.loc[2030]
    assert at_prices_of_2030 * 1.0366**0.5 == pytest.approx(1.005 * by_hand, rel=1e-3)


def test_a_payout_before_the_reference_age_replaces_no_pension_until_then() -> None:
    """From 2090 the pot pays, but the children of 2030 have a pension of the AHV only from 2095."""
    yearly = run(with_values(birth_capital_amount=30000.0, birth_capital_payout_shift=-5.0)).yearly
    off = run(base()).yearly
    paid, relief = yearly["birth_capital_payouts"], yearly["birth_capital_relief"]
    assert paid.loc[:2089].sum() == 0.0
    assert (paid.loc[2090:2094] > 0.0).all()
    assert relief.loc[:2094].sum() == 0.0
    # In 2095 one year of birth has both pensions, the five younger ones that of the pot alone.
    assert 0.0 < relief.loc[2095] < paid.loc[2095] / 4.0
    assert yearly["ordinary_pensions"].loc[2094] == off["ordinary_pensions"].loc[2094]
    assert yearly["ordinary_pensions"].loc[2095] < off["ordinary_pensions"].loc[2095]


def test_a_payout_after_the_reference_age_relieves_the_ahv_later() -> None:
    """Until 2100 the AHV pays its whole pension; then the larger pension of the pot replaces more."""
    late = run(with_values(birth_capital_amount=30000.0, birth_capital_payout_shift=5.0)).yearly
    default = run(with_values(birth_capital_amount=30000.0)).yearly
    assert late["birth_capital_relief"].loc[:2099].sum() == 0.0
    # The AHV pays the cohort since 2095, so 2100 counts in full: the mean of the survivors at both
    # ends of the year, 0.3 percent more than those the pot pays at the end (Entscheid C-5.8).
    assert late["birth_capital_relief"].loc[2100] == pytest.approx(
        late["birth_capital_payouts"].loc[2100], rel=5e-3
    )
    assert late["birth_capital_fund"].loc[2100] > default["birth_capital_fund"].loc[2100]
    assert late["birth_capital_relief"].loc[2130] > default["birth_capital_relief"].loc[2130]


def test_the_payout_follows_the_reference_age() -> None:
    """With the reference age 66 the default begins at 66, and a shift counts from there."""
    for shift, year in ((0.0, 2096), (-5.0, 2091), (5.0, 2101)):
        results = run(
            with_values(
                birth_capital_amount=30000.0,
                birth_capital_payout_shift=shift,
                reference_age_men=66.0,
                reference_age_women=66.0,
            )
        )
        pools = results.birth_capital
        assert pools is not None
        assert (pools.first_pension_year[5] == year - 2025).all()
        assert (pools.first_relief_year[5] == max(year, 2096) - 2025).all()


def test_pension_of_the_first_cohort_with_the_cohort_life_table_of_the_bfs() -> None:
    """How much the pension depends on how long the cohort lives (Entscheid D-5.3).

    The cohort life table of the BFS for the year of birth 2030 (edition 2023) lets the cohort live
    longer than the model (men 28.8 instead of 25.7 more years at 65): the same capital then gives
    10.5 percent less for men and 7.9 percent less for women. The table counts the survivors at an
    exact age, the model at the end of the year, on average half a year later: hence the mean of
    two ages.
    """
    folder = paths.REPO_ROOT / "data" / "raw" / "bfs_kohortensterbetafeln_2023"
    table = read_px(next(folder.glob("*.px")))
    results = run(with_values(birth_capital_amount=30000.0))
    pools = results.birth_capital
    assert pools is not None
    prices = results.yearly["price_index"]
    q = results.demography.inputs.death_probability
    for sex, name, less, years_bfs, years_model in (
        (0, "Mann", 0.105, 28.8, 25.7),
        (1, "Frau", 0.079, 30.6, 27.8),
    ):
        fixed = {
            "Geburtsjahrgang": "2030",
            "Geschlecht": name,
            "Beobachtungseinheit": "Überlebende (Sx)",
        }
        exact = np.append(np.asarray(table.select(fixed), dtype=float), 0.0)
        exact = exact / exact[0]
        alive = (exact[:-1] + exact[1:]) / 2
        model = pools.first_pension[5, sex] / prices.loc[2095] * prices.loc[2030]
        official = pension_by_hand(alive.tolist())
        assert 1.0 - official / model == pytest.approx(less, abs=0.001), name
        assert alive[65:].sum() / exact[65] == pytest.approx(years_bfs, abs=0.051), name
        cohort = np.array([q[min(5 + age, 105), sex, age] for age in range(q.shape[2])])
        assert life_expectancy(cohort, 65) == pytest.approx(years_model, abs=0.051), name


def test_higher_return_gives_more_relief() -> None:
    low = run(with_values(birth_capital_amount=30000.0)).yearly
    high = run(with_values(birth_capital_amount=30000.0, birth_capital_nominal_return=0.06)).yearly
    assert high["birth_capital_relief"].loc[2100] > low["birth_capital_relief"].loc[2100]
    assert isinstance(low, pd.DataFrame)
