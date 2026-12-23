"""Second calculation of the model, following the equations of the method report.

This file must stay independent of the model: It imports nothing from ``ahv_model``. Its first version was written from
the equations of ``docs/methodenbericht/`` before the calculating code was read (order 116). The rules of December 2026
(two year ends, interest of the IV, early take-up of women, cut of early pensions, child pensions, couple cap,
contribution years) come from
the session that also wrote them in the model. For them the comparison shows that report and code agree, not that the
rule is right; two other sessions checked them with calculations of their own. The file reads only the numbers, the
parameter file ``parameters/base.yaml`` and the tables in ``data/processed/``. ``tests/test_rechenblatt.py`` compares
both.

Whoever changes a formula of the model changes the method report first, then this sheet from the report. Copying the
new code here would make the comparison worthless.

Arrays run over ``[sex, age]`` or ``[sex, age, year]`` with the sexes men (0) and women (1), the ages 0 to 110 (110 is
the open class) and the years 2025 to 2130. Amounts are in million francs at current prices.
"""

from __future__ import annotations

import csv
import math
from collections.abc import Mapping
from functools import cache
from pathlib import Path
from statistics import NormalDist
from typing import Any

import numpy as np
import yaml

ROOT = Path(__file__).resolve().parents[1]
FIRST, LAST = 2025, 2130
YEARS = np.arange(FIRST, LAST + 1)
N = YEARS.size
AGES = np.arange(111)
MEN, WOMEN = 0, 1
SEXES = ("men", "women")

Value = float | Mapping[int, float]


@cache
def load_yaml() -> dict[str, Any]:
    """Return the parameter file as it stands."""
    return yaml.safe_load((ROOT / "parameters" / "base.yaml").read_text(encoding="utf-8"))


@cache
def table(name: str) -> dict[tuple[str, str, int], dict[int, float]]:
    """Return a processed table as ``(scenario, sex, year) -> {age: value}``."""
    result: dict[tuple[str, str, int], dict[int, float]] = {}
    with (ROOT / "data" / "processed" / f"{name}.csv").open(encoding="utf-8", newline="") as file:
        for row in csv.DictReader(line for line in file if not line.startswith("#")):
            key = (row["scenario"], row["sex"], int(row["year"]))
            result.setdefault(key, {})[int(row["age"])] = float(row["value"])
    return result


def by_age(values: Mapping[int, float]) -> np.ndarray:
    """Return 111 values by age, everything from 110 on in the open class."""
    result = np.zeros(111)
    for age, value in values.items():
        result[min(age, 110)] += value
    return result


def line(value: Value, years: np.ndarray = YEARS) -> np.ndarray:
    """Return a value for each year: linear between the points of a path, constant outside."""
    if isinstance(value, Mapping):
        points = sorted((int(year), float(number)) for year, number in value.items())
        return np.interp(years, [p[0] for p in points], [p[1] for p in points])
    return np.full(years.size, float(value))


def reform(before: float, value: float, start: int, step: float | None = None) -> dict[int, float]:
    """Return the path of a law from a start year on, in steps per year (@eq-reform-uebergang)."""
    path = {FIRST: before}
    for year in range(FIRST + 1, LAST + 1):
        if year < start:
            path[year] = before
        elif step is None:
            path[year] = value
        else:
            path[year] = before + np.sign(value - before) * min(
                abs(value - before), step * (year - start + 1)
            )
    return path


