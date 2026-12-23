"""Tests of the EL to the AHV and of the solidarity fund (Entscheide D-6.1 to D-6.4)."""

from __future__ import annotations

import dataclasses

import numpy as np
import pytest

from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.reforms import pot_real_return
from ahv_model.reforms.solidarity import empty_year, solidarity_fund

OFFICIAL = {
    # year: (EL zur AHV, Existenzsicherung, Bund in Mio. Franken, Personen mit EL zur AV und HV)
    # Excerpt of the EL statistics of the BSV (EL_PC_2.2 and EL_PC_3.3, SVS 2026), source
    # bsv_svs_2026_el_finanzen and bsv_svs_2026_el_beziehende.
    2015: (2778.4, 1135.3, 709.6, 201182),
    2018: (2956.3, 1243.0, 776.8, 212958),
    2020: (3167.6, 1373.6, 858.5, 222620),
    2022: (3169.9, 1508.9, 943.1, 222715),
    2024: (3480.2, 1671.7, 1044.8, 229082),
    2025: (3639.7, 1778.6, 1111.6, 235102),
}
PENSION_INDEX = {2015: 213.6, 2018: 213.6, 2020: 215.5, 2022: 217.3, 2024: 222.7, 2025: 229.1}
"""Pension index (mixed index) in the year, as in ``parameters/base.yaml`` (parameter ``pension_index``,
ordinances on the adaptation of the pensions)."""

_cache: dict[str, ResolvedParameters] = {}


def base() -> ResolvedParameters:
    if "base" not in _cache:
        _cache["base"] = load_inputs("base")
    return _cache["base"]


def with_values(**changes: float) -> ResolvedParameters:
    parameters = base()
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    return dataclasses.replace(parameters, values=values)


def test_el_of_the_base_year_hits_the_official_numbers() -> None:
    yearly = run(base()).yearly.loc[2025].astype(float).to_dict()
    total, _, federal, cases = OFFICIAL[2025]
    assert yearly["el_ahv_cases"] == pytest.approx(cases, rel=1e-4)
    assert yearly["el_ahv_total"] == pytest.approx(total, rel=1e-4)
    assert yearly["el_ahv_federal"] == pytest.approx(federal, rel=1e-4)
    assert yearly["el_ahv_federal"] + yearly["el_ahv_cantons"] == pytest.approx(
        yearly["el_ahv_total"]
    )


def test_federal_share_is_five_eighths_of_the_subsistence_part_in_every_official_year() -> None:
    for year, (_, subsistence, federal, _) in OFFICIAL.items():
        assert federal == pytest.approx(5 / 8 * subsistence, abs=0.1), year


def test_back_calculation_with_the_pension_index_hits_the_official_years() -> None:
    """The mean EL per case of 2025 moved back with the pension index lies
    within 5 % of the official mean EL per case; the take-up rate of the base year times the old-age
    pensions gives the cases (rate between the official extremes)."""
    total, _, _, cases = OFFICIAL[2025]
    last = total * 1e6 / cases
    for year, (official_total, _, _, official_cases) in OFFICIAL.items():
        official = official_total * 1e6 / official_cases
        moved = last * PENSION_INDEX[year] / PENSION_INDEX[2025]
        assert moved == pytest.approx(official, rel=0.05), year


def test_el_follow_the_pension_index_and_the_take_up_rate() -> None:
    reference = run(base()).yearly
    more = run(with_values(el_ahv_take_up_rate=2 * 0.1293077939321005)).yearly
    growth = run(with_values(el_ahv_real_cost_growth=0.01)).yearly
    assert more["el_ahv_total"].loc[2060] == pytest.approx(2 * reference["el_ahv_total"].loc[2060])
    assert growth["el_ahv_total"].loc[2060] > reference["el_ahv_total"].loc[2060] * 1.3
    ratio = reference["el_ahv_cost_per_case"] / reference["pension_index"]
    assert ratio.loc[2090] == pytest.approx(ratio.loc[2025])


