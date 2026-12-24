r"""The result of a proposal: what it does, who pays, and which way it needs into law.

Experts can publish proposals of their own on the website (switch ``plattform`` in
``web/site.yaml``). Every number of the model that a proposal shows comes from
:func:`proposal_result`. The browser of a person of the team calls it while that person reads the
proposal (:func:`proposal_json`), the build calls it for the examples. The module reads runs of
:func:`ahv_model.model.run`: it selects columns, takes means over years and the difference of two
runs (Entscheide G-3.1, D-3.3 and D-3.4). It is not part of the calculator, which visitors load.

**Who pays** (Entscheid D-3.3). Every group :math:`g` adds a part :math:`T_g(t)` to the
pay-as-you-go result :math:`U(t)` of a run, so the parts sum up to it by construction. With the
contributions :math:`C`, the share :math:`a = \tau_{\text{AN}} / (\tau_{\text{AN}} +
\tau_{\text{AG}})` of the employees in the contribution rate, the federal contribution, the VAT, the
part :math:`M` of the VAT for the AHV that goes to the Confederation (zero under current law), the
expenditure :math:`A`, the payments :math:`K` of the AHV into the two pots and the pensions
:math:`R` that a pot pays in place of the AHV:

.. math::

    \begin{aligned}
    T_{\text{employees}} &= a\,C, & T_{\text{employers}} &= (1 - a)\,C, \\
    T_{\text{federal}} &= E^{\text{Bund}} - M, & T_{\text{consumption}} &= E^{\text{MWST}} + M, \\
    T_{\text{pensioners}} &= -(A - K + R), &
    T_{\text{other}} &= E^{\text{Spiel}} + E^{\text{übrige}} - K + R
    \end{aligned}

    \sum_g T_g = C + E^{\text{Bund}} + E^{\text{MWST}} + E^{\text{Spiel}} + E^{\text{übrige}} - A
        = U

What a group pays more is the mean over the years of a period of
:math:`T_g(t) / I_p(t)` with the proposal minus the same under current law, each run with its own
price index :math:`I_p` (2025 = 1).

**Measures and assumptions.** A measure is a lever of the law
(:func:`ahv_model.parameters.is_law`) or one of the two pots with the settings that a law would fix.
Every other setting is an assumption of the person, also the return, the inflation and the costs of
a pot. The runs ``base``, ``low`` and ``high`` hold only the measures, so all proposals rest on the
same assumptions; a run ``own`` shows the settings as they are.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable, Iterable, Mapping, Sequence
from dataclasses import dataclass
from functools import cache, lru_cache, partial
from typing import Any

import numpy as np
import pandas as pd

from ahv_model.assumptions import PREFIX
from ahv_model.finance.revenue import levied, points_received
from ahv_model.model import run
from ahv_model.parameters import BASE, ResolvedParameters, is_law, override_unchanged
from ahv_model.reforms import EXPENDITURE_COLUMNS, mean_old_age_pension
from ahv_model.web_export import (
    NEED_TARGET_PERCENT,
    QUANTITIES,
    Setting,
    SliderError,
    financing_need,
    gap_columns,
    inputs,
    landmarks,
    reform_stages,
    resolved_settings,
    slider_scenario,
    to_json,
)
from ahv_model.web_pots import POTS

SCENARIOS = (BASE, "low", "high")
"""The three scenarios of the BFS and the BSV that every proposal is computed with."""

OWN = "own"
"""Name of the run with the assumptions and the scenario of the person."""

PERIODS = {"2030_2050": (2030, 2050), "2051_2070": (2051, 2070)}
"""The two periods of «who pays»: name -> first and last year (Entscheid D-3.3)."""

EFFECT_YEARS = (2050, 2070)
"""The effect of a measure stands for the last year of each period, so that nobody sees a burden
without its effect."""

PENSION_YEARS = (2030, 2040, 2050, 2070)
"""Years for which the result names the mean pension."""

GROUPS = ("employees", "employers", "federal", "consumption", "pensioners", "other")
"""Who carries a change: five groups and the rest, in the order of the pages."""

MONTHS = 12
"""Months of a year: a fund of 100 percent of one year's expenditure lasts twelve months."""

BILLION = 1000.0
"""Million francs in a billion."""

OUTSIDE = ("federal", "cantons")
"""Who may pay for a pot outside the AHV: the Confederation and the cantons."""

NO_STEP = "other"
"""Name of the effect of the measures that stand in no step of the proposal."""

TOGETHER = "together"
"""Name of the effect of the measures on each other (Entscheid L-3.5)."""

PENSION_COLUMN = "mean_pension_2025_prices"
"""Name of the mean pension among the quantities (:func:`mean_monthly_pension`)."""

BASE_SERIES = (
    "fund_ratio",
    "fund_2025_prices",
    "expenditure_2025_prices",
    "revenue_excl_capital_income_2025_prices",
    "contributions_2025_prices",
    "federal_contribution_2025_prices",
    "vat_revenue_2025_prices",
    "pay_as_you_go_result_2025_prices",
    PENSION_COLUMN,
)
"""The yearly series a result keeps of the base scenario; of the others only the first."""

