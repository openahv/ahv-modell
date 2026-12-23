r"""Supplementary benefits (Ergänzungsleistungen, EL) to the AHV, a line of its own.

Method report, chapter «Reformmodule» (the part of the Solidaritätsfonds) and chapter «Leistungen»;
Entscheide D-6.1 to D-6.3. The EL are paid by the Confederation and the cantons, not by the AHV
fund (Art. 13 ELG): they have no effect on the fund of the AHV. Amounts are in million francs.

**Cases.** The persons with an EL to the AHV are the old-age pensions in Switzerland times a take-up
rate that stays at the last observed value (@eq-el-faelle):

.. math::

    Z(t) = \pi(t) \, Z^{\text{AHV}}(t)

**Mean EL.** The mean EL per case of the base year rises with the pension index (the mixed index
of Art. 33ter AHVG, to which the Federal Council may adapt the EL, Art. 19 ELG) and with an extra
real growth :math:`g` (@eq-el-kosten):

.. math::

    c(t) = c(0) \, \frac{I(t)}{I(0)} \, (1 + g)^{t}, \qquad
    \mathrm{EL}(t) = Z(t) \, c(t) \, \frac{\bar Z^{\text{AHV}}(t) / Z^{\text{AHV}}(t)}
    {\bar Z^{\text{AHV}}(0) / Z^{\text{AHV}}(0)}

The cases are counted in December, the EL flow over the year: they follow the mean number of
pensions of the year :math:`\bar Z^{\text{AHV}}`, like the pensions (decision C-5.8). The mean EL
is the amount of a year per person at its end, as the statistics give it, so the base year stays on
the accounts.

**Federal and cantonal share.** The Confederation pays five eighths of the part for the cost of
living (Art. 13 Abs. 1 ELG), the cantons the rest, with the share :math:`\sigma` of that part
staying at the value of the base year (@eq-el-bund):

.. math::

    \mathrm{EL}^{\text{Bund}}(t) = \tfrac{5}{8} \, \sigma \, \mathrm{EL}(t)
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ahv_model.numerics import MILLION
from ahv_model.parameters import ResolvedParameters

YEARLY_COLUMNS: dict[str, tuple[str, str]] = {
    "el_ahv_cases": ("Personen mit Ergänzungsleistungen zur AHV", "Personen"),
    "el_ahv_cost_per_case": ("Mittlere EL zur AHV je Person und Jahr", "Franken"),
    "el_ahv_total": ("Ergänzungsleistungen zur AHV (Bund und Kantone)", "Mio. Franken"),
    "el_ahv_federal": ("Ergänzungsleistungen zur AHV: Anteil des Bundes", "Mio. Franken"),
    "el_ahv_cantons": ("Ergänzungsleistungen zur AHV: Anteil der Kantone", "Mio. Franken"),
    "el_ahv_total_2025_prices": (
        "Ergänzungsleistungen zur AHV zu Preisen von 2025",
        "Mio. Franken",
    ),
}
"""Columns of the yearly table of the EL to the AHV: German label and unit."""


def federal_share_of_el(parameters: ResolvedParameters) -> float:
    r"""Share of the EL to the AHV that the Confederation pays, :math:`\tfrac{5}{8} \, \sigma`.

    The cantons pay the rest (Art. 13 ELG, @eq-el-bund, Entscheid D-6.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: federal share of the subsistence part and the share of that part.

    Returns
    -------
    float
        Share of the total, between 0 and 1.
    """
    return parameters.at_start("el_ahv_federal_share") * parameters.at_start(
        "el_ahv_subsistence_share"
    )


def run_supplementary_benefits(
    parameters: ResolvedParameters, yearly: pd.DataFrame
) -> pd.DataFrame:
    """Compute the EL to the AHV for one scenario (formulas in the module docstring).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters: take-up rate, mean EL of the base year, real growth, shares.
    yearly : pandas.DataFrame
        The yearly table of modules A to C: old-age pensions in Switzerland (men and women) in
        December and on average over the year, pension index, price index.

    Returns
    -------
    pandas.DataFrame
        One row per year (index ``year``) with the columns of :data:`YEARLY_COLUMNS`.
    """
    years = parameters.years
    pensions, over_the_year = (
        yearly[f"{column}_men"].to_numpy() + yearly[f"{column}_women"].to_numpy()
        for column in ("old_age_pensioners_switzerland", "old_age_pensioners_mean_switzerland")
    )
    cases = pensions * parameters["el_ahv_take_up_rate"]
    of_the_year = over_the_year / pensions
    index = yearly["pension_index"].to_numpy()
    growth = np.cumprod(1.0 + parameters["el_ahv_real_cost_growth"])
    growth = growth / growth[0]
    cost = parameters.at_start("el_ahv_cost_per_case_start") * index / index[0] * growth
    total = cases * cost * of_the_year / of_the_year[0] / MILLION
    federal = federal_share_of_el(parameters) * total
    columns = {
        "el_ahv_cases": cases,
        "el_ahv_cost_per_case": cost,
        "el_ahv_total": total,
        "el_ahv_federal": federal,
        "el_ahv_cantons": total - federal,
        "el_ahv_total_2025_prices": total / yearly["price_index"].to_numpy(),
    }
    return pd.DataFrame(columns, index=pd.Index(years, name="year"))