def test_el_do_not_rise_when_a_lever_lowers_the_pensions() -> None:
    """A known limit that the page names (docs/grenzen-und-offene-punkte.md, page «Fragen»).

    The EL follow the number of old-age pensions and the pension index (Entscheid D-6.2). A lever
    that lowers the pensions does not raise them; a lower weight of wages even lowers them. Who
    changes this must change both texts.
    """
    required = base().values["full_pension_contribution_years"].copy()
    required[1:] = 45  # the law of the base year stays (Entscheid C-3.9)
    changed = {**base().values, "full_pension_contribution_years": required}
    before = run(base()).yearly
    index = run(with_values(pension_index_wage_weight=0.25)).yearly
    years_of_work = run(dataclasses.replace(base(), values=changed)).yearly
    for name in ("minimum_pension", "el_ahv_total"):
        assert index[name].to_numpy()[-1] < before[name].to_numpy()[-1], name
    assert np.all(years_of_work["ordinary_pensions"].to_numpy() <= before["ordinary_pensions"])
    assert years_of_work["ordinary_pensions"].sum() < before["ordinary_pensions"].sum()
    assert np.array_equal(years_of_work["el_ahv_total"], before["el_ahv_total"])


def test_el_do_not_touch_the_fund_of_the_ahv() -> None:
    reference = run(base()).yearly
    cheaper = run(with_values(el_ahv_take_up_rate=0.08)).yearly
    assert (cheaper["fund"] == reference["fund"]).all()
    assert (cheaper["expenditure"] == reference["expenditure"]).all()


def test_solidarity_fund_is_off_in_the_base_case() -> None:
    yearly = run(base()).yearly
    assert (yearly["solidarity_fund_payments"] == 0.0).all()
    assert (yearly["solidarity_fund_payouts"] == 0.0).all()
    assert (yearly["el_ahv_after_fund"] == yearly["el_ahv_total"]).all()


def test_solidarity_fund_balance_closes_and_never_pays_more_than_the_el() -> None:
    for from_ahv in (0.0, 1.0):
        yearly = run(
            with_values(solidarity_fund_amount=5000.0, solidarity_fund_financed_by_ahv=from_ahv)
        ).yearly
        change = yearly["solidarity_fund_fund"].diff().to_numpy()[1:]
        flows = (
            yearly["solidarity_fund_payments"]
            + yearly["solidarity_fund_yield"]
            - yearly["solidarity_fund_payouts"]
        ).to_numpy()[1:]
        scale = np.maximum(1.0, np.abs(yearly["solidarity_fund_fund"].to_numpy()[1:]))
        assert np.all(np.abs(change - flows) / scale < 1e-9)
        assert (yearly["solidarity_fund_fund"] >= 0.0).all()
        assert (yearly["solidarity_fund_payouts"] <= yearly["el_ahv_total"] + 1e-9).all()
        assert yearly["solidarity_fund_payouts"].loc[:2094].sum() == 0.0
        assert yearly["solidarity_fund_payouts"].loc[2095] > 0.0


def test_solidarity_fund_runs_empty_and_the_ahv_pays_only_when_it_finances() -> None:
    until_empty = {"solidarity_fund_amount": 5000.0, "solidarity_fund_lasting_payout": 0.0}
    federal = run(with_values(**until_empty, solidarity_fund_financed_by_ahv=0.0)).yearly
    from_ahv = run(with_values(**until_empty)).yearly
    reference = run(base()).yearly
    assert (federal["fund"] == reference["fund"]).all()
    assert from_ahv["fund"].loc[2060] < reference["fund"].loc[2060]
    assert federal["solidarity_fund_covered"].loc[2100] == pytest.approx(1.0)
    assert federal["solidarity_fund_covered"].loc[2130] < 1.0
    covered = federal["solidarity_fund_covered"]
    assert 0.0 < covered.loc[2130] < 1.0  # the new births still pay in, so it never stops fully
    rest = federal["el_ahv_total"] - federal["solidarity_fund_payouts"]
    assert federal["el_ahv_after_fund"].to_numpy() == pytest.approx(rest.to_numpy())