PASS_THROUGH = "reference_age_pass_through_labour"
"""How much longer people work with a higher reference age. It only counts with such a reform."""

REFERENCE_AGES = ("reference_age_men", "reference_age_women")

SAME = 1e-9
"""Two values of a lever closer than this are the same value."""

ROUNDING = 1e-8
"""A difference of two runs below this is rounding and counts as zero: one centime a year in million
francs, or as many percentage points of the fund ratio."""

KEPT_RUNS = 160
"""How many runs stay in memory. A proposal takes about thirty, and the runs of current law serve
all of them."""

MOST_WORK = 150
"""The most pieces of work of one proposal. A text full of marks must not keep the browser of the
person who reads it busy for hours."""

WAYS = {"verordnung": "ordinance", "gesetz": "law", "verfassung": "constitution"}
"""The ways into law from the lowest to the highest: name in ``huerden.yaml`` -> name of the
interface."""

UNCLEAR = "ungeklaert"
"""Way in ``huerden.yaml`` for a measure without a basis in the law of today."""

POT_LEVERS = {f"{pot}_amount": pot for pot in POTS}
"""The lever that switches a pot on -> the pot."""

POT_ASSUMPTIONS = tuple(
    f"{pot}_{name}" for pot in POTS for name in ("nominal_return", "inflation", "cost_rate")
)
"""Settings of a pot that nobody can decide. With them as measures, two proposals with the same pot
would rest on different returns."""

Values = Mapping[str, Setting]
"""Settings of the calculator: parameter -> value."""


# --------------------------------------------------------------------------------------
# One run
# --------------------------------------------------------------------------------------


@dataclass(frozen=True)
class ProposalRun:
    """What a result keeps of one run. Every array holds one value per model year.

    Attributes
    ----------
    years : numpy.ndarray
        The model years.
    columns : Mapping[str, numpy.ndarray]
        The quantities of the website (:data:`ahv_model.web_export.QUANTITIES` and the gaps) and
        the mean pension, francs a month at prices of 2025 (:func:`mean_monthly_pension`).
    landmarks : Mapping[str, int or None]
        Years read off the run (:func:`ahv_model.web_export.landmarks`).
    parts : Mapping[str, numpy.ndarray]
        Group of :data:`GROUPS` -> its part of the pay-as-you-go result, million francs at prices of
        2025 (:func:`parts_of_the_result`).
    outside : Mapping[str, numpy.ndarray]
        What the Confederation and the cantons pay outside the AHV because of the pots
        (:func:`payments_outside`), in the same unit.
    levers : Mapping[str, numpy.ndarray]
        Lever (:func:`lever_ids`) -> its value in the run.
    """

    years: np.ndarray
    columns: Mapping[str, np.ndarray]
    landmarks: Mapping[str, int | None]
    parts: Mapping[str, np.ndarray]
    outside: Mapping[str, np.ndarray]
    levers: Mapping[str, np.ndarray]

    def at(self, column: str, year: int) -> float | None:
        """A quantity in a year, ``None`` if there is no such quantity, year or value."""
        place = year - int(self.years[0])
        if column not in self.columns or not 0 <= place < len(self.years):
            return None
        return _number(self.columns[column].item(place))


def _number(value: float) -> float | None:
    """A float for JSON, ``None`` where the model has no value."""
    return float(value) if np.isfinite(value) else None


def vat_for_the_confederation(parameters: ResolvedParameters, yearly: pd.DataFrame) -> np.ndarray:
    """The part of the VAT for the AHV that goes to the Confederation, million francs, ``[year]``.

    Consumers pay all points of the standard rate for the AHV. The AHV receives fewer if it does not
    get the whole demography point (Entscheid D-1.2). It has had all of it since 2020, so the
    amount is zero under current law.
    """
    paid = points_received(
        levied(
            parameters["vat_ahv_standard_rate_points"],
            parameters.years,
            parameters["vat_levied_until"],
        ),
        parameters["vat_first_year_share"],
    )
    per_point = yearly["vat_yield_per_point"].to_numpy(dtype=float)
    return per_point * (paid - yearly["vat_points_for_ahv"].to_numpy(dtype=float))


