r"""Derive the lag :math:`L` between cross-border work and the pension abroad (decision C-6.3).

Rule, fixed before the calculation: :math:`L` is the mean
distance between the year of a contribution and the year a pension is paid, the mean age of the
old-age pensioners minus the mean age of those who work, in whole years
(:func:`ahv_model.benefits.abroad.lag_ages`). The official ages of the pensioners abroad
and of the cross-border commuters are not available here, so the substitute calculation of the
decision holds, with the data of the model in the base year 2025: old-age pensions in Switzerland
from age 65, labour force of the resident population aged 15 to 84, men and women together.

Usage::

    uv run python scripts/abstand_grenzgaenger.py   # prints both mean ages and L
"""

import sys

from ahv_model.benefits.abroad import lag_ages
from ahv_model.model import Results, load_inputs, run


def mean_ages(results: Results) -> tuple[float, float]:
    """The two mean ages of the rule in the base year of a run."""
    return lag_ages(
        results.benefits.pensioners[0],
        results.benefits.first_observed_age,
        results.demography.population.population[0],
        results.labour.participation[0],
        results.labour.first_age,
    )


def lag() -> int:
    """:math:`L` of the rule, in whole years, from the reference scenario."""
    pensioners, workers = mean_ages(run(load_inputs("base")))
    return round(pensioners - workers)


def main() -> int:
    """Print the two mean ages and :math:`L`."""
    pensioners, workers = mean_ages(run(load_inputs("base")))
    print(f"Mittleres Alter der Altersrenten (ab 65, Dezember 2025): {pensioners:.2f}")
    print(f"Mittleres Alter der Erwerbspersonen (15 bis 84, Ende 2025): {workers:.2f}")
    print(f"L = {pensioners - workers:.2f}, gerundet {round(pensioners - workers)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
