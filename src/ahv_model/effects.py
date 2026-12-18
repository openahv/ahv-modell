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

EFFECT_YEARS = (2030, 2040, 2050, 2070, 2100)
"""The years the website shows the effect for (every column of the table of a lever)."""

AMOUNTS = ("expenditure", "revenue_excl_capital_income", "pay_as_you_go_result", "fund")
"""The amounts of the yearly table with an effect: expenditure, revenue without capital income,
yearly result of the pay-as-you-go system and the fund, each in million francs at current prices
and (suffix ``_2025_prices``) at prices of 2025."""

EFFECT_COLUMNS = (
    *AMOUNTS,
    *(f"{name}_2025_prices" for name in AMOUNTS),
    "fund_ratio",
)
"""The columns of the yearly table the effect is computed for; ``fund_ratio`` is in percent of one
year's expenditure (the effect is in percentage points)."""

Values = Mapping[str, Any]
"""The settings of the website: parameter ID -> setting (:data:`ahv_model.web_export.Setting`)."""

Columns = dict[str, np.ndarray]
"""Column -> values in the effect years, ``[year]``."""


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


def start_on(setting: Any) -> bool:
    """Whether the setting of a development starts its path at the measured value.

    Explicit with ``"from_measured"``, else when it has a support point (up to the horizon).
    """
    if not isinstance(setting, Mapping) or not {"support", "from_measured"} & set(setting):
        return False
    return bool(setting.get("from_measured", "support" in setting))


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
            if "support" in setting:
                card[parameter] = {**setting, "from_measured": False}
            else:
                del card[parameter]
        if card:
            result[name] = card
        result.update(switches)
    return result


def _difference(run: Columns, reference: Columns) -> Columns:
    return {column: run[column] - reference[column] for column in run}


def _listed(columns: Columns) -> dict[str, list[float]]:
    return {column: [float(value) for value in numbers] for column, numbers in columns.items()}


def lever_effects(
    run_columns: Callable[[Values], Columns],
    values: Values,
    groups: Mapping[str, Sequence[str]] | None = None,
    years: Sequence[int] = EFFECT_YEARS,
    switchable: Collection[str] = (),
) -> dict[str, Any]:
    """The effect of every lever on its own, of all together, and the rest (module docstring).

    Parameters
    ----------
    run_columns : Callable[[Mapping[str, Any]], dict[str, numpy.ndarray]]
        Runs the model for the settings (``{}`` is the reference scenario) and returns the
        columns of :data:`EFFECT_COLUMNS` in the years ``years``. A call that the model refuses
        (``ValueError`` or ``AssertionError``) is a lever that has no result on its own.
    values : Mapping[str, Any]
        All settings of the person.
    groups : Mapping[str, Sequence[str]] | None
        The levers (:func:`lever_groups`).
    years : Sequence[int]
        The years of the effect.
    switchable : Collection[str]
        The parameters that have the switch (:func:`split_levers`).

    Returns
    -------
    dict[str, Any]
        ``years``; ``reference`` (the columns of the reference scenario); ``total`` (the columns of
        all settings minus the reference); ``levers``, a list of ``{id, parameters, effect}`` with
        the effect of the lever on its own (``None`` if the model refuses it alone); ``together``,
        the total minus the sum of the levers (``None`` if a lever has no effect on its own).
    """
    reference = run_columns({})
    total = _difference(run_columns(values), reference)
    levers = []
    for name, settings in split_levers(values, groups, switchable).items():
        try:
            effect: dict[str, list[float]] | None = _listed(
                _difference(run_columns(settings), reference)
            )
        except (ValueError, AssertionError):
            effect = None
        levers.append({"id": name, "parameters": list(settings), "effect": effect})
    complete = all(lever["effect"] is not None for lever in levers)
    together: dict[str, list[float]] | None = None
    if complete:
        together = {
            column: [
                float(
                    total[column][position]
                    - sum(lever["effect"][column][position] for lever in levers)
                )
                for position in range(len(years))
            ]
            for column in total
        }
    return {
        "years": list(years),
        "reference": _listed(reference),
        "total": _listed(total),
        "levers": levers,
        "together": together,
    }