def parts_of_the_result(
    parameters: ResolvedParameters, yearly: pd.DataFrame
) -> dict[str, np.ndarray]:
    """The part of every group in the pay-as-you-go result (module docstring, Entscheid D-3.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        The parameters of the run (the two contribution rates and the VAT).
    yearly : pandas.DataFrame
        The yearly table of the run.

    Returns
    -------
    dict[str, numpy.ndarray]
        Group of :data:`GROUPS` -> million francs at prices of 2025, ``[year]``. They sum up to
        ``pay_as_you_go_result_2025_prices``.
    """
    price_index = yearly["price_index"].to_numpy(dtype=float)

    def real(*columns: str) -> np.ndarray:
        amounts = np.sum([yearly[name].to_numpy(dtype=float) for name in columns], axis=0)
        return amounts / price_index

    employees = np.asarray(parameters["contribution_rate_employee"])
    share = employees / (employees + np.asarray(parameters["contribution_rate_employer"]))
    contributions = real("contributions")
    passed_on = vat_for_the_confederation(parameters, yearly) / price_index
    pots = real("birth_capital_relief") - real(*EXPENDITURE_COLUMNS)
    return {
        "employees": contributions * share,
        "employers": contributions * (1 - share),
        "federal": real("federal_contribution") - passed_on,
        "consumption": real("vat_revenue") + passed_on,
        "pensioners": -real("expenditure") - pots,
        "other": real("casino_levy", "other_revenue") + pots,
    }


def payments_outside(yearly: pd.DataFrame) -> dict[str, np.ndarray]:
    """What the Confederation and the cantons pay outside the AHV because of the pots (D-3.3).

    Their own payments into a pot, minus the EL that the solidarity fund pays in their place. If the
    AHV pays into this fund, only the relief is left, and the amount is negative. The accounts of
    the AHV do not hold these amounts.

    Returns
    -------
    dict[str, numpy.ndarray]
        ``federal`` and ``cantons``: million francs at prices of 2025, ``[year]``.
    """
    price_index = yearly["price_index"].to_numpy(dtype=float)
    result = {}
    for payer in OUTSIDE:
        paid = sum(yearly[f"{pot}_payments_{payer}"].to_numpy(dtype=float) for pot in POTS)
        relief = yearly[f"solidarity_fund_relief_{payer}"].to_numpy(dtype=float)
        result[payer] = (paid - relief) / price_index
    return result


def mean_monthly_pension(parameters: ResolvedParameters, yearly: pd.DataFrame) -> np.ndarray:
    r"""Mean old-age pension in Switzerland, francs a month at prices of 2025 (Entscheid D-3.4).

    The pensions of a year with the 13th pension, divided by twelve, over everyone who draws an
    old-age pension in Switzerland at the end of the year:

    .. math::

        \bar R(t) = \frac{1}{12\, I_p(t)}
            \frac{\sum_s P_s(t)\, \bar R^{\text{Jahr}}_s(t)}{\sum_s P_s(t)}

    with :math:`\bar R^{\text{Jahr}}_s` of :func:`ahv_model.reforms.mean_old_age_pension`. The 13th
    pension is part of it, so a proposal that changes only this pension shows its effect.
    """
    pensions = mean_old_age_pension(parameters, yearly)
    persons = yearly[[f"old_age_pensioners_switzerland_{sex}" for sex in ("men", "women")]]
    weights = persons.to_numpy(dtype=float)
    mean = (pensions * weights).sum(axis=1) / weights.sum(axis=1)
    return mean / MONTHS / yearly["price_index"].to_numpy(dtype=float)


@cache
def lever_ids() -> tuple[str, ...]:
    """The levers of a proposal: every law with a slider on the website, and the two pots."""
    parameter_set = inputs().parameter_set
    laws = [
        parameter.id
        for parameter in parameter_set.parameters.values()
        if is_law(parameter, parameter_set)
        and parameter.slider is not None
        and parameter.slider.offered_on_site
    ]
    return (*laws, *POT_LEVERS)


def is_measure(parameter_id: str) -> bool:
    """Whether a setting is a measure (a law, or a pot as a law would fix it), no assumption."""
    if parameter_id in POT_ASSUMPTIONS:
        return False
    return parameter_id in lever_ids() or parameter_id.startswith(tuple(f"{pot}_" for pot in POTS))


def compute_run(based_on: str, values: Values) -> ProposalRun:
    """Run the model with settings of the calculator and keep what a result needs.

    Raises
    ------
    SliderError
        If a value is no slider of the model or lies outside its range.
    ValueError, AssertionError
        If the model stops because the values do not fit together (Entscheid Q-2.11).
    """
    parameters = resolved_settings(based_on, values)
    yearly = run(parameters).yearly
    columns = {q.column: yearly[q.column].to_numpy(dtype=float) for q in QUANTITIES}
    return ProposalRun(
        years=yearly.index.to_numpy(),
        columns={
            **columns,
            **gap_columns(yearly),
            PENSION_COLUMN: mean_monthly_pension(parameters, yearly),
        },
        landmarks=landmarks(yearly),
        parts=parts_of_the_result(parameters, yearly),
        outside=payments_outside(yearly),
        levers={name: np.array(parameters[name], dtype=float) for name in lever_ids()},
    )


@lru_cache(maxsize=KEPT_RUNS)
def _outcome(based_on: str, settings: str) -> ProposalRun | ValueError | AssertionError:
    """A run by its settings as JSON, or why the model refuses them."""
    try:
        return compute_run(based_on, json.loads(settings))
    except (ValueError, AssertionError) as error:
        return error


