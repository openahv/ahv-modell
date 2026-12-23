"""Module B: labour and contributions.

From the population of module A the module computes the labour force, the labour volume, the
AHV income and the contributions of the insured and their employers (method report, chapter
«Erwerb und Lohnsumme»; decisions B-1 to B-4 of the catalog in ``docs/entscheidungen/``).

* :mod:`ahv_model.labour.participation`: labour force, contributing labour force and working
  pensioners (population times participation rate).
* :mod:`ahv_model.labour.income`: labour volume, wage index, AHV income and contributions.
* :mod:`ahv_model.labour.decomposition`: growth of the contributions by driver.

:func:`run_labour` is what :func:`ahv_model.model.run` calls.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from ahv_model.labour.income import (
    ahv_income,
    contributions,
    earlier_count_contributions,
    exempt_income_per_person,
    gross_income_start,
    index_from_growth,
    labour_volume,
    nominal_wage_growth,
    personal_contribution_factor,
)
from ahv_model.labour.participation import (
    contributing_only,
    labour_force,
    reference_age_shift,
    shift_for_reference_age,
    working_pensioners,
)
from ahv_model.numerics import mean_of_year_ends
from ahv_model.parameters import ResolvedParameters
from ahv_model.year_before import ages_on_1_january, from_two_year_ends

SEX_NAMES = ("men", "women")
"""Order of the sexes in the arrays, as in module A."""

OFFICIAL_INPUTS = (
    "inflation",
    "real_wage_growth",
    "structural_factor_men",
    "structural_factor_women",
    "cross_border_commuters_men",
    "cross_border_commuters_women",
    "labour_force_participation",
    "labour_force_participation_fte",
)
"""Inputs of module B with an official path that ends at a horizon: 2040 for the assumptions of
the BSV, 2055 for those of the BFS (Entscheid Q-2.7)."""

YEARLY_COLUMNS: dict[str, tuple[str, str]] = {
    "labour_force_men": ("Erwerbspersonen der Wohnbevölkerung, Männer", "Personen"),
    "labour_force_women": ("Erwerbspersonen der Wohnbevölkerung, Frauen", "Personen"),
    "labour_force_fte_men": ("Erwerbspersonen der Wohnbevölkerung, Männer", "VZÄ"),
    "labour_force_fte_women": ("Erwerbspersonen der Wohnbevölkerung, Frauen", "VZÄ"),
    "contributing_labour_force_men": (
        "Beitragspflichtige Erwerbspersonen der Wohnbevölkerung, Männer",
        "Personen",
    ),
    "contributing_labour_force_women": (
        "Beitragspflichtige Erwerbspersonen der Wohnbevölkerung, Frauen",
        "Personen",
    ),
    "contributing_labour_force_fte_men": (
        "Beitragspflichtige Erwerbspersonen der Wohnbevölkerung, Männer",
        "VZÄ",
    ),
    "contributing_labour_force_fte_women": (
        "Beitragspflichtige Erwerbspersonen der Wohnbevölkerung, Frauen",
        "VZÄ",
    ),
    "cross_border_commuters_men": ("Ausländische Grenzgänger", "Personen"),
    "cross_border_commuters_women": ("Ausländische Grenzgängerinnen", "Personen"),
    "short_term_residents_men": ("Erwerbstätige Kurzaufenthalter", "Personen"),
    "short_term_residents_women": ("Erwerbstätige Kurzaufenthalterinnen", "Personen"),
    "labour_volume_men": ("Erwerbsvolumen der Männer", "VZÄ"),
    "labour_volume_women": ("Erwerbsvolumen der Frauen", "VZÄ"),
    "labour_volume_of_year_men": ("Erwerbsvolumen der Männer, Mittel des Jahres", "VZÄ"),
    "labour_volume_of_year_women": ("Erwerbsvolumen der Frauen, Mittel des Jahres", "VZÄ"),
    "working_pensioners_men": (
        "Erwerbstätige Männer nach dem Referenzalter",
        "volle Jahre Freibetrag",
    ),
    "working_pensioners_women": (
        "Erwerbstätige Frauen nach dem Referenzalter",
        "volle Jahre Freibetrag",
    ),
    "pensioner_allowance_total": ("Freibeträge nach dem Referenzalter, Summe", "Mio. Franken"),
    "inflation": ("Teuerung", "Anteil pro Jahr"),
    "real_wage_growth": ("Reales Lohnwachstum", "Anteil pro Jahr"),
    "nominal_wage_growth": ("Nominallohnwachstum", "Anteil pro Jahr"),
    "price_index": ("Preisindex (2025 = 1)", "ohne Einheit"),
    "wage_index": ("Lohnindex (2025 = 1)", "ohne Einheit"),
    "structural_index_men": ("Strukturindex der Männer (2025 = 1)", "ohne Einheit"),
    "structural_index_women": ("Strukturindex der Frauen (2025 = 1)", "ohne Einheit"),
    "ahv_income_men": ("AHV-pflichtige Einkommen der Männer", "Mio. Franken"),
    "ahv_income_women": ("AHV-pflichtige Einkommen der Frauen", "Mio. Franken"),
    "ahv_income": ("AHV-pflichtige Einkommen", "Mio. Franken"),
    "contribution_rate": ("Beitragssatz (Arbeitnehmende und Arbeitgebende)", "Anteil"),
    "contributions": ("Beiträge der Versicherten und der Arbeitgebenden", "Mio. Franken"),
    "contributions_2025_prices": ("Beiträge zu Preisen von 2025", "Mio. Franken"),
}
"""Columns of the yearly table of module B: German label and unit. Amounts at current prices
unless the label says otherwise."""


@dataclass(frozen=True)
class LabourResults:
    r"""Results of module B with every intermediate quantity.

    Attributes
    ----------
    participation : numpy.ndarray
        Participation rates :math:`\tilde\varepsilon_s(a, t)` in persons after the shift for
        the reference age, in percent, ``[year, sex, age]``, ages from ``first_age``
        (@eq-referenzalter-erwerb).
    participation_fte : numpy.ndarray
        The same in full-time equivalents (FTE), :math:`\tilde\varepsilon^{VZÄ}_s(a, t)`.
    first_age : int
        Age of the first column of the rates (15, the first age of the tables of the BFS).
    first_contributing_age : numpy.ndarray
        :math:`a^B` per year, age at 31 December: the labour volume counts the ages from there
        on (@eq-beitragspflicht; Entscheid B-2.3).
    gross_income_start : numpy.ndarray
        AHV income of the base year before the allowance of working pensioners,
        :math:`L^{brutto}_s(t_0)`, Mio. francs, ``[sex]``
        (:func:`ahv_model.labour.income.gross_income_start`).
    yearly : pandas.DataFrame
        One row per year with the columns of :data:`YEARLY_COLUMNS`.
    official_until : int
        Last year in which every official input is still official (2040, the horizon of the
        BSV). Later years are the model's own continuation; reports and charts mark them
        (Entscheid L-1.5).
    """

    participation: np.ndarray
    participation_fte: np.ndarray
    first_age: int
    first_contributing_age: np.ndarray
    gross_income_start: np.ndarray
    yearly: pd.DataFrame
    official_until: int


def run_labour(
    parameters: ResolvedParameters,
    population: np.ndarray,
    reference_age: np.ndarray,
    current_law_reference_age: np.ndarray,
    behaviour_reference_age: np.ndarray | None = None,
) -> LabourResults:
    """Compute module B for one scenario.

    The formulas are in :mod:`ahv_model.labour.participation` and :mod:`ahv_model.labour.income`
    (method report, @eq-erwerbspersonen to @eq-beitraege).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables of the scenario.
    population : numpy.ndarray
        Population at 31 December from module A, persons, ``[year, sex, age]`` from age 0.
    reference_age : numpy.ndarray
        Reference age of the cohort at each age, years, ``[year, sex, age]``
        (:func:`ahv_model.reference_age.reference_ages`; Entscheid C-1.1). The law: it fixes the
        allowance of working pensioners.
    current_law_reference_age : numpy.ndarray
        The same under current law, to which the tables of the BFS belong
        (:func:`ahv_model.reference_age.current_law_reference_ages`).
    behaviour_reference_age : numpy.ndarray or None
        The reference age that the participation rates follow, the share of the rise that
        reaches behaviour (:func:`ahv_model.reference_age.behavioural_reference_ages`; Entscheid
        C-1.4). ``None`` is ``reference_age``: every rise reaches behaviour.

    Returns
    -------
    LabourResults
        Rates, start values and the yearly table of module B.
    """
    years = parameters.years
    participation_table = parameters.tables["labour_force_participation"]
    first_age = participation_table.first_age
    followed = reference_age if behaviour_reference_age is None else behaviour_reference_age
    shift = reference_age_shift(followed, current_law_reference_age)
    shift_first_age = parameters["participation_shift_first_age"]
    participation = shift_for_reference_age(
        participation_table.in_years(years), first_age, shift, shift_first_age
    )
    participation_fte = shift_for_reference_age(
        parameters.tables["labour_force_participation_fte"].in_years(years),
        first_age,
        shift,
        shift_first_age,
    )
    persons = labour_force(population, participation, first_age)
    fte = labour_force(population, participation_fte, first_age)
    first_contributing_age = parameters["contribution_first_age"]
    contributing = labour_force(
        population, contributing_only(participation, first_age, first_contributing_age), first_age
    )
    contributing_fte = labour_force(
        population,
        contributing_only(participation_fte, first_age, first_contributing_age),
        first_age,
    )
    commuters = by_sex(parameters, "cross_border_commuters")
    short_term = by_sex(parameters, "short_term_residents")
    volume = labour_volume(contributing, contributing_fte, commuters + short_term)
    # The share of the year above the reference age is in it: it counts the whole year.
    pensioners = working_pensioners(population, participation, first_age, reference_age)
    volume_of_year = volume
    if from_two_year_ends(parameters):  # Entscheid C-5.8
        # On 1 January: the people of the December before under the rules of the year, that is its
        # duty to contribute and its reference age where that is lower.
        rates, rates_fte = participation[:-1], participation_fte[:-1]
        if np.any(ages_on_1_january(followed) != followed[:-1]):
            shift_then = ages_on_1_january(followed) - current_law_reference_age[:-1]
            rates, rates_fte = (
                shift_for_reference_age(
                    parameters.tables[name].in_years(years[:-1]),
                    first_age,
                    shift_then,
                    shift_first_age,
                )
                for name in ("labour_force_participation", "labour_force_participation_fte")
            )
        heads, fte_paying = (
            labour_force(
                population[:-1],
                contributing_only(rate, first_age, first_contributing_age[1:]),
                first_age,
            )
            for rate in (rates, rates_fte)
        )
        volume_on_1_january = labour_volume(heads, fte_paying, (commuters + short_term)[:-1])
        volume_of_year = mean_of_year_ends(
            volume, labour_before_start(parameters, volume[0]), volume_on_1_january
        )
    # @eq-stellen-abstand: 1 in the base case (Entscheid L-3.6)
    more_jobs = 1 + parameters["labour_volume_deviation"][:, None]
    volume, volume_of_year = volume * more_jobs, volume_of_year * more_jobs

    wage_growth = nominal_wage_growth(parameters["inflation"], parameters["real_wage_growth"])
    wage_index = index_from_growth(wage_growth)
    price_index = index_from_growth(parameters["inflation"])
    structural_index = index_from_growth(by_sex(parameters, "structural_factor"))
    allowance = exempt_income_per_person(
        parameters["pensioner_allowance"],
        wage_index[:, None] * structural_index,
        parameters.at_start("pensioner_income_mean"),
        parameters.at_start("pensioner_income_below_allowance_share"),
        parameters.at_start("pensioner_income_threshold"),
    )
    share_men = parameters.at_start("ahv_income_share_men")
    gross_start = gross_income_start(
        parameters.at_start("ahv_income_start"),
        np.array([share_men, 1 - share_men]),
        allowance,
        pensioners,
    )
    income = ahv_income(
        gross_start, volume_of_year, wage_index, structural_index, allowance, pensioners
    )
    rate = parameters["contribution_rate_employee"] + parameters["contribution_rate_employer"]
    paid = contributions(parameters["contribution_calibration"], rate, income)
    paid = paid * personal_contribution_factor(
        parameters.at_start("personal_contribution_share"),
        parameters["personal_contribution_growth"],
        parameters.at_start("personal_contribution_link_year"),
        years,
        income.sum(axis=1),
    )
    paid = paid + earlier_count_contributions(
        population,
        participation,
        first_age,
        parameters["contribution_count_first_age"],
        parameters["contribution_years_earlier"],
        float(parameters.at_start("minimum_contribution_non_employed")),
        wage_index,
    )

    columns: dict[str, np.ndarray] = {
        "inflation": parameters["inflation"],
        "real_wage_growth": parameters["real_wage_growth"],
        "nominal_wage_growth": wage_growth,
        "price_index": price_index,
        "wage_index": wage_index,
        "pensioner_allowance_total": (allowance * pensioners).sum(axis=1),
        "ahv_income": income.sum(axis=1),
        "contribution_rate": rate,
        "contributions": paid,
        "contributions_2025_prices": paid / price_index,
    }
    for sex, name in enumerate(SEX_NAMES):
        columns[f"labour_force_{name}"] = persons[:, sex]
        columns[f"labour_force_fte_{name}"] = fte[:, sex]
        columns[f"contributing_labour_force_{name}"] = contributing[:, sex]
        columns[f"contributing_labour_force_fte_{name}"] = contributing_fte[:, sex]
        columns[f"cross_border_commuters_{name}"] = commuters[:, sex]
        columns[f"short_term_residents_{name}"] = short_term[:, sex]
        columns[f"labour_volume_{name}"] = volume[:, sex]
        columns[f"labour_volume_of_year_{name}"] = volume_of_year[:, sex]
        columns[f"working_pensioners_{name}"] = pensioners[:, sex]
        columns[f"structural_index_{name}"] = structural_index[:, sex]
        columns[f"ahv_income_{name}"] = income[:, sex]
    yearly = pd.DataFrame(
        {name: columns[name] for name in YEARLY_COLUMNS}, index=pd.Index(years, name="year")
    )
    return LabourResults(
        participation=participation,
        participation_fte=participation_fte,
        first_age=first_age,
        first_contributing_age=first_contributing_age,
        gross_income_start=gross_start,
        yearly=yearly,
        official_until=last_official_year(parameters),
    )


def labour_before_start(parameters: ResolvedParameters, volume_start: np.ndarray) -> np.ndarray:
    r"""Labour volume at the end of the year before the base year.

    It goes back with the growth :math:`g^{V}_s` that the employment statistics of the BFS
    measured over the base year, full-time jobs from one end of the year to the other
    (@eq-volumen-vorjahr; Entscheid C-5.8):

    .. math::

        V_s(t_0 - 1) = \frac{V_s(t_0)}{1 + g^{V}_s}

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with ``labour_volume_growth_start_men`` and
        ``labour_volume_growth_start_women``.
    volume_start : numpy.ndarray
        :math:`V_s(t_0)`, labour volume at the end of the base year, FTE, ``[sex]``.

    Returns
    -------
    numpy.ndarray
        :math:`V_s(t_0 - 1)` in FTE, ``[sex]``.
    """
    return volume_start / (1 + by_sex(parameters, "labour_volume_growth_start")[0])


def fte_of_the_year(parameters: ResolvedParameters, at_the_end: np.ndarray) -> np.ndarray:
    """Full-time equivalents of a year as the contributions count them (Entscheid C-5.8).

    The mean of both ends of the year for a labour force that the volume is made of. The end of the
    year before the base year goes back like the volume (:func:`labour_before_start`).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the run.
    at_the_end : numpy.ndarray
        Full-time equivalents at 31 December, ``[year, sex]``.

    Returns
    -------
    numpy.ndarray
        The mean of each year in FTE, ``[year, sex]``; without the rule the value at its end.
    """
    if not from_two_year_ends(parameters):
        return at_the_end
    return mean_of_year_ends(at_the_end, labour_before_start(parameters, at_the_end[0]))


def last_official_year(parameters: ResolvedParameters) -> int:
    """The last year in which every official input of module B is still official.

    An input that a scenario file turned into an own assumption is official in no year; the
    result is then the base year, as in module A (Entscheid Q-2.6).

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the run.

    Returns
    -------
    int
        Calendar year: 2040 in the three scenarios of the BFS.
    """
    base_year = int(parameters.years[0])
    return min(parameters.official_until.get(name, base_year) for name in OFFICIAL_INPUTS)


def by_sex(parameters: ResolvedParameters, name: str) -> np.ndarray:
    """The parameters ``<name>_men`` and ``<name>_women`` side by side.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters of the run.
    name : str
        Name of the parameter without the suffix, e.g. ``structural_factor``.

    Returns
    -------
    numpy.ndarray
        ``[year, sex]`` in the unit of the parameters.
    """
    return np.stack([parameters[f"{name}_{sex}"] for sex in SEX_NAMES], axis=1)
