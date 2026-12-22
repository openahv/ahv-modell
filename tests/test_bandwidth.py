"""Bandwidth of earlier forecasts (Entscheid V-5.1): reproducible, ends where the data end."""

import pandas as pd
import pytest

from ahv_model import web_export
from ahv_model.bandwidth import (
    BAND_FILE,
    BAND_QUANTITIES,
    MIN_START_YEARS,
    band_for_site,
    bandwidth_table,
    pairs_of_test_b,
    read_band,
    to_csv,
)
from ahv_model.hindcast import errors_of_test_b, load_plan


@pytest.fixture(scope="module")
def errors() -> pd.DataFrame:
    return errors_of_test_b(load_plan())


def test_the_band_file_is_what_the_errors_of_test_b_give(errors: pd.DataFrame) -> None:
    assert BAND_FILE.read_text(encoding="utf-8") == to_csv(bandwidth_table(errors))


def test_the_band_is_the_largest_error_up_to_the_horizon(errors: pd.DataFrame) -> None:
    table = bandwidth_table(errors)
    pairs = pairs_of_test_b(errors)
    for (quantity, basis), rows in table.groupby(["quantity", "price_basis"]):
        chosen = pairs[(pairs["quantity"] == quantity) & (pairs["price_basis"] == basis)]
        for row in rows.itertuples():
            same_or_shorter = chosen[chosen["horizon"] <= row.horizon]
            assert row.band == pytest.approx(same_or_shorter["error"].abs().max(), abs=1e-12)
        assert rows["band"].is_monotonic_increasing


def test_the_band_counts_the_forecasts_that_were_too_low(errors: pd.DataFrame) -> None:
    """From the fourth year on the fund stood better than forecast in every pair (V-5.1)."""
    table = bandwidth_table(errors)
    pairs = pairs_of_test_b(errors)
    fund = pairs[(pairs["quantity"] == "fund") & (pairs["price_basis"] == "current")]
    rows = table[(table["quantity"] == "fund") & (table["price_basis"] == "current")]
    for row in rows.itertuples(index=False):
        chosen = fund[fund["horizon"] == row.horizon]
        assert row.too_low == int((chosen["error"] < 0).sum())
    later = rows[rows["horizon"] >= 4]
    assert later["too_low"].sum() == later["pairs"].sum() == 28


def test_the_band_ends_at_the_last_horizon_with_enough_start_years(errors: pd.DataFrame) -> None:
    table = bandwidth_table(errors)
    pairs = pairs_of_test_b(errors)
    starts = pairs.groupby("horizon")["start_year"].nunique()
    last = int(starts[starts >= MIN_START_YEARS].index.max())
    assert table["horizon"].max() == last == 8
    assert (table["start_years"] >= MIN_START_YEARS).all()
    # no row beyond the data, and none is filled in
    assert (
        table.groupby(["quantity", "price_basis"])["horizon"]
        .apply(list)
        .map(lambda horizons: horizons == list(range(1, last + 1)))
        .all()
    )


def test_the_export_carries_the_band_for_every_banded_quantity() -> None:
    band = band_for_site(read_band(), 2025)
    assert band["last_horizon"] == 8
    assert set(band["quantities"]) == set(BAND_QUANTITIES)
    for entry in band["quantities"].values():
        assert len(entry["half"]) == len(entry["pairs"]) == band["last_horizon"]
        assert all(half > 0 for half in entry["half"])
    # the fund in percent of the expenditure is in percentage points (error share times 100)
    assert 15 < band["quantities"]["fund_ratio"]["half"][4] < 25


def test_banded_quantities_name_the_decision_and_the_base_case_is_not_touched() -> None:
    banded = [q for q in web_export.QUANTITIES if q.column in BAND_QUANTITIES]
    assert banded and all(web_export.BAND_DECISION in q.decisions for q in banded)
    data = web_export.site_data()
    assert data["bandwidth"]["base_year"] == data["model"]["base_year"]
    # the band is a separate key: the numbers of the base case are those of the model run
    own = web_export.calculate("base", {})["yearly"]
    assert own["fund_ratio"] == data["runs"]["base"]["yearly"]["fund_ratio"]