def kept_run(based_on: str, values: Values) -> ProposalRun:
    """:func:`compute_run`, but every run only once."""
    found = _outcome(based_on, json.dumps(values, sort_keys=True))
    if isinstance(found, Exception):
        raise found
    return found


def _tried(based_on: str, values: Values) -> ProposalRun | None:
    """A run, or ``None`` if the model refuses these settings on their own."""
    found = _outcome(based_on, json.dumps(values, sort_keys=True))
    return None if isinstance(found, Exception) else found


# --------------------------------------------------------------------------------------
# Who pays
# --------------------------------------------------------------------------------------


def _clean(difference: float) -> float:
    """A difference of two runs, exactly zero if it is only rounding (:data:`ROUNDING`)."""
    return 0.0 if abs(difference) < ROUNDING else difference


def _mean(change: np.ndarray, years: np.ndarray, period: tuple[int, int]) -> float:
    """Mean change over the years of a period, billion francs from million francs."""
    first, last = period
    return _clean(float(change[(years >= first) & (years <= last)].mean())) / BILLION


def burden(changed: ProposalRun, law: ProposalRun) -> dict[str, dict[str, Any]]:
    """Who carries how much more in one run than in the other (Entscheid D-3.3).

    Returns
    -------
    dict[str, dict[str, Any]]
        Period of :data:`PERIODS` -> group of :data:`GROUPS` -> billion francs a year at prices of
        2025, mean over the period; minus means relieved. ``outside`` with ``federal`` and
        ``cantons`` (:func:`payments_outside`) stands there only if a pot changes it. It is not part
        of the sum.
    """
    result: dict[str, dict[str, Any]] = {}
    for name, period in PERIODS.items():
        entry: dict[str, Any] = {
            group: _mean(changed.parts[group] - law.parts[group], law.years, period)
            for group in GROUPS
        }
        outside = {
            payer: _mean(amounts - law.outside[payer], law.years, period)
            for payer, amounts in changed.outside.items()
        }
        if any(outside.values()):
            entry["outside"] = outside
        result[name] = entry
    return result


def who_pays(based_on: str, values: Values) -> dict[str, dict[str, Any]]:
    """Who carries how much more with these settings than under current law (:func:`burden`).

    Parameters
    ----------
    based_on : str
        ``"base"``, ``"low"`` or ``"high"``; current law is computed with the same scenario.
    values : Mapping[str, Setting]
        Settings of the calculator, as for :func:`ahv_model.web_export.calculate`.
    """
    return burden(kept_run(based_on, values), kept_run(based_on, {}))


# --------------------------------------------------------------------------------------
# The way into law
# --------------------------------------------------------------------------------------


def _limit(bound: float | Mapping[str, Any], changed: ProposalRun, place: int) -> float:
    """A bound of ``huerden.yaml`` in one year: a number, or so many times a quantity of the run."""
    if isinstance(bound, Mapping):
        return float(bound["mal"]) * changed.columns[bound["groesse"]].item(place)
    return float(bound)


def _way_in_year(
    lever: str, changed: ProposalRun, place: int, ways: Sequence[Mapping[str, Any]]
) -> Mapping[str, Any]:
    """The way that the value of a lever needs in one year (``huerden.yaml``)."""
    value = changed.levers[lever].item(place)
    for way in ways:
        below = "unter" not in way or value < _limit(way["unter"], changed, place) - SAME
        up_to = "bis" not in way or value <= _limit(way["bis"], changed, place) + SAME
        if below and up_to:
            return way
    raise ValueError(f"huerden.yaml: für {lever} = {value} fehlt ein Weg")


def _changed_years(lever: str, changed: ProposalRun, law: ProposalRun) -> np.ndarray:
    """The years in which a lever has another value than under current law, as a mask."""
    return np.abs(changed.levers[lever] - law.levers[lever]) > SAME


def changed_levers(changed: ProposalRun, law: ProposalRun) -> list[str]:
    """The levers that have another value than under current law in some year."""
    return [lever for lever in lever_ids() if _changed_years(lever, changed, law).any()]


def _needed_ways(
    measures: Iterable[str], changed: ProposalRun, law: ProposalRun, rules: Mapping[str, Any]
) -> list[Mapping[str, Any]]:
    """Every way the measures need: by the values of each lever and by the rules for two levers."""
    chosen = set(measures) & set(changed_levers(changed, law))
    found = []
    for lever in sorted(chosen, key=lever_ids().index):
        years = np.flatnonzero(_changed_years(lever, changed, law)).tolist()
        ways = rules["regler"][lever]["wege"]
        found += [_way_in_year(lever, changed, place, ways) for place in years]
    for rule in rules["zusammen"]:
        one, two = rule["wenn_verschieden"]
        apart = np.abs(changed.levers[one] - changed.levers[two]) > SAME
        if chosen & {one, two} and apart.any():
            found.append(rule)
    return found


