"""The pension index: legal levels up to 2027, the model's own yearly path from 2028.

The card of the wage weight and its «Woher?» say so (``parameters/base.yaml``,
``web/texts/de/ui.yaml``); this test keeps the statement true.
"""

import pytest

from ahv_model.model import load_inputs, run


def test_the_pension_index_has_legal_steps_until_2027_and_moves_every_year_after() -> None:
    index = run(load_inputs()).yearly["pension_index"]
    assert index.loc[2026] == index.loc[2025]  # 2026: unchanged
    assert index.loc[2027] / index.loc[2026] - 1 == pytest.approx(0.016, abs=0.0005)
    for year in range(2028, 2036):
        assert index.loc[year] > index.loc[year - 1]
