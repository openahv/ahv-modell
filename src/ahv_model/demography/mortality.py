r"""Mortality: death probabilities by age, steered by a path of the life expectancy.

Method report: chapter «Demografie», sections «Sterblichkeit», «Lebenserwartung und
Restlebenserwartung» and «Zeit nach 2055».

**Death probabilities.** The BFS gives *prospective* death probabilities :math:`q_s(a, t)`: the
probability to die during year :math:`t` for a person of sex :math:`s` who reaches age :math:`a`
in that year (for :math:`a = 0`: for a child born in that year). The model has two tables of
them, for 2025 and 2055 (reference scenario of the BFS). It moves between the two, and beyond,
with one factor :math:`\xi_s(t)` per year and sex, applied to the force of mortality
:math:`\mu = -\ln(1 - q)` (@eq-sterblichkeit):

.. math::

    \mu_s(a, t) = \mu_s^{2025}(a) \cdot
        \left( \frac{\mu_s^{2055}(a)}{\mu_s^{2025}(a)} \right)^{\xi_s(t)},
    \qquad q_s(a, t) = 1 - e^{-\mu_s(a, t)}

:math:`\xi = 0` gives the table of 2025, :math:`\xi = 1` the table of 2055. The factor is
chosen so that the life expectancy at birth of the year equals the path of the scenario
(:func:`mortality_factor`, @eq-faktor; Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die
Sterblichkeit)).

Two rules close the table. From the age :math:`a_P` on the death probability does not fall below
the plateau :math:`\underline{q}` (Entscheid A-3.7 (Sterblichkeit der Hochaltrigen)), and the
open age class :math:`\omega` dies at least as fast as the age below it (@eq-offene-klasse;
Entscheid A-2.4 (Sterblichkeit der offenen Klasse 110+)):

.. math::

    q_s(a, t) \ge \underline{q} \quad (a \ge a_P), \qquad q_s(\omega, t) \ge q_s(\omega - 1, t)

The tables of the BFS are uneven at the highest ages; a factor far above 1 would otherwise push
the mortality of the oldest below anything observed, and the open class would fill up. The
factor is solved with both rules in place, so the life expectancy still meets its path.

**After the last table** :math:`H` (Entscheid A-3.6 (Sterblichkeit nach 2075: feste
Rückgangsraten)): the year of the second mortality table, the horizon of the BFS (2055),
whatever the status of the path of the life expectancy in a scenario file. The decline of
mortality after :math:`H` is scaled with :math:`k` (1: as the path of the life expectancy says,
0: mortality stays at :math:`H`, 2: twice the decline):

.. math::

    \xi^{k}_s(t) = \xi_s(H) + k\,\bigl(\xi_s(t) - \xi_s(H)\bigr), \qquad t > H

From the year :math:`F` on the yearly rates of decline of the years :math:`H` to :math:`F - 1`
stay constant at every age. Between the two tables the logarithm of the force of mortality is
linear in :math:`\xi`, so a constant rate at every age is a factor that grows by the same step
each year. Above the age :math:`a_T` the decline shrinks linearly to zero at the open age class
:math:`\omega` (@eq-raten-nach-2075):

.. math::

    \xi_s(a, t) = \xi^{k}_s(F - 1) + \bigl(t - F + 1\bigr)\, w(a)\,
        \frac{\xi^{k}_s(F - 1) - \xi_s(H)}{F - 1 - H}, \qquad
    w(a) = \min\Bigl(1, \max\Bigl(0, \frac{\omega - a}{\omega - a_T}\Bigr)\Bigr), \qquad t \ge F

Before :math:`F` the factor is the same at every age.

**Shift of the life expectancy after the last table** (@eq-verschiebung-lebenserwartung;
Entscheid A-3.4 (Verschiebung der Lebenserwartung nach 2055)). A slider shifts the path of the
life expectancy at birth by :math:`\Delta e_s` years, growing linearly from 0 in :math:`H` to the
full shift in :math:`F - 1` and staying full afterwards:

.. math::

    e^{\Delta}_s(t) = e_s(t) + \Delta e_s\,
        \min\Bigl(1, \max\Bigl(0, \frac{t - H}{F - 1 - H}\Bigr)\Bigr)

The factor :math:`\xi_s(t)` meets the shifted path up to :math:`F - 1`. The step after :math:`F`
comes from the factor :math:`\xi'_s` of the unshifted path, so that the ramp of the shift does not
become a trend; the shift keeps its size after :math:`F`:

.. math::

    \xi_s(a, t) = \xi^{k}_s(F - 1) + \bigl(t - F + 1\bigr)\, w(a)\,
        \frac{\xi'^{k}_s(F - 1) - \xi_s(H)}{F - 1 - H}, \qquad t \ge F

Without a shift :math:`\xi' = \xi`, and the formula is the one above. **Guard** (Entscheid
A-3.8 (Wächter der Lebenserwartung nach 2075)): from :math:`F` on the path no longer steers; the
run stops with a message if the life expectancy at birth of a year departs from the shifted path
by more than a tolerance in years (:func:`check_after_steering`; only with :math:`k = 1`, because
another scale moves the life expectancy away on purpose).

**Life expectancy** (period value, formula of the BFS; @eq-ueberlebende and
@eq-restlebenserwartung; Entscheid A-1.8 (Restlebenserwartung als Periodenwert)). It says how
long people would live on average if the mortality of one year held for ever. Let :math:`S(y)`
be the persons alive
at the start of the year in which age :math:`y` is reached, counted from age :math:`x` on:
:math:`S(x) = 1` and :math:`S(y + 1) = S(y)\,(1 - q(y))`. The survivors at the exact age
:math:`y` are the mean of the start and the end of that year,

.. math::

    l(y) = \tfrac{1}{2}\,\bigl(S(y) + S(y + 1)\bigr), \qquad \text{but } l(0) = 1

and the life expectancy at age :math:`x`, with :math:`\omega` the open age class,

.. math::

    e(x) = \frac{1}{l(x)} \left( \sum_{y = x}^{\omega - 1} \frac{l(y) + l(y + 1)}{2}
        + l(\omega)\, \frac{2 - q(\omega)}{2\, q(\omega)} \right)

The last term is the time lived in the open age class if its death probability
:math:`q(\omega)` stays the same at every higher age (sum of a geometric series).
"""