def way_into_law(
    measures: Iterable[str], changed: ProposalRun, law: ProposalRun, rules: Mapping[str, Any]
) -> dict[str, Any] | None:
    """The highest way into law that some levers of a proposal need.

    The values come from the run, so every stage and every year of a transition counts. The rules
    for two levers together (equal halves of the contributions, equal reference ages) look at the
    whole proposal: two steps that raise both halves by the same amount need no more than a law.

    Parameters
    ----------
    measures : Iterable[str]
        Levers of the measure.
    changed, law : ProposalRun
        The run with the whole proposal and the one under current law.
    rules : Mapping[str, Any]
        The content of ``web/recht/huerden.yaml``.

    Returns
    -------
    dict[str, Any] or None
        ``path`` (``ordinance``, ``law``, ``constitution``, or ``unclear`` if today's law has no
        answer at all), ``unclear`` (whether such a part stands next to the path) and ``articles``,
        those of the highest way first. ``None`` if the levers change nothing.
    """
    needed = _needed_ways(measures, changed, law, rules)
    if not needed:
        return None
    clear = [name for name in WAYS if any(way["stufe"] == name for way in needed)]
    order = [*reversed(clear), UNCLEAR]
    articles = [way["artikel"] for name in order for way in needed if way["stufe"] == name]
    return {
        "path": WAYS[clear[-1]] if clear else "unclear",
        "unclear": any(way["stufe"] == UNCLEAR for way in needed),
        "articles": list(dict.fromkeys(articles)),
    }


# --------------------------------------------------------------------------------------
# A proposal
# --------------------------------------------------------------------------------------

MARK = re.compile(
    r"\[\[(?:"
    r"q (?P<quantity>[a-z_0-9]+) (?P<q_run>[a-z]+\d*) (?P<q_year>\d{4})"
    r"|m (?P<landmark>[a-z_0-9]+) (?P<m_run>[a-z]+\d*)"
    r"|need (?P<instrument>[a-z_0-9]+) (?P<need_run>[a-z]+\d*) (?P<need_year>\d{4})"
    r")\]\]"
)
"""A number of the model in a text: ``[[q fund_ratio alles 2050]]``, ``[[m fund_used_up_first
ohne]]`` or ``[[need vat_points m1 2050]]``. The run is ``alles`` (the whole proposal), ``ohne``
(current law) or the name of a step."""

ALL, NONE = "alles", "ohne"

RESERVED = {ALL, NONE, NO_STEP, TOGETHER}
"""Names that no step may have, because they mean something else in a mark or in the result."""

INSTRUMENTS = ("vat_points", "contribution_points")
"""What a mark ``need`` can ask for (:func:`ahv_model.web_export.financing_need`)."""


@lru_cache(maxsize=KEPT_RUNS)
def _need(settings: str, year: int, target: float) -> dict[str, Any] | None:
    """The financing need on top of some settings (as JSON), ``None`` if the model has no answer."""
    values = json.loads(settings)
    kept = kept_run(BASE, values)
    ratios = pd.DataFrame({"fund_ratio": kept.columns["fund_ratio"]}, index=kept.years)
    try:
        return financing_need(BASE, values, ratios, year=year, target=target)
    except (ValueError, AssertionError):  # the year lies before the first payment
        return None


def _measures_of(values: Values) -> dict[str, Setting]:
    """The measures among some settings (:func:`is_measure`)."""
    return {name: setting for name, setting in values.items() if is_measure(name)}


def _changes_something(based_on: str, values: Values) -> bool:
    """Whether some settings give any parameter another value than the scenario has."""
    parameter_set = inputs().parameter_set
    scenario = slider_scenario(parameter_set, based_on, values)
    years = parameter_set.years.as_array()
    return scenario is not None and not all(
        override_unchanged(parameter_set[name], override, based_on, years)
        for name, override in scenario.overrides.items()
    )


