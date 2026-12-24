r"""What each setting does on its own, and the rest that comes from working together.

Method report, chapter «Unsicherheit», section «Wirkung je Einstellung»
(`@sec-wirkung-je-einstellung`, equation `@eq-wirkung-zerlegung`). Decision L-3.5 (Wirkung je
Einstellung und Zusammenwirken).

A person who sets several levers sees one result. This module says how much each lever
contributes. It runs the model for the reference scenario :math:`R`, for every lever :math:`k` on
its own (:math:`S_k`, the reference scenario with only the settings of this lever) and for all
settings together (:math:`S`). For a quantity :math:`y` in a year :math:`t`:

.. math::

    \Delta_k(t) = y_{S_k}(t) - y_R(t), \qquad
    \Delta(t) = y_S(t) - y_R(t), \qquad
    Z(t) = \Delta(t) - \sum_k \Delta_k(t)

so the effects of the levers and the rest :math:`Z` add up to the total effect by construction.
:math:`Z` is what the levers do to each other: a lower pension also lowers the contribution of the
Confederation, which is a share of the expenditure; a change that acts on a quantity that is
itself changed by another lever (a fund that earns interest on a saving, a ratio of two
quantities).
Without interaction :math:`Z = 0`. The split of an interaction among the levers is not unique,
so the module shows it as a line of its own and does not distribute it (the alternatives, a split by
Shapley values or the effect of a lever on top of all others, need many more runs or give another
answer for each order; decision L-3.5).

**What is shown** (Entscheid L-3.5, point 4). Three things are kept apart, because one easily mixes
them up: the change *in one year* (expenditure :math:`A`, revenue :math:`E`, interest of the fund
:math:`Z^{\text{F}}`, result), the change *added up* since the first year with an effect, and the
*level* of the quantity of the figure without and with the setting. The three fit together in both
price bases, because the interest is what the fund moves by beyond the revenue and expenditure
(@eq-wirkung-zins):

.. math::

    Z^{\text{F}}(t) = F(t) - F(t-1) - U(t), \qquad
    \Delta F(t_0) + \sum_{t_0 < s \le t} \bigl(\Delta U(s) + \Delta Z^{\text{F}}(s)\bigr)
    = \Delta F(t)

:math:`\Delta F(t_0)` is zero unless a setting changes the start value of the fund itself.

At current prices :math:`Z^{\text{F}}` is the investment result :math:`K`. At prices of the base
year it is the investment result after the loss of purchasing power of the fund,
:math:`K/I_p - F^{\text{real}}(t-1)\,\pi/(1+\pi)`, the devaluation of the capital in the tables of
the BSV (Entscheid D-2.3): about the real return times the wealth.

A lever is one card of the website: the parameters that belong together (the support point at the
horizon and the one of 2130, the start year and the amount of a lever) are one lever. The start of
the own path of a development at the last measured value is a lever of its own, the switch
``<card>:measured_start`` (Entscheid Q-2.12, point 6): without it the effect of the switch would be
counted for the support point that happens to come with it. The lever of the card runs with the
official start, the switch alone runs the start at the measured value.
"""

from __future__ import annotations

from collections.abc import Callable, Collection, Mapping, Sequence
from typing import Any

import numpy as np
import pandas as pd

FLOWS = ("expenditure", "revenue_excl_capital_income", "interest", "result")
"""What moves the fund in one year: expenditure, revenue without capital income, the interest of the
fund and the result with it (revenue minus expenditure plus interest)."""

SUMS = ("sum_start", "sum_before_interest", "sum_interest", "sum_result")
"""What the fund consists of: the fund of the base year, then revenue minus expenditure and the
interest, both added up from the first projection year on, and all together, which is the fund. The
difference of two runs is the change of the fund, with a different start value too."""

REAL = "_2025_prices"
"""Suffix of the columns at prices of the base year."""

EFFECT_COLUMNS = tuple(f"{name}{suffix}" for suffix in ("", REAL) for name in (*FLOWS, *SUMS))
"""The columns the effect is computed for, in million francs, at current prices and (suffix
``_2025_prices``) at prices of 2025."""