class Sheet:
    """The whole model once more: population, contributions, benefits, fund."""

    def __init__(
        self, scenario: str = "base", multiple: np.ndarray | None = None, /, **overrides: Value
    ) -> None:
        self.scenario = scenario
        self.multiple = multiple  # emigrations as a multiple of the rates instead of a number
        self.file = load_yaml()["parameters"]
        unknown = set(overrides) - set(self.file)
        if unknown:
            raise KeyError(f"unknown parameters {sorted(unknown)}")
        self.overrides = overrides
        self.population()
        self.reference_ages()
        self.labour()
        self.pension_index()
        self.old_age_pensions()
        self.other_benefits()
        self.pots()
        self.finance()

    # -- parameters ---------------------------------------------------------------------------------------------------

    def raw(self, name: str) -> Value:
        """Return the value of a parameter in this scenario, as a number or a path."""
        entry = self.file[name]
        own = entry["scenarios"].get(self.scenario, entry.get("value", entry.get("path")))
        if name not in self.overrides:
            return own
        value = self.overrides[name]
        law = (
            entry["kind"] == "official"
            and "horizon" not in entry
            and entry.get("slider") is not None
        )
        if isinstance(value, Mapping) or not (law or isinstance(own, Mapping)):
            return value
        # A number on a law or on a time path acts from 2026 on; the base year is observed.
        return {FIRST: float(line(own)[0]), FIRST + 1: value}

    def number(self, name: str) -> float:
        """Return the value of a parameter in the base year."""
        return float(line(self.raw(name))[0])

    def path(self, name: str) -> np.ndarray:
        """Return a parameter per year; after its official horizon its continuation applies."""
        values = line(self.raw(name))
        horizon = self.file[name].get("horizon")
        for other, entry in self.file.items():
            if entry.get("continues") == name:
                values = np.where(horizon >= YEARS, values, line(self.raw(other)))
        return values

    # -- A population -------------------------------------------------------------------------------------------------

    def in_time(self, name: str, scenario: str, sex: str, normalise: bool) -> np.ndarray:
        """Return a table [age, year], linear between its support years, constant outside."""
        rows = {
            year: by_age(v) for (s, x, year), v in table(name).items() if s == scenario and x == sex
        }
        support = sorted(rows)
        stacked = np.array([rows[y] / rows[y].sum() if normalise else rows[y] for y in support])
        return np.array([np.interp(YEARS, support, stacked[:, a]) for a in AGES])

    def mortality(self) -> np.ndarray:
        """Return the death probabilities [sex, age, year] (@eq-sterblichkeit, @eq-faktor, @eq-raten-nach-2075)."""
        tables = table("demography/mortality_rates")
        plateau, plateau_age = (
            self.number("mortality_plateau"),
            self.number("mortality_plateau_age"),
        )
        taper = self.number("mortality_decline_taper_age")
        first_constant = int(self.number("mortality_decline_constant_from"))
        weight = np.clip((110 - AGES) / (110 - taper), 0, 1)
        result = np.empty((2, 111, N))
        for s, sex in enumerate(SEXES):
            start = -np.log1p(-by_age(tables["base", sex, 2025]))
            ratio = -np.log1p(-by_age(tables["base", sex, 2055])) / start

            def probabilities(
                factor: float | np.ndarray, start: np.ndarray = start, ratio: np.ndarray = ratio
            ) -> np.ndarray:
                q = 1 - np.exp(-start * ratio**factor)
                q = np.where(plateau_age <= AGES, np.maximum(q, plateau), q)
                q[110] = max(q[110], q[109])
                return q

            target = self.path(f"life_expectancy_at_birth_{sex}")
            factors = np.empty(N)
            for t, year in enumerate(YEARS):
                if year < first_constant:
                    low, high = -3.0, 8.0
                    for _ in range(60):
                        middle = (low + high) / 2
                        if life_expectancy(probabilities(middle)) < target[t]:
                            low = middle
                        else:
                            high = middle
                    factors[t] = (low + high) / 2
                    result[s, :, t] = probabilities(factors[t])
                else:
                    last = factors[first_constant - 1 - FIRST]
                    step = (last - factors[2055 - FIRST]) / (first_constant - 1 - 2055)
                    result[s, :, t] = probabilities(
                        last + (year - first_constant + 1) * weight * step
                    )
        return result

    def population(self) -> None:
        """Carry the population forward (@eq-jahresanfang to @eq-geburten)."""
        observed, oldest = (
            table("demography/population_observed"),
            table("demography/population_oldest_ages"),
        )
        self.q = self.mortality()
        people = np.zeros((2, 111, N))
        births = np.zeros((2, N))
        for s, sex in enumerate(SEXES):
            stock = by_age(observed["actual", sex, 2025])
            share = by_age(oldest["base", sex, 2025])
            people[s, :, 0] = np.where(AGES < 99, stock, stock[99] * share / share.sum())
        immigrants = np.array(
            [
                self.in_time("demography/immigration_by_age", self.scenario, sex, False)
                for sex in SEXES
            ]
        )
        # The profile over both sexes sums to 1 in each support year, then linear in time.
        rows = table("demography/immigration_by_age")
        support = sorted({year for (scenario, _, year) in rows if scenario == self.scenario})
        shares = np.array(
            [[by_age(rows[self.scenario, sex, year]) for sex in SEXES] for year in support]
        )
        shares /= shares.sum(axis=(1, 2), keepdims=True)
        for s in (MEN, WOMEN):
            for a in AGES:
                immigrants[s, a] = np.interp(YEARS, support, shares[:, s, a])
        rates = np.array(
            [
                self.in_time("demography/emigration_rates", self.scenario, sex, False)
                for sex in SEXES
            ]
        )
        fertility = self.in_time("demography/fertility_rates", self.scenario, "women", True)
        self.fertility = fertility
        tfr, boys = self.path("total_fertility_rate"), self.path("sex_ratio_at_birth")
        arrivals, departures = self.path("immigration"), self.path("emigration")
        limit = self.path("emigration_rate_limit")
        self.deaths = np.zeros((2, 111, N))
        self.emigrants = np.zeros((2, 111, N))
        self.immigrants = np.zeros((2, 111, N))
        self.times_the_rates = np.ones(N)
        for t in range(1, N):
            old = people[:, :, t - 1]
            start = np.zeros((2, 111))
            start[:, 1:] = old[:, :-1]
            start[:, 110] += old[:, 110]
            into = arrivals[t] * immigrants[:, :, t]
            weights = rates[:, :, t] * start
            weights[:, 0] = rates[:, 0, t] * old[:, 0]
            # Not more than a multiple of the official rates leaves (@eq-auswanderung-grenze).
            out = min(departures[t], limit[t] * weights.sum()) * weights / weights.sum()
            if self.multiple is not None:  # @eq-vergleichslauf
                out = self.multiple[t] * weights
            self.times_the_rates[t] = out.sum() / weights.sum()
            dead = self.q[:, :, t] * (start + (into - out) / 2)
            end = start + into - out - dead
            number = tfr[t] * np.sum(fertility[:, t] * (start[WOMEN] + end[WOMEN]) / 2)
            births[:, t] = number * np.array([boys[t], 1.0]) / (1 + boys[t])
            start[:, 0] = births[:, t]
            dead[:, 0] = self.q[:, 0, t] * (start[:, 0] + (into[:, 0] - out[:, 0]) / 2)
            end[:, 0] = start[:, 0] + into[:, 0] - out[:, 0] - dead[:, 0]
            people[:, :, t], self.deaths[:, :, t] = end, dead
            self.emigrants[:, :, t], self.immigrants[:, :, t] = out, into
        self.people, self.births = people, births

    # -- reference age ------------------------------------------------------------------------------------------------

    def reference_ages(self) -> None:
        """Reference age by cohort: law of today, law of the run, behaviour, claiming (@eq-weitergabe, @eq-senkung)."""
        cohort = YEARS[None, :] - AGES[:, None]
        law = np.full((2, 111, N), 65.0)
        law[WOMEN] = np.clip(64 + (cohort - 1960) * 0.25, 64, 65)
        run = law.copy()
        self.reform_starts = np.full(2, np.inf)
        for s, sex in enumerate(SEXES):
            path = line(self.raw(f"reference_age_{sex}"), np.arange(FIRST, LAST + 112))
            path[0] = 65.0
            if np.any(path[:N] != 65):
                self.reform_starts[s] = FIRST + np.argmax(path[:N] != 65)
            own = path[np.clip(cohort + 65, FIRST, LAST + 111) - FIRST]
            # A lower age holds in no year before the law does; the transition cohorts keep theirs otherwise.
            in_force = np.array([path[: t + 1].min() for t in range(N)])
            own = np.where(own < 65, np.maximum(own, in_force), own)
            transition = cohort < 1964 if s == WOMEN else cohort < 1961
            run[s] = np.where(
                transition, np.where(cohort > 1960, np.minimum(law[s], own), law[s]), own
            )
        run[:, :, 0] = law[:, :, 0]
        self.age_law, self.age_run = law, run
        self.pass_through = self.path("reference_age_pass_through")
        self.age_behaviour = law + self.path("reference_age_pass_through_labour") * (run - law)
        claiming = law + self.pass_through * (run - law)
        window = self.number("early_withdrawal_years")
        shift = self.path("early_withdrawal_minimum_age_shift") * np.maximum(run - law, 0)
        self.age_claim = np.where(run > law, np.maximum(claiming, law - window + shift), run)
        self.begins_later = np.stack([self.begins_under_the_reform(s, window) for s in range(2)])
        self.window_change = np.maximum(
            self.age_claim - law - np.where(self.begins_later, shift, 0), -window
        )

    def begins_under_the_reform(self, s: int, window: float | np.ndarray) -> np.ndarray:
        """Return whether the cohort reaches today's earliest age for a pension only once the reform holds (@eq-neues-recht)."""
        born = YEARS[None, :] - AGES[:, None]
        in_time = born + self.age_law[s] - window >= self.reform_starts[s]
        return in_time | (self.age_run[s] <= self.age_law[s])

    def beginnings(self, s: int) -> dict[int, list[tuple[int, float]]]:
        """Return for each year of birth the years in which its pensions begin, with the part of the cohort (@eq-beginn)."""
        result = {}
        for born in range(FIRST - 110, LAST + 1):
            parts, reached = [], 0.0
            for t in range(max(born - FIRST, 0), min(born + 110 - FIRST, N - 1) + 1):
                a = FIRST + t - born
                now = float(np.clip(a - self.age_claim[s, a, t] + 1, 0, 1))
                if now > reached:
                    parts.append((t, now - reached))
                    reached = now
            result[born] = parts
        return result

    def by_beginning(self, s: int, rule: np.ndarray, claimed: np.ndarray) -> np.ndarray:
        """Return for each cell [age, year] the rule of the year in which the pensions began (@eq-beginn)."""
        result = np.zeros((111, N))
        beginnings = self.beginnings(s)
        for t in range(N):
            for a in range(111):
                early = rule[max(t - max(a - 65, 0), 0)]  # who draws before the cohort claims
                parts = [(rule[y], part) for y, part in beginnings[FIRST + t - a] if y <= t]
                whole = sum(part for _, part in parts)
                own = sum(x * part for x, part in parts) / whole if whole else early
                result[a, t] = claimed[a, t] * own + (1 - claimed[a, t]) * early
        return result

    # -- B labour -----------------------------------------------------------------------------------------------------

    def labour(self) -> None:
        """Labour volume, wages, contributions (@eq-erwerbspersonen to @eq-beitraege)."""
        first_shift = self.number("participation_shift_first_age")
        paying = AGES[:, None] >= self.path("contribution_first_age")
        # Behaviour of the people of December a year later on 1 January, if their reference age falls (@eq-jahresmittel).
        shift = self.age_behaviour - self.age_law
        shift_then = self.first_day_of(self.age_behaviour) - self.age_law
        rates, rates_then = {}, {}
        for name in ("labour_force_participation", "labour_force_participation_fte"):
            rows = table(f"labour/{name}")
            result, then = np.zeros((2, 111, N)), np.zeros((2, 111, N))
            for s, sex in enumerate(SEXES):
                support = sorted(
                    y for (sc, x, y) in rows if sc == self.scenario and x == sex and y >= 2025
                )
                values = np.array(
                    [[rows[self.scenario, sex, y][a] for a in range(15, 85)] for y in support]
                )
                plain = np.array([np.interp(YEARS, support, values[:, i]) for i in range(70)])
                result[s, 15:85], then[s, 15:85] = plain, plain
                for t in range(N):
                    for a in range(int(first_shift), 85):
                        for target, years in ((result, shift), (then, shift_then)):
                            source = min(a - years[s, a, t], 84)
                            target[s, a, t] = np.interp(source, np.arange(15, 85), plain[:, t])
            rates[name], rates_then[name] = result / 100, then / 100
        heads = self.people * rates["labour_force_participation"]
        full_time = self.people * rates["labour_force_participation_fte"]
        self.labour_force = heads.sum(axis=(0, 1))
        heads_paying, fte_paying = (heads * paying).sum(axis=1), (full_time * paying).sum(axis=1)
        commuters = np.array([self.path(f"cross_border_commuters_{sex}") for sex in SEXES])
        short = np.array([self.path(f"short_term_residents_{sex}") for sex in SEXES])
        per_head = fte_paying / heads_paying
        volume = per_head * (heads_paying + commuters + short)
        self.commuter_share = (per_head * commuters).sum(axis=0) / volume.sum(axis=0)
        self.contributors = heads_paying.sum(axis=0) + commuters.sum(axis=0)

        inflation, real = self.path("inflation"), self.path("real_wage_growth")
        self.inflation = inflation
        self.price = np.cumprod(np.r_[1.0, 1 + inflation[1:]])
        self.wage = np.cumprod(np.r_[1.0, (1 + inflation[1:]) * (1 + real[1:])])
        self.structure_growth = np.array([self.path(f"structural_factor_{sex}") for sex in SEXES])
        own, self.overrides = self.overrides, {}
        self.structure_scenario = np.array([self.path(f"structural_factor_{sex}") for sex in SEXES])
        self.overrides = own
        structure = np.cumprod(np.c_[np.ones(2), 1 + self.structure_growth[:, 1:]], axis=1)

        part_of_year = np.clip(AGES[None, :, None] - self.age_run + 0.5, 0, 1)
        after_age = (heads * part_of_year).sum(axis=1)  # the share of the year is in it
        # On 1 January of the next year: the people of December, its duty to contribute, its lower reference age.
        next_paying = np.c_[paying[:, 1:], paying[:, -1:]]
        persons, full = (
            (self.people * rates_then[name] * next_paying).sum(axis=1)
            for name in ("labour_force_participation", "labour_force_participation_fte")
        )
        opening = full / persons * (persons + commuters + short)
        volume = self.volume_of_year(volume, opening[:, :-1])
        allowance = self.free_income(self.wage * structure) * after_age
        share = np.array(
            [self.number("ahv_income_share_men"), 1 - self.number("ahv_income_share_men")]
        )
        gross = share * self.number("ahv_income_start") + allowance[:, 0]
        income = gross[:, None] * volume / volume[:, [0]] * self.wage * structure - allowance
        self.income = income.sum(axis=0)
        self.rate = self.path("contribution_rate_employee") + self.path(
            "contribution_rate_employer"
        )
        self.contributions = self.number("contribution_calibration") * self.rate * self.income
        # Contribution years that count earlier: minimum contributions of the inactive (@eq-beitragsjahre-frueher).
        age = int(self.number("contribution_count_first_age")) - 1
        inactive = (self.people[:, age] * (1 - rates["labour_force_participation"][:, age])).sum(
            axis=0
        )
        minimum = self.number("minimum_contribution_non_employed") * self.wage
        self.contributions += self.path("contribution_years_earlier") * minimum * inactive / 1e6

    # -- C benefits ---------------------------------------------------------------------------------------------------

    def mean_of_ends(
        self, values: np.ndarray, before: np.ndarray, opening: np.ndarray | None = None
    ) -> np.ndarray:
        """Return the mean of 1 January and the end of the year (@eq-jahresmittel); the last axis is the year."""
        if not self.number("amounts_from_two_year_ends"):
            return values
        first = values[..., :-1] if opening is None else opening
        earlier = np.concatenate([np.asarray(before)[..., None], first], axis=-1)
        return (earlier + values) / 2

    def on_first_day(self, number: np.ndarray, plain: np.ndarray, raised: np.ndarray) -> np.ndarray:
        """Return the pensions of 1 January over those of the December before [sex, year] (@eq-jahresmittel)."""
        ceiling, factor = self.path("maximum_pension_factor"), np.ones((2, N))
        self.first_day_number = np.ones((2, N))
        for s in (MEN, WOMEN):
            for t in range(1, N):
                held = number[s, :, t - 1]
                rise = raised[s, :, t]
                if self.number("couple_cap_new_pensions_only"):  # who draws already stays as is
                    rise = raised[s, :, t - 1]
                now = np.sum(held * np.minimum(ceiling[t], plain[s, :, t - 1] * (1 + rise)))
                falls = self.age_claim[s, 1:, t] < self.age_claim[s, :-1, t - 1]
                quota = self.first_day_quota[s, 1:, t] - self.quotas[s, :-1, t - 1]
                people = self.people[s, :-1, t - 1] * falls * np.maximum(quota, 0)
                now += np.sum(people * self.level[s, 1:, t])
                self.first_day_number[s, t] = 1 + people.sum() / held.sum()
                factor[s, t] = now / np.sum(held * self.level[s, :, t - 1])
        return factor

    def volume_of_year(self, volume: np.ndarray, opening: np.ndarray) -> np.ndarray:
        """Return the labour volume as the mean of 1 January and December [sex, year] (@eq-jahresmittel)."""
        growth = [self.number(f"labour_volume_growth_start_{sex}") for sex in SEXES]
        before = volume[:, 0] / (1 + np.array(growth))  # @eq-volumen-vorjahr
        return self.mean_of_ends(volume, before, opening)

    def first_day_of(self, ages: np.ndarray) -> np.ndarray:
        """Return the reference age of the people of December on 1 January of the next year: the lower one."""
        a_year_later = np.concatenate([ages[:, 1:], ages[:, -1:]], axis=1)[:, :, 1:]
        result = ages.copy()
        result[:, :, :-1] = np.minimum(ages[:, :, :-1], a_year_later)
        return result

    def pensions_2024(self, *types: int) -> float:
        """Return the pensions of these types in December 2024 in minimum pensions of that year."""
        sums = table("benefits/pension_sums_by_type")
        francs = 1000 * sum(sums["actual", sex, 2024][kind] for sex in SEXES for kind in types)
        return francs / self.file["minimum_pension"]["path"][2024]

    def pension_index(self) -> None:
        """Minimum pension per year (@eq-mischindex, @eq-minimalrente, @eq-minimalrente-reform)."""
        weight, lag = (
            self.path("pension_index_wage_weight"),
            int(self.number("pension_index_lag_years")),
        )
        last = max(self.file["minimum_pension"]["path"])
        decided = line(self.file["minimum_pension"]["path"])  # the amounts of the ordinances
        amount = line(self.raw("minimum_pension"))  # those of a reform from its start year on
        # Points of the two components: 100 where the law puts them (1004 and 104.1 points).
        wage_points = (
            100
            * self.wage
            * self.number("wage_index_level_start")
            / self.number("pension_index_base_wage_index")
        )
        price_points = (
            100
            * self.price
            * self.number("price_index_level_start")
            / self.number("pension_index_base_price_index")
        )
        per_point = self.number("minimum_pension_at_100_points") / 100
        step, interval = (
            self.number("minimum_pension_rounding"),
            self.path("pension_adjustment_interval_years"),
        )
        threshold = self.path("pension_adjustment_inflation_threshold")
        minimum = decided.copy()
        raised = max(
            (
                year
                for year in range(FIRST + 1, last + 1)
                if decided[year - FIRST] > decided[year - 1 - FIRST]
            ),
            default=FIRST,
        )
        self.index = line(self.raw("pension_index"))
        for t in range(last + 1 - FIRST, N):
            # Growth of the mean of the two levels from the year before (@eq-mischindex-wechsel).
            w = weight[t]
            now = w * wage_points[t - lag] + (1 - w) * price_points[t - lag]
            if t - 1 == last - FIRST:  # the components of the last ordinance
                then = (
                    w * line(self.raw("pension_index_wage_component"))[t - 1]
                    + (1 - w) * line(self.raw("pension_index_price_component"))[t - 1]
                )
            else:
                then = w * wage_points[t - 1 - lag] + (1 - w) * price_points[t - 1 - lag]
            self.index[t] = self.index[t - 1] * now / then
            minimum[t] = minimum[t - 1]
            if YEARS[t] - raised >= interval[t] or self.inflation[t - 1] > threshold[t]:
                new = np.floor(per_point * self.index[t] / step + 0.5) * step
                if new > minimum[t]:
                    minimum[t], raised = new, YEARS[t]
        # A reform moves every pension from its start year on, by its share of the amount of the last
        # ordinance (@eq-minimalrente-reform).
        reformed = minimum * amount / decided[last - FIRST]
        self.minimum = np.where(amount != decided, np.floor(reformed / step + 0.5) * step, minimum)

    def counted(self, amounts: bool) -> dict[tuple[str, str, int], dict[int, float]]:
        """Return the statistics by age without the widows counted among the women (@eq-witwen-statistik)."""
        numbers = table("benefits/old_age_pensions_switzerland")
        rows = table("benefits/old_age_pension_sums_switzerland") if amounts else numbers
        if not self.number("women_take_up_rule"):
            return rows
        minimum = self.file["minimum_pension"]["path"]
        result = dict(rows)
        for year in (2021, 2022, 2023, 2024, 2025):
            widows = self.number("widows_in_old_age_statistics") - (2025 - year) * self.number(
                "widows_in_old_age_statistics_growth"
            )
            each = 1.0
            if amounts:
                each = (
                    self.number("widows_in_old_age_statistics_mean") * minimum[year] / minimum[2025]
                )
                each /= 1000
            women = numbers["actual", "women", year]
            everybody = sum(women.values())
            result["actual", "women", year] = {
                age: value - widows * each * women[age] / everybody
                for age, value in rows["actual", "women", year].items()
            }
        return result

    def early_women(self) -> tuple[float, float]:
        """Return number and sum (thousand francs) of the women's pensions below 65 in the base year."""
        number = self.number("old_age_pensions_early_women")
        amount = self.number("old_age_pension_sum_early_women")
        if self.number("women_take_up_rule"):
            widows = self.number("widows_in_old_age_statistics")
            number += widows
            amount += widows * self.number("widows_in_old_age_statistics_mean") / 1000
        return number, amount

    def women_below_65(self, result: np.ndarray) -> None:
        """Set the quota of the women up to their reference age (@eq-vorbezug-uebergang)."""
        quota = self.quota[WOMEN]
        born = YEARS[None, :] - AGES[:, None]
        last = self.number("early_withdrawal_transition_last_cohort")
        self.transition = (born > self.number("ahv21_last_cohort_old_reference_age")) & (
            born <= last
        )
        law = self.age_law[WOMEN]
        window = np.where(
            self.transition,
            law - self.number("early_withdrawal_transition_first_age"),
            self.number("early_withdrawal_years"),
        )
        rate = np.where(
            self.transition, self.path("early_withdrawal_rate_transition"), self.early_rate
        )
        d = AGES[:, None] - self.age_claim[WOMEN]
        # Another reference age changes the window; for the transition cohorts it closes at the age of 62 only.
        later = np.maximum(self.age_run[WOMEN] - law, 0)
        moved = self.path("early_withdrawal_minimum_age_shift") * later
        moved = np.where(self.begins_under_the_reform(WOMEN, window), moved, 0)
        window = np.maximum(window + self.age_claim[WOMEN] - law - moved, 0)
        at_reference = np.clip(d + 1, 0, 1)
        before = np.clip(d + window + 1, 0, 1) - at_reference
        people = self.people[WOMEN, :65, 0]
        drawn = quota[0] * np.sum(people * at_reference[:65, 0])
        number, _ = self.early_women()
        rate[:, 0] = (number - drawn) / np.sum(people * before[:65, 0])
        share = at_reference * quota[0] + before * rate
        result[WOMEN] = np.where(d <= 0, share, result[WOMEN])
        reached = np.clip(d, 0, 1)  # on 1 January the same women are one year younger
        early = np.clip(d + window, 0, 1) - reached
        self.first_day_quota[WOMEN] = np.where(
            d <= 1, reached * quota[0] + early * rate, self.first_day_quota[WOMEN]
        )
        self.at_reference_age = np.where(
            share > 0, at_reference * quota[0] / np.where(share > 0, share, 1), 0
        )
        self.drawn_at_reference_age = drawn

    def take_up(self) -> np.ndarray:
        """Return the share of each age with an old-age pension [sex, age, year] (@eq-quote-beobachtet and following)."""
        pensions = self.counted(amounts=False)
        early = np.array([self.number("old_age_pensions_early_men"), self.early_women()[0]])
        window = int(self.number("early_withdrawal_years"))
        self.quota: list[dict[int, float]] = []
        result = np.zeros((2, 111, N))
        self.uncut = np.zeros((2, 111, N))
        self.first_day_quota = np.zeros((2, 111, N))
        start = self.people[:, :, 0]
        early_rate_men = 0.0
        for s, sex in enumerate(SEXES):
            observed_age = 65 if s == MEN else 64
            counted = pensions["actual", sex, 2025]
            quota = {
                a - observed_age: counted[a] / (start[s, a] if a < 100 else start[s, 100:].sum())
                for a in range(65, 101)
            }
            distance = AGES[:65] - self.age_law[s, :65, 0]
            in_reference_year = np.clip(distance + 1, 0, 1)
            before = np.clip(distance + window + 1, 0, 1) - in_reference_year
            stock_reference = np.sum(start[s, :65] * in_reference_year)
            stock_before = np.sum(start[s, :65] * before)
            if s == MEN:
                early_rate = (early[s] - quota[0] * stock_reference) / stock_before
                early_rate_men = early_rate
            else:
                early_rate = (
                    early_rate_men
                    * self.number("early_withdrawals_cohort_women")
                    / self.number("early_withdrawals_cohort_men")
                )
                quota[0] = (early[s] - early_rate * stock_before) / stock_reference
                if self.number("women_take_up_rule"):  # @eq-quote-frauen
                    quota[0] = quota[1] * self.quota[MEN][0] / self.quota[MEN][1]
                    early_rate = self.number("early_withdrawal_rate_women")
            self.quota.append(quota)
            self.early_rate = early_rate
            points = np.array([quota[d] for d in sorted(quota)])
            for younger, target in ((1, self.first_day_quota), (0, result)):  # 1 January, December
                d = AGES[:, None] - younger - self.age_claim[s]
                after = np.interp(d, np.arange(points.size), points)
                at_reference = np.clip(d + 1, 0, 1)
                before = np.clip(d + window + self.window_change[s] + 1, 0, 1) - at_reference
                target[s] = np.where(d >= 0, after, at_reference * points[0] + before * early_rate)
            drawn = at_reference * points[0] + before * early_rate
            self.uncut[s] = at_reference * points[0] / np.where(drawn > 0, drawn, 1)
        if self.number("women_take_up_rule"):
            self.women_below_65(result)
        return result

    def old_age_pensions(self) -> None:
        """Number and height of the old-age pensions (@eq-rentner-ch, @eq-rente-jahrgang, @eq-neurente)."""
        counted, summed = self.counted(amounts=False), self.counted(amounts=True)
        take_up = self.take_up()
        self.quotas = take_up
        number = self.people * take_up
        minimum_start = self.minimum[0]
        trend_end = int(self.number("pension_trend_last_year"))
        ceiling = self.path("maximum_pension_factor")
        level = np.zeros((2, 111, N))
        self.new_pension = np.zeros((2, N))
        self.by_income = np.zeros((2, N))
        self.claimed = np.zeros((2, 111, N))
        early_level_men = 0.0
        for s, sex in enumerate(SEXES):
            count = by_age(counted["actual", sex, 2025])
            amount = by_age(summed["actual", sex, 2025])
            # Base year: the numbers of the statistics, spread over the ages without their own figure.
            early, early_sum = self.number(f"old_age_pensions_early_{sex}"), 0.0
            early_sum = self.number(f"old_age_pension_sum_early_{sex}")
            if s == WOMEN:
                early, early_sum = self.early_women()
            number[s, :65, 0] *= early / number[s, :65, 0].sum()
            number[s, 100:, 0] *= count[100] / number[s, 100:, 0].sum()
            number[s, 65:100, 0] = count[65:100]
            level[s, 65:101, 0] = amount[65:101] * 1000 / count[65:101] / minimum_start
            level[s, 100:, 0] = level[s, 100, 0]
            new = np.empty(N)
            new[0] = level[s, 65, 0]
            for t in range(1, N):
                if YEARS[t] <= trend_end:
                    # The trend holds the scenario; a deviation of the structural factor adds up (@eq-neurente-abweichung).
                    apart = (
                        self.structure_growth[s, 1 : t + 1] - self.structure_scenario[s, 1 : t + 1]
                    )
                    eta = self.number("new_pension_structure_elasticity")
                    new[t] = new[0] + self.number(f"new_pension_trend_{sex}") * t
                    if apart.any():
                        new[t] = min(ceiling[t], new[t] * np.prod(1 + eta * apart))
                else:
                    growth = (
                        self.number("new_pension_structure_elasticity")
                        * self.structure_growth[s, t]
                    )
                    new[t] = min(ceiling[t], new[t - 1] * (1 + growth))
            new = self.changed_new_pension(s, new, ceiling)
            self.new_pension[s] = new
            early_level = early_sum * 1000 / early / minimum_start / new[0]
            if s == MEN:
                early_level_men = early_level
            ageing = self.ageing(counted, summed, sex)
            # Below 65: cut as early drawing in 2025, except what is due at a lower reference age.
            uncut = np.where(self.age_run[s, :65] < self.age_law[s, :65], self.uncut[s, :65], 0)
            level[s, :65] = new * (
                uncut + (1 - uncut) * early_level * self.at_the_rate_of_the_start()
            )
            first_year = np.ones(N)
            with_cut = new  # the new pension below 65 has no factor of the transition cohorts
            part, height = self.uncut[s], np.zeros((111, N))
            if s == WOMEN and self.number("women_take_up_rule"):  # @eq-hoehe-vorbezug-frauen
                height = np.full((111, N), early_level_men)
                height[:65] *= self.at_the_rate_of_the_start()
                height = np.where(
                    self.transition & (self.number("early_withdrawal_transition_start") <= YEARS),
                    self.number("early_pension_level_transition"),
                    height,
                )
                drawn = self.drawn_at_reference_age
                in_new = early_sum * 1000 / minimum_start / new[0]
                height[:, 0] = (in_new - drawn) / (early - drawn)
                part = self.at_reference_age
                level[s, :65] = (new * (part + (1 - part) * height))[:65]
                more = self.number("transition_new_pension_factor")
                first_year = np.where(self.transition[65] & (FIRST < YEARS), more, 1.0)
            new = np.minimum(ceiling, new * first_year)
            self.new_pension[s] = new
            level[s, 65] = new
            for t in range(1, N):
                for a in range(66, 111):
                    level[s, a, t] = min(ceiling[t], level[s, a - 1, t - 1] * ageing[a - 1])
            if self.number("early_cut_by_years_drawn"):
                self.before_the_claiming_age(s, level[s], with_cut, ageing, ceiling, part, height)
            self.under_the_rules_of_the_beginning(s, level[s], ageing, ceiling, first_year)
            self.claimed[s] = part
            if s == MEN:
                level[MEN] = np.minimum(ceiling, level[MEN] * self.later_cut(ageing))
        plain, raised = level, np.zeros((2, 111, N))
        if self.cap_on():
            raised = self.cap_raise(number, level)
            level = np.minimum(ceiling, level * (1 + raised))
        self.number_ch, self.level = number, level
        self.first_day = self.on_first_day(number, plain, raised)
        self.stock = number * level
        self.stock_ch = self.stock.sum(axis=1)

    def under_the_rules_of_the_beginning(
        self,
        s: int,
        level: np.ndarray,
        ageing: np.ndarray,
        ceiling: np.ndarray,
        first_year: np.ndarray,
    ) -> None:
        """Give a cohort that claims the contribution years and credits of the years in which it began (@eq-beginn)."""
        rules, cut = self.new_by_rule, self.cut_of_new
        for born, parts in self.beginnings(s).items():
            if not parts or sum(part for _, part in parts) < 1:
                continue
            last, entry = parts[-1][0], born + 65 - FIRST
            for t in range(max(last, 1), min(born + 110 - FIRST, N - 1) + 1):
                a, at = FIRST + t - born, min(t, entry)
                if at < 1:
                    break  # the pensions of the base year are observed
                own = sum(rules[at, y] * part for y, part in parts)
                if own == rules[at, at]:
                    continue
                pension = min(ceiling[at], own * (1 - cut[at]))
                if a >= 65:
                    pension = min(ceiling[at], pension * first_year[at])
                    for older in range(65, a):
                        pension = min(ceiling[at + older - 64], pension * ageing[older])
                level[a, t] = pension

    def before_the_claiming_age(
        self,
        s: int,
        level: np.ndarray,
        with_cut: np.ndarray,
        ageing: np.ndarray,
        ceiling: np.ndarray,
        claimed: np.ndarray,
        height: np.ndarray,
    ) -> None:
        """Cut what a cohort draws before its claiming age if a reform moves the reference age (@eq-rente-vor-bezugsalter)."""
        run, law, claim = self.age_run[s], self.age_law[s], self.age_claim[s]
        ages = AGES[:, None]
        concerned = (run != law) & ((ages < claim) | (ages < 65))
        concerned &= YEARS[None, :] >= self.reform_starts[s]
        if not concerned.any():
            return
        # Years from the earliest age to the reference age of the law (@eq-jahre-kuerzung).
        usual = np.full((111, N), self.number("early_withdrawal_years"))
        own_rates = np.zeros((111, N), dtype=bool)
        if s == WOMEN and self.number("women_take_up_rule"):
            own_rates = self.transition
            first = self.number("early_withdrawal_transition_first_age")
            usual = np.where(own_rates, law - first, usual)
        moved = self.path("early_withdrawal_minimum_age_shift") * np.maximum(run - law, 0)
        under_reform = self.begins_under_the_reform(s, usual)
        earliest = law - usual + np.where(under_reform, moved, 0)
        years = np.maximum(claim - earliest, 0) + np.maximum(run - claim, 0)
        years = np.where(under_reform, years, usual)
        # The rate of the year in which the early drawing began (@eq-hoehe-vorbezug-satz).
        rate = self.path("early_withdrawal_reduction_rate")
        began = np.maximum(np.arange(N) - np.maximum(ages - earliest, 0), 0)
        whole = np.floor(began).astype(int)
        later = began - whole
        at_start = (1 - later) * rate[whole] + later * rate[np.minimum(whole + 1, N - 1)]
        before_cut = self.men_drawing_early() / (
            1 - rate[0] * self.number("early_withdrawal_years")
        )
        early = before_cut * (1 - at_start * years)
        early = np.where(own_rates, height - self.transition_cut(years, usual, at_start), early)
        # The same cohort without its mean cut.
        uncut = np.tile(self.by_income[s], (111, 1))
        uncut[65:, 0] = level[65:, 0]
        for t in range(1, N):
            uncut[66:, t] = np.minimum(ceiling[t], uncut[65:110, t - 1] * ageing[65:110])
        mean = np.where(ages < 65, with_cut, level)
        mixed = claimed * mean + (1 - claimed) * early * uncut
        level[:] = np.where(concerned, mixed, level)

    def transition_cut(self, years: np.ndarray, usual: np.ndarray, rate: np.ndarray) -> np.ndarray:
        """Return what the women of 1961 to 1969 lose with other years than usual, in new pensions (@eq-kuerzung-uebergang)."""
        today = self.path("early_withdrawal_reduction_rate")[0]
        before_cut = self.men_drawing_early() / (1 - today * self.number("early_withdrawal_years"))
        own_cut = max(before_cut - self.number("early_pension_level_transition"), 0)
        share_of_years = np.clip(years / usual, 0, 1)  # of a window that has become shorter
        return np.where(
            years > usual, before_cut * rate * (years - usual), own_cut * (share_of_years - 1)
        )

    def at_the_rate_of_the_start(self) -> np.ndarray:
        """Return how another rate changes a pension drawn early, ages below 65 [age, year] (@eq-hoehe-vorbezug-satz)."""
        rate, window = (
            self.path("early_withdrawal_reduction_rate"),
            int(self.number("early_withdrawal_years")),
        )
        result = np.ones((65, N))
        if self.number("early_cut_by_years_drawn"):
            for a in range(65):
                for t in range(N):
                    began = max(t - max(a - (65 - window), 0), 0)
                    result[a, t] = (1 - rate[began] * window) / (1 - rate[0] * window)
        return result

    def later_cut(self, ageing: np.ndarray) -> np.ndarray:
        """Return the factor [age, year] by which the cuts of the husbands come later (@eq-plafond-verschiebung)."""
        last = int(self.number("couple_cut_men_last_age"))
        at_entry = self.number("widowed_rise_men_at_entry")
        log_kept = [0.0]
        for a in range(110):
            if a < 65:
                younger = self.number("couple_cut_men_ratio_younger") ** max(63 - a, 0)
                cut = self.number("couple_cut_men_before_entry") * younger
            elif a < last:
                rise = at_entry + (ageing[last] - 1 - at_entry) * (a - 65) / (last - 65)
                cut = max(1 + rise - ageing[a], 0.0)
            else:
                cut = 0.0
            log_kept.append(log_kept[-1] + np.log(1 - cut))
        # From which age women draw at the end of the year: the youngest cohort that has begun.
        begins = np.array(
            [
                next(
                    max(self.age_claim[WOMEN, a, t], a)
                    for a in AGES
                    if self.age_claim[WOMEN, a, t] < a + 1
                )
                for t in range(N)
            ]
        )
        shift = self.path("couple_cut_follows_wife") * (begins - 64)

        # What a higher ceiling undoes cannot come later: for new pensions only from their first year on.
        lifted = self.cut_undone()
        only_new = self.number("couple_cap_new_pensions_only")
        of_cohort = self.by_beginning(MEN, lifted, self.claimed[MEN]) if only_new else None

        def kept(age: float) -> float:
            return float(np.interp(age, AGES, log_kept))

        factor = np.ones((111, N))
        for t in range(1, N):
            for a in AGES:
                first = int(a) if a < 65 else max(int(a) - t, 65)
                undone = lifted[t] if of_cohort is None else of_cohort[a, t]
                factor[a, t] = np.exp(
                    (1 - undone)
                    * (
                        kept(float(a - shift[t]))
                        - kept(float(a))
                        + kept(first)
                        - kept(first - shift[0])
                    )
                )
        return factor

    def ageing(self, counted: dict, summed: dict, sex: str) -> np.ndarray:
        """Return the factor by which a pension changes from one age to the next."""
        factors = np.ones(111)
        means = {y: by_age(summed["actual", sex, y])[:101] for y in (2021, 2022, 2023, 2024)}
        for y in means:
            means[y] = means[y][65:] / by_age(counted["actual", sex, y])[65:101]
        factors[65:100] = (
            means[2022][1:] / means[2021][:-1] + means[2024][1:] / means[2023][:-1]
        ) / 2
        return factors

    def changed_new_pension(self, s: int, new: np.ndarray, ceiling: np.ndarray) -> np.ndarray:
        """Apply the levers on the new pension: contribution years, credits, cut for early drawing (in this order)."""
        share = self.early_rate_of(s) / self.quota[s][1]
        # Cut by the years drawn before the reference age (@eq-kuerzung); a new rate only for new early drawing.
        rate, window = (
            self.path("early_withdrawal_reduction_rate"),
            self.number("early_withdrawal_years"),
        )
        share *= self.men_drawing_early() / (1 - rate[0] * window)
        before = np.r_[rate[0], rate[:-1]]
        for t in range(1, N):  # after a fall: the rate of the year before the cohort claims
            parts = self.beginnings(s)[int(YEARS[t]) - 65] if self.age_run[s, 65, t] < 65 else []
            if parts:
                before[t] = sum(rate[max(y - 1, 0)] * part for y, part in parts)
        if s == WOMEN:
            last = self.number("early_withdrawal_transition_last_cohort")
            before = np.where(last + 65 >= YEARS, rate[0], before)
        everybody = self.age_run[s, 65] - self.age_claim[s, 65]
        early = np.full(N, self.early_rate_of(s) / self.quota[s][1])  # of the pensioners
        later = self.begins_later[s, 65]
        years = window + np.where(later, self.window_change[s, 65], 0)
        fallen = self.age_run[s, 65] < self.age_law[s, 65]
        years = np.where(fallen, self.years_drawn_early(s, self.age_law[s, 65] - window), years)
        cut = share * (before * years - rate[0] * window)
        if s == WOMEN and self.number("women_take_up_rule"):
            # The cohorts 1961 to 1969 draw early more often and have cuts of their own (@eq-kuerzung-uebergang).
            law, first = self.age_law[s, 65], self.number("early_withdrawal_transition_first_age")
            usual = law - first
            moved = self.path("early_withdrawal_minimum_age_shift") * (self.age_run[s, 65] - law)
            moved = np.maximum(moved, 0)
            own_window = np.where(self.transition, self.age_law[s] - first, window)
            later = self.begins_under_the_reform(s, own_window)[65]
            years = np.maximum(self.age_claim[s, 65] - (law - usual + moved), 0)
            years = np.where(fallen, self.years_drawn_early(s, np.full(N, first)), years)
            many = self.path("early_withdrawal_rate_transition") / self.quota[s][1]
            early = np.where(self.transition[65], many, early)
            ordinary = np.r_[rate[0], rate[:-1]]  # a year more costs the ordinary rate
            own_cut = early * np.where(later, self.transition_cut(years, usual, ordinary), 0)
            cut = np.where(self.transition[65], own_cut, cut)
        # Who drew early before the reform keeps the old cut, so only the others are cut for claiming too early.
        cut = cut + rate * everybody * np.where(later, 1, 1 - early)
        undone = self.cut_undone()  # @eq-gutschriften-plafond
        size = (
            self.number("credit_effect_new_pension") + self.number("credit_effect_capped") * undone
        )
        # The rows are the cohorts by the year in which they are 65, the columns the years whose rules hold.
        credit = size * (self.path("credit_effect_factor") * self.fertility_effect()[:, None] - 1)
        credit[0] = 0
        credit /= 1 + undone * self.capped_share(s) * self.number("couple_cap_mean_cut")
        with_years = new[:, None] * self.years_factor(s)
        self.new_by_rule = np.where(
            credit != 0, np.minimum(ceiling[:, None], with_years + credit), with_years
        )
        self.cut_of_new = cut
        credited = np.diagonal(self.new_by_rule).copy()
        self.by_income[s] = (
            credited  # a children's pension is a share of this one (@eq-kinder-treiber)
        )
        return np.minimum(ceiling, credited * (1 - cut))

    def years_drawn_early(self, s: int, first: np.ndarray) -> np.ndarray:
        """Return how many years a cohort, by the year in which it is 65, draws early from its first age on (@eq-rueckgabe)."""
        years = np.zeros(N)
        for t in range(1, N):
            for a in range(55, 65):
                then = t - (65 - a)
                claims = self.age_claim[s, a, then] if then >= 0 else self.age_law[s, 65, t]
                may, claimed = np.clip(a + 1 - np.array([first[t], claims]), 0, 1)
                years[t] += max(may - claimed, 0)  # nobody draws early once all may claim
        return years

    def men_drawing_early(self) -> float:
        """Return the pension of the men below 65 against that at 65, December 2025."""
        early = self.number("old_age_pension_sum_early_men") * 1000
        count = table("benefits/old_age_pensions_switzerland")["actual", "men", 2025][65]
        amount = table("benefits/old_age_pension_sums_switzerland")["actual", "men", 2025][65]
        return early / self.number("old_age_pensions_early_men") / (amount * 1000 / count)

    def years_factor(self, s: int) -> np.ndarray:
        """Return the change of the new pension through the contribution years [cohort, year of the rule] (@eq-beitragsjahre)."""
        needed, earlier = (
            self.path("full_pension_contribution_years"),
            self.path("contribution_years_earlier"),
        )
        first = self.number("contribution_count_first_age")
        possible = self.age_run[s, 65] - first
        # The year that counts earlier exists for a cohort once it has paid it, at first - 1 years of age.
        since = int(65 - first + 1)
        possible = possible + np.array([earlier[t - since] if t >= since else 0 for t in range(N)])
        have = np.minimum(possible[:, None], needed)
        upper = np.where(needed > needed[0], have / needed, 1.0)
        filled = self.path("youth_years_fill_share")
        return np.where(upper < 1, 1 - (1 - filled) * (1 - upper), upper)

    def fertility_effect(self) -> np.ndarray:
        """Return how the years with credits follow the fertility rate (@eq-gutschriften-geburten)."""
        entry = self.file["total_fertility_rate"]
        own = self.path("total_fertility_rate")
        kept, self.overrides = self.overrides, {}
        scenario = self.path("total_fertility_rate")
        self.overrides = kept
        if np.array_equal(own, scenario):
            return np.ones(N)
        assert entry["horizon"] < LAST
        profile = self.in_time("demography/fertility_rates", self.scenario, "women", True)[:, 0]
        effect = np.ones(N)
        for t, year in enumerate(YEARS):
            at_birth = np.clip(year - 65 + AGES - FIRST, 0, None)
            reached = np.minimum(at_birth, N - 1)
            gap = np.where(year - 65 + AGES >= FIRST, own[reached] - scenario[reached], 0.0)
            effect[t] += (
                self.number("credit_fertility_elasticity")
                * np.sum(profile * gap)
                / np.sum(profile * scenario[reached])
            )
        return effect

    def free_income(self, growth: np.ndarray) -> np.ndarray:
        """Return the income free of contributions per working pensioner [sex, year] (@eq-freibetrag-mittel)."""
        limit = self.path("pensioner_allowance")
        below = self.number("pensioner_income_below_allowance_share")
        mean, start = (
            self.number("pensioner_income_mean"),
            self.number("pensioner_income_threshold"),
        )
        result = np.zeros((2, N))
        for s in (MEN, WOMEN):
            for t in range(N):
                if below == 0 or limit[t] == 0:
                    result[s, t] = limit[t]
                    continue
                z = NormalDist().inv_cdf(below)
                spread = z + math.sqrt(z * z + 2 * math.log(mean / start))
                incomes = NormalDist(math.log(start) - z * spread, spread)  # of the logarithm
                bound = math.log(limit[t] / growth[s, t])
                moved = NormalDist(incomes.mean + spread**2, spread)  # weighted with the income
                result[s, t] = growth[s, t] * mean * moved.cdf(bound) + limit[t] * (
                    1 - incomes.cdf(bound)
                )
        return result

    def early_rate_of(self, s: int) -> float:
        """Return the share of early withdrawal of a sex."""
        if s == WOMEN and self.number("women_take_up_rule"):
            return self.number("early_withdrawal_rate_women")
        men = self.number("old_age_pensions_early_men") / self.people[MEN, 63:65, 0].sum()
        ratio = self.number("early_withdrawals_cohort_women") / self.number(
            "early_withdrawals_cohort_men"
        )
        return men if s == MEN else men * ratio

    def cap_on(self) -> bool:
        """Return whether the ceiling for couples differs from today's law."""
        return bool(np.any(self.path("couple_pension_cap_factor") != 1.5))

    def cut_undone(self) -> np.ndarray:
        """Return the part of the cut through the ceiling for couples that a higher one undoes (@eq-plafond-form)."""
        x = (self.path("couple_pension_cap_factor") - 1.5) / 0.5
        return 1 - (1 - x) ** self.number("couple_cap_form")

    def capped_share(self, s: int) -> np.ndarray:
        """Return the share of the pensions of a sex that are cut by the ceiling for couples."""
        after = np.minimum(YEARS, self.number("pension_trend_last_year")) - FIRST
        start = self.number(f"couple_cap_share_{SEXES[s]}")
        return start + self.number(f"couple_cap_share_trend_{SEXES[s]}") * after

    def cap_raise(self, number: np.ndarray, level: np.ndarray) -> np.ndarray:
        """Return by how much a higher ceiling for couples raises the mean pension (@eq-plafond-anhebung)."""
        lifted = self.cut_undone()
        raised = np.empty((2, 111, N))
        for s in (MEN, WOMEN):
            share = self.capped_share(s)
            everybody = lifted * share * self.number("couple_cap_mean_cut")
            raised[s] = everybody
            if self.number("couple_cap_new_pensions_only"):  # @eq-plafond-neue-renten
                stock = number[s] * level[s]
                drawn = np.maximum(AGES - 65, 0)
                weight = np.exp(-self.number("couple_cap_age_decline") * drawn)
                mean = (stock * weight[:, None]).sum(axis=0) / stock.sum(axis=0)
                at_start = self.by_beginning(s, lifted, self.claimed[s])
                for t in range(N):
                    raised[s, :, t] = (
                        at_start[:, t]
                        * share[t]
                        * self.number("couple_cap_mean_cut")
                        * weight
                        / mean[t]
                    )
        return raised

    def for_comparison(self) -> Sheet:
        """Return the sheet in which everybody migrates as in the scenario (@eq-vergleichslauf), or itself."""

        def set_here(names: tuple[str, ...]) -> set[str]:
            return {
                name
                for name in self.overrides
                if name in names or self.file[name].get("continues") in names
            }

        migration = ("immigration", "emigration")
        others = ("total_fertility_rate", "sex_ratio_at_birth", "mortality_decline_scale")
        lives = ("life_expectancy_at_birth_men", "life_expectancy_at_birth_women")
        if self.multiple is not None or not set_here(migration + others + lives):
            return self
        moved = set_here(migration)
        kept = {name: value for name, value in self.overrides.items() if name not in moved}
        rates = Sheet(self.scenario).times_the_rates
        return Sheet(self.scenario, rates, **kept)

    def years_longer(self, s: int, t: int) -> np.ndarray:
        """Return by how many years another reference age makes the working life of each cohort longer, by its age in year t."""
        at_65 = np.array([min(max(t + 65 - int(a), 0), N - 1) for a in AGES])
        return self.age_run[s, 65, at_65] - self.age_law[s, 65, at_65]

    def years_of_migrants(self, scenario: Sheet) -> np.ndarray:
        """Return the contribution years of who migrates in addition, in mean pensions (@eq-beitragsjahre-wanderung)."""
        more = (self.emigrants - scenario.emigrants) - (self.immigrants - scenario.immigrants)
        result = np.zeros((2, N))
        for s in (MEN, WOMEN):
            stock = np.zeros(111)
            for t in range(1, N):
                older = np.r_[0.0, stock[:-1]]
                older[110] += stock[110]
                died = self.q[s, :, t]
                longer = self.years_longer(s, t)
                full = self.number("full_pension_contribution_years") + longer
                missing = np.minimum(np.maximum(65 + longer - AGES, 0), full)
                paid = 1 - missing / (self.number("resident_contribution_years") + longer)
                stock = older * (1 - died) + paid * more[s, :, t] * (1 - died / 2)
                result[s, t] = np.sum(stock * self.quotas[s, :, t] * self.level[s, :, t])
        return result

    def with_current_law(self) -> Sheet:
        """Return the sheet with the reference ages of current law, or itself."""
        ages = ("reference_age_men", "reference_age_women", "early_withdrawal_minimum_age_shift")
        kept = {name: value for name, value in self.overrides.items() if name not in ages}
        same = len(kept) == len(self.overrides)
        return self if same else Sheet(self.scenario, self.multiple, **kept)

    def births_of(self, s: int, t: int) -> np.ndarray:
        """Return the births of a year by age of the father or the mother; year 0 is the base year."""
        year = max(FIRST + t, 1991)
        by_mother = self.people[WOMEN, :, max(t, 0)] * self.fertility[:, max(t, 0)]
        if t > 0:
            weight = self.people[MEN, :, t] * self.rate_of_fathers() if s == MEN else by_mother
            return self.people[:, 0, t].sum() * weight / weight.sum()
        if s == MEN:
            counted = by_age(table("benefits/births_by_age_of_father")["actual", "men", year])
            married = year <= self.number("births_of_fathers_married_last_year")
            return counted * (self.number("births_all_per_married_birth") if married else 1)
        result = np.zeros(111)
        for group, number in table("benefits/births_by_age_of_mother")[
            "actual", "women", year
        ].items():
            inside = np.where(group == AGES // 5, by_mother, 0)
            result += number * inside / inside.sum()
        return result

    def rate_of_fathers(self) -> np.ndarray:
        """Return the births per man by age, mean of the last years up to the base year."""
        years = range(FIRST + 1 - int(self.number("births_of_fathers_mean_years")), FIRST + 1)
        born = table("benefits/births_by_age_of_father")
        men = table("demography/population_observed")
        numbers = sum(by_age(born["actual", "men", year]) for year in years)
        persons = sum(by_age(men["actual", "men", year]) for year in years)
        return np.where(numbers > 0, numbers / np.where(persons > 0, persons, 1), 0)

    def children(self, reference_age: np.ndarray, limit: np.ndarray) -> np.ndarray:
        """Return the children with a claim per year (@eq-kinder-bestand, @eq-kinder-anspruch)."""
        ages = int(np.ceil(limit.max()))
        adult = self.number("child_pension_education_age")
        first, less = self.number("education_share_at_18"), self.number("education_share_decline")
        result = np.zeros(N)
        for s in (MEN, WOMEN):
            births = np.array([self.births_of(s, t) for t in range(1 - ages, N)]).T
            reached = np.clip(AGES[:, None] - reference_age[s] + 1, 0, 1)
            alive = np.ones((111, N))
            for k in range(ages):  # a parent aged a had the child at the age a - k
                share = first * (1 - less) ** (k - adult) if k >= adult else 1.0
                born, dying = np.zeros((2, 111, N))
                born[k:] = births[: 111 - k, ages - 1 - k : ages - 1 - k + N]
                dying[k:] = self.q[s][: 111 - k, np.maximum(np.arange(N) - k, 0)]
                result += share * np.clip(limit - k, 0, 1) * (reached * alive * born).sum(axis=0)
                alive *= 1 - dying
        return result

    def claims_abroad(self, scenario: Sheet) -> np.ndarray:
        """Return the pensions of the additional emigrants in minimum pensions (@eq-renten-ausgewanderte), [sex, year]."""
        years = np.maximum(AGES - self.number("contribution_count_first_age"), 0)
        more = self.emigrants - scenario.emigrants
        result = np.zeros((2, N))
        for s in (MEN, WOMEN):
            stock = np.zeros(111)
            for t in range(1, N):
                older = np.r_[0.0, stock[:-1]]
                older[110] += stock[110]
                full = self.number("full_pension_contribution_years") + self.years_longer(s, t)
                claim = np.minimum(years, full) / full  # @eq-anspruch-ausgewanderte
                claim = self.number("emigrant_claim_share") * claim
                stock = older * (1 - self.q[s, :, t]) + claim * more[s, :, t] * (
                    1 - self.q[s, :, t] / 2
                )
                result[s, t] = np.sum(stock * self.quotas[s, :, t] * self.level[s, :, t])
        return result

    def other_benefits(self) -> None:
        """Pensions abroad, survivors, 13th pension, supplement, helplessness allowance, other expenditure."""
        minimum_start = self.minimum[0]
        trend_end = int(self.number("pension_trend_last_year"))
        after = np.minimum(YEARS, trend_end) - FIRST
        lag = int(self.number("commuter_pension_lag"))
        commuters, employed = (
            table("benefits/cross_border_commuters_observed"),
            table("benefits/employed_persons_observed"),
        )

        def observed(year: int) -> float:
            above = sum(commuters["actual", sex, year][0] for sex in SEXES)
            return above / sum(employed["actual", sex, year][0] for sex in SEXES)

        scenario = self.for_comparison()

        def share(year: int) -> float:
            if year >= FIRST:
                return float(scenario.commuter_share[year - FIRST])
            return observed(year) / observed(FIRST) * float(scenario.commuter_share[0])

        extra = np.array(
            [share(int(y) - lag) - share(trend_end - lag) if y > trend_end else 0.0 for y in YEARS]
        )
        count_ch = scenario.number_ch.sum(axis=1)
        stock_ch = (scenario.number_ch * self.level).sum(axis=1)
        ratio, count_ratio = np.empty((2, N)), np.empty((2, N))
        for s, sex in enumerate(SEXES):
            start = (
                self.number(f"old_age_pension_sum_abroad_{sex}")
                * 1000
                / minimum_start
                / stock_ch[s, 0]
            )
            ratio[s] = start + self.number(f"abroad_pension_ratio_trend_{sex}") * after + extra
            start = self.number(f"old_age_pensions_abroad_{sex}") / count_ch[s, 0]
            count_ratio[s] = (
                start + self.number(f"abroad_pension_count_ratio_trend_{sex}") * after + extra
            )
        self.stock_abroad = stock_ch * ratio
        self.stock_migration = np.zeros((2, N))
        count_abroad = count_ch * count_ratio
        if scenario is not self:
            claims = self.claims_abroad(scenario)
            count_abroad *= 1 + claims / self.stock_abroad
            self.stock_abroad += claims
            count_ch = self.number_ch.sum(axis=1)
            ratio = self.stock_abroad / self.stock_ch
            self.stock_migration = self.years_of_migrants(scenario) - claims
        self.count_abroad, self.count_ch = count_abroad, count_ch

        # Survivors, in minimum pensions (@eq-treiber-hinterlassene, @eq-witwer-egmr).
        expected = self.q * self.people
        adult = AGES[:, None] >= self.path("contribution_first_age")

        def deaths_below(ages: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
            """Return the deaths below the reference age of the survivor and the death rate from it on [sex, year]."""
            under, over = np.empty((2, N)), np.empty((2, N))
            for s in (MEN, WOMEN):
                weight = np.clip(ages[1 - s] - AGES[:, None], 0, 1)
                under[s] = (expected[s] * weight * adult).sum(axis=0)
                older = (self.people[s] * (1 - weight)).sum(axis=0)
                over[s] = (expected[s] * (1 - weight)).sum(axis=0) / older
            return under, over

        below, rate_above = deaths_below(self.age_run)
        below_then, rate_then = deaths_below(self.first_day_of(self.age_run))
        orphan_age = self.number("orphan_driver_age_limit")
        orphans = (expected * adult)[:, orphan_age > AGES].sum(axis=(0, 1))
        # Children's pensions (@eq-kinder-treiber): in Switzerland the children with a claim, abroad the
        # pensions under current law times the share below 25, and the effect of a reform in Switzerland.
        limit = line(self.raw("child_pension_age_limit"))
        law = self.with_current_law()
        entitled = self.children(self.age_run, limit)
        entitled_law = self.children(self.age_law, np.full(N, limit[0]))
        count_law = count_abroad * law.number_ch.sum(axis=1) / count_ch
        young = self.people[:, limit[0] > AGES].sum(axis=(0, 1)) / self.people.sum(axis=(0, 1))
        abroad = count_law.sum(axis=0) * young * entitled / entitled_law
        follows = self.number("child_pension_follows_new_pension")
        per_child = 1 + follows * (self.by_income[MEN] / self.by_income[MEN, 0] - 1)

        def start_of(name: str) -> float:
            return self.number(name) * 1000 / minimum_start

        def scaled(start: float, driver: np.ndarray) -> np.ndarray:
            return start * driver / driver[0]

        level_ch = self.number("widower_level_before_ruling_switzerland") * 1000
        level_abroad = self.number("widower_level_before_ruling_abroad") * 1000
        additional = np.empty(N)
        additional[0] = (
            start_of("widower_pension_sum_switzerland_start")
            + start_of("widower_pension_sum_abroad_start")
            - level_ch
            - level_abroad
        )
        for t in range(1, N):
            additional[t] = additional[t - 1] * (
                1 - self.number("widower_ruling_exit_rate")
            ) + self.number("widower_ruling_inflow") * 1000 * (below[WOMEN, t] / below[WOMEN, 0])
        children = per_child * (
            scaled(start_of("child_pension_sum_switzerland_start"), entitled)
            + scaled(start_of("child_pension_sum_abroad_start"), abroad)
        )
        next_limit = np.r_[limit[1:], limit[-1]]
        stays = self.children(self.first_day_of(self.age_run), next_limit)[:-1] / entitled[:-1]
        in_switzerland = np.array(
            [
                scaled(start_of("widow_pension_sum_switzerland_start"), below[MEN]),
                scaled(level_ch, below[WOMEN]),
            ]
        )
        elsewhere = np.array(
            [
                scaled(
                    start_of("widow_pension_sum_abroad_start"), count_abroad[MEN] * rate_above[MEN]
                ),
                scaled(level_abroad, count_abroad[WOMEN] * rate_above[WOMEN]),
            ]
        )
        # On 1 January a lower reference age holds at once: widows' and widowers' pensions end there, children's begin.
        more = (in_switzerland * (below_then / below - 1))[:, :-1]
        rate_ratio = (rate_then / rate_above)[:, :-1]
        more += elsewhere[:, :-1] * (self.first_day_number[:, 1:] * rate_ratio - 1)
        more = more.sum(axis=0) + children[:-1] * (stays - 1)
        self.survivors = (
            in_switzerland.sum(axis=0)
            + elsewhere.sum(axis=0)
            + additional
            + scaled(start_of("orphan_pension_sum_start"), orphans)
            + children
            + start_of("spouse_supplement_sum_start")
            * (1 - self.number("spouse_supplement_decline")) ** (YEARS - FIRST)
        )

        # A year: twelve monthly pensions of the mean of 1 January and December, calibrated on 2025 (@eq-rentensumme).
        calibration = self.number("pension_calibration")
        december = self.stock_ch + self.stock_abroad + self.stock_migration
        old_age = self.mean_of_ends(
            december.sum(axis=0),
            np.array(self.pensions_2024(0, 1)),
            (december[:, :-1] * self.first_day[:, 1:]).sum(axis=0),
        )
        others = self.mean_of_ends(
            self.survivors,
            np.array(self.pensions_2024(*range(2, 9))),
            self.survivors[:-1] + more,
        )
        self.old_age = calibration * 12 * self.minimum * old_age / 1e6
        self.supplement = self.transition_supplement(ratio[WOMEN, 0])
        self.ordinary = calibration * 12 * self.minimum * (old_age + others) / 1e6 + self.supplement

        # 13th old-age pension (@eq-13-altersrente).
        lost = np.zeros(N)
        for t in range(1, N):
            for s in (MEN, WOMEN):
                before = self.stock[s, :, t - 1] * (1 + ratio[s, t - 1])
                dying = np.sum(self.q[s, 1:, t] * before[:-1]) + self.q[s, 110, t] * before[110]
                lost[t] += calibration * 5.5 * self.minimum[t] * dying / 1e6
        self.thirteenth = self.path("thirteenth_pension_twelfths") / 12 * (self.old_age - lost)

        # Helplessness allowance and other expenditure (@eq-hilflosenentschaedigung).
        sums = table("benefits/helplessness_allowance_sums")
        need = np.zeros(N)
        for s, sex in enumerate(SEXES):
            for group, amount in sums["actual", sex, 2025].items():
                ages = slice(group * 5, group * 5 + 5 if group < 20 else 111)
                people = self.people[s, ages].sum(axis=0)
                counted = table("demography/population_before_start")["actual", sex, 2024]
                oldest = self.people[s, 99:, 0] / self.people[s, 99:, 0].sum()
                at_2024 = np.r_[[counted[a] for a in range(99)], counted[99] * oldest]
                need += amount * self.mean_of_ends(people, at_2024[ages].sum()) / people[0]
        self.helplessness = (
            self.number("helplessness_allowance_start")
            * self.minimum
            / minimum_start
            * need
            / need[0]
        )
        other = (
            self.number("expenditure_start")
            - self.number("ordinary_pensions_start")
            - self.number("helplessness_allowance_start")
        )
        self.other_expenditure = other * self.ordinary / self.ordinary[0]

    def transition_supplement(self, abroad: float) -> np.ndarray:
        """Return the supplement of the transition generation (@eq-rentenzuschlag)."""
        share = line(self.raw("transition_supplement_share"), np.arange(2025, 2025 + 250))
        weighted = np.zeros(N)
        for t in range(N):
            for a in AGES:
                cohort = YEARS[t] - a
                if 1961 <= cohort <= 1969:
                    drawing = self.number_ch[WOMEN, a, t] - (
                        self.number("transition_supplement_early_share") * self.people[WOMEN, a, t]
                    )
                    weighted[t] += share[cohort + 65 - 2025] * max(drawing, 0)
        average = (np.r_[0.0, weighted[:-1]] + weighted) / 2
        monthly = self.number("transition_supplement_mean") * self.number(
            "transition_supplement_contribution_ratio"
        )
        return 12 * monthly * (1 + abroad) * average / 1e6

    # -- E pots -------------------------------------------------------------------------------------------------------

    def pots(self) -> None:
        """Capital per birth and solidarity fund (@eq-kap-einzahlung to @eq-sol-dauerhaft)."""
        self.expenditure = (
            self.ordinary + self.thirteenth + self.helplessness + self.other_expenditure
        )
        self.deposits = {}
        self.outside_federal_base = np.zeros(N)
        self.relief = np.zeros(N)
        for name in ("birth_capital", "solidarity_fund"):
            start = int(self.number(f"{name}_start_year"))
            amount = self.number(f"{name}_amount") * np.where(start <= YEARS, 1.0, 0.0)
            if self.number(f"{name}_price_indexed"):
                amount = amount * self.price / self.price[start - FIRST]
            deposit = amount * self.births.sum(axis=0) / 1e6
            self.deposits[name] = deposit
            if self.number(f"{name}_financed_by_ahv") == 1:  # 0 and 2: outside the AHV
                self.expenditure = self.expenditure + deposit
                if not self.number(f"{name}_in_federal_base"):
                    self.outside_federal_base = self.outside_federal_base + deposit
        if self.number("birth_capital_amount"):
            self.birth_capital()
        self.solidarity_fund()

    def real_return(self, name: str) -> float:
        """Return the real return of a pot (@eq-kap-rendite)."""
        nominal, inflation = self.number(f"{name}_nominal_return"), self.number(f"{name}_inflation")
        return (1 + nominal) / (1 + inflation) - 1 - self.number(f"{name}_cost_rate")

    def birth_capital(self) -> None:
        """Pension from the capital per birth and what the AHV saves (@eq-kap-rente, @eq-kap-entlastung)."""
        real = self.real_return("birth_capital")
        far = LAST + 111
        inflation = np.r_[self.inflation, np.full(far - LAST, self.inflation[-1])]
        price = np.r_[self.price, self.price[-1] * np.cumprod(1 + inflation[N:])]
        nominal = (1 + real) * (1 + inflation) - 1
        start = int(self.number("birth_capital_start_year"))
        shift = int(self.number("birth_capital_payout_shift"))
        self.capital = np.zeros(N)
        self.pot_pension = np.zeros(N)
        mean = np.zeros((2, N))
        for s in (MEN, WOMEN):
            old_age_mean = self.stock_ch[s] / self.count_ch[s]
            mean[s] = old_age_mean * self.minimum * 12 * self.number("pension_calibration")
            mean[s] *= 1 + self.path("thirteenth_pension_twelfths") / 12
        for cohort in range(start, LAST + 1):
            amount = self.number("birth_capital_amount")
            if self.number("birth_capital_price_indexed"):
                amount *= self.price[cohort - FIRST] / self.price[start - FIRST]
            for s, sex in enumerate(SEXES):
                born = self.births[s, cohort - FIRST]
                alive, alive_by_year = born, {}
                for year in range(
                    cohort, far + 1
                ):  # the open class dies with its own rate every year
                    alive *= 1 - self.q[s, min(year - cohort, 110), min(year, LAST) - FIRST]
                    alive_by_year[year] = alive
                ages = line(self.raw(f"reference_age_{sex}"), np.array([min(cohort + 65, LAST)]))
                retired = int(np.ceil(cohort + ages[0]))
                first = retired + shift  # the pot may pay before or after the reference age
                capital = amount * born * (1 + nominal[cohort - FIRST] / 2)
                self.capital[cohort - FIRST] += capital / 1e6
                for year in range(cohort + 1, first):
                    capital *= 1 + nominal[year - FIRST]
                    if year <= LAST:
                        self.capital[year - FIRST] += capital / 1e6
                discount, value = 1.0, 0.0
                for year in range(first, far + 1):
                    i = year - FIRST
                    discount /= 1 + nominal[i]
                    value += alive_by_year[year] * price[i] * discount * (1 + nominal[i] / 2)
                pension = capital / value
                for year in range(first, LAST + 1):
                    i = year - FIRST
                    paid = pension * alive_by_year[year] * price[i]
                    capital = capital * (1 + nominal[i]) - paid * (1 + nominal[i] / 2)
                    self.capital[i] += capital / 1e6
                    self.pot_pension[i] += paid / 1e6
                    if year >= retired:
                        drawing = alive_by_year[year]
                        if self.number("amounts_from_two_year_ends"):
                            before = alive_by_year[year - 1] if year > retired else 0
                            drawing = (drawing + before) / 2
                        self.relief[i] += drawing * min(pension * price[i], mean[s, i]) / 1e6
        self.expenditure = self.expenditure - self.relief

    def solidarity_fund(self) -> None:
        """Supplementary benefits and the common pot that pays them (@eq-el-kosten, @eq-sol-fonds)."""
        cases = self.number("el_ahv_take_up_rate") * self.count_ch.sum(axis=0)
        growth = (1 + self.number("el_ahv_real_cost_growth")) ** (YEARS - FIRST)
        per_case = self.number("el_ahv_cost_per_case_start") * self.index / self.index[0] * growth
        number = self.count_ch  # the amount of a year follows the mean number of its pensions
        counted = table("benefits/old_age_pension_counts")
        before = np.array([counted["actual", sex, 2024][0] for sex in SEXES])
        opening = number[:, :-1] * self.first_day_number[:, 1:]
        ratio = self.mean_of_ends(number, before, opening).sum(axis=0) / number.sum(axis=0)
        self.supplementary = cases * per_case * ratio / ratio[0] / 1e6
        nominal = (1 + self.real_return("solidarity_fund")) * (1 + self.inflation) - 1
        deposit = self.deposits["solidarity_fund"]
        first = self.number("solidarity_fund_start_year")
        first += self.number("solidarity_fund_payout_after_years")
        self.pot, self.pot_payout = np.zeros(N), np.zeros(N)
        for t in range(1, N):
            half = 1 + nominal[t] / 2
            before = self.pot[t - 1] * (1 + nominal[t]) + deposit[t] * half
            if YEARS[t] >= first:
                lasting = self.number("solidarity_fund_lasting_payout")
                keep = self.pot[t - 1] * self.price[t] / self.price[t - 1] if lasting else 0.0
                wish = self.number("solidarity_fund_payout_share") * self.supplementary[t]
                self.pot_payout[t] = max(min(wish, (before - keep) / half), 0.0)
            self.pot[t] = before - self.pot_payout[t] * half

    # -- D finance ----------------------------------------------------------------------------------------------------

    def finance(self) -> None:
        """Revenue, result, fund (@eq-einnahmen to @eq-fonds)."""
        growth = self.income / np.r_[self.income[0], self.income[:-1]]
        self.federal = self.path("federal_contribution_rate") * (
            self.expenditure - self.outside_federal_base
        )
        points, demography = (
            self.path("vat_ahv_standard_rate_points"),
            self.path("vat_demography_points"),
        )
        levied = self.number("vat_levied_until") >= YEARS
        points, demography = points * levied, demography * levied
        quarter = self.number("vat_first_year_share")

        def received(values: np.ndarray) -> np.ndarray:
            return quarter * values + (1 - quarter) * np.r_[values[0], values[:-1]]

        ahv = (
            self.path("vat_demography_point_ahv_share") * received(demography)
            + received(points)
            - received(demography)
        )
        link, real = self.number("vat_income_link_year"), self.path("vat_real_growth")
        self.vat_point = np.empty(N)
        self.vat_point[0] = self.number("vat_revenue_ahv_start") / ahv[0]
        for t in range(1, N):
            if YEARS[t] < link:
                step = (1 + real[t]) * (1 + self.inflation[t])
            else:
                step = growth[t] * (1 + self.number("vat_income_ratio_trend"))
            self.vat_point[t] = self.vat_point[t - 1] * step
        self.vat = self.vat_point * ahv
        fixed = np.cumprod(
            np.where(self.number("other_revenue_income_link_year") <= YEARS, growth, 1.0)
        )
        self.casino = self.number("casino_levy_start") * fixed
        self.other_revenue = self.number("other_revenue_start") * fixed
        self.revenue = (
            self.contributions + self.federal + self.vat + self.casino + self.other_revenue
        )
        self.result = self.revenue - self.expenditure

        own = (1 + self.path("fund_real_return")) * (1 + self.inflation) - 1
        debt = (1 + self.path("fund_debt_real_interest")) * (1 + self.inflation) - 1
        repayment = self.path("iv_debt_repayment")
        paid_by_iv, tied = (
            self.path("iv_debt_interest"),
            self.path("fund_tied_up_contribution_share"),
        )
        costs = self.path("fund_cost_rate")
        self.fund, self.investment = np.empty(N), np.zeros(N)
        self.fund[0] = self.number("fund_start")
        iv_debt = self.number("iv_debt_to_ahv")
        for t in range(1, N):
            wealth = self.fund[t - 1] - iv_debt
            capital = wealth - tied[t] * self.contributions[t - 1] + self.result[t] / 2
            self.investment[t] = (
                (own[t] if capital >= 0 else debt[t]) * capital
                - costs[t] * max(wealth, 0)
                + paid_by_iv[t] * iv_debt
            )
            self.fund[t] = self.fund[t - 1] + self.result[t] + self.investment[t]
            iv_debt = max(iv_debt - repayment[t], 0)
        self.fund_ratio = 100 * self.fund / self.expenditure


def life_expectancy(q: np.ndarray, age: int = 0) -> float:
    """Return the remaining life expectancy at an age (@eq-ueberlebende, @eq-restlebenserwartung)."""
    begin = np.r_[1.0, np.cumprod(1 - q[age:])]
    alive = (begin[:-1] + begin[1:]) / 2
    if age == 0:
        alive[0] = 1.0
    last = q[110]
    return float(
        (np.sum((alive[:-1] + alive[1:]) / 2) + alive[-1] * (2 - last) / (2 * last)) / alive[0]
    )