class Proposal:
    """The content of a proposal, taken apart into the runs it needs.

    Parameters
    ----------
    content : Mapping[str, Any]
        Form ``Content`` of ``server/schnittstelle.yaml``: ``settings`` (``scenario``, ``values``),
        ``steps`` (``id``, ``levers``, ``alternatives``), ``goal`` and the texts.

    Raises
    ------
    KeyError, TypeError, AttributeError, ValueError
        If the content has another form.
    """

    def __init__(self, content: Mapping[str, Any]) -> None:
        settings = content["settings"]
        self.content = content
        self.scenario = str(settings.get("scenario", BASE))
        self.values: Values = settings.get("values") or {}
        self.measures = _measures_of(self.values)
        self.assumptions = {k: v for k, v in self.values.items() if k not in self.measures}
        self.steps = self._steps()
        self.targets = self._targets()
        self.alternatives = self._alternatives()
        self.has_own = _changes_something(self.scenario, self.assumptions)

    def _steps(self) -> dict[str, dict[str, Setting]]:
        """Step -> its measures, last those that stand in no step.

        The settings of a pot go with the pot, and a lever that two steps name goes to the first. A
        step without a measure (only words, or an assumption) stays, with no settings.
        """
        left = dict(self.measures)
        steps: dict[str, dict[str, Setting]] = {}
        for step in self.content.get("steps") or []:
            name = str(step["id"])
            if name in RESERVED or name in steps:
                raise ValueError(f"step {name}: the name is taken")
            named = set(step.get("levers") or [])
            pots = tuple(f"{pot}_" for lever, pot in POT_LEVERS.items() if lever in named)
            own = [lever for lever in left if lever in named or lever.startswith(pots)]
            steps[name] = {lever: left.pop(lever) for lever in own}
        if left:
            steps[NO_STEP] = left
        return steps

    def _targets(self) -> dict[int, float]:
        """Year -> the least fund ratio that the goal of the proposal asks for.

        A test that is not filled in yet does not count.
        """
        tests = (self.content.get("goal") or {}).get("tests") or []
        return {
            int(test["year"]): float(test["min"])
            for test in tests
            if test.get("quantity") == "fund_ratio"
            and all(isinstance(test.get(name), int | float) for name in ("year", "min"))
        }

    def years(self) -> list[int]:
        """The years a result names for the fund: those of the effects and those of the goal."""
        return sorted({*EFFECT_YEARS, *self.targets})

    def _alternatives(self) -> dict[str, dict[str, Setting]]:
        """The other ways the person has looked at: name -> their measures.

        They are computed like the proposal itself, in the base scenario and without assumptions of
        the person, so the numbers can be compared.
        """
        ways: dict[str, dict[str, Setting]] = {}
        for step in self.content.get("steps") or []:
            for one in step.get("alternatives") or []:
                if not one.get("settings"):
                    continue
                name = str(one["id"])
                if name in ways:
                    raise ValueError(f"alternative {name}: the name is taken")
                ways[name] = _measures_of(one["settings"].get("values") or {})
        return ways

    def other_assumptions(self) -> dict[str, dict[str, dict[str, Setting]]]:
        """What may come differently: place of a note -> case -> its settings (Entscheid L-3.6).

        Every uncertain assumption of the model with its other values. With another reference age
        also how much longer people work: not at all or fully.
        """
        cases: dict[str, dict[str, dict[str, Setting]]] = {
            f"annahme:{key}": {name: {PREFIX + key: name} for name in assumption.alternatives}
            for key, assumption in inputs().assumptions.assumptions.items()
        }
        if any(age in self.measures for age in REFERENCE_AGES):
            cases[f"regler:{PASS_THROUGH}"] = {"0": {PASS_THROUGH: 0.0}, "1": {PASS_THROUGH: 1.0}}
        return cases

    def marks(self) -> list[re.Match[str]]:
        """The marks for numbers of the model in all texts, each once."""
        texts = json.dumps(self.content, ensure_ascii=False)
        return list({match.group(0): match for match in MARK.finditer(texts)}.values())

    def of_run(self, name: str) -> Values | None:
        """The settings of the run that a mark names, ``None`` if there is no such run."""
        return {ALL: self.measures, NONE: {}}.get(name, self.steps.get(name))

    def work(self) -> list[Callable[[], Any]]:
        """Every run of the result as a piece of work of its own, the most important ones first.

        The website asks for them one by one, so it can show how far it is and stop in between.
        :func:`proposal_result` then finds every run in memory.
        """
        runs: list[tuple[str, Values]] = []
        for scenario in SCENARIOS:
            runs += [(scenario, {}), (scenario, self.measures)]
        if self.has_own:
            runs += [(self.scenario, self.assumptions), (self.scenario, self.values)]
        others = [
            {**self.measures, **case}
            for cases in self.other_assumptions().values()
            for case in cases.values()
        ]
        wanted = (*self.steps.values(), *self.alternatives.values(), *others)
        runs += [(BASE, values) for values in wanted]
        pieces: list[Callable[[], Any]] = [partial(_tried, *one) for one in runs]
        return pieces + [partial(self.value_of, m) for m in self.marks() if m["instrument"]]

    def value_of(self, mark: re.Match[str]) -> float | int | None:
        """The number of the model for a mark, ``None`` if the model has none."""
        values = self.of_run(mark["q_run"] or mark["m_run"] or mark["need_run"])
        found = None if values is None else _tried(BASE, values)
        if values is None or found is None:
            return None
        if mark["quantity"]:
            return found.at(mark["quantity"], int(mark["q_year"]))
        if mark["landmark"]:
            return found.landmarks.get(mark["landmark"])
        if mark["instrument"] not in INSTRUMENTS:
            return None
        year = int(mark["need_year"])
        target = self.targets.get(year, NEED_TARGET_PERCENT)
        need = _need(json.dumps(values, sort_keys=True), year, target)
        return None if need is None else need[mark["instrument"]]


def _short_run(kept: ProposalRun, series: Sequence[str]) -> dict[str, Any]:
    """The form ``Run``: some yearly series and the landmarks."""
    return {
        "years": {"from": int(kept.years[0]), "to": int(kept.years[-1])},
        "yearly": {name: [_number(value) for value in kept.columns[name]] for name in series},
        "landmarks": dict(kept.landmarks),
    }