from __future__ import annotations

import numpy as np

from ahv_model.numerics import solve_increasing


def force_of_mortality(death_probability: np.ndarray) -> np.ndarray:
    r"""Force of mortality :math:`\mu = -\ln(1 - q)` of a death probability :math:`q`.

    Parameters
    ----------
    death_probability : numpy.ndarray
        :math:`q`, share, any shape.

    Returns
    -------
    numpy.ndarray
        :math:`\mu`, per year, same shape.
    """
    return -np.log(1 - death_probability)


def death_probabilities(
    force_first: np.ndarray,
    force_last: np.ndarray,
    factor: np.ndarray,
    plateau: np.ndarray,
    plateau_age: int,
) -> np.ndarray:
    r"""Death probabilities for a mortality factor, with the two closing rules.

    @eq-sterblichkeit and @eq-offene-klasse; the plateau as in the module docstring.

    Parameters
    ----------
    force_first : numpy.ndarray
        :math:`\mu^{2025}`, force of mortality of the first table, ``[sex, age]``.
    force_last : numpy.ndarray
        :math:`\mu^{2055}`, force of mortality of the last table, ``[sex, age]``.
    factor : numpy.ndarray
        Mortality factor :math:`\xi`, without unit, ``[year, sex, age]``.
    plateau : numpy.ndarray
        :math:`\underline{q}`, share, ``[year]``.
    plateau_age : int
        :math:`a_P` in years.

    Returns
    -------
    numpy.ndarray
        Death probabilities :math:`q`, share, ``[year, sex, age]``; the last age is the open age
        class.
    """
    force = force_first * (force_last / force_first) ** factor
    q = 1 - np.exp(-force)
    q[..., plateau_age:] = np.maximum(q[..., plateau_age:], plateau[:, None, None])
    q[..., -1] = np.maximum(q[..., -1], q[..., -2])  # open class: at least as high as the age below
    return q


