"""Module D: financing and fund.

Revenue, pay-as-you-go result, investment result, fund and indicators. Method report, chapter
«Finanzierung und Fonds»; the decisions of group D in ``docs/entscheidungen/`` (D-1 revenue, D-2
fund and investment result, D-3 indicators). Amounts are in million francs at current prices.

* :mod:`ahv_model.finance.revenue`: federal contribution, VAT, casino levy, other revenue
* :mod:`ahv_model.finance.fund`: pay-as-you-go result, investment result, fund, accounting check
* :mod:`ahv_model.finance.indicators`: fund ratio, pay-as-you-go share, old-age dependency ratio,
  workers per pensioner, required points
* :mod:`ahv_model.finance.drivers`: drivers of the change of the pay-as-you-go result (analysis)

:func:`run_finance` is what :func:`ahv_model.model.run` calls.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from ahv_model.finance.fund import (
    carry_fund_forward,
    iv_debt_path,
    nominal_return,
)
from ahv_model.finance.indicators import (
    fund_ratio,
    old_age_dependency_ratio,
    pay_as_you_go_share,
    required_contribution_points,
    required_vat_points,
    workers_per_pensioner,
)
from ahv_model.finance.revenue import (
    federal_contribution,
    fixed_then_with_income,
    grown,
    income_growth,
    levied,
    points_received,
    vat_base_growth,
    vat_points_for_ahv,
)
from ahv_model.parameters import ParameterError, ResolvedParameters

AMOUNTS: dict[str, str] = {
    "federal_contribution": "Bundesbeitrag",
    "vat_revenue": "Mehrwertsteuer",
    "casino_levy": "Spielbankenabgabe",
    "other_revenue": "Regress und übrige Erträge",
    "revenue_excl_capital_income": "Einnahmen ohne Kapitalertrag",
    "pay_as_you_go_result": "Umlageergebnis",
    "investment_result": "Anlageergebnis",
    "operating_result": "Betriebsergebnis",
    "fund": "Fonds (Kapital der AHV, Stand Ende Jahr)",
    "fund_excl_iv_debt": "Fonds ohne Schuld der IV",
    "fund_invested": "Angelegtes Geld des Fonds",
}
"""Amounts of module D: German label. Each one also at prices of 2025 (``<name>_2025_prices``).
Contributions and expenditure are columns of modules B and C."""

YEARLY_COLUMNS: dict[str, tuple[str, str]] = {
    "vat_points_for_ahv": ("Mehrwertsteuer-Prozentpunkte der AHV", "Prozentpunkte"),
    "vat_yield_per_point": ("Ertrag eines Mehrwertsteuer-Prozentpunktes", "Mio. Franken"),
    "nominal_return": ("Nominale Rendite des Fonds", "Anteil pro Jahr"),
    "iv_debt": ("Schuld der IV bei der AHV", "Mio. Franken"),
    **{name: (label, "Mio. Franken") for name, label in AMOUNTS.items()},
    **{
        f"{name}_2025_prices": (f"{label} zu Preisen von 2025", "Mio. Franken")
        for name, label in AMOUNTS.items()
    },
    "fund_ratio": ("Fonds in Prozent der Ausgaben", "Prozent"),
    "pay_as_you_go_share": ("Umlageergebnis in Prozent der Ausgaben", "Prozent"),
    "old_age_dependency_ratio": (
        "Altersquotient: Personen ab 65 je 100 Personen von 20 bis 64 Jahren",
        "Personen",
    ),
    "workers_per_pensioner": (
        "Erwerbspersonen (Wohnbevölkerung und Grenzgänger) je Altersrente",
        "Personen je Rente",
    ),
    "required_contribution_points": (
        "Nötige zusätzliche Lohnprozente für ein ausgeglichenes Umlageergebnis",
        "Prozentpunkte des Beitragssatzes",
    ),
    "required_vat_points": (
        "Nötige zusätzliche Mehrwertsteuerprozente für ein ausgeglichenes Umlageergebnis",
        "Mehrwertsteuer-Prozentpunkte",
    ),
}
"""Columns of the yearly table of module D: German label and unit. Amounts at current prices
unless the label says otherwise."""


OUTSIDE_FEDERAL_BASE = (
    "birth_capital_payments_outside_federal_base",
    "solidarity_fund_payments_outside_federal_base",
)
"""Columns with payments of the AHV into a lever of module E on which the Confederation pays no
contribution (Entscheid D-5.4); zero in the base case."""


def run_finance(parameters: ResolvedParameters, yearly: pd.DataFrame) -> pd.DataFrame:
    """Compute module D for one scenario (formulas in the submodules).

    Equations @eq-einnahmen to @eq-iv-schuld of the chapter «Finanzierung und Fonds»; the
    indicators in its section «Kennzahlen».

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the scenario.
    yearly : pandas.DataFrame
        The yearly table of modules A to C, one row per year: population by age group,
        contributing labour force and cross-border commuters (persons), contributions, AHV
        income and expenditure (million francs), price index (2025 = 1), old-age pensions.

    Returns
    -------
    pandas.DataFrame
        One row per year (index ``year``) with the columns of :data:`YEARLY_COLUMNS`.

    Raises
    ------
    ParameterError
        If the VAT points of the AHV are zero in the base year (the yield of one point is then
        not defined) or negative in a year.
    """
    years = parameters.years
    contributions = yearly["contributions"].to_numpy()
    expenditure = yearly["expenditure"].to_numpy()
    outside_base = yearly[list(OUTSIDE_FEDERAL_BASE)].to_numpy().sum(axis=1)
    income_factor = income_growth(yearly["ahv_income"].to_numpy())

    share = parameters["vat_first_year_share"]
    last_year = parameters["vat_levied_until"]
    standard = levied(parameters["vat_ahv_standard_rate_points"], years, last_year)
    demography = levied(parameters["vat_demography_points"], years, last_year)
    points = vat_points_for_ahv(
        points_received(standard, share),
        points_received(demography, share),
        parameters["vat_demography_point_ahv_share"],
    )
    _check_vat_points(years, points)
    vat_follows_income = years >= parameters["vat_income_link_year"]
    base_growth = vat_base_growth(
        parameters["vat_real_growth"],
        parameters["inflation"],
        income_factor,
        vat_follows_income,
        parameters["vat_income_ratio_trend"],
    )
    yield_per_point = grown(parameters.at_start("vat_revenue_ahv_start") / points[0], base_growth)

    other_follows_income = years >= parameters["other_revenue_income_link_year"]
    revenue_parts: dict[str, np.ndarray] = {
        "contributions": contributions,
        "federal_contribution": federal_contribution(
            parameters["federal_contribution_rate"], expenditure - outside_base
        ),
        "vat_revenue": yield_per_point * points,
        "casino_levy": fixed_then_with_income(
            parameters.at_start("casino_levy_start"), income_factor, other_follows_income
        ),
        "other_revenue": fixed_then_with_income(
            parameters.at_start("other_revenue_start"), income_factor, other_follows_income
        ),
    }
    revenue = sum(revenue_parts.values(), np.zeros(len(years)))
    amounts = {name: revenue_parts[name] for name in revenue_parts if name in AMOUNTS}
    amounts["revenue_excl_capital_income"] = revenue
    amounts["pay_as_you_go_result"] = revenue - expenditure

    rate = nominal_return(parameters["fund_real_return"], parameters["inflation"])
    debt_rate = nominal_return(parameters["fund_debt_real_interest"], parameters["inflation"])
    iv_debt = iv_debt_path(parameters.at_start("iv_debt_to_ahv"), parameters["iv_debt_repayment"])
    tied_up = parameters["fund_tied_up_contribution_share"] * yearly["contributions"].to_numpy()
    account = carry_fund_forward(
        parameters.at_start("fund_start"),
        iv_debt,
        amounts["pay_as_you_go_result"],
        rate,
        debt_rate,
        tied_up=np.r_[tied_up[0], tied_up[:-1]],
        cost_rate=parameters["fund_cost_rate"],
        loan_rate=parameters["iv_debt_interest"],
    )
    amounts["investment_result"] = account.investment_result
    amounts["operating_result"] = account.operating_result
    amounts["fund"] = account.fund
    amounts["fund_excl_iv_debt"] = account.fund - iv_debt
    amounts["fund_invested"] = account.fund - iv_debt - tied_up

    price_index = yearly["price_index"].to_numpy()
    columns: dict[str, np.ndarray] = {
        "vat_points_for_ahv": points,
        "vat_yield_per_point": yield_per_point,
        "nominal_return": rate,
        "iv_debt": iv_debt,
    }
    for name, values in amounts.items():
        columns[name] = values
        columns[f"{name}_2025_prices"] = values / price_index
    columns["fund_ratio"] = fund_ratio(account.fund, expenditure)
    columns["pay_as_you_go_share"] = pay_as_you_go_share(
        amounts["pay_as_you_go_result"], expenditure
    )
    columns["old_age_dependency_ratio"] = old_age_dependency_ratio(
        yearly["population_65_plus"].to_numpy(), yearly["population_20_64"].to_numpy()
    )
    workers = _both_sexes(yearly, "contributing_labour_force") + _both_sexes(
        yearly, "cross_border_commuters"
    )
    pensions = _both_sexes(yearly, "old_age_pensioners_switzerland") + _both_sexes(
        yearly, "old_age_pensioners_abroad"
    )
    columns["workers_per_pensioner"] = workers_per_pensioner(workers, pensions)
    columns["required_contribution_points"] = required_contribution_points(
        amounts["pay_as_you_go_result"],
        parameters["contribution_calibration"],
        yearly["ahv_income"].to_numpy(),
    )
    columns["required_vat_points"] = required_vat_points(
        amounts["pay_as_you_go_result"], yield_per_point
    )
    return pd.DataFrame(
        {name: columns[name] for name in YEARLY_COLUMNS}, index=pd.Index(years, name="year")
    )


def _both_sexes(yearly: pd.DataFrame, name: str) -> np.ndarray:
    """The column ``<name>_men`` plus ``<name>_women`` of the yearly table."""
    return yearly[f"{name}_men"].to_numpy() + yearly[f"{name}_women"].to_numpy()


def _check_vat_points(years: np.ndarray, points: np.ndarray) -> None:
    """Refuse VAT points of the AHV that are negative, or zero in the base year.

    Raises
    ------
    ParameterError
        If a year has negative points or the base year has none.
    """
    names = (
        "vat_ahv_standard_rate_points, vat_demography_points, vat_demography_point_ahv_share, "
        "vat_levied_until"
    )
    negative = np.flatnonzero(points < 0)
    if negative.size:
        year = int(years[negative[0]])
        raise ParameterError(
            f"Die Mehrwertsteuer-Punkte der AHV sind im Jahr {year} negativ "
            f"({points[negative[0]]:g}). Parameter: {names}."
        )
    if not points[0] > 0:
        raise ParameterError(
            f"Die Mehrwertsteuer-Punkte der AHV sind im Basisjahr {int(years[0])} null "
            f"({points[0]:g}); der Ertrag eines Punktes lässt sich so nicht bestimmen. "
            f"Parameter: {names}."
        )
