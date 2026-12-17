"""Module E: reform levers that are off in the base case.

Switchable levers, one module per file, acting on A–D through defined interfaces only. A lever
that is off (amount 0) leaves every column of the base case unchanged.

* :mod:`ahv_model.reforms.capital`: pools of a funded capital per birth that turns into a lifelong
  pension (Entscheide D-5.1 to D-5.4)
* :mod:`ahv_model.reforms.solidarity`: one fund with a capital per birth that pays EL to the AHV
  from a later year (Entscheid D-6.4)

:func:`run_birth_capital` is what :func:`ahv_model.model.run` calls; :func:`apply_to_expenditure`
puts its effect on the expenditure of the AHV.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ahv_model.demography import DemographyResults
from ahv_model.finance.fund import nominal_return
from ahv_model.parameters import ResolvedParameters
from ahv_model.reforms.capital import capital_fund, payments_per_birth
from ahv_model.reforms.solidarity import solidarity_fund

YEARLY_COLUMNS: dict[str, tuple[str, str]] = {
    "birth_capital_payments": ("Kapital pro Geburt: Einlagen bei den Geburten", "Mio. Franken"),
    "birth_capital_yield": ("Kapital pro Geburt: Anlageergebnis", "Mio. Franken"),
    "birth_capital_payouts": ("Kapital pro Geburt: ausbezahlte Renten", "Mio. Franken"),
    "birth_capital_fund": ("Kapital pro Geburt: Vermögen Ende Jahr", "Mio. Franken"),
    "birth_capital_relief": (
        "Kapital pro Geburt: Entlastung der AHV (ersetzte AHV-Renten)",
        "Mio. Franken",
    ),
    "birth_capital_payments_ahv": (
        "Kapital pro Geburt: Einlagen, die der AHV-Fonds zahlt (Ausgabe der AHV)",
        "Mio. Franken",
    ),
    "birth_capital_payments_federal": (
        "Kapital pro Geburt: Einlagen, die der Bund zahlt (ausserhalb der AHV)",
        "Mio. Franken",
    ),
}
"""Columns of the yearly table of the lever «Kapital pro Geburt»: German label and unit."""

SOLIDARITY_COLUMNS: dict[str, tuple[str, str]] = {
    "solidarity_fund_payments": ("Solidaritätsfonds: Einlagen bei den Geburten", "Mio. Franken"),
    "solidarity_fund_yield": ("Solidaritätsfonds: Anlageergebnis", "Mio. Franken"),
    "solidarity_fund_payouts": (
        "Solidaritätsfonds: bezahlte Ergänzungsleistungen zur AHV",
        "Mio. Franken",
    ),
    "solidarity_fund_fund": ("Solidaritätsfonds: Vermögen Ende Jahr", "Mio. Franken"),
    "solidarity_fund_covered": (
        "Solidaritätsfonds: Anteil der Ergänzungsleistungen zur AHV, den er zahlt",
        "Anteil",
    ),
    "solidarity_fund_payments_ahv": (
        "Solidaritätsfonds: Einlagen, die der AHV-Fonds zahlt (Ausgabe der AHV)",
        "Mio. Franken",
    ),
    "solidarity_fund_payments_federal": (
        "Solidaritätsfonds: Einlagen, die der Bund zahlt (ausserhalb der AHV)",
        "Mio. Franken",
    ),
    "el_ahv_after_fund": (
        "Ergänzungsleistungen zur AHV nach dem Solidaritätsfonds (Bund und Kantone)",
        "Mio. Franken",
    ),
}
"""Columns of the yearly table of the solidarity fund: German label and unit."""

AT_2025_PRICES = (
    "birth_capital_payments",
    "birth_capital_fund",
    "birth_capital_relief",
    "solidarity_fund_payments",
    "solidarity_fund_fund",
    "solidarity_fund_payouts",
)
"""Columns of the levers that the yearly table also holds at prices of 2025
(``<name>_2025_prices``)."""

EXPENDITURE_COLUMNS = ("birth_capital_payments_ahv", "solidarity_fund_payments_ahv")
"""Columns that count as an expenditure of the AHV (items of the accounting check)."""


def is_on(parameters: ResolvedParameters) -> bool:
    """Whether the lever «Kapital pro Geburt» has an amount."""
    return bool(parameters.at_start("birth_capital_amount") > 0)


def run_birth_capital(
    parameters: ResolvedParameters,
    demography: DemographyResults,
    yearly: pd.DataFrame,
    reference_age: np.ndarray,
) -> pd.DataFrame:
    """Compute the lever «Kapital pro Geburt» (formulas in :mod:`ahv_model.reforms.capital`).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    demography : DemographyResults
        Births and death probabilities of module A.
    yearly : pandas.DataFrame
        The yearly table of modules A to C: price index, minimum pension, mean old-age pensions.
    reference_age : numpy.ndarray
        Reference age of the cohort at each age, ``[year, sex, age]``.

    Returns
    -------
    pandas.DataFrame
        One row per year with the columns of :data:`YEARLY_COLUMNS`; zeros if the lever is off.
    """
    years = parameters.years
    zero = np.zeros(len(years))
    if not is_on(parameters):
        columns = {name: zero for name in YEARLY_COLUMNS}
        return pd.DataFrame(columns, index=pd.Index(years, name="year"))
    price_index = yearly["price_index"].to_numpy()
    per_birth = payments_per_birth(
        years,
        parameters.at_start("birth_capital_amount"),
        int(parameters.at_start("birth_capital_start_year")),
        price_index,
        parameters.at_start("birth_capital_price_indexed") > 1 / 2,
    )
    rate = nominal_return(
        parameters["fund_real_return"] + parameters["birth_capital_return_difference"],
        parameters["inflation"],
    )
    result = capital_fund(
        years=years,
        births=demography.population.births,
        death_probability=demography.inputs.death_probability,
        reference_age=reference_age,
        nominal_return=rate,
        price_index=price_index,
        per_birth=per_birth,
        mean_pension=mean_old_age_pension(parameters, yearly),
    )
    from_ahv = parameters.at_start("birth_capital_financed_by_ahv") > 1 / 2
    columns = {
        "birth_capital_payments": result.payments,
        "birth_capital_yield": result.yield_,
        "birth_capital_payouts": result.payouts,
        "birth_capital_fund": result.fund,
        "birth_capital_relief": result.relief,
        "birth_capital_payments_ahv": result.payments if from_ahv else zero,
        "birth_capital_payments_federal": zero if from_ahv else result.payments,
    }
    return pd.DataFrame(columns, index=pd.Index(years, name="year"))


def run_solidarity_fund(
    parameters: ResolvedParameters,
    demography: DemographyResults,
    yearly: pd.DataFrame,
    supplementary: pd.DataFrame,
) -> pd.DataFrame:
    """Compute the solidarity fund for EL (formulas in :mod:`ahv_model.reforms.solidarity`).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    demography : DemographyResults
        Births of module A.
    yearly : pandas.DataFrame
        The yearly table of modules A to C (price index).
    supplementary : pandas.DataFrame
        The EL to the AHV (:func:`ahv_model.benefits.supplementary.run_supplementary_benefits`).

    Returns
    -------
    pandas.DataFrame
        One row per year with the columns of :data:`SOLIDARITY_COLUMNS`; zero payments if the fund
        is off, the EL after the fund then equal the EL.
    """
    years = parameters.years
    demand = supplementary["el_ahv_total"].to_numpy()
    zero = np.zeros(len(years))
    columns = {name: zero for name in SOLIDARITY_COLUMNS}
    columns["el_ahv_after_fund"] = demand
    if parameters.at_start("solidarity_fund_amount") > 0:
        per_birth = payments_per_birth(
            years,
            parameters.at_start("solidarity_fund_amount"),
            int(parameters.at_start("solidarity_fund_start_year")),
            yearly["price_index"].to_numpy(),
            parameters.at_start("solidarity_fund_price_indexed") > 1 / 2,
        )
        rate = nominal_return(
            parameters["fund_real_return"] + parameters["solidarity_fund_return_difference"],
            parameters["inflation"],
        )
        result = solidarity_fund(
            years=years,
            births=demography.population.births.sum(axis=1),
            per_birth=per_birth,
            nominal_return=rate,
            payout_start=int(parameters.at_start("solidarity_fund_payout_start_year")),
            payout_share=parameters.at_start("solidarity_fund_payout_share"),
            demand=demand,
        )
        from_ahv = parameters.at_start("solidarity_fund_financed_by_ahv") > 1 / 2
        columns = {
            "solidarity_fund_payments": result.payments,
            "solidarity_fund_yield": result.yield_,
            "solidarity_fund_payouts": result.payouts,
            "solidarity_fund_fund": result.fund,
            "solidarity_fund_covered": result.covered,
            "solidarity_fund_payments_ahv": result.payments if from_ahv else zero,
            "solidarity_fund_payments_federal": zero if from_ahv else result.payments,
            "el_ahv_after_fund": demand - result.payouts,
        }
    return pd.DataFrame(columns, index=pd.Index(years, name="year"))


def mean_old_age_pension(parameters: ResolvedParameters, yearly: pd.DataFrame) -> np.ndarray:
    """Mean old-age pension in Switzerland in francs per year including the 13th pension.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters (the 13th pension in twelfths of the yearly pension).
    yearly : pandas.DataFrame
        Yearly table with the mean pension in minimum pensions and the minimum pension per month.

    Returns
    -------
    numpy.ndarray
        Francs per year, ``[year, sex]`` (men, women).
    """
    months = 12.0 + parameters["thirteenth_pension_twelfths"]
    minimum = yearly["minimum_pension"].to_numpy()
    men = yearly["mean_pension_switzerland_men"].to_numpy()
    women = yearly["mean_pension_switzerland_women"].to_numpy()
    return np.column_stack([men * minimum * months, women * minimum * months])


def apply_to_expenditure(
    yearly: pd.DataFrame, reform: pd.DataFrame, thirteenth_twelfths: np.ndarray
) -> pd.DataFrame:
    """Put the effect of the levers on the expenditure of the AHV.

    The replaced pensions lower the ordinary pensions and with them the expenditure; the payments
    that the AHV fund makes into the capital are a further expenditure item. A table without any
    payment or relief is returned unchanged.

    Parameters
    ----------
    yearly : pandas.DataFrame
        Yearly table of modules A to C.
    reform : pandas.DataFrame
        Columns of the levers (:data:`YEARLY_COLUMNS`).
    thirteenth_twelfths : numpy.ndarray
        The 13th old-age pension in twelfths of the yearly pension, ``[year]``; the relief is
        split between the ordinary pensions and the 13th pension in this proportion.

    Returns
    -------
    pandas.DataFrame
        The yearly table with the columns of the levers; the columns ``ordinary_pensions``,
        ``thirteenth_pension``, ``expenditure`` and ``expenditure_2025_prices`` changed if a
        lever is on.
    """
    table = pd.concat([yearly, reform], axis=1)
    for name in AT_2025_PRICES:
        table[f"{name}_2025_prices"] = table[name] / yearly["price_index"]
    relief = reform["birth_capital_relief"].to_numpy()
    paid = reform[list(EXPENDITURE_COLUMNS)].to_numpy().sum(axis=1)
    if not (relief.any() or paid.any()):
        return table
    in_thirteenth = relief * thirteenth_twelfths / (12.0 + thirteenth_twelfths)
    table["ordinary_pensions"] = yearly["ordinary_pensions"] - (relief - in_thirteenth)
    table["thirteenth_pension"] = yearly["thirteenth_pension"] - in_thirteenth
    table["expenditure"] = yearly["expenditure"] - relief + paid
    table["expenditure_2025_prices"] = table["expenditure"] / yearly["price_index"]
    return table