def decline_weight(n_ages: int, taper_age: float) -> np.ndarray:
    r"""Weight of the decline by age, :math:`w(a)` (@eq-raten-nach-2075).

    1 up to the age :math:`a_T`, then linearly down to 0 at the open age class
    :math:`\omega` (the last age); Entscheid A-3.7 (Sterblichkeit der Hochaltrigen).

    Parameters
    ----------
    n_ages : int
        Number of ages from 0 to the open age class, :math:`\omega + 1`.
    taper_age : float
        :math:`a_T` in years.

    Returns
    -------
    numpy.ndarray
        :math:`w(a)`, without unit, ``[age]``.
    """
    open_age = n_ages - 1
    ages = np.arange(n_ages)
    return np.clip((open_age - ages) / (open_age - taper_age), 0, 1)


def factor_by_age(
    factor: np.ndarray,
    years: np.ndarray,
    last_table_year: int,
    scale: np.ndarray,
    constant_from: int,
    weight: np.ndarray,
    trend: np.ndarray | None = None,
) -> np.ndarray:
    r"""Mortality factor by year, sex and age after the last table.

    @eq-raten-nach-2075 and @eq-verschiebung-lebenserwartung; Entscheid A-3.6 (Sterblichkeit
    nach 2075: feste Rückgangsraten) and Entscheid A-3.4 (Verschiebung der Lebenserwartung nach
    2055).

    Parameters
    ----------
    factor : numpy.ndarray
        :math:`\xi_s(t)` from the path of the life expectancy, without unit, ``[year, sex]``.
    years : numpy.ndarray
        Calendar years, ``[year]``.
    last_table_year : int
        :math:`H`, the year of the last mortality table.
    scale : numpy.ndarray
        :math:`k`, without unit, ``[year]``: for :math:`H < t < F` the value of each year, from
        :math:`F` on only the value of :math:`F - 1`.
    constant_from : int
        :math:`F`, the first year with constant rates of decline; a year after the last model
        year means never.
    weight : numpy.ndarray
        :math:`w(a)`, ``[age]``.
    trend : numpy.ndarray or None
        :math:`\xi'_s(t)` of the unshifted path, ``[year, sex]``, for the step after :math:`F`;
        by default ``factor`` (no shift).

    Returns
    -------
    numpy.ndarray
        :math:`\xi_s(a, t)`, without unit, ``[year, sex, age]``.
    """
    if years[-1] <= last_table_year:  # no year after the horizon (back-calculation)
        return np.repeat(factor[..., None], len(weight), axis=-1)
    at_horizon = factor[years == last_table_year]  # [1, sex]
    after = (years > last_table_year)[:, None]
    scaled = np.where(after, at_horizon + scale[:, None] * (factor - at_horizon), factor)
    by_age = np.repeat(scaled[..., None], len(weight), axis=-1)
    if constant_from > years[-1]:
        return by_age
    last_steered = scaled[years == constant_from - 1]  # ξ^k(F − 1), [1, sex]
    unshifted = factor if trend is None else trend
    last_trend = at_horizon + scale[years == constant_from - 1, None] * (
        unshifted[years == constant_from - 1] - at_horizon
    )  # ξ'^k(F − 1)
    step = (last_trend - at_horizon) / (constant_from - 1 - last_table_year)
    later = years >= constant_from
    elapsed = (years[later] - constant_from + 1)[:, None, None]
    by_age[later] = last_steered[..., None] + elapsed * weight * step[..., None]
    return by_age


