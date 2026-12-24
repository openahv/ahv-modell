"""Module C: benefits, the expenditure of the AHV (method report, chapter «C Leistungen»).

The module turns the population of module A and the wage and price indices of module B into the
expenditure of the AHV: old-age pensions in Switzerland and abroad, survivors' and children's
pensions, the 13th old-age pension, the pension supplement of the transition cohorts of AHV 21,
helplessness allowances and the other expenditure. It counts in minimum pensions: number of
pensions times mean pension, measured in the minimum pension of the year (decision C-3.1). All
start values come from the pension statistics of December of the base year and from its operating
account.

The submodules follow the topics of the decisions (``docs/entscheidungen/C-*.md``):

* C-1 Reference age and take-up: :mod:`ahv_model.reference_age` (reference age by cohort, one
  array for all modules), :mod:`.start_values` (take-up rates and start values of the base year),
  :mod:`.pensioners` (profile of the take-up rate, pensioners), :mod:`.women_take_up` (widows in
  the statistics, early drawing of the women of the transition cohorts), :mod:`.early_pensions`
  (cut of the pensions drawn before the claiming age under another reference age).
* C-2 Survivors' and children's pensions: :mod:`.survivors`, with the drivers of
  :mod:`.drivers`.
* C-3 Level of the old-age pensions: :mod:`.pension_level` (mean pension by cohort, new pensions,
  maximum pension), :mod:`.distribution` (pension scales), :mod:`.credits` (child-raising and care
  credits), :mod:`.couple_cap` (cap on the pensions of a married couple),
  :mod:`.later_couple_cut` (the cut of the husbands follows the age at which the wives draw),
  :mod:`.new_pensions` (year in which a cohort begins, for the rules that reach new pensions only).
* C-4 Pension adjustment: :mod:`.pension_adjustment` (pension index, minimum pension).
* C-5 Pensions of a year, 13th pension and pension supplement: :mod:`.yearly_amounts`,
  :mod:`.thirteenth`, :mod:`.transition_supplement`.
* C-6 Pensions abroad and cross-border commuters: :mod:`.abroad`; claims of the emigrants when a
  setting changes the migration: :mod:`.emigrants`.
* C-7 Helplessness allowances and other expenditure: :mod:`.other_expenditure`.

:mod:`.yearly_table` names the columns of the results and checks them. :func:`run_benefits` puts
the parts together; :func:`ahv_model.model.run` calls it.
"""

from __future__ import annotations

from dataclasses import dataclass

import numpy as np
import pandas as pd

from ahv_model.benefits.abroad import (
    observed_commuter_share,
    pensions_abroad,
    volume_share,
    with_emigrants,
)
from ahv_model.benefits.children import PensionerCounts
from ahv_model.benefits.contribution_years import new_pension_factor
from ahv_model.benefits.couple_cap import cap_lift, couple_cap_lift, lifted
from ahv_model.benefits.credits import credit_shift
from ahv_model.benefits.distribution import distribution_columns
from ahv_model.benefits.drivers import scaled_with
from ahv_model.benefits.early_pensions import (
    CohortAges,
    with_cut_of_the_transition,
    with_early_pensions_cut,
    years_more_of_the_cohorts,
)
from ahv_model.benefits.emigrants import (
    ScenarioMigration,
    claim_of_an_emigrant,
    claims_of_emigrants,
    share_paid_at,
    years_more_to_contribute,
)
from ahv_model.benefits.later_couple_cut import with_later_couple_cut
from ahv_model.benefits.new_pensions import (
    NewPensionRules,
    beginning,
    with_rules_of_the_beginning,
)
from ahv_model.benefits.other_expenditure import helplessness_allowances, other_expenditure_start
from ahv_model.benefits.pension_adjustment import minimum_pension_path
from ahv_model.benefits.pension_level import (
    couple_cap,
    cut_for_years_drawn,
    early_drawing_reduction,
    maximum_pension,
    pension_levels,
    pension_statistics_start,
)
from ahv_model.benefits.pensioners import (
    early_share,
    pensioners,
    share_at_reference_age,
    take_up_rate,
)
from ahv_model.benefits.start_values import (
    fixed_to_statistics,
    start_by_sex,
    take_up_from_statistics,
)
from ahv_model.benefits.survivors import GROUPS, survivor_and_child_pensions
from ahv_model.benefits.thirteenth import (
    paid_to_deceased,
    pensions_of_deceased,
    thirteenth_pension,
    with_pensions_abroad,
)
from ahv_model.benefits.transition_supplement import transition_supplements
from ahv_model.benefits.women_take_up import (
    early_drawing_of_women,
    factor_of_the_transition,
    window_change,
    with_early_drawing_of_women,
    without_widows,
)
from ahv_model.benefits.yearly_amounts import (
    mean_of_year_ends,
    old_age_pensions_on_1_january,
    paid_in_year,
    pensions_before_start,
)
from ahv_model.benefits.yearly_table import PLACE_LABELS, YEARLY_COLUMNS, check_benefits
from ahv_model.demography import MEN, WOMEN, DemographyResults
from ahv_model.labour import SEX_NAMES, LabourResults
from ahv_model.numerics import MILLION
from ahv_model.parameters import ResolvedParameters
from ahv_model.reference_age import (
    current_law_reference_ages,
    draws_under_the_new_law,
    law_in_force,
)
from ahv_model.year_before import from_two_year_ends, population_before_start

