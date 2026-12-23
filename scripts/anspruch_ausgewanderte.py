r"""Derive the claim that emigrants take with them, :math:`\lambda` (decision C-6.5).

Rule, fixed before the effect on the fund was known: An emigrant of age :math:`a` could have paid
contributions in :math:`k(a) = \min(\max(a - a^{Z}, 0), N_0)` years. :math:`\lambda` is the share of
these years that later turns up as a pension abroad. It makes the emigrations of the past explain
the pensions abroad of December 2025:

.. math::

    \lambda = \frac{S^{A} / \bar r^{CH} - \chi(t_0 - L^{\text{G}})\, R^{CH}}
        {\sum_s \sum_{a \ge 65} B_s(a)}

* :math:`S^{A}`: sum of the old-age pensions abroad; divided by the mean old-age pension in
  Switzerland :math:`\bar r^{CH}` it counts pensions as high as those in Switzerland (by sex).
* :math:`\chi(t_0 - L^{\text{G}})\, R^{CH}`: the part of the cross-border commuters, who never lived
  in Switzerland, as in decision C-6.2: their share in the labour volume :math:`L^{\text{G}}` years
  earlier times the pensions in Switzerland.
* :math:`B_s(a)`: possible contribution years, in full careers :math:`k / N_0`, of the emigrants
  since :data:`FIRST_YEAR` who are still alive.

A cross-check does not enter the value (:func:`cross_check`): in the base case the pensions abroad
of 2100 follow the trend from 2015 to 2025, and the claims of everybody who emigrates from 2026 on,
with this :math:`\lambda`, and the part of the commuters together give almost the same.

The demographic balance of the BFS gives emigrations by age from 1981 on. For the years before,
the script takes the mean of :data:`BEFORE` by sex and age; without them the pensions of the
oldest would have no emigrants. The survivors follow the deaths of the resident population.

Usage::

    uv run python scripts/anspruch_ausgewanderte.py   # prints the parts, checks and lambda
"""

import sys
from dataclasses import dataclass
from functools import cache

import numpy as np

from ahv_model import paths
from ahv_model.benefits import observed_commuter_share
from ahv_model.benefits.abroad import share_with_history
from ahv_model.benefits.emigrants import claim_of_an_emigrant, claims_of_emigrants
from ahv_model.model import load_inputs, run
from ahv_model.px import PxTable, read_px

BALANCE = "data/raw/bfs_demografische_bilanz_alter/px-x-0102020000_103.px"
PENSIONS = "data/raw/bfs_ahv_renten_wohnsitz_staatsangehoerigkeit/px-x-1305000000_101.px"
FIRST_YEAR = 1961
FIRST_OBSERVED = 1981
BEFORE = range(1981, 1986)
"""Years whose mean stands for the emigrations by age before 1981."""
SEXES = ("Mann", "Frau")
AGES = np.arange(100)
"""Ages of the balance: single years, the last one is «99 Jahre und mehr»."""


@dataclass(frozen=True)
class Derivation:
    """The parts of the rule for one December, men and women as arrays ``[sex]``."""

    pensions_abroad: np.ndarray
    commuters: np.ndarray
    possible: np.ndarray
    survivors: np.ndarray

    @property
    def share(self) -> float:
        """λ for men and women together, without unit."""
        return float((self.pensions_abroad - self.commuters).sum() / self.possible.sum())


@cache
def _table(name: str) -> PxTable:
    return read_px(paths.REPO_ROOT / name)


@cache
def movements(component: str) -> np.ndarray:
    """A component of the balance in persons, ``[year from 1971, sex, age]``."""
    table = _table(BALANCE)
    names = list(table.dimensions)
    fixed = {
        names[1]: table.dimensions[names[1]][0],
        names[4]: component,
    }
    values = np.nan_to_num(np.asarray(table.select(fixed)))
    return values[:, 1:, 1 : len(AGES) + 1]


def death_probability(year: int) -> np.ndarray:
    """Deaths per person of the mean population of a year, ``[sex, age]``."""
    row = max(year, FIRST_OBSERVED) - 1971
    mean = (movements("Bestand am 1. Januar")[row] + movements("Bestand am 31. Dezember")[row]) / 2
    return np.clip(movements("Todesfall")[row] / np.maximum(mean, 1), 0, 1)


def emigrants_alive(until: int, weight: np.ndarray, before: float = 1.0) -> np.ndarray:
    """Emigrants since :data:`FIRST_YEAR` alive at the end of a year, ``[sex, age]``.

    Parameters
    ----------
    until : int
        The year.
    weight : numpy.ndarray
        Weight of an emigrant by age, ``[age]`` (1 counts persons).
    before : float
        Emigrations before 1981 as a multiple of the mean of :data:`BEFORE`.
    """
    emigrations = movements("Auswanderung")
    earlier = before * np.mean([emigrations[year - 1971] for year in BEFORE], axis=0)
    alive = np.zeros((len(SEXES), len(AGES)))
    for year in range(FIRST_YEAR, until + 1):
        leaving = earlier if year < FIRST_OBSERVED else emigrations[year - 1971]
        q = death_probability(year)
        older = np.zeros_like(alive)
        older[:, 1:] = alive[:, :-1]
        older[:, -1] += alive[:, -1]
        alive = older * (1 - q) + leaving * weight * (1 - q / 2)
    return alive


