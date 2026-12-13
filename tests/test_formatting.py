"""Formats of numbers and cells (``ahv_model.formatting``), worked out by hand."""

from __future__ import annotations

import math

import pytest

from ahv_model.formatting import (
    escape_cell,
    format_number,
    format_percent,
    format_plain,
    format_signed,
    format_spec,
    variables_block,
)


@pytest.mark.parametrize(
    ("value", "decimals", "expected"),
    [
        (1234567.891, 0, "1’234’568"),
        (1234.5, 1, "1’234,5"),
        (-0.25, 2, "−0,25"),
        (-0.0004, 2, "0,00"),  # a rounding rest has no minus sign
        (math.nan, 1, "–"),
    ],
)
def test_format_number(value: float, decimals: int, expected: str) -> None:
    assert format_number(value, decimals) == expected


@pytest.mark.parametrize(
    ("value", "decimals", "expected"),
    [(12.5, 1, "+12,5"), (-3.0, 0, "−3"), (0.04, 1, "0,0"), (-0.04, 1, "0,0")],
)
def test_format_signed(value: float, decimals: int, expected: str) -> None:
    assert format_signed(value, decimals) == expected


@pytest.mark.parametrize(
    ("share", "decimals", "expected"),
    [(0.0015, 2, "+0,15 %"), (-0.123456, 3, "−12,346 %"), (0.0, 2, "0,00 %")],
)
def test_format_percent(share: float, decimals: int, expected: str) -> None:
    assert format_percent(share, decimals) == expected


def test_format_plain_and_spec_write_values_as_in_the_yaml_file() -> None:
    assert format_plain(0.0125) == "0,0125"
    assert format_plain(2040.0) == "2040"
    assert format_plain(math.nan) == "–"
    assert format_spec(0.03) == "0,03"
    assert format_spec({2050: 0.025, 2026: 0.03}) == "2026: 0,03 → 2050: 0,025"


def test_escape_cell_keeps_a_table_row_on_one_line() -> None:
    assert escape_cell("a | b\n  c") == "a \\| b c"


def test_variables_block_quotes_every_value() -> None:
    block = variables_block("demography", {"births_2030": "84’100", "share": "0,25"})
    assert block == 'demography:\n  births_2030: "84’100"\n  share: "0,25"\n'