__all__ = [
    "YEARLY_COLUMNS",
    "BenefitsResults",
    "minimum_pension_path",
    "observed_commuter_share",
    "other_expenditure_start",
    "run_benefits",
]


@dataclass(frozen=True)
class BenefitsResults:
    """Results of module C with every intermediate quantity.

    Attributes
    ----------
    reference_age : numpy.ndarray
        Reference age of the cohort at each age in years, ``[year, sex, age]``.
    take_up_profile : numpy.ndarray
        Take-up rate by years past the reference age, share, ``[sex, offset]``; the first
        offset is ``first_offset``.
    first_offset : int
        Years past the reference age of the first column of the profile.
    pensioners : numpy.ndarray
        Old-age pensions in Switzerland in December, ``[year, sex, age]``.
    pension_level : numpy.ndarray
        Mean old-age pension in Switzerland in minimum pensions, ``[year, sex, age]``.
    ageing_factors : numpy.ndarray
        Change of the mean pension of a cohort in a year, ``[sex, age]`` from
        ``first_observed_age``.
    first_observed_age : int
        First age of the pension statistics, in years.
    yearly : pandas.DataFrame
        One row per year with the columns of
        :data:`ahv_model.benefits.yearly_table.YEARLY_COLUMNS`.
    official_until : int
        Last year in which every official input of the modules A and B is still official.
        Module C adds no official path of its own: the pensions fixed by ordinance end earlier,
        afterwards the model computes them.
    """

    reference_age: np.ndarray
    take_up_profile: np.ndarray
    first_offset: int
    pensioners: np.ndarray
    pension_level: np.ndarray
    ageing_factors: np.ndarray
    first_observed_age: int
    yearly: pd.DataFrame
    official_until: int