def pensions(unit: str, place: str, year: int) -> np.ndarray:
    """Old-age pensions in December by sex, in the unit of the cube, ``[sex]``."""
    table = _table(PENSIONS)
    return np.array(
        [
            table.select(
                {
                    "Beobachtungseinheit": unit,
                    "Rententyp": "Altersrente",
                    "Wohnsitzstaat (Kategorie)": place,
                    "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                    "Geschlecht": sex,
                    "Jahr": str(year),
                }
            )
            for sex in SEXES
        ]
    )


def commuter_shares() -> dict[int, float]:
    """Share of the commuters in the labour volume of the base case by year, from 1991 on."""
    parameters = load_inputs("base")
    return share_with_history(
        run(parameters).yearly["commuter_share"].to_numpy(),
        parameters.years,
        *observed_commuter_share(parameters),
    )


def cross_check(year: int = 2100) -> tuple[float, float, float]:
    """Pensions abroad in the base case, counted in two ways that do not know each other.

    Returns
    -------
    tuple of float
        In percent of the pensions in Switzerland: the pensions abroad of the model, the claims of
        everybody who emigrates from 2026 on, paid as those of the additional emigrants
        (claim times take-up times pension, by sex and age), and the part of the commuters.
    """
    parameters = load_inputs("base")
    results = run(parameters)
    demography, benefits = results.demography, results.benefits
    row = year - int(parameters.years[0])
    emigrants, population = demography.population.emigrants, demography.population.population[row]
    claims = claims_of_emigrants(
        emigrants,
        demography.inputs.death_probability,
        claim_of_an_emigrant(parameters, emigrants.shape[2]),
    )[row]
    pensioners, level = benefits.pensioners[row], benefits.pension_level[row]
    take_up = np.divide(pensioners, population, out=np.zeros_like(pensioners), where=population > 0)
    paid = float((claims * take_up * level).sum() / (pensioners * level).sum())
    yearly = results.yearly.loc[year]
    abroad = float(yearly["old_age_pensions_abroad"] / yearly["old_age_pensions_switzerland"])
    commuters = commuter_shares()[year - round(parameters.at_start("commuter_pension_lag"))]
    return 100 * abroad, 100 * paid, 100 * float(commuters)


def derivation(year: int = 2025, before: float = 1.0) -> Derivation:
    """The parts of the rule for December of a year (module docstring)."""
    parameters = load_inputs("base")
    first = parameters.at_start("contribution_count_first_age")
    full = parameters.at_start("full_pension_contribution_years")
    lag = round(parameters.at_start("commuter_pension_lag"))
    possible = np.clip(AGES - first, 0, full) / full
    number, total = "Anzahl Renten", "Rentensumme in tausend Franken"
    in_switzerland = pensions(number, "Schweiz", year)
    mean = pensions(total, "Schweiz", year) / in_switzerland
    share = commuter_shares()
    worked = max(year - lag, min(share))  # the series starts in 1991
    return Derivation(
        pensions_abroad=pensions(total, "Ausland", year) / mean,
        commuters=share[worked] * in_switzerland,
        possible=emigrants_alive(year, possible, before)[:, 65:].sum(axis=1),
        survivors=emigrants_alive(year, (first <= AGES).astype(float), before)[:, 65:].sum(axis=1),
    )


def main() -> int:
    """Print the parts of the rule, λ and the checks."""
    for year in (2025, 2015):
        d = derivation(year)
        print(f"Dezember {year} (Männer, Frauen):")
        print(
            "  Renten im Ausland, umgerechnet auf Schweizer Durchschnittsrenten:",
            d.pensions_abroad.round(),
        )
        print("  davon Grenzgänger:", d.commuters.round())
        print("  Ausgewanderte ab 21 seit 1961, die 65 oder älter sind:", d.survivors.round())
        print("  mögliche Beitragsjahre, umgerechnet auf volle Laufbahnen:", d.possible.round())
        print(f"  lambda = {d.share:.3f}")
    for before in (0.0, 0.5, 1.5, 2.0):
        print(
            f"Auswanderungen vor 1981 mal {before}: lambda = {derivation(before=before).share:.3f}"
        )
    d = derivation()
    print(f"ohne Abzug der Grenzgänger: lambda = {d.pensions_abroad.sum() / d.possible.sum():.3f}")
    abroad, claims, commuters = cross_check()
    print(
        f"Gegenprobe 2100, in Prozent der Renten in der Schweiz: Renten im Ausland {abroad:.1f}; "
        f"Ansprüche der Ausgewanderten seit 2026 {claims:.1f} und Grenzgänger {commuters:.1f}, "
        f"zusammen {claims + commuters:.1f}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
