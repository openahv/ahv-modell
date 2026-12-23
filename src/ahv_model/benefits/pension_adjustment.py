r"""Pension adjustment: pension index (mixed index) and minimum pension (decisions C-4.1 to C-4.5).

Method report, chapter «Leistungen», section «Rentenanpassung (Mischindex)» (`@sec-mischindex`,
equations `@eq-mischindex`, `@eq-minimalrente` and `@eq-minimalrente-reform`). :math:`t_0` is the
base year.

**Pension index** (Art. 33ter para. 2 AHVG; decision C-4.2): the arithmetic mean of a wage and a
price component. The law fixes where both components stand at 100 points (Art. 51ter para. 1bis
AHVV: nominal wage index 1004 points, consumer price index 104.1 points); from there they follow
the wage index :math:`I_L` and the price index :math:`I_p` of module B:

.. math::

    M(t) = 100\,\Bigl(w\, \frac{I_L(t - \ell)}{\tilde I_L}
         + (1 - w)\, \frac{I_p(t - \ell)}{\tilde I_p}\Bigr),
    \qquad
    \tilde I = I(t_0)\, \frac{I^{100}}{I^{\text{obs}}(t_0)}

with the weight of wages :math:`w` (one half) and the lag :math:`\ell`: the index for 1 January of
year :math:`t` rests on the indices of the year before (decision C-4.4). The reference
:math:`\tilde I` is the index level :math:`I^{100}` at 100 points of the pension index, in the units
of the model's index: :math:`I^{\text{obs}}(t_0)` is the observed level of the base year on the same
basis (decision C-4.3). In the last year :math:`t^{*}` with a minimum pension fixed by ordinance the
index is the mean of the components :math:`C_L` and :math:`C_p` the ordinance names. The anchor lies
in the law and not in the last ordinance, so the next adjustment makes up the rounding of that
ordinance and the difference between the levels it estimated and the levels reached.

**Minimum pension** (decisions C-4.1 and C-4.5). Up to :math:`t^{*}` the amounts of the
ordinances. Afterwards the pension is adjusted on 1 January of year :math:`t` if the last increase
lies at least :math:`n` years back (parameter ``pension_adjustment_interval_years``) or if prices
rose by more than the threshold in the year before (Art. 33ter paras. 1 and 4 AHVG, Art. 51ter
para. 1 AHVV):

.. math::

    m_{\min}(t) = \max\Bigl(m_{\min}(t-1),\
        \operatorname{round}_{5}\bigl(m_{100}\, M(t) / 100\bigr)\Bigr)

with the minimum pension :math:`m_{100}` of 550 francs at 100 points (final provisions of the 9th
revision of the AHV, let. a para. 2; parameter ``minimum_pension_at_100_points``),
rounded to a multiple of the step (parameter ``minimum_pension_rounding``, 5 francs in the base
case; the equation writes it for 5 francs) and never lower than before. In a year without
adjustment :math:`m_{\min}(t) = m_{\min}(t-1)`.

**Reform of the minimum pension** (decision C-4.5, point 3). :math:`m_{\min}(t)` always follows the
ordinances and then the formula above. The amount :math:`m^{R}(t)` of a reform is an amount at the
level of :math:`t^{*}`. From its start year on it moves every pension by the same share, whether it
starts before, in or after :math:`t^{*}`:

.. math::

    m_{\min}^{R}(t) = \operatorname{round}_{5}\Bigl(m_{\min}(t)\,
        \frac{m^{R}(t)}{m_{\min}(t^{*})}\Bigr)
"""

from __future__ import annotations

import numpy as np

from ahv_model.parameters import ResolvedParameters