LEVEL = "level"
"""Key of the quantity of the figure in the columns of a run: its values, not a difference."""

SMALLEST_EFFECT = 1e-6
"""A change below this (million francs, one franc) is rounding and not an effect."""

Values = Mapping[str, Any]
"""The settings of the website: parameter ID -> setting (:data:`ahv_model.web_export.Setting`)."""

Columns = dict[str, np.ndarray]
"""Column -> one value per model year, ``[year]``."""


def account_columns(yearly: pd.DataFrame) -> Columns:
    """The columns of :data:`EFFECT_COLUMNS` of one run (module docstring).

    Parameters
    ----------
    yearly : pandas.DataFrame
        The yearly table of a run, one row per year from the base year on.

    Returns
    -------
    dict[str, numpy.ndarray]
        One value per year, million francs. The base year is measured: its interest and the sums
        of the years after it are zero.
    """
    columns: Columns = {}
    for suffix in ("", REAL):
        expenditure, revenue, fund = (
            yearly[f"{name}{suffix}"].to_numpy(dtype=float)
            for name in ("expenditure", "revenue_excl_capital_income", "fund")
        )
        before_interest = revenue - expenditure
        interest = np.diff(fund, prepend=fund[0]) - before_interest
        interest[0] = 0.0
        sum_before_interest = np.cumsum(before_interest) - before_interest[0]
        values = {
            "expenditure": expenditure,
            "revenue_excl_capital_income": revenue,
            "interest": interest,
            "result": before_interest + interest,
            "sum_start": np.full(len(fund), fund[0]),
            "sum_before_interest": sum_before_interest,
            "sum_interest": np.cumsum(interest),
            "sum_result": fund,
        }
        columns.update({f"{name}{suffix}": value for name, value in values.items()})
    return columns


def lever_groups(
    values: Values, groups: Mapping[str, Sequence[str]] | None
) -> dict[str, dict[str, Any]]:
    """Split settings into levers: ``groups`` name -> parameters; every other setting is its own.

    Parameters
    ----------
    values : Mapping[str, Any]
        The settings, parameter ID -> setting.
    groups : Mapping[str, Sequence[str]] | None
        Lever -> the parameters of it that belong together (a card of the website). Parameters
        that are not in ``values`` are ignored, a parameter in two levers goes to the first.

    Returns
    -------
    dict[str, dict[str, Any]]
        Lever -> its settings, in the order of the first parameter in ``values``.
    """
    owner = {
        parameter: name
        for name, parameters in (groups or {}).items()
        for parameter in reversed(list(parameters))
    }
    levers: dict[str, dict[str, Any]] = {}
    for parameter, setting in values.items():
        levers.setdefault(owner.get(parameter, parameter), {})[parameter] = setting
    return levers


START_SUFFIX = ":measured_start"
"""Ending of the name of the lever for the start at the measured value of a development."""


POINT_KEYS = frozenset({"support", "near"})
"""The keys of the setting of a development that hold support points."""


def has_points(setting: Mapping[str, Any]) -> bool:
    """Whether the setting of a development has a support point, not only the switch."""
    return bool(POINT_KEYS & set(setting))


def start_on(setting: Any) -> bool:
    """Whether the setting of a development starts its path at the measured value.

    Explicit with ``"from_measured"``, else when it has a support point (up to the horizon).
    """
    if not isinstance(setting, Mapping) or not {"from_measured", *POINT_KEYS} & set(setting):
        return False
    return bool(setting.get("from_measured", has_points(setting)))


def split_levers(
    values: Values,
    groups: Mapping[str, Sequence[str]] | None,
    switchable: Collection[str] = (),
) -> dict[str, dict[str, Any]]:
    """The levers of the settings, with the start at the measured value as a lever of its own.

    Parameters
    ----------
    values : Mapping[str, Any]
        The settings, parameter ID -> setting.
    groups : Mapping[str, Sequence[str]] | None
        The cards (:func:`lever_groups`).
    switchable : Collection[str]
        The parameters that have the switch: the developments with a measured value.

    Returns
    -------
    dict[str, dict[str, Any]]
        Lever -> its settings. A card whose development starts at the measured value runs with
        ``"from_measured": false`` (the official start), and the switch follows it as the lever
        ``<parameter>:measured_start`` with the settings ``{parameter: {"from_measured": true}}``.
    """
    result: dict[str, dict[str, Any]] = {}
    for name, settings in lever_groups(values, groups).items():
        card = dict(settings)
        switches: dict[str, dict[str, Any]] = {}
        for parameter, setting in settings.items():
            if parameter not in switchable or not start_on(setting):
                continue
            switches[f"{parameter}{START_SUFFIX}"] = {parameter: {"from_measured": True}}
            if has_points(setting):
                card[parameter] = {**setting, "from_measured": False}
            else:
                del card[parameter]
        if card:
            result[name] = card
        result.update(switches)
    return result