def test_the_payout_begins_a_number_of_years_after_the_first_payment() -> None:
    """65 years by default (2030 to 2095). A later first payment takes the payout with it; another
    reference age does not, because the pot belongs to no year of birth (Entscheid D-6.4)."""
    for changes, first in (
        ({}, 2095),
        ({"solidarity_fund_start_year": 2040.0}, 2105),
        ({"solidarity_fund_payout_after_years": 50.0}, 2080),
        ({"solidarity_fund_start_year": 2040.0, "solidarity_fund_payout_after_years": 0.0}, 2040),
        ({"reference_age_men": 66.0, "reference_age_women": 66.0}, 2095),
    ):
        yearly = run(with_values(solidarity_fund_amount=5000.0, **changes)).yearly
        paid = yearly["solidarity_fund_payouts"]
        assert paid.index[paid > 0.0][0] == first, changes


def test_the_calculation_of_the_expert_feedback() -> None:
    """About 100 billion francs in 2095 and about 3.5 billion a year for ever.

    78 000 births times 5000 francs are 0.39 billion a year. Sixty-five payments (2030 to 2094) at
    the end of each year with 3.66 percent real give 0.39 * (1.0366^65 - 1) / 0.0366 = 99.6
    billion; 3.66 percent of it are 3.6 billion a year that leave the pot as large as it is.
    """
    real = own_return = pot_real_return(base(), "solidarity_fund")
    payment = 78_000 * 5000 / 1e9
    assert payment == pytest.approx(0.39)
    by_hand = payment * ((1 + real) ** 65 - 1) / real
    assert by_hand == pytest.approx(99.6, abs=0.1)
    assert own_return * by_hand == pytest.approx(3.6, abs=0.1)
    # The same numbers through the function of the model: constant births and prices, payments in
    # the middle of the year (half a year of return more), lasting payout from 2095.
    years = np.arange(2025, 2131)
    births = np.full(len(years), 78_000.0)
    result = solidarity_fund(
        years=years,
        births=births,
        per_birth=np.where(years >= 2030, 5000.0, 0.0),
        nominal_return=np.full(len(years), real),
        payout_start=2095,
        payout_share=1.0,
        demand=np.full(len(years), 1e6),
        lasting=True,
        price_index=np.ones(len(years)),
    )
    in_2094 = result.fund[years == 2094][0] / 1e3
    assert in_2094 == pytest.approx(by_hand * (1 + real / 2))
    assert result.fund[years >= 2094] / 1e3 == pytest.approx(in_2094)
    paid = result.payouts[years >= 2095] / 1e3
    assert paid == pytest.approx(payment + real * in_2094 / (1 + real / 2))
    assert paid[0] == pytest.approx(4.0, abs=0.1)  # 3.6 from the return and 0.39 new payments


def test_why_the_model_gives_more_than_the_calculation_by_hand() -> None:
    """110 instead of 100 billion: more births, payments in the middle of the year, prices of 2025.

    The sum over the births of the model, written out: every payment has the value of 2030, counts
    half a year in its first year and grows with the real return to the end of 2094.
    """
    parameters = with_values(solidarity_fund_amount=5000.0)
    results = run(parameters)
    yearly = results.yearly
    real = pot_real_return(parameters, "solidarity_fund")
    nominal = (1 + real) * 1.01 - 1  # inflation of 1 percent from 2030 on (BSV)
    births = results.demography.population.births.sum(axis=1)
    value = sum(
        births[year - 2025] * 5000 / 1e6 * (1 + nominal / 2) * (1 + real) ** (2094 - year)
        for year in range(2030, 2095)
    )
    in_2094 = yearly["solidarity_fund_fund"].loc[2094] / yearly["price_index"].loc[2094]
    assert in_2094 == pytest.approx(value / yearly["price_index"].loc[2030], rel=1e-3)
    assert in_2094 == pytest.approx(110_500, rel=5e-3)


def test_a_lasting_payout_keeps_the_fund_at_constant_prices() -> None:
    yearly = run(with_values(solidarity_fund_amount=5000.0)).yearly
    real = (yearly["solidarity_fund_fund"] / yearly["price_index"]).loc[2094:]
    assert real.to_numpy() == pytest.approx(np.full(len(real), real.iloc[0]), rel=1e-9)
    paid = (yearly["solidarity_fund_payouts"] / yearly["price_index"]).loc[2095:]
    assert paid.min() > 4_300.0 and paid.max() < 4_500.0
    assert yearly["solidarity_fund_payouts"].loc[:2094].sum() == 0.0
    assert (yearly["solidarity_fund_payouts"] < yearly["el_ahv_total"]).all()


