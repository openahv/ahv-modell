"""A higher cap for couples together with the credits and the reference age (Entscheid C-3.13)."""

from __future__ import annotations

from dataclasses import replace
from functools import cache
from itertools import pairwise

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
    and at 175 percent 0.0464 + 0.031 · (1 - 0.5^1.94) = 0.0693. The higher cap does not lift this
    part once more. If it holds only for new pensions, the same is lost up to 0.001."""
    column = "new_pension_level_women"
    for cap, lost in ((1.5, 0.0464), (1.75, 0.0693), (2.0, 0.0774)):
        for only_new, close in ((0.0, 5e-5), (1.0, 1e-3)):
            limits = {"couple_pension_cap_factor": cap, "couple_cap_new_pensions_only": only_new}
            change = yearly(**limits)[column] - yearly(**limits, credit_effect_factor=0.0)[column]
            assert change[2040] == pytest.approx(lost, abs=close), (cap, only_new)


def test_a_higher_cap_never_raises_the_fund() -> None:
    """Whatever the credits are: each step of the cap costs, also the last one before 200 percent."""
    for credits in (0.0, 0.5, 1.0):
        funds = [
            yearly(couple_pension_cap_factor=cap, credit_effect_factor=credits)["fund"]
            for cap in (1.5, 1.6, 1.7, 1.8, 1.9, 1.95, 2.0)
        ]
        for lower, higher in pairwise(funds):
            assert (higher.loc[2030:] < lower.loc[2030:]).all(), credits


def test_without_a_cap_no_cut_of_the_husbands_comes_later() -> None:
    """At 200 percent it makes no difference whether the cut follows the wives; at 150 it does."""
    for cap, same in ((2.0, True), (1.5, False)):
        follows = yearly(couple_pension_cap_factor=cap, couple_cut_follows_wife=1.0)
        fixed = yearly(couple_pension_cap_factor=cap, couple_cut_follows_wife=0.0)
        column = "mean_pension_switzerland_men"
        close = follows.loc[2030:, column].to_numpy() == pytest.approx(fixed.loc[2030:, column])
        assert close is same, cap
