r"""Where the growth of the contributions comes from.

Method report, chapter «Erwerb und Lohnsumme», section «Woher das Wachstum der Beiträge kommt».

The contributions of a year divided by those of the base year are written as a product of factors,
one per driver. The factors are taken one after the other, each on top of the ones before, so that
their product is exactly :math:`C(t) / C(t_0)`:

.. math::

    \frac{C(t)}{C(t_0)} = f_{\text{Bev}}\, f_{\text{EQ}}\, f_{\text{GG}}\, f_{\text{S}}\,
        f_{\text{real}}\, f_{\pi}\, f_{F}\, f_{\tau}

1. **Population** :math:`f_{\text{Bev}}`: the contributing labour force in FTE with the
   participation rates of the base year, :math:`\sum_{a \ge a^B} P_s(a, t)\,
   \varepsilon^{\mathrm{VZÄ}}_s(a, t_0)`, relative to the base year.
2. **Participation** :math:`f_{\text{EQ}}`: the contributing resident labour force in FTE,
   :math:`\hat P^{\mathrm{VZÄ}}_s(t)`, relative to step 1 (rates of the year, including a shift
   for the reference age).
3. **Cross-border commuters and short-term residents** :math:`f_{\text{GG}}`: the labour volume
   :math:`V_s(t)` relative to :math:`\hat P^{\mathrm{VZÄ}}_s(t)`.
4. **Structural factor** :math:`f_{\text{S}}`: the structural index :math:`I_{S,s}(t)`.
5. **Real wages** :math:`f_{\text{real}} = I_L(t) / I_p(t)`, 6. **inflation**
   :math:`f_{\pi} = I_p(t)`.
7. **Allowance of working pensioners** :math:`f_F`: AHV income after the allowance relative to
   the income before it, compared with the base year. It is what remains after the other
   factors; with an allowance of 0 it is exactly 1 (test).
8. **Contribution rate and calibration** :math:`f_{\tau}`: :math:`\kappa_C\,\tau` relative to the
   base year (1 under current law).

Steps 1 to 4 differ by sex. Each of them is the growth of the income of both sexes together, with
the steps before it already applied; in the base year each sex weighs with its income before the
allowance.

The contributions follow the mean of the labour volume at both ends of the year (decision C-5.8), so
steps 1 to 3 take the same mean (:func:`ahv_model.labour.fte_of_the_year`).
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ahv_model.labour import LabourResults, fte_of_the_year
from ahv_model.labour.participation import contributing_only, labour_force
from ahv_model.parameters import ResolvedParameters

FACTORS: dict[str, str] = {
    "population": "Bevölkerung",
    "participation": "Erwerbsquote und Pensen (VZÄ)",
    "non_residents": "Grenzgänger und Kurzaufenthalter",
    "structure": "Strukturfaktor",
    "real_wages": "Reallohn",
    "inflation": "Teuerung",
    "allowance": "Freibetrag nach dem Referenzalter",
    "rate": "Beitragssatz und Kalibrierung",
}
"""The factors in the order in which they are taken, with their German labels."""


def contribution_growth_factors(
    parameters: ResolvedParameters, population: np.ndarray, labour: LabourResults
) -> pd.DataFrame:
    """The factors of the module docstring for every year, relative to the base year.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the run.
    population : numpy.ndarray
        Population at 31 December from module A, persons, ``[year, sex, age]`` from age 0.
    labour : LabourResults
        Results of module B of the same run.

    Returns
    -------
    pandas.DataFrame
        One row per year and one column per entry of :data:`FACTORS`, without unit; the
        product of a row is the contributions of the year divided by those of the base year.
    """
    yearly = labour.yearly
    rates = contributing_only(
        labour.participation_fte, labour.first_age, labour.first_contributing_age
    )
    rates_start = np.broadcast_to(rates[0], rates.shape)
    fte_start_rates = fte_of_the_year(
        parameters, labour_force(population, rates_start, labour.first_age)
    )
    fte = fte_of_the_year(parameters, _sexes(yearly, "contributing_labour_force_fte"))
    volume = _sexes(yearly, "labour_volume_of_year")
    by_sex_steps = {
        "population": fte_start_rates / fte_start_rates[0],
        "participation": (fte / fte_start_rates) / (fte[0] / fte_start_rates[0]),
        "non_residents": (volume / fte) / (volume[0] / fte[0]),
        "structure": _sexes(yearly, "structural_index"),
    }
    factors: dict[str, np.ndarray] = {}
    level = np.broadcast_to(labour.gross_income_start, volume.shape)
    for name, step in by_sex_steps.items():
        factors[name] = (level * step).sum(axis=1) / level.sum(axis=1)
        level = level * step
    price_index = yearly["price_index"].to_numpy()
    factors["real_wages"] = yearly["wage_index"].to_numpy() / price_index
    factors["inflation"] = price_index
    gross = level.sum(axis=1) * factors["real_wages"] * factors["inflation"]
    after_allowance = yearly["ahv_income"].to_numpy() / gross
    factors["allowance"] = after_allowance / after_allowance[0]
    rate = parameters["contribution_calibration"] * yearly["contribution_rate"].to_numpy()
    factors["rate"] = rate / rate[0]
    return pd.DataFrame(factors, index=yearly.index)[list(FACTORS)]


def _sexes(yearly: pd.DataFrame, name: str) -> np.ndarray:
    """The columns ``<name>_men`` and ``<name>_women`` of ``yearly``, ``[year, sex]``."""
    return yearly[[f"{name}_men", f"{name}_women"]].to_numpy()