def test_a_lasting_payout_never_exceeds_the_share_of_the_el() -> None:
    """A cap below the sustainable amount: the fund pays the cap and grows."""
    yearly = run(
        with_values(solidarity_fund_amount=5000.0, solidarity_fund_payout_share=0.2)
    ).yearly
    assert yearly["solidarity_fund_covered"].loc[2095:].to_numpy() == pytest.approx(0.2)
    real = yearly["solidarity_fund_fund"] / yearly["price_index"]
    assert real.loc[2130] > real.loc[2095]


def test_a_lasting_payout_with_a_loss_pays_nothing_instead_of_draining_the_fund() -> None:
    years = np.arange(2025, 2035)
    n = len(years)
    result = solidarity_fund(
        years=years,
        births=np.full(n, 1e6),
        per_birth=np.where(years == 2026, 100.0, 0.0),
        nominal_return=np.full(n, -0.02),
        payout_start=2028,
        payout_share=1.0,
        demand=np.full(n, 60.0),
        lasting=True,
        price_index=np.ones(n),
    )
    assert (result.payouts == 0.0).all()
    with pytest.raises(ValueError, match="price index"):
        solidarity_fund(
            years=years,
            births=np.full(n, 1e6),
            per_birth=np.zeros(n),
            nominal_return=np.zeros(n),
            payout_start=2028,
            payout_share=1.0,
            demand=np.zeros(n),
            lasting=True,
        )


def test_the_fund_relieves_confederation_and_cantons_as_they_pay_the_el() -> None:
    """Art. 13 ELG: the Confederation bears 5/8 of the subsistence part; the AHV saves nothing."""
    reference = run(base()).yearly
    yearly = run(
        with_values(solidarity_fund_amount=5000.0, solidarity_fund_financed_by_ahv=0.0)
    ).yearly
    payout = yearly["solidarity_fund_payouts"].loc[2100]
    federal = yearly["solidarity_fund_relief_federal"].loc[2100]
    cantons = yearly["solidarity_fund_relief_cantons"].loc[2100]
    assert federal + cantons == pytest.approx(payout)
    assert federal / payout == pytest.approx(5 / 8 * 0.4886557, rel=1e-6)
    for column in ("expenditure", "federal_contribution", "fund"):
        assert (yearly[column] == reference[column]).all(), column


def test_el_against_the_financial_perspectives_of_the_bsv() -> None:
    """The yearly EL (without illness cost) at prices of 2025 against the BSV of 2 July 2026.

    Source bsv_el_finanzperspektiven_2026, table 2: 3293, 3555 and 3907 million francs in 2025, 2027
    and 2030. The model lies 4 and 6 percent below: its mean EL only follows the pension index
    (Entscheid D-6.2).
    """
    yearly = run(base()).yearly
    real = yearly["el_ahv_total"] / yearly["price_index"] * 3293.3 / 3639.7
    assert real.loc[2025] == pytest.approx(3293, rel=1e-3)
    assert real.loc[2027] / 3555 == pytest.approx(0.96, abs=0.01)
    assert real.loc[2030] / 3907 == pytest.approx(0.94, abs=0.01)


def test_solidarity_fund_by_hand() -> None:
    """Three payments of 100 without return, then 60 a year: five payments, then it is empty."""
    years = np.arange(2025, 2036)
    n = len(years)
    per_birth = np.zeros(n)
    per_birth[1:4] = 100.0
    result = solidarity_fund(
        years=years,
        births=np.full(n, 1e6),
        per_birth=per_birth,
        nominal_return=np.zeros(n),
        payout_start=2030,
        payout_share=1.0,
        demand=np.full(n, 60.0),
    )
    assert result.payouts[5:10].tolist() == [60.0] * 5
    assert result.payouts[10] == 0.0
    assert result.fund[3] == pytest.approx(300.0)
    assert result.fund[9] == pytest.approx(0.0)
    assert empty_year(years, result.payouts, np.where(years >= 2030, 60.0, 0.0)) == 2035
    assert result.covered[10] == 0.0
