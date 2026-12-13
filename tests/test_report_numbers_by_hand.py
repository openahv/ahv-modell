"""Numbers in the report that are typed by hand, checked against a run of the model.

The run behind such a number switches off a part of the model that no parameter controls,
so the docs build cannot compute it. This test keeps the typed number from going stale.
"""

import re

import numpy as np
import pytest

from ahv_model import paths
from ahv_model.benefits import pension_level
from ahv_model.model import load_inputs, run

CHAPTERS = ("c-leistungen.qmd", "unklarheiten.qmd")
YEARS = (2030, 2040, 2070, 2130)


def _typed_effects(chapter: str) -> list[str]:
    """The four effects of the ageing factor as they stand in a chapter."""
    text = (paths.REPO_ROOT / "docs" / "methodenbericht" / chapter).read_text(encoding="utf-8")
    start = text.index("hne Altersfaktor")
    sentence = text[start : text.index("Prozent tiefer", start)]
    return re.findall(r"\d{4} um (\d+,\d+)", sentence)


def test_the_effect_without_ageing_factor_matches_a_run(monkeypatch: pytest.MonkeyPatch) -> None:
    """Expenditure without ageing factor (all 1) against the base case, minus 1, in percent."""
    parameters = load_inputs("base")
    base = run(parameters).yearly["expenditure"]
    monkeypatch.setattr(
        pension_level, "ageing_factors", lambda before, _after: np.ones(before.shape[1:])
    )
    without = run(parameters).yearly["expenditure"]
    expected = [f"{100 * (1 - without[year] / base[year]):.2f}".replace(".", ",") for year in YEARS]
    for chapter in CHAPTERS:
        assert _typed_effects(chapter) == expected, chapter