def life_expectancy(death_probability: np.ndarray, age: int) -> np.ndarray:
    """Period life expectancy at an exact whole age (@eq-restlebenserwartung).

    Parameters
    ----------
    death_probability : numpy.ndarray
        Prospective death probabilities ``q``, share, ``[..., age]`` from age 0; the last age is
        the open age class.
    age : int
        Age ``x`` in whole years.

    Returns
    -------
    numpy.ndarray
        Life expectancy ``e(x)`` in years, one value per leading index.
    """
    q = death_probability[..., age:]  # e(x) depends only on the ages from x on
    one = np.ones_like(q[..., :1])
    alive_at_year_end = np.cumprod(1 - q, axis=-1)  # S(x + 1), ..., S(ω + 1)
    alive_at_year_start = np.concatenate([one, alive_at_year_end[..., :-1]], axis=-1)  # S(x..ω)
    survivors = (alive_at_year_start + alive_at_year_end) / 2  # l(y) for y = x, ..., ω
    if age == 0:
        survivors[..., 0] = 1  # l(0)
    years_lived = (survivors[..., :-1] + survivors[..., 1:]) / 2  # ages x to ω − 1
    q_open = q[..., -1]
    years_in_open_class = survivors[..., -1] * (2 - q_open) / (2 * q_open)
    return (years_lived.sum(axis=-1) + years_in_open_class) / survivors[..., 0]


def life_expectancy_at(death_probability: np.ndarray, age: np.ndarray) -> np.ndarray:
    """Life expectancy at an age that need not be whole, one age per year.

    Between two whole ages the value is interpolated linearly:
    ``e(x) = (1 − w) · e(⌊x⌋) + w · e(⌊x⌋ + 1)`` with ``w = x − ⌊x⌋`` (chapter «Demografie»,
    section «Lebenserwartung und Restlebenserwartung»).

    Parameters
    ----------
    death_probability : numpy.ndarray
        Death probabilities ``q``, share, ``[year, age]``.
    age : numpy.ndarray
        Age in years, ``[year]`` (for example the reference age 65 or 64.25).

    Returns
    -------
    numpy.ndarray
        Life expectancy in years, ``[year]``.
    """
    whole_age = np.floor(age).astype(int)
    result = np.empty(len(age))
    for whole in np.unique(whole_age):
        rows = whole_age == whole
        weight = age[rows] - whole
        lower = life_expectancy(death_probability[rows], whole)
        upper = life_expectancy(death_probability[rows], whole + 1)
        result[rows] = (1 - weight) * lower + weight * upper
    return result


def mortality_factor(
    force_first: np.ndarray,
    force_last: np.ndarray,
    life_expectancy_at_birth: np.ndarray,
    plateau: np.ndarray,
    plateau_age: int,
) -> np.ndarray:
    r"""The mortality factor :math:`\xi` for which the life expectancy at birth equals its path.

    @eq-faktor; Entscheid A-2.3 (Lebenserwartung bei Geburt steuert die Sterblichkeit). A larger
    :math:`\xi` means lower mortality at nearly every age and a longer life, so the life
    expectancy rises with :math:`\xi` and the equation has at most one solution
    (:func:`ahv_model.numerics.solve_increasing`). If the path is out of reach of the two tables
    and the lower bound of the oldest, there is none (see Raises). The closing rules count.

    Parameters
    ----------
    force_first : numpy.ndarray
        :math:`\mu^{2025}`, force of mortality of the first table, ``[sex, age]``.
    force_last : numpy.ndarray
        :math:`\mu^{2055}`, force of mortality of the last table, ``[sex, age]``.
    life_expectancy_at_birth : numpy.ndarray
        Life expectancy at birth to reach, in years, ``[year, sex]``.
    plateau : numpy.ndarray
        :math:`\underline{q}`, share, ``[year]``.
    plateau_age : int
        :math:`a_P` in years.

    Returns
    -------
    numpy.ndarray
        Mortality factor :math:`\xi`, without unit, ``[year, sex]``.

    Raises
    ------
    ArithmeticError
        If no factor reaches the life expectancy (from
        :func:`ahv_model.numerics.solve_increasing`).
    """

    def life_expectancy_for(factor: np.ndarray) -> np.ndarray:
        q = death_probabilities(force_first, force_last, factor[..., None], plateau, plateau_age)
        return life_expectancy(q, 0)

    return solve_increasing(life_expectancy_for, life_expectancy_at_birth)