def minimum_pension_path(
    parameters: ResolvedParameters, wage_index: np.ndarray, price_index: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    r"""Pension index and minimum pension per year (decisions C-4.1 to C-4.5).

    Up to the last year with an ordinance both are the legal values; afterwards the model
    computes them. That year is the last one in which the legal pension index changes. The index
    rests on the index levels the law sets at 100 points, in the units of the model's indices
    through the observed levels of the base year (decision C-4.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the amounts and index levels of the ordinances.
    wage_index : numpy.ndarray
        :math:`I_L(t)`, wage index of module B (base year = 1), ``[year]``.
    price_index : numpy.ndarray
        :math:`I_p(t)`, price index of module B (base year = 1), ``[year]``.

    Returns
    -------
    tuple of numpy.ndarray
        The pension index in points of the ordinance, ``[year]``, and the minimum pension
        :math:`m_{\min}(t)` in francs per month, ``[year]``.
    """
    last_legal = last_change(parameters["pension_index"])
    wage_reference = index_reference(
        float(wage_index[0]),
        parameters.at_start("pension_index_base_wage_index"),
        parameters.at_start("wage_index_level_start"),
    )
    price_reference = index_reference(
        float(price_index[0]),
        parameters.at_start("pension_index_base_price_index"),
        parameters.at_start("price_index_level_start"),
    )
    index = pension_index(
        wage_index,
        price_index,
        float(parameters["pension_index_wage_component"][last_legal]),
        float(parameters["pension_index_price_component"][last_legal]),
        parameters["pension_index_wage_weight"],
        int(parameters.at_start("pension_index_lag_years")),
        last_legal,
        wage_reference,
        price_reference,
    )
    ordinances = amounts_of_the_ordinances(parameters)
    pension = minimum_pension(
        ordinances,
        index,
        parameters["inflation"],
        parameters["pension_adjustment_interval_years"],
        parameters["pension_adjustment_inflation_threshold"],
        parameters["minimum_pension_rounding"],
        last_legal,
        parameters.at_start("minimum_pension_at_100_points"),
    )
    pension = reformed_minimum_pension(
        pension,
        parameters["minimum_pension"],
        ordinances,
        parameters["minimum_pension_rounding"],
        last_legal,
    )
    legal = np.arange(len(pension)) <= last_legal
    return np.where(legal, parameters["pension_index"], index), pension


def amounts_of_the_ordinances(parameters: ResolvedParameters) -> np.ndarray:
    """The minimum pension the ordinances name, without a reform (decision C-4.5, point 3).

    A slider or a scenario file that sets the minimum pension replaces its path from the start year
    on, also the amounts already decided. The reform counts from those. A run with ordinances of its
    own, that is with another pension index (the test against the past), names their amounts itself.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with ``scenario_paths``.

    Returns
    -------
    numpy.ndarray
        Francs per month, ``[year]``; the last amount stays after :math:`t^{*}`.
    """
    paths = parameters.scenario_paths
    own_ordinances = "pension_index" not in paths or not np.array_equal(
        paths["pension_index"], parameters["pension_index"]
    )
    return parameters["minimum_pension"] if own_ordinances else paths["minimum_pension"]


def pension_index(
    wage_index: np.ndarray,
    price_index: np.ndarray,
    wage_component: float,
    price_component: float,
    wage_weight: np.ndarray,
    lag_years: int,
    last_legal: int,
    wage_reference: float,
    price_reference: float,
) -> np.ndarray:
    r"""Pension index :math:`M(t)`, anchored at 100 points in the law (decisions C-4.2, C-4.3).

    .. math::

        M(t) = 100\,\Bigl(w\, \frac{I_L(t - \ell)}{\tilde I_L}
             + (1 - w)\, \frac{I_p(t - \ell)}{\tilde I_p}\Bigr)

    The references :math:`\tilde I_L` and :math:`\tilde I_p` are the index levels at 100 points, in
    the units of the model's indices (:func:`index_reference`). In year :math:`t^{*}` the index is
    the one of the ordinance, :math:`w\, C_L + (1 - w)\, C_p`. Before :math:`t^{*}` the ordinances
    hold; the result is not a number there. Where :math:`t - \ell` lies before the base year, the
    model knows no index of its own; the components of the ordinance stand in for it (with a lag of
    one year they rest on that year's level).

    The weight :math:`w` is the one of the law up to :math:`t^{*}`; a change (reform of the
    website) acts from the year after :math:`t^{*}` at the earliest. In a year in which :math:`w`
    changes, the index continues from the level of the year before with the new weight
    (@eq-mischindex-wechsel: a factor that scales the formula from then on), so that it does not
    jump. The level of year :math:`t^{*}` rests on the components of the ordinance, so a change in
    the year after keeps what the index makes up for the estimate of the ordinance (decision
    C-4.3). With a constant weight the factor is 1 and the formula holds as written.

    Parameters
    ----------
    wage_index : numpy.ndarray
        :math:`I_L(t)`, ``[year]``.
    price_index : numpy.ndarray
        :math:`I_p(t)`, ``[year]``.
    wage_component : float
        :math:`C_L`, points of the pension index for wages in year :math:`t^{*}`.
    price_component : float
        :math:`C_p`, points for prices in year :math:`t^{*}`.
    wage_weight : numpy.ndarray
        :math:`w`, ``[year]``.
    lag_years : int
        :math:`\ell`, the lag of the indices in years (decision C-4.4).
    last_legal : int
        Position of :math:`t^{*}` in the model years.
    wage_reference : float
        :math:`\tilde I_L`, in the unit of ``wage_index``.
    price_reference : float
        :math:`\tilde I_p`, in the unit of ``price_index``.

    Returns
    -------
    numpy.ndarray
        :math:`M(t)`, points of the pension index, ``[year]``.
    """
    wages = _component(wage_index, lag_years, wage_reference, wage_component)
    prices = _component(price_index, lag_years, price_reference, price_component)
    # up to t* the ordinances hold: a change of the weight acts at the earliest in the year after
    weight = wage_weight.copy()
    weight[: last_legal + 1] = wage_weight[0]
    mixed = weight * wages + (1 - weight) * prices
    index = mixed.copy()
    index[:last_legal] = np.nan
    legal_weight = weight[last_legal]
    index[last_legal] = legal_weight * wage_component + (1 - legal_weight) * price_component
    # A change of the weight must not make the level jump: from the year of the change the index
    # grows with the new weight from the level of the year before. A constant weight (the law)
    # leaves the scale at 1, so the base case is the formula above, bit for bit.
    # In year t* the level is that of the components of the ordinance, not of the indices reached:
    # the index makes up the difference in the year after, whatever the weight (decision C-4.3).
    wage_level = np.where(np.arange(len(wages)) == last_legal, wage_component, wages)
    price_level = np.where(np.arange(len(prices)) == last_legal, price_component, prices)
    scale = 1.0
    for year in range(last_legal + 1, len(index)):
        if weight[year] != weight[year - 1]:
            before = (
                weight[year] * wage_level[year - 1] + (1 - weight[year]) * price_level[year - 1]
            )
            scale = index[year - 1] / before
        index[year] = scale * mixed[year]
    return index


def index_reference(
    index_at_start: float, level_at_100_points: float, observed_level_at_start: float
) -> float:
    r"""Reference :math:`\tilde I = I(t_0)\, I^{100} / I^{\text{obs}}(t_0)` of the index.

    Decision C-4.3.

    Parameters
    ----------
    index_at_start : float
        :math:`I(t_0)`, the model's index in the base year.
    level_at_100_points : float
        :math:`I^{100}`, the level of the official index at 100 points of the pension index
        (Art. 51ter para. 1bis AHVV).
    observed_level_at_start : float
        :math:`I^{\text{obs}}(t_0)`, the observed level of the base year on the same basis.

    Returns
    -------
    float
        :math:`\tilde I`, in the unit of the model's index.
    """
    return index_at_start * level_at_100_points / observed_level_at_start


def _component(
    index: np.ndarray, lag_years: int, reference: float, before_start: float
) -> np.ndarray:
    r"""Points :math:`100\, I(t - \ell) / \tilde I`; ``before_start`` before the base year."""
    points = np.full(len(index), before_start)
    points[lag_years:] = 100 * index[: len(index) - lag_years] / reference
    return points


def last_change(path: np.ndarray) -> int:
    """Position of the last year in which a path changes; 0 if it never does.

    The amounts and index levels of the ordinances are paths that stay at their last value. The
    last year in which the legal pension index changes is the last year with an ordinance,
    :math:`t^{*}`.

    Parameters
    ----------
    path : numpy.ndarray
        A value per model year, ``[year]``.

    Returns
    -------
    int
        Position in the model years.
    """
    changes = np.flatnonzero(np.diff(path) != 0)
    return int(changes[-1]) + 1 if len(changes) else 0


def round_to_step(amount: float, step: float) -> float:
    r"""Round to the nearest multiple of ``step``; a half is rounded up (decision C-4.5).

    Parameters
    ----------
    amount : float
        Amount in francs.
    step : float
        The step in francs.

    Returns
    -------
    float
        The rounded amount in francs.
    """
    return float(np.floor(amount / step + 1 / 2) * step)


def minimum_pension(
    legal_pension: np.ndarray,
    index: np.ndarray,
    inflation: np.ndarray,
    interval_years: np.ndarray,
    inflation_threshold: np.ndarray,
    rounding_step: np.ndarray,
    last_legal: int,
    pension_at_100_points: float,
) -> np.ndarray:
    r"""Minimum pension :math:`m_{\min}(t)` (decisions C-4.1 and C-4.5).

    Formula in the module docstring.

    Parameters
    ----------
    legal_pension : numpy.ndarray
        Amounts of the ordinances in francs per month, ``[year]``; read up to :math:`t^{*}`.
    index : numpy.ndarray
        Pension index :math:`M(t)`, ``[year]``.
    inflation : numpy.ndarray
        Inflation as a fraction per year, ``[year]``; the adjustment of year :math:`t` looks at
        the year before.
    interval_years : numpy.ndarray
        :math:`n`, years between two regular adjustments, ``[year]``.
    inflation_threshold : numpy.ndarray
        Inflation as a fraction above which the pension is adjusted earlier, ``[year]``.
    rounding_step : numpy.ndarray
        The rounding step in francs, ``[year]``.
    last_legal : int
        Position of :math:`t^{*}` in the model years.
    pension_at_100_points : float
        :math:`m_{100}`, minimum pension at 100 points of the index, francs per month.

    Returns
    -------
    numpy.ndarray
        :math:`m_{\min}(t)`, francs per month, ``[year]``.
    """
    pension = legal_pension.astype(float).copy()
    raised = np.flatnonzero(np.diff(pension[: last_legal + 1]) > 0)
    last_increase = int(raised[-1]) + 1 if len(raised) else 0
    for year in range(last_legal + 1, len(pension)):
        due = year - last_increase >= interval_years[year]
        early = inflation[year - 1] > inflation_threshold[year]
        pension[year] = pension[year - 1]
        if due or early:
            target = pension_at_100_points * index[year] / 100
            adjusted = round_to_step(target, float(rounding_step[year]))
            if adjusted > pension[year - 1]:
                pension[year] = adjusted
                last_increase = year
    return pension


def reformed_minimum_pension(
    pension: np.ndarray,
    amounts: np.ndarray,
    ordinances: np.ndarray,
    rounding_step: np.ndarray,
    last_legal: int,
) -> np.ndarray:
    r"""Minimum pension :math:`m_{\min}^{R}(t)` with a reform (decision C-4.5, point 3).

    Formula in the module docstring. An amount equal to that of the ordinance of its year is no
    reform: these years stay as they are, bit for bit.

    Parameters
    ----------
    pension : numpy.ndarray
        :math:`m_{\min}(t)` without the reform (:func:`minimum_pension`), francs per month,
        ``[year]``.
    amounts : numpy.ndarray
        The amounts of the run in francs per month, ``[year]``: those of the ordinances, from the
        start year of a reform on :math:`m^{R}(t)`.
    ordinances : numpy.ndarray
        :math:`m_{\min}(t)` up to :math:`t^{*}` (:func:`amounts_of_the_ordinances`), ``[year]``.
    rounding_step : numpy.ndarray
        The rounding step in francs, ``[year]``.
    last_legal : int
        Position of :math:`t^{*}` in the model years.

    Returns
    -------
    numpy.ndarray
        :math:`m_{\min}^{R}(t)`, francs per month, ``[year]``.
    """
    in_force = ordinances[np.minimum(np.arange(len(pension)), last_legal)]
    result = pension.copy()
    for year in np.flatnonzero(amounts != in_force):
        moved = pension[year] * amounts[year] / ordinances[last_legal]
        result[year] = round_to_step(moved, float(rounding_step[year]))
    return result