def _fund_in(kept: ProposalRun | None, years: Iterable[int]) -> dict[str, float | None]:
    """The fund in percent of one year's expenditure at the end of some years."""
    return {str(year): None if kept is None else kept.at("fund_ratio", year) for year in years}


def _effects(
    proposal: Proposal, whole: ProposalRun, law: ProposalRun, rules: Mapping[str, Any]
) -> list[dict[str, Any]]:
    """Every step on its own against current law, and what the steps do to each other (L-3.5)."""
    before = _fund_in(law, proposal.years())

    def minus(ratio: float | None, other: float | None) -> float | None:
        return None if ratio is None or other is None else _clean(ratio - other)

    def change(kept: ProposalRun) -> dict[str, float | None]:
        return {year: minus(kept.at("fund_ratio", int(year)), old) for year, old in before.items()}

    entries: list[dict[str, Any]] = []
    rest = change(whole)
    for name, values in proposal.steps.items():
        entry: dict[str, Any] = {"step": name, "by_year": dict.fromkeys(rest)}
        entries.append(entry)
        if not values:  # nothing the model computes: no number, and nothing is missing in the rest
            continue
        legal = way_into_law(values, whole, law, rules)
        if legal is not None:
            entry["legal"] = legal
        alone = _tried(BASE, values)
        if alone is None:  # these values only fit together with the others (Entscheid Q-2.11)
            rest = dict.fromkeys(rest)
            continue
        entry |= {"by_year": change(alone), "who_pays": burden(alone, law)}
        rest = {year: minus(left, entry["by_year"][year]) for year, left in rest.items()}
    return [*entries, {"step": TOGETHER, "by_year": rest}]


def _starts(
    proposal: Proposal, changed: Sequence[str], whole: ProposalRun, law: ProposalRun
) -> list[int]:
    """The years in which something changes: the first one of every lever and its later stages."""
    years = []
    for lever in changed:
        if lever in POT_LEVERS:  # a pot begins with its first payment
            paid = whole.columns[f"{POT_LEVERS[lever]}_payments"]
            years += whole.years[paid > 0][:1].tolist()
            continue
        first = int(whole.years[_changed_years(lever, whole, law)][0])
        setting = proposal.measures[lever]
        stages = reform_stages(setting["reform"]) if isinstance(setting, Mapping) else []
        years += [first, *(int(s["start"]) for s in stages if int(s["start"]) > first)]
    return years


def _card(
    proposal: Proposal,
    runs: Mapping[str, ProposalRun | None],
    whole: ProposalRun,
    law: ProposalRun,
    rules: Mapping[str, Any],
) -> dict[str, Any]:
    """The few numbers of the card (form ``Card``). A scenario the model refuses has no number."""

    def months(scenario: str, year: int) -> float | None:
        ratio = _fund_in(runs[scenario], [year])[str(year)]
        return None if ratio is None else ratio * MONTHS / 100

    named = [lever for values in proposal.steps.values() for lever in values]
    different = changed_levers(whole, law)
    changed = sorted(different, key=named.index)
    starts = _starts(proposal, changed, whole, law)
    legal = way_into_law(changed, whole, law, rules)
    ways = [] if legal is None else [legal["path"], *(["unclear"] if legal["unclear"] else [])]
    pension = whole.columns[PENSION_COLUMN] - law.columns[PENSION_COLUMN]
    in_2050 = law.years == EFFECT_YEARS[0]
    return {
        "fund_months": {str(year): months(BASE, year) for year in EFFECT_YEARS},
        "fund_low_high": {
            str(year): [months("low", year), months("high", year)] for year in EFFECT_YEARS
        },
        "pension_2050": float(pension[in_2050][0]) if changed else None,
        "who_pays": burden(whole, law),
        "starts": min(starts, default=None),
        "latest_start": max(starts, default=None),
        "legal_path": list(dict.fromkeys(ways)),
        "measures": changed,
    }