def shift_weight(years: np.ndarray, last_table_year: int, constant_from: int) -> np.ndarray:
    r"""Weight of the shift of the life expectancy, :math:`\min(1, \max(0, (t - H)/(F - 1 - H)))`.

    @eq-verschiebung-lebenserwartung; Entscheid A-3.4 (Verschiebung der Lebenserwartung nach
    2055).

    Parameters
    ----------
    years : numpy.ndarray
        Calendar years, ``[year]``.
    last_table_year : int
        :math:`H`.
    constant_from : int
        :math:`F`; after the last model year the ramp ends in the last model year.

    Returns
    -------
    numpy.ndarray
        Weight without unit, ``[year]``: 0 up to :math:`H`, 1 from :math:`F - 1` on.
    """
    full = min(constant_from - 1, int(years[-1]))
    if full <= last_table_year:
        return np.zeros(len(years))
    return np.clip((years - last_table_year) / (full - last_table_year), 0, 1)


def check_after_steering(
    death_probability: np.ndarray,
    target: np.ndarray,
    years: np.ndarray,
    constant_from: int,
    tolerance: float,
    scale: np.ndarray,
) -> None:
    r"""Guard: from :math:`F` on the life expectancy at birth stays near its (shifted) path.

    Entscheid A-3.8 (Wächter der Lebenserwartung nach 2075). Only where the path steers the
    mortality as it says (:math:`k = 1` in :math:`F - 1`): with another scale the life
    expectancy departs from the path on purpose (sensitivity).

    Parameters
    ----------
    death_probability : numpy.ndarray
        Death probabilities :math:`q`, share, ``[year, sex, age]``.
    target : numpy.ndarray
        :math:`e^{\Delta}_s(t)`, life expectancy at birth of the shifted path, in years,
        ``[year, sex]``.
    years : numpy.ndarray
        Calendar years, ``[year]``.
    constant_from : int
        :math:`F`.
    tolerance : float
        The tolerance in years (parameter ``life_expectancy_tolerance_after_steering``).
    scale : numpy.ndarray
        :math:`k`, without unit, ``[year]``.

    Raises
    ------
    ValueError
        If a year from :math:`F` on departs by more than the tolerance, with the year, the sex
        and both values.
    """
    later = years >= constant_from
    if not later.any() or float(scale[years == constant_from - 1][0]) != 1:
        return
    computed = life_expectancy(death_probability[later], 0)  # [year, sex]
    gap = np.abs(computed - target[later])
    if (gap <= tolerance).all():
        return
    year_at, sex_at = np.unravel_index(int(np.argmax(gap)), gap.shape)
    year = int(years[later][year_at])
    computed_at = _comma(computed[year_at, sex_at])
    target_at = _comma(target[later][year_at, sex_at])
    sex = ("Männer", "Frauen")[int(sex_at)]
    raise ValueError(
        f"Lebenserwartung bei Geburt nach {constant_from - 1}: Im Jahr {year} ergibt die "
        f"Sterblichkeit {computed_at} Jahre ({sex}), der Pfad sagt {target_at}; Abstand über "
        f"{_comma(tolerance)} Jahre. Der Pfad nach 2055 (life_expectancy_at_birth_*_after_2055) "
        f"springt oder knickt, und die festen Rückgangsraten ab {constant_from} schreiben das "
        "fort. Die Lebenserwartung mit dem Regler «Verschiebung» (life_expectancy_shift_*) "
        "einstellen oder mortality_decline_constant_from nach dem letzten Jahr der Rechnung "
        "setzen."
    )


def _comma(value: float) -> str:
    """Years with two decimals and a decimal comma, for messages."""
    return f"{value:.2f}".replace(".", ",")