def run_benefits(
    parameters: ResolvedParameters,
    demography: DemographyResults,
    labour: LabourResults,
    reference_age: np.ndarray,
    claiming_reference_age: np.ndarray | None = None,
    window_extension: np.ndarray | None = None,
    scenario_migration: ScenarioMigration | None = None,
) -> BenefitsResults:
    """Compute module C for one scenario.

    The steps follow the chapter «C Leistungen»: minimum pension (C-4), pensioners in
    Switzerland (C-1) and their level (C-3), pensions abroad (C-6), survivors' and children's
    pensions (C-2), the amounts of the year with the 13th pension and the pension supplement
    (C-5), helplessness allowances and other expenditure (C-7). The formulas are in the
    submodules.

    Parameters
    ----------
    parameters : ResolvedParameters
        Resolved parameters with the tables of the scenario.
    demography : DemographyResults
        Results of module A (population, death probabilities).
    labour : LabourResults
        Results of module B (wage index, price index, commuters, labour volume).
    reference_age : numpy.ndarray
        Reference age of the cohort at each age in years, ``[year, sex, age]``
        (:func:`ahv_model.reference_age.reference_ages`). The law: it fixes the survivors'
        pensions, the contribution years and the pensions of the birth capital.
    claiming_reference_age : numpy.ndarray or None
        The reference age that the take-up of the old-age pension follows: the share of a rise
        that reaches behaviour, the whole of a fall
        (:func:`ahv_model.reference_age.claiming_reference_ages`; Entscheide C-1.4 and C-1.5).
        ``None`` is ``reference_age``.
    window_extension : numpy.ndarray or None
        Years by which the window of early drawing is longer than under current law, because the
        law fixes the earliest age and not the number of years before the reference age
        (:func:`ahv_model.reference_age.early_drawing_extension`; Entscheid C-1.4),
        ``[year, sex, age]``. ``None`` is 0 everywhere: the window keeps its length.
    scenario_migration : ScenarioMigration or None
        Modules A and B with the migration of the official scenario, if a setting changes it: the
        pensions abroad follow this run, and the additional emigrants add the claims they take
        with them (:mod:`ahv_model.benefits.emigrants`; Entscheid C-6.5). ``None``: the migration
        is that of the scenario.

    Returns
    -------
    BenefitsResults
        The yearly table and the arrays behind it.

    Raises
    ------
    ValueError
        If the parameters do not fit together and a result is impossible
        (:func:`ahv_model.benefits.yearly_table.check_benefits`).
    """
    population = demography.population.population
    price_index = labour.yearly["price_index"].to_numpy()
    index, pension = minimum_pension_path(
        parameters, labour.yearly["wage_index"].to_numpy(), price_index
    )

    parameters = without_widows(parameters)
    take_up = take_up_from_statistics(parameters, population[0], reference_age[0])
    followed = reference_age if claiming_reference_age is None else claiming_reference_age
    offset = np.arange(population.shape[2]) - followed
    current_law = current_law_reference_ages(parameters, population.shape[2])
    first_rate_women = float(take_up.profile[WOMEN, -take_up.first_offset])
    mean_start = pension_statistics_start(parameters)
    early = early_drawing_of_women(
        parameters,
        current_law,
        population[0, WOMEN],
        first_rate_women,
        mean_start.new[WOMEN],
        mean_start.early[MEN] / mean_start.new[MEN],
        take_up.first_observed_age,
    )
    early_years = np.full(offset.shape, parameters.at_start("early_withdrawal_years"))
    if early is not None:
        early_years = np.where(early.cells, early.years, early_years)
    new_law = draws_under_the_new_law(parameters, reference_age, current_law, early_years)
    window = window_change(
        parameters, early, window_extension, followed, reference_age, current_law, new_law
    )
    rate = take_up_rate(take_up.profile, take_up.first_offset, offset, window, early)
    recipients = pensioners(population, rate)
    recipients[0] = fixed_to_statistics(
        recipients[0],
        parameters.tables["old_age_pensions_switzerland"].at_year(int(parameters.years[0])),
        start_by_sex(parameters, "old_age_pensions_early"),
        take_up.first_observed_age,
    )
    entry_age = parameters.tables["old_age_pensions_switzerland"].first_age
    raised_by_cap = couple_cap_lift(parameters)

    def rules_at(position: np.ndarray) -> NewPensionRules:
        """Give the levers on the new pensions of the years at the positions, by cohort and sex."""
        return NewPensionRules(
            factor=new_pension_factor(parameters, reference_age, entry_age, position),
            shift=credit_shift(
                parameters,
                demography.inputs.fertility_profile[0],
                demography.inputs.first_fertile_age,
                entry_age,
                position,
            ),
            lift=np.take_along_axis(raised_by_cap, position, axis=0),
            ceiling=parameters["maximum_pension_factor"][:, None],
        )

    of_the_year = np.arange(len(parameters.years))[:, None] * np.ones(len(SEX_NAMES), dtype=int)
    begun = beginning(followed)  # decision C-3.11
    ages = CohortAges(
        law_in_force(parameters, reference_age, current_law), current_law, followed, new_law
    )
    reduction = None
    by_years_drawn = parameters.at_start("early_cut_by_years_drawn") > 0  # decision C-1.7
    early_level = float(mean_start.early[MEN] / mean_start.new[MEN])
    if window_extension is not None and window is not None:
        wedge = np.maximum(reference_age[:, :, entry_age] - followed[:, :, entry_age], 0.0)
        share = early_share(take_up.profile, take_up.first_offset)
        if by_years_drawn:
            extension = years_more_of_the_cohorts(window, ages, begun, early_years, entry_age)
            reduction = cut_for_years_drawn(
                parameters,
                wedge,
                extension,
                share,
                early_level,
                entry_age,
                new_law[:, :, entry_age],
                begun[:, :, entry_age],
            )
            reduction = with_cut_of_the_transition(
                parameters,
                reduction,
                wedge,
                extension,
                early,
                float(take_up.profile[WOMEN, 1 - take_up.first_offset]),
                early_level,
                entry_age,
                new_law,
            )
        else:
            rate_of_cut = parameters["early_withdrawal_reduction_rate"]
            reduction = early_drawing_reduction(
                rate_of_cut, wedge, window_extension[:, :, entry_age], share
            )
    claimed = share_at_reference_age(take_up.profile, take_up.first_offset, offset, window, early)
    # After a fall of the reference age the pensions due below the entry age are not cut.
    lowered = reference_age < current_law
    uncut = np.where(lowered, claimed, 0) if lowered.any() and not by_years_drawn else None
    levels = pension_levels(
        parameters,
        pension[0],
        population.shape[2],
        rules_at(of_the_year),
        reduction,
        uncut,
    )
    new_pension = levels.new
    levels = with_early_drawing_of_women(
        parameters, levels, early, first_rate_women, offset, window, entry_age
    )
    if by_years_drawn and window is not None:
        levels = with_early_pensions_cut(
            parameters,
            levels,
            new_pension,
            ages,
            window,
            early,
            early_level,
            claimed,
            entry_age,
        )
    levels = with_rules_of_the_beginning(
        levels,
        followed,
        rules_at,
        reduction,
        factor_of_the_transition(parameters, early, levels.by_cohort.shape, entry_age),
        parameters["maximum_pension_factor"],
        entry_age,
    )
    levels = with_later_couple_cut(
        parameters, levels, followed[:, WOMEN], entry_age, begun[:, MEN], claimed[:, MEN]
    )
    lift = cap_lift(parameters, recipients * levels.by_cohort, entry_age, begun, claimed)
    by_cohort = lifted(levels.by_cohort, lift.by_cohort, parameters["maximum_pension_factor"])
    new_level = lifted(levels.new, lift.new, parameters["maximum_pension_factor"])
    stock = recipients * by_cohort  # pension sum in minimum pensions, [year, sex, age]
    stock_switzerland = stock.sum(axis=2)
    count_switzerland = recipients.sum(axis=2)
    raised = lifted(
        levels.by_cohort[:-1], lift.on_1_january, parameters["maximum_pension_factor"][1:]
    )
    first_day = old_age_pensions_on_1_january(  # decision C-5.8
        recipients,
        stock,
        recipients[:-1] * raised,
        population,
        rate,
        take_up_rate(take_up.profile, take_up.first_offset, offset - 1, window, early),
        by_cohort,
        followed,
    )

    contribution_years = np.zeros_like(stock_switzerland)
    if scenario_migration is None:
        abroad = pensions_abroad(
            parameters, labour, stock_switzerland, count_switzerland, pension[0]
        )
    else:
        unchanged = pensioners(scenario_migration.population.population, rate)
        unchanged[0] = recipients[0]
        more_years = years_more_to_contribute(reference_age, current_law, entry_age)
        claims = claims_of_emigrants(
            demography.population.emigrants - scenario_migration.population.emigrants,
            demography.inputs.death_probability,
            claim_of_an_emigrant(parameters, population.shape[2], more_years),
        )
        abroad = with_emigrants(
            pensions_abroad(
                parameters,
                scenario_migration.labour,
                (unchanged * by_cohort).sum(axis=2),
                unchanged.sum(axis=2),
                pension[0],
            ),
            (claims * rate * by_cohort).sum(axis=2),
            volume_share(parameters, labour),
        )
        if parameters.at_start("migration_by_contribution_years") > 0:  # decision C-6.6
            migrants, usual = demography.population, scenario_migration.population
            paid_years = claims_of_emigrants(
                (migrants.emigrants - usual.emigrants) - (migrants.immigrants - usual.immigrants),
                demography.inputs.death_probability,
                share_paid_at(parameters, population.shape[2], entry_age, more_years),
            )
            contribution_years = ((paid_years - claims) * rate * by_cohort).sum(axis=2)
    under_current_law = count_switzerland
    if not np.array_equal(followed, current_law) or window_extension is not None:
        offset_law = np.arange(population.shape[2]) - current_law
        rate_law = take_up_rate(take_up.profile, take_up.first_offset, offset_law, None, early)
        under_current_law = np.concatenate(
            [count_switzerland[:1], pensioners(population, rate_law).sum(axis=2)[1:]]
        )
    survivors = survivor_and_child_pensions(
        parameters,
        demography,
        reference_age,
        current_law,
        PensionerCounts(count_switzerland, abroad.count, under_current_law, first_day.count),
        pension[0],
        levels.by_income[:, MEN] / levels.by_income[0, MEN],
    )
    # Old-age pensions in December by group: men and women in Switzerland, then abroad, then the
    # contribution years of who migrates in addition (decision C-6.6).
    old_age_stock = np.concatenate([stock_switzerland, abroad.stock], axis=1)
    old_age_items = np.concatenate([old_age_stock, contribution_years], axis=1)

    other_stock = survivors.stock()
    after_ruling = survivors.widowers_after_ruling[:, None]
    parts = {"commuters": abroad.commuter_supplement, "emigrants": abroad.emigrants}
    in_december = np.concatenate([count_switzerland, abroad.count], axis=1)  # [year, group]
    count_of_year = in_december
    population_before = None
    if from_two_year_ends(parameters):  # decision C-5.8
        before = pensions_before_start(parameters)
        widowers = GROUPS.index("widowers")
        growth = before.others[widowers] / other_stock[0, widowers]
        after_ruling = mean_of_year_ends(after_ruling, after_ruling[0] * growth)
        # Switzerland, abroad and the years of who migrates: the same factor by sex.
        by_group = np.tile(first_day.stock, old_age_items.shape[1] // len(SEX_NAMES))
        old_age_items = mean_of_year_ends(
            old_age_items,
            np.append(before.old_age, contribution_years[0]),
            old_age_items[:-1] * by_group,
        )
        other_stock = mean_of_year_ends(other_stock, before.others, survivors.on_1_january())
        parts = {name: mean_of_year_ends(part, part[0]) for name, part in parts.items()}
        count_of_year = mean_of_year_ends(
            in_december, before.old_age_count, in_december[:-1] * np.tile(first_day.count, 2)
        )
        population_before = population_before_start(parameters, population[0])

    calibration = parameters["pension_calibration"]
    old_age = paid_in_year(calibration, pension, old_age_items)
    other = paid_in_year(calibration, pension, other_stock)
    paid = dict(zip(GROUPS, other.T, strict=True))
    paid_old_age = old_age.sum(axis=1)
    paid_switzerland = old_age[:, : len(SEX_NAMES)].sum(axis=1)
    paid_migration = old_age[:, old_age_stock.shape[1] :].sum(axis=1)

    deceased = pensions_of_deceased(stock, demography.inputs.death_probability)
    paid_deceased = (
        calibration
        * paid_to_deceased(pension, with_pensions_abroad(deceased, stock_switzerland, abroad.stock))
        / MILLION
    )
    thirteenth = thirteenth_pension(
        parameters["thirteenth_pension_twelfths"], paid_old_age, paid_deceased
    )
    supplements = transition_supplements(
        parameters, population, recipients, stock_switzerland[0], abroad.stock[0]
    )
    ordinary = paid_old_age + other.sum(axis=1) + supplements
    helplessness = helplessness_allowances(
        parameters,
        population,
        pension,
        population_before,
        demography.inputs.death_probability,
    )
    remaining = scaled_with(other_expenditure_start(parameters), ordinary)
    expenditure = ordinary + thirteenth + helplessness + remaining
    with_thirteenth = parameters["thirteenth_pension_twelfths"] > 0

    highest = maximum_pension(pension, parameters["maximum_pension_factor"])
    columns: dict[str, np.ndarray] = {
        "pension_index": index,
        "minimum_pension": pension,
        "maximum_pension": highest,
        "couple_pension_cap": couple_cap(highest, parameters["couple_pension_cap_factor"]),
        "mean_old_age_pension": old_age_stock.sum(axis=1)
        / (recipients.sum(axis=(1, 2)) + abroad.count.sum(axis=1)),
        "old_age_pensions_switzerland": paid_switzerland,
        "old_age_pensions_abroad": paid_old_age - paid_switzerland - paid_migration,
        "old_age_pensions_migration": paid_migration,
        "survivor_pensions": paid["widows"] + paid["widowers"] + paid["orphans"],
        "child_pensions": paid["children"] + paid["spouses"],
        "widow_pensions": paid["widows"],
        "widower_pensions": paid["widowers"],
        "widower_pensions_after_ruling": paid_in_year(calibration, pension, after_ruling)[:, 0],
        "orphan_pensions": paid["orphans"],
        "spouse_supplements": paid["spouses"],
        "commuter_share": abroad.commuter_share,
        "old_age_pensions_abroad_commuters": paid_in_year(
            calibration, pension, parts["commuters"]
        ).sum(axis=1),
        "old_age_pensions_abroad_emigrants": paid_in_year(
            calibration, pension, parts["emigrants"]
        ).sum(axis=1),
        "transition_supplements": supplements,
        "ordinary_pensions": ordinary,
        "thirteenth_pension_no_entitlement": np.where(
            with_thirteenth, paid_deceased / paid_old_age, np.nan
        ),
        "thirteenth_pension": thirteenth,
        "helplessness_allowances": helplessness,
        "other_expenditure": remaining,
        "expenditure": expenditure,
        "expenditure_2025_prices": expenditure / price_index,
    }
    columns |= distribution_columns(
        parameters, recipients.sum(axis=(1, 2)), abroad.count.sum(axis=1)
    )
    for sex, name in enumerate(SEX_NAMES):
        in_switzerland = recipients[:, sex].sum(axis=1)
        columns[f"old_age_pensioners_switzerland_{name}"] = in_switzerland
        columns[f"old_age_pensioners_abroad_{name}"] = abroad.count[:, sex]
        for place, where in enumerate(PLACE_LABELS):
            group = place * len(SEX_NAMES) + sex
            columns[f"old_age_pensioners_mean_{where}_{name}"] = count_of_year[:, group]
        columns[f"new_pension_level_{name}"] = new_level[:, sex]
        columns[f"new_pension_credits_{name}"] = levels.credits[:, sex]
        columns[f"couple_cap_lift_{name}"] = lift.mean[:, sex]
        columns[f"mean_pension_switzerland_{name}"] = stock_switzerland[:, sex] / in_switzerland
        with np.errstate(divide="ignore", invalid="ignore"):  # no pensions: the check stops the run
            columns[f"mean_pension_abroad_{name}"] = abroad.stock[:, sex] / abroad.count[:, sex]
    yearly = pd.DataFrame(
        {name: columns[name] for name in YEARLY_COLUMNS},
        index=pd.Index(parameters.years, name="year"),
    )
    check_benefits(yearly, parameters["maximum_pension_factor"])
    return BenefitsResults(
        reference_age=reference_age,
        take_up_profile=take_up.profile,
        first_offset=take_up.first_offset,
        pensioners=recipients,
        pension_level=by_cohort,
        ageing_factors=levels.ageing,
        first_observed_age=take_up.first_observed_age,
        yearly=yearly,
        official_until=min(demography.official_until, labour.official_until),
    )
