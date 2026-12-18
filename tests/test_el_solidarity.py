"""Tests of the EL to the AHV and of the solidarity fund (Entscheide D-6.1 to D-6.4)."""

from __future__ import annotations

import dataclasses

import numpy as np
import pytest

from ahv_model.model import load_inputs, run
from ahv_model.parameters import ResolvedParameters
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
    federal = run(with_values(solidarity_fund_amount=5000.0)).yearly
    from_ahv = run(
        with_values(solidarity_fund_amount=5000.0, solidarity_fund_financed_by_ahv=1.0)
    ).yearly
    reference = run(base()).yearly
    assert (federal["fund"] == reference["fund"]).all()
    assert from_ahv["fund"].loc[2060] < reference["fund"].loc[2060]
    assert federal["solidarity_fund_covered"].loc[2100] == pytest.approx(1.0)
    assert federal["solidarity_fund_covered"].loc[2130] < 1.0
    covered = federal["solidarity_fund_covered"]
    assert 0.0 < covered.loc[2130] < 1.0  # the new births still pay in, so it never stops fully
    rest = federal["el_ahv_total"] - federal["solidarity_fund_payouts"]
    assert federal["el_ahv_after_fund"].to_numpy() == pytest.approx(rest.to_numpy())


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
