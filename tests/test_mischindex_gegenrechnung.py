"""Der Mischindex ohne das Modell nachgerechnet (Entscheid C-4.6).

Die Gegenrechnung in ``scripts/hebelwirkung.py`` braucht nur veröffentlichte Zahlen: die Ausgaben
und Annahmen des BSV (Finanzperspektiven 2026) und die Verordnung über die Anpassungen ab 2027. Sie
trifft die Minimalrenten des BSV und das Mittel der Ersparnis des Modells.
"""

from __future__ import annotations

import importlib.util
import json
from types import ModuleType

import pytest

from ahv_model import paths

STEP_IN_BILLIONS = 0.30
"""Eine Stufe der Minimalrente (5 von rund 1490 Franken) mal 85,7 Milliarden Franken Ausgaben."""


@pytest.fixture(scope="module")
def script() -> ModuleType:
    path = paths.REPO_ROOT / "scripts" / "hebelwirkung.py"
    spec = importlib.util.spec_from_file_location("hebelwirkung", path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


@pytest.fixture(scope="module")
def model_saving(script: ModuleType):
    base = script.yearly("{}")["expenditure"]
    mixed = script.yearly(json.dumps(script.MIXED_INDEX, sort_keys=True))["expenditure"]
    return (base - mixed) / 1000


def test_the_counter_calculation_gives_the_minimum_pensions_of_the_bsv(script: ModuleType) -> None:
    """1’305 Franken 2029 und 1’490 Franken 2040, wie das BSV sie nennt (Exogene Annahmen)."""
    pension = script.official_minimum_pension(0.5, 2029, rounded=True)
    assert (pension[2028], pension[2029], pension[2040]) == (1280.0, 1305.0, 1490.0)
    mean = sum(pension[year] for year in range(2030, 2040)) / 10
    assert mean == pytest.approx(1396, abs=2)


def test_the_first_steps_of_the_counter_calculation_by_hand(script: ModuleType) -> None:
    """2029: Löhne 2028 = 2602 · 1,010 · 1,011 · 1,013, Preise 2028 = 211,6 · 1,006 · 1,006 · 1,007.

    Löhne 261,0 · 2691,47 / 2620 = 268,120, Preise 204,4 · 215,646 / 212,8 = 207,134; das Mittel ist
    237,627 Punkte, und 1280 · 237,627 / 232,7 = 1307,1 Franken.
    """
    pension = script.official_minimum_pension(0.5, 2029, rounded=False)
    assert pension[2029] == pytest.approx(1307.1, abs=0.1)


def test_the_model_saves_what_the_official_figures_give(script: ModuleType, model_saving) -> None:
    """Mittel 2030 bis 2040 auf 0,05 Milliarden gleich; jedes Jahr höchstens eine Stufe daneben."""
    for rounded in (True, False):
        official = script.official_saving(rounded=rounded)
        gap = model_saving.loc[2030:2040] - official.loc[2030:2040]
        assert abs(gap.mean()) < 0.05
        assert gap.abs().max() < STEP_IN_BILLIONS


def test_the_saving_is_somewhat_below_a_billion_a_year_up_to_2040(
    script: ModuleType, model_saving
) -> None:
    """Die Aussage der Seite und des Entscheids: im Mittel 2030 bis 2040 rund 0,8 Milliarden."""
    assert model_saving.loc[2030:2040].mean() == pytest.approx(0.8, abs=0.05)
    assert script.official_saving().loc[2030:2040].mean() == pytest.approx(0.8, abs=0.05)
    prices_only = script.official_saving(weight=0.0).loc[2030:2040].mean()
    assert prices_only == pytest.approx(1.6, abs=0.05)
