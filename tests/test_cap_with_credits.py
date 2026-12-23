"""A higher cap for couples together with the credits and the reference age (Entscheid C-3.13)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache

import numpy as np
import pandas as pd
import pytest

from ahv_model.model import load_inputs, run


@cache
def yearly(**settings: float) -> pd.DataFrame:
    """Run with levers from 2030 on; ``couple_cut_follows_wife`` holds in all years."""
    base = load_inputs("base")
    values = dict(base.values)
    for name, value in settings.items():
        always = name == "couple_cut_follows_wife"
        values[name] = np.where((base.years >= 2030) | always, value, base[name])
    return run(replace(base, values=values)).yearly


def test_credits_count_for_capped_couples_once_the_cap_is_gone() -> None:
    """Without credits the new pension of women loses 0.0464 minimum pensions, without a cap 0.0774
    and half way (175 percent) 0.0619, before the cap lifts what is left."""
    for cap, lost in ((1.5, 0.0464), (1.75, 0.0619), (2.0, 0.0774)):
        with_credits = yearly(couple_pension_cap_factor=cap)
        without = yearly(couple_pension_cap_factor=cap, credit_effect_factor=0.0)
        lift = 1 + with_credits.loc[2040, "couple_cap_lift_women"]
        change = (
            with_credits.loc[2040, "new_pension_level_women"]
            - without.loc[2040, "new_pension_level_women"]
        )
        assert change / lift == pytest.approx(lost, abs=1e-5), cap


def test_without_a_cap_no_cut_of_the_husbands_comes_later() -> None:
    """At 200 percent it makes no difference whether the cut follows the wives; at 150 it does."""
    for cap, same in ((2.0, True), (1.5, False)):
        follows = yearly(couple_pension_cap_factor=cap, couple_cut_follows_wife=1.0)
        fixed = yearly(couple_pension_cap_factor=cap, couple_cut_follows_wife=0.0)
        column = "mean_pension_switzerland_men"
        close = follows.loc[2030:, column].to_numpy() == pytest.approx(fixed.loc[2030:, column])
        assert close is same, cap