def proposal_result(proposal: Proposal, rules: Mapping[str, Any]) -> dict[str, Any]:
    """The whole result of a proposal and the numbers of its card.

    Parameters
    ----------
    proposal : Proposal
        The proposal, taken apart.
    rules : Mapping[str, Any]
        The content of ``web/recht/huerden.yaml``.

    Returns
    -------
    dict[str, Any]
        ``card`` and ``result``, the forms ``Card`` and ``Result`` of ``server/schnittstelle.yaml``
        without the model and the time of the calculation, which only the website knows. Nothing is
        rounded.

    Raises
    ------
    SliderError
        If a value is no slider of the model or lies outside its range.
    ValueError, AssertionError
        If the model stops for the proposal as a whole.
    """
    law, whole = kept_run(BASE, {}), kept_run(BASE, proposal.measures)
    laws = {scenario: _tried(scenario, {}) for scenario in SCENARIOS}
    runs = {scenario: _tried(scenario, proposal.measures) for scenario in SCENARIOS}
    card = _card(proposal, runs, whole, law, rules)
    if proposal.has_own:
        laws[OWN] = _tried(proposal.scenario, proposal.assumptions)
        runs[OWN] = _tried(proposal.scenario, proposal.values)
    years = proposal.years()

    def shown(kept: Mapping[str, ProposalRun | None]) -> dict[str, Any]:
        return {
            name: _short_run(one, BASE_SERIES if name == BASE else BASE_SERIES[:1])
            for name, one in kept.items()
            if one is not None
        }

    result = {
        "runs": shown(runs),
        "without": shown(laws),
        "effects": _effects(proposal, whole, law, rules),
        "who_pays": card["who_pays"],
        "pension": {
            str(year): {
                "with": whole.at(PENSION_COLUMN, year),
                "without": law.at(PENSION_COLUMN, year),
            }
            for year in PENSION_YEARS
        },
        "placeholders": {mark.group(0)[2:-2]: proposal.value_of(mark) for mark in proposal.marks()},
        "alternatives": {
            name: _fund_in(_tried(BASE, values), years)
            for name, values in proposal.alternatives.items()
        },
        "turning_points": {
            "szenario:bevoelkerung": {name: _fund_in(runs[name], years) for name in SCENARIOS[1:]},
            **{
                place: {
                    name: _fund_in(_tried(BASE, {**proposal.measures, **case}), years)
                    for name, case in cases.items()
                }
                for place, cases in proposal.other_assumptions().items()
            },
        },
    }
    return {"card": card, "result": result}


def proposal_json(request: str) -> str:
    """:func:`proposal_result` for the browser, JSON in and out.

    The request holds ``content`` and ``rules``. With a ``step`` (a number from 0) only that piece
    of :meth:`Proposal.work` is done and the answer is ``{"ok": true, "steps": <number of
    pieces>}``. Without it the answer is ``{"ok": true, "card": …, "result": …}``. A proposal that
    the model does not compute gives ``{"ok": false, "problems": […]}`` or ``{"ok": false,
    "message": "…"}``, as :func:`ahv_model.web_export.calculate_json` does.
    """
    try:
        asked = json.loads(request)
        proposal, rules = Proposal(asked["content"]), asked["rules"]
        work, step = proposal.work(), asked.get("step")
        if len(work) > MOST_WORK:
            raise SliderError([{"code": "too_much_work", "pieces": len(work), "most": MOST_WORK}])
    except SliderError as error:
        return to_json({"ok": False, "problems": error.problems})
    except (KeyError, TypeError, AttributeError, ValueError):
        return to_json({"ok": False, "problems": [{"code": "bad_request"}]})
    if step is not None:
        if step in range(len(work)):
            work[step]()
        return to_json({"ok": True, "steps": len(work)})
    try:
        return to_json({"ok": True, **proposal_result(proposal, rules)})
    except SliderError as error:
        return to_json({"ok": False, "problems": error.problems})
    except (ValueError, AssertionError) as error:
        return to_json({"ok": False, "message": str(error)})


# --------------------------------------------------------------------------------------
# Calibration
# --------------------------------------------------------------------------------------

CALIBRATION_YEARS = (2030, 2040, 2050, 2070, 2100, 2130)
"""Years of the fund that the calibration compares."""


def calibration(cases: Iterable[Mapping[str, Any]]) -> list[float]:
    """The numbers of some settings with a known result. The settings are always computed anew.

    The build computes them, the browser of a person of the team computes them again before it hands
    in a result, and the server compares (Entscheid G-3.6). A browser that computes wrongly is found
    before its numbers reach a page.

    Parameters
    ----------
    cases : Iterable[Mapping[str, Any]]
        Settings, each with ``scenario`` and ``values`` (``web/recht/eichung.yaml``).

    Returns
    -------
    list[float]
        For every case the fund in :data:`CALIBRATION_YEARS`, the pension in :data:`PENSION_YEARS`,
        for both periods the groups and what others pay for a pot, and the year in which the fund is
        used up (0 without one).
    """
    numbers: list[float] = []
    for case in cases:
        changed = compute_run(str(case["scenario"]), case["values"])
        paid = burden(changed, kept_run(str(case["scenario"]), {}))
        numbers += changed.columns["fund_ratio"][np.isin(changed.years, CALIBRATION_YEARS)].tolist()
        numbers += changed.columns[PENSION_COLUMN][np.isin(changed.years, PENSION_YEARS)].tolist()
        for period in PERIODS:
            outside = paid[period].get("outside", {})
            numbers += [paid[period][group] for group in GROUPS]
            numbers += [outside.get(payer, 0.0) for payer in OUTSIDE]
        numbers.append(float(changed.landmarks["fund_used_up_first"] or 0))
    return numbers


def calibration_json(request: str) -> str:
    """:func:`calibration` for the browser, one case at a time: JSON in, JSON out."""
    try:
        return to_json({"ok": True, "numbers": calibration(json.loads(request)["cases"])})
    except (KeyError, TypeError, ValueError, AssertionError) as error:
        return to_json({"ok": False, "message": str(error)})