def _difference(run: Columns, reference: Columns) -> Columns:
    return {name: run[name] - values for name, values in reference.items() if name != LEVEL}


def _numbers(values: np.ndarray) -> list[float | None]:
    return [None if np.isnan(value) else float(value) for value in values]


def _listed(columns: Columns) -> dict[str, list[float | None]]:
    return {column: _numbers(values) for column, values in columns.items()}


def _level(columns: Columns) -> list[float | None] | None:
    return _numbers(columns[LEVEL]) if LEVEL in columns else None


def _since(effect: Columns, years: Sequence[int]) -> int | None:
    """The first year in which the setting changes an amount; ``None`` if it changes none."""
    changed = np.any([np.abs(values) > SMALLEST_EFFECT for values in effect.values()], axis=0)
    return int(years[int(np.argmax(changed))]) if changed.any() else None


def lever_effects(
    run_columns: Callable[[Values], Columns],
    values: Values,
    years: Sequence[int],
    groups: Mapping[str, Sequence[str]] | None = None,
    switchable: Collection[str] = (),
) -> dict[str, Any]:
    """The effect of every lever on its own, of all together, and the rest (module docstring).

    Parameters
    ----------
    run_columns : Callable[[Mapping[str, Any]], dict[str, numpy.ndarray]]
        Runs the model for the settings (``{}`` is the reference scenario) and returns the
        columns of :data:`EFFECT_COLUMNS`, one value per year, and under :data:`LEVEL` the
        quantity of the figure. A call that the model refuses (``ValueError`` or
        ``AssertionError``) is a lever that has no result on its own.
    values : Mapping[str, Any]
        All settings of the person.
    years : Sequence[int]
        The model years.
    groups : Mapping[str, Sequence[str]] | None
        The levers (:func:`lever_groups`).
    switchable : Collection[str]
        The parameters that have the switch (:func:`split_levers`).

    Returns
    -------
    dict[str, Any]
        ``years``; ``reference`` and ``total``, each with ``level`` (the quantity of the figure in
        the reference scenario and with all settings), ``total`` also with ``effect`` (all settings
        minus the reference) and ``since`` (the first year with an effect, ``None`` without one);
        ``levers``, a list of ``{id, parameters, effect, level, since}`` for the lever on its own
        (``None`` for the last three if the model refuses it alone); ``together``, the total effect
        minus the sum of the levers (``None`` if a lever has no effect on its own).
    """
    reference = run_columns({})
    everything = run_columns(values)
    total = _difference(everything, reference)
    rest = {column: numbers.copy() for column, numbers in total.items()}
    levers: list[dict[str, Any]] = []
    for name, settings in split_levers(values, groups, switchable).items():
        lever: dict[str, Any] = {"id": name, "parameters": list(settings)}
        try:
            alone = run_columns(settings)
        except (ValueError, AssertionError):
            levers.append({**lever, "effect": None, "level": None, "since": None})
            continue
        effect = _difference(alone, reference)
        for column, numbers in effect.items():
            rest[column] -= numbers
        since = _since(effect, years)
        levers.append({**lever, "effect": _listed(effect), "level": _level(alone), "since": since})
    return {
        "years": [int(year) for year in years],
        "reference": {"level": _level(reference)},
        "total": {
            "effect": _listed(total),
            "level": _level(everything),
            "since": _since(total, years),
        },
        "levers": levers,
        "together": _listed(rest) if all(lever["effect"] for lever in levers) else None,
    }
