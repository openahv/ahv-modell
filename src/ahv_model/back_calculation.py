r"""Back-calculation 2015–2025, rolling back-calculation and the model without calibration factors.

Method report, chapter «Validierung», sections «Rückrechnung 2015–2025» and «Kalibrierungsfaktoren»
(stage 3 of the validation). Amounts are in Mio. francs at current prices; deviations are shares
(0.01 = 1 %) unless a docstring says otherwise.

**Back-calculation** (Entscheid V-2.1). The same core :func:`ahv_model.model.run` runs with the
base year 2015: the scenario file ``parameters/scenarios/rueckrechnung_2015.yaml`` holds the start
values of 2015 from the operating account, the pension statistics and the employment statistics;
the legal values of the years are time paths of ``parameters/base.yaml``; the population is the
observed one of every year (``start="actual"``). The calibration factors are the same numbers as
in the projection (Entscheid V-1.4). The model is compared with the operating accounts 2016–2025
(Entscheid V-2.3): up to 2023 in the old accounting, 2024 and 2025 in the new one, in which the
calibration factors are measured. The break is a line of its own (2024 in both versions).

**Without calibration.** :func:`without_calibration` sets every calibration factor to 1. The
ratio of the actual or official value to the model without factors shows, year by year, what each
factor stands for: a factor that only covers the difference between statistics and accounts keeps
the same level in the back-calculation and in the projection; one that covers an error of the
mechanics shows a trend, a jump or another level (Entscheid V-1.4).

**Rolling back-calculation and drift** (Entscheid V-2.5). :func:`rolling_back_calculation` runs the
back-calculation from every odd base year 2015 to 2023, :func:`error_by_horizon` sums up its errors
by horizon. :func:`contribution_drift` tests the contributions of the back-calculation from 2015
for a drift (mean yearly change of the error and its standard error). The pensions are tested
against the five runs of the rolling back-calculation without factors: :func:`calibration_ratios`
and :func:`check_calibration` for the calibration factor of the pensions (Entscheid C-5.2),
:func:`rolling_pensions`, :func:`december_pension_sums` and :func:`drift_by_pension_item` for the
types of pension (Entscheid C-2.9). All use :func:`fixed_effects_slope`, a regression on the
horizon with a level of its own for every run.

**Diagnoses**, none of which changes a value of the model: the observed structural factor and the
growth of the AHV income (Entscheid V-2.4), the one-off casino levy (Entscheid V-2.2), the ratio of
the contributions to the rate (Entscheid B-4.3), the booked pensions against the December stock
(Entscheid C-5.1) and the VAT of the back-calculation (Entscheid D-1.2, Entscheid D-1.3).
"""

from __future__ import annotations

from dataclasses import replace
from typing import NamedTuple

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.finance_comparison import START_FOR_BSV
from ahv_model.model import load_inputs, run
from ahv_model.numerics import THOUSAND
from ahv_model.parameters import ResolvedParameters, evaluate, load_parameter_set
from ahv_model.px import read_px
from ahv_model.reference import load_reference, raw_file
from ahv_model.sources import load_sources
from ahv_model.validation import BSV_CURRENT_PRICES, bsv_table, tolerance_of

BACK_CALCULATION_FILE = paths.SCENARIOS_DIR / "rueckrechnung_2015.yaml"
"""Scenario file with the start values of 2015 for the back-calculation (Entscheid V-2.1)."""

ACCOUNTS_FILE = paths.REFERENCE_DIR / "ahv_betriebsrechnung_detail_2015_2025.csv"
"""Operating accounts of the AHV by item, 2015–2025, Mio. francs; 2024 in both accountings."""

# Values of the column ``accounting`` of ACCOUNTS_FILE: the old accounting, the new one restated
# for 2024 (adjusted version) and the new one.
OLD_ACCOUNTING = "bis 2024"
NEW_ACCOUNTING_2024 = "ab 2025 (angepasst)"
NEW_ACCOUNTING = "ab 2025"
FIRST_YEAR_NEW_ACCOUNTING = 2024
"""From 2024 on the comparison uses the new accounting: 2024 in its adjusted version."""

CALIBRATION_FACTORS = ("contribution_calibration", "pension_calibration")
"""Parameters of the calibration factors: module B, contributions (Entscheid B-4.3), and module C,
pensions (Entscheid C-5.2)."""

COMPONENTS = {
    "contributions": "contributions",
    "ordinary_pensions": "ordinary_pensions",
    "federal_contribution": "federal_contribution",
    "vat_revenue": "vat",
    "expenditure": "expenditure",
    "revenue_excl_capital_income": "revenue_excl_capital_income",
}
"""Column of the model -> item of the operating account, for the comparison of the
back-calculation."""


def back_calculation_inputs() -> ResolvedParameters:
    """Parameters of the back-calculation from the base year 2015 (Entscheid V-2.1).

    Returns
    -------
    ResolvedParameters
        The base case with the deviations of :data:`BACK_CALCULATION_FILE`, years 2015 to 2025.
    """
    return load_inputs(BACK_CALCULATION_FILE)


def without_calibration(parameters: ResolvedParameters) -> ResolvedParameters:
    """The same parameters with every calibration factor set to 1 (Entscheid V-1.4).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a projection or a back-calculation.

    Returns
    -------
    ResolvedParameters
        A copy in which every factor of :data:`CALIBRATION_FACTORS` is 1 in every year; all other
        values are unchanged.
    """
    ones = {name: np.ones(len(parameters.years)) for name in CALIBRATION_FACTORS}
    return replace(parameters, values={**parameters.values, **ones})


def accounts(accounting_by_year: dict[int, str] | None = None) -> pd.DataFrame:
    """Operating accounts by year and item, Mio. francs at current prices.

    Ordinary pensions are net of the repayment claims in every year, as in the new accounting, in
    which the calibration factor of the pensions is measured: the old accounting books the claims
    as an item of their own, the new one inside the pensions (Entscheid V-2.3).

    Parameters
    ----------
    accounting_by_year : dict of int to str, optional
        The accounting (:data:`OLD_ACCOUNTING`, :data:`NEW_ACCOUNTING_2024` or
        :data:`NEW_ACCOUNTING`) that each year takes; only these years are returned. By default
        every year of :data:`ACCOUNTS_FILE` with :func:`accounting_of`: the old accounting up to
        2023, the adjusted new one for 2024 and the new one for 2025.

    Returns
    -------
    pandas.DataFrame
        One row per year, one column per item (``quantity`` of :data:`ACCOUNTS_FILE`), Mio.
        francs, and the investment result ``investment_result``: current capital income plus
        change in capital value (the definition of the BSV, ``bsv_svs_2026_ahv_finanzen``, sheet
        «AHV_AVS_2.0», footnote 8).
    """
    reference = load_reference(ACCOUNTS_FILE)
    reference = reference[reference["price_basis"] == "laufende Preise"]
    wanted = accounting_by_year or {
        int(year): accounting_of(int(year)) for year in sorted(set(reference["year"]))
    }
    rows = reference[
        reference.apply(lambda line: wanted.get(int(line["year"])) == line["accounting"], axis=1)
    ]
    table = rows.pivot_table(index="year", columns="quantity", values="value")
    table["investment_result"] = table["current_capital_income"] + table["capital_value_change"]
    old = [year for year in table.index if wanted.get(int(year)) == OLD_ACCOUNTING]
    table.loc[old, "ordinary_pensions"] += table.loc[old, "repayment_claims"]
    return table


def accounting_of(year: int) -> str:
    """The accounting whose figures the comparison takes for a year (Entscheid V-2.3).

    Parameters
    ----------
    year : int
        Calendar year.

    Returns
    -------
    str
        :data:`OLD_ACCOUNTING` up to 2023, :data:`NEW_ACCOUNTING_2024` (the adjusted new
        accounting) for 2024 and :data:`NEW_ACCOUNTING` after it.
    """
    if year < FIRST_YEAR_NEW_ACCOUNTING:
        return OLD_ACCOUNTING
    return NEW_ACCOUNTING_2024 if year == FIRST_YEAR_NEW_ACCOUNTING else NEW_ACCOUNTING


def compare_back_calculation(parameters: ResolvedParameters) -> pd.DataFrame:
    """Compare the back-calculation with the operating accounts, year by year (Entscheid V-2.3).

    The limit of an item is the tolerance ``back_calculation_<column>`` of
    ``validation/tolerances.yaml``; an item without such a tolerance gets no verdict.

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs` or a file of the
        rolling back-calculation), with or without calibration.

    Returns
    -------
    pandas.DataFrame
        One row per item of :data:`COMPONENTS` and year after the base year (2016–2025 for the
        run from 2015), with the columns ``quantity``, ``year``, ``model`` and ``actual`` (Mio.
        francs), ``deviation`` (model / actual − 1, signed share), ``limit`` (share) and
        ``within``; ``limit`` and ``within`` are empty for items without a tolerance.
    """
    yearly = run(parameters, "actual").yearly
    actual = accounts()
    frames = []
    for column, item in COMPONENTS.items():
        tolerance_id = f"back_calculation_{column}"
        limit = _limit(tolerance_id)
        years = list(range(int(parameters.years[0]) + 1, int(parameters.years[-1]) + 1))
        model = yearly.loc[years, column]
        reference = actual.loc[years, item]
        deviation = model / reference - 1
        if np.isfinite(limit):
            within = pd.array((deviation.abs() <= limit).to_numpy(), dtype="boolean")
        else:  # no tolerance for this item: no verdict
            within = pd.array([pd.NA] * len(years), dtype="boolean")
        frames.append(
            pd.DataFrame(
                {
                    "quantity": column,
                    "year": years,
                    "model": model.to_numpy(),
                    "actual": reference.to_numpy(),
                    "deviation": deviation.to_numpy(),
                    "limit": limit,
                    "within": within,
                }
            )
        )
    return pd.concat(frames, ignore_index=True)


def _limit(tolerance_id: str) -> float:
    """Limit of a tolerance of the back-calculation as a share, or NaN for items without one."""
    try:
        return tolerance_of(tolerance_id).limit
    except StopIteration:
        return np.nan


def accounting_break() -> pd.Series:
    """The break of the accounting: 2024 in the new against the old accounting (Entscheid V-2.3).

    Returns
    -------
    pandas.Series
        New (adjusted version) / old − 1 for every item of :data:`COMPONENTS`, share; ordinary
        pensions net of the repayment claims in both accountings.
    """
    items = list(COMPONENTS.values())
    old = accounts({FIRST_YEAR_NEW_ACCOUNTING: OLD_ACCOUNTING})[items]
    new = accounts({FIRST_YEAR_NEW_ACCOUNTING: NEW_ACCOUNTING_2024})[items]
    return (new / old - 1).iloc[0]


RESIDUAL_ITEMS = {
    "contributions": ("contributions", "contributions"),
    "ordinary_pensions": ("ordinary_pensions", None),
    "expenditure": ("expenditure", "expenditure"),
    "federal_contribution": ("federal_contribution", "federal_contribution"),
    "vat_revenue": ("vat", "vat"),
    "investment_result": ("investment_result", "investment_result"),
}
"""Column of the model -> (item of the operating account, item of the tables of the BSV);
``None``: the BSV publishes no such item."""


def residuals_without_calibration(
    back_calculation: ResolvedParameters, projection: ResolvedParameters
) -> pd.DataFrame:
    """Deviations of the model without calibration factors, 2016–2040, as a share (Entscheid V-1.4).

    2016–2025: the back-calculation against the operating accounts; 2026 to the last year of the
    tolerance of the fund (2040): the projection against the tables of the BSV at current prices,
    started with the population of the BFS scenario, as for the comparison with the BSV
    (Entscheid D-4.2). Each item relative to its reference; the investment result, which can be
    near zero or negative, as a share of the expenditure of the reference. The investment result of
    the accounts depends on the markets of each year; the model assumes the return of the BSV in
    every year (Entscheid D-2.3).

    Parameters
    ----------
    back_calculation : ResolvedParameters
        Parameters of the back-calculation (:func:`back_calculation_inputs`).
    projection : ResolvedParameters
        Parameters of the projection; its official scenario picks the tables of the BSV.

    Returns
    -------
    pandas.DataFrame
        Index ``year``, one column per item of :data:`RESIDUAL_ITEMS`, signed shares; a cell
        without a reference is empty.
    """
    past = run(without_calibration(back_calculation), "actual").yearly
    future = run(without_calibration(projection), START_FOR_BSV).yearly
    actual = accounts()
    first_past = int(back_calculation.years[0]) + 1
    last_past = int(back_calculation.years[-1])
    past_years = list(range(first_past, last_past + 1))
    future_years = list(range(last_past + 1, tolerance_of("fund").last_year + 1))
    table = pd.DataFrame(index=pd.Index(past_years + future_years, name="year"))
    bsv_expenditure = bsv_table("expenditure", projection.official_scenario, BSV_CURRENT_PRICES)
    for column, (item, bsv_item) in RESIDUAL_ITEMS.items():
        by_expenditure = column == "investment_result"
        values = pd.Series(np.nan, index=table.index)
        scale = actual.loc[past_years, "expenditure" if by_expenditure else item]
        values[past_years] = (
            (past.loc[past_years, column] - actual.loc[past_years, item]) / scale
        ).to_numpy()
        if bsv_item is not None:
            reference = bsv_table(bsv_item, projection.official_scenario, BSV_CURRENT_PRICES)
            scale = bsv_expenditure[future_years] if by_expenditure else reference[future_years]
            values[future_years] = (
                (future.loc[future_years, column] - reference[future_years]) / scale
            ).to_numpy()
        table[column] = values
    return table


ROLLING_FILES = "rueckrechnung_*.yaml"
"""Pattern of the scenario files of the rolling back-calculation in ``parameters/scenarios/``, one
per base year (Entscheid V-2.5)."""

HORIZONS = (1, 3, 5, 10)
"""Years ahead for the error statistics of the rolling back-calculation (Entscheid V-2.5)."""

ROLLING_QUANTITIES = ("expenditure", "revenue_excl_capital_income", "contributions")
"""Items of :data:`COMPONENTS` whose errors :func:`error_by_horizon` sums up."""


def rolling_back_calculation(values: dict[str, float] | None = None) -> pd.DataFrame:
    """The back-calculation from every base year with a scenario file, up to 2025 (Entscheid V-2.5).

    Each run uses the observed population of every year, measured inflation and real wages, the
    legal paths and the calibration factors of the projection (Entscheid V-1.4). The base years
    are the odd years 2015 to 2023, because the pensions were adjusted in odd years: module C
    chooses its two pairs of years without an adjustment in between by the minimum pension
    (Entscheid C-3.8).

    Parameters
    ----------
    values : dict of str to float, optional
        Parameters set to one value in every year of every run, such as a calibration factor at 1
        (chapter «Unklarheiten und Streitpunkte», Entscheid B-4.3); by default none.

    Returns
    -------
    pandas.DataFrame
        :func:`compare_back_calculation` for every base year, with the columns ``start_year`` and
        ``horizon`` (years after the base year).
    """
    frames = []
    for path in sorted(paths.SCENARIOS_DIR.glob(ROLLING_FILES)):
        parameters = load_inputs(path)
        if values:
            fixed = {name: np.full(len(parameters.years), value) for name, value in values.items()}
            parameters = replace(parameters, values={**parameters.values, **fixed})
        comparison = compare_back_calculation(parameters)
        start = int(parameters.years[0])
        frames.append(comparison.assign(start_year=start, horizon=comparison["year"] - start))
    return pd.concat(frames, ignore_index=True)


def error_by_horizon(rolling: pd.DataFrame) -> pd.DataFrame:
    """Errors of the rolling back-calculation by horizon, as a share (Entscheid V-2.5).

    A drift of a module shows as an error that grows with the horizon; a wrong start value as an
    error of the same size at every horizon. The inputs are known, so these are errors of the
    mechanics, not forecast errors.

    Parameters
    ----------
    rolling : pandas.DataFrame
        Result of :func:`rolling_back_calculation`.

    Returns
    -------
    pandas.DataFrame
        One row per quantity of :data:`ROLLING_QUANTITIES` and horizon of :data:`HORIZONS` that
        at least one run reaches, with the columns ``quantity``, ``horizon``, ``runs`` (number of
        base years that reach the horizon), ``mean`` (signed mean), ``mean_absolute``,
        ``largest`` (the error with the largest absolute value), all shares, and
        ``largest_start`` (the base year of ``largest``).
    """
    rows = []
    for quantity in ROLLING_QUANTITIES:
        for horizon in HORIZONS:
            lines = rolling[(rolling["quantity"] == quantity) & (rolling["horizon"] == horizon)]
            if lines.empty:
                continue
            largest = lines.iloc[int(np.argmax(lines["deviation"].abs().to_numpy()))]
            rows.append(
                {
                    "quantity": quantity,
                    "horizon": horizon,
                    "runs": len(lines),
                    "mean": lines["deviation"].mean(),
                    "mean_absolute": lines["deviation"].abs().mean(),
                    "largest": largest["deviation"],
                    "largest_start": int(largest["start_year"]),
                }
            )
    return pd.DataFrame(rows)


class Drift(NamedTuple):
    r"""A mean yearly change of an error and its standard error (:func:`contribution_drift`).

    Attributes
    ----------
    mean : float
        :math:`\overline{\Delta e}`, percentage points per year.
    standard_error : float
        Standard error of the mean, percentage points per year.
    years : int
        Number :math:`n` of yearly changes.
    """

    mean: float
    standard_error: float
    years: int


def contribution_errors(parameters: ResolvedParameters) -> pd.Series:
    r"""Error of the contributions of the back-calculation in every year, as a share.

    .. math::

        e(t) = \frac{C^{\text{model}}(t)}{C^{\text{accounts}}(t)} - 1, \qquad t = t_0, \dots, T

    The base year :math:`t_0` is included: the model has its own level there, because the
    calibration factor of the contributions is one number for all years (Entscheid B-4.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of the back-calculation (:func:`back_calculation_inputs`).

    Returns
    -------
    pandas.Series
        :math:`e(t)` by year, signed share, base year included.
    """
    years = list(range(int(parameters.years[0]), int(parameters.years[-1]) + 1))
    model = run(parameters, "actual").yearly.loc[years, "contributions"]
    return model / accounts().loc[years, "contributions"] - 1


def contribution_drift(parameters: ResolvedParameters) -> Drift:
    r"""Drift test of the contributions: the mean yearly change of the error, with its error.

    The yearly change :math:`\Delta e(t) = e(t) - e(t-1)` of the error of
    :func:`contribution_errors` is the growth error of the model (model minus accounts, in
    percentage points). With :math:`n` changes, one per year after the base year:

    .. math::

        \overline{\Delta e} = \frac{1}{n} \sum_{t=t_0+1}^{T} \Delta e(t), \qquad
        \text{SE} = \frac{s(\Delta e)}{\sqrt{n}}

    where :math:`s` is the sample standard deviation (divisor :math:`n - 1`). A drift of the
    model shows as a mean that differs from zero by more than its standard error (Entscheid
    V-2.5).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of the back-calculation (:func:`back_calculation_inputs`).

    Returns
    -------
    Drift
        Mean and standard error in percentage points per year, and :math:`n`.
    """
    changes = contribution_errors(parameters).diff().dropna() * 100
    count = len(changes)
    return Drift(float(changes.mean()), float(changes.std(ddof=1)) / np.sqrt(count), count)


class Slope(NamedTuple):
    r"""The slope of a regression on the horizon and its ordinary standard error.

    Attributes
    ----------
    slope : float
        :math:`\hat\beta`, unit of the regressed value per year of horizon.
    standard_error : float
        Ordinary standard error of :math:`\hat\beta`, same unit.
    """

    slope: float
    standard_error: float


def fixed_effects_slope(points: pd.DataFrame, value: str) -> Slope:
    r"""Slope of a value on the horizon, with its own level for every run (fixed effects).

    Model :math:`y_{it} = \alpha_i + \beta h_{it} + \varepsilon_{it}`: run :math:`i` has its own
    level :math:`\alpha_i`, :math:`h` is the horizon in years. Ordinary least squares on the
    deviations from the mean of each run, with :math:`N` points and :math:`R` runs:

    .. math::

        \hat\beta = \frac{\sum \tilde h\,\tilde y}{\sum \tilde h^2}, \qquad
        \text{SE} = \sqrt{\frac{\sum \hat\varepsilon^2}{(N - R - 1)\,\sum \tilde h^2}}

    where :math:`\tilde h` and :math:`\tilde y` are the deviations from the run mean and
    :math:`\hat\varepsilon = \tilde y - \hat\beta\,\tilde h`. The standard error takes the
    points as independent; runs that share target years make it too small.

    Parameters
    ----------
    points : pandas.DataFrame
        One row per run and target year with the columns ``start_year`` (the run :math:`i`),
        ``horizon`` (:math:`h`, years) and the column named by ``value``.
    value : str
        The column to regress (:math:`y`).

    Returns
    -------
    Slope
        :math:`\hat\beta` in the unit of ``value`` per year of horizon, and its standard error.
    """
    by_run = points.groupby("start_year")
    horizon = points["horizon"].astype(float) - by_run["horizon"].transform("mean")
    level = points[value].astype(float) - by_run[value].transform("mean")
    spread = float((horizon**2).sum())
    slope = float((horizon * level).sum()) / spread
    degrees_of_freedom = len(points) - points["start_year"].nunique() - 1
    residual = float(((level - slope * horizon) ** 2).sum())
    return Slope(slope, float(np.sqrt(residual / degrees_of_freedom / spread)))


PENSION_CUBE = "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit"
"""Source ID of the AHV statistics of the pensions by type, place of residence and nationality
(cube px-x-1305000000_101)."""

# Labels of the totals in the cube.
ALL_PLACES, BOTH_SEXES = "Wohnsitzstaat - Total", "Geschlecht - Total"
PENSION_ITEMS: dict[str, tuple[tuple[str, ...] | None, str, str]] = {
    "old_age_pensions_switzerland": (("Altersrente",), "Schweiz", BOTH_SEXES),
    "old_age_pensions_abroad": (("Altersrente",), "Ausland", BOTH_SEXES),
    "survivor_pensions": (
        ("Witwer/Witwe", "Waise (Vater)", "Waise (Mutter)", "Waise (doppelt)"),
        ALL_PLACES,
        BOTH_SEXES,
    ),
    "widow_pensions": (("Witwer/Witwe",), ALL_PLACES, "Frau"),
    "widower_pensions": (("Witwer/Witwe",), ALL_PLACES, "Mann"),
    "orphan_pensions": (
        ("Waise (Vater)", "Waise (Mutter)", "Waise (doppelt)"),
        ALL_PLACES,
        BOTH_SEXES,
    ),
    "child_pensions": (
        (
            "Zusatzrente für Ehepartner",
            "Zusatzrente für Kinder (Vater)",
            "Zusatzrente für Kinder (Mutter)",
        ),
        ALL_PLACES,
        BOTH_SEXES,
    ),
    "spouse_supplements": (("Zusatzrente für Ehepartner",), ALL_PLACES, BOTH_SEXES),
    "ordinary_pensions": (None, ALL_PLACES, BOTH_SEXES),
}
"""Column of the model -> (types of pension, place of residence, sex) of the cube of the
statistics. ``None``: every type. ``child_pensions`` holds the child and the spouse supplements,
as the column of the model does."""

MONTHS_PER_YEAR = 12


def december_pension_sums() -> pd.DataFrame:
    """Sums of the pensions of every December at an annual rate, Mio. francs (Entscheid C-2.9).

    The statistics (:data:`PENSION_CUBE`) give the sum of the pensions paid in December in
    thousand francs per month; the annual rate is that value times 12 (a monthly value is not an
    annual sum). All nationalities together; both sexes together except for widows and widowers.

    Returns
    -------
    pandas.DataFrame
        Index ``year`` (every year of the cube), one column per item of :data:`PENSION_ITEMS`,
        Mio. francs per year.
    """
    cube = read_px(raw_file(load_sources(paths.SOURCES_FILE), PENSION_CUBE, paths.REPO_ROOT))
    fixed = {
        "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
        "Beobachtungseinheit": "Rentensumme in tausend Franken",
    }
    table = pd.DataFrame(index=pd.Index([int(y) for y in cube.dimensions["Jahr"]], name="year"))
    for column, (kinds, residence, sex) in PENSION_ITEMS.items():
        monthly = np.zeros(len(table))
        for kind in kinds or cube.dimensions["Rententyp"]:
            where = {
                **fixed,
                "Rententyp": kind,
                "Wohnsitzstaat (Kategorie)": residence,
                "Geschlecht": sex,
            }
            monthly += np.asarray(cube.select(where))
        table[column] = monthly * MONTHS_PER_YEAR / THOUSAND
    return table


def pension_sums_of_the_year(statistics: pd.DataFrame, years: range) -> pd.DataFrame:
    r"""Pensions of a year from the statistics of two Decembers, Mio. francs (Entscheid C-5.8).

    .. math::

        12\,\tfrac12\Bigl(S_k(t-1)\,\frac{m_{\min}(t)}{m_{\min}(t-1)} + S_k(t)\Bigr)

    for the item :math:`k`, with the December sum :math:`S_k(t) = m_{\min}(t)\,Z_k(t)`, francs per
    month, and the stock :math:`Z_k(t)` in minimum pensions (@eq-jahresmittel). The December
    before is lifted to the minimum pension :math:`m_{\min}(t)` of the year, so that an adjustment
    on 1 January does not count as growth of the stock.

    Parameters
    ----------
    statistics : pandas.DataFrame
        Result of :func:`december_pension_sums`.
    years : range
        The years wanted, from 2012 on.

    Returns
    -------
    pandas.DataFrame
        Index ``year``, one column per item of ``statistics``, Mio. francs per year.
    """
    stock = statistics.loc[years.start - 1 : years.stop - 1]
    minimum = minimum_pension_history(range(years.start - 1, years.stop))
    lifted = stock.shift(1).mul(minimum / minimum.shift(1), axis=0)
    return ((lifted + stock) / 2).loc[list(years)]


def rolling_pensions() -> pd.DataFrame:
    """Pensions of the rolling back-calculation without calibration factors (Entscheid C-2.9).

    Every run of :func:`rolling_back_calculation` once more, with :func:`without_calibration`.

    Returns
    -------
    pandas.DataFrame
        One row per base year and target year after it, with the columns ``start_year``,
        ``year``, ``horizon`` (years after the base year), ``accounts`` (ordinary pensions of the
        operating accounts as :func:`accounts` gives them: net of the repayment claims) and the
        columns of :data:`PENSION_ITEMS` of the model; amounts in Mio. francs.
    """
    actual = accounts()
    frames = []
    for path in sorted(paths.SCENARIOS_DIR.glob(ROLLING_FILES)):
        parameters = load_inputs(path)
        start = int(parameters.years[0])
        years = list(range(start + 1, int(parameters.years[-1]) + 1))
        yearly = run(without_calibration(parameters), "actual").yearly
        frame = pd.DataFrame(
            {
                "start_year": start,
                "year": years,
                "horizon": [year - start for year in years],
                "accounts": actual.loc[years, "ordinary_pensions"].to_numpy(),
            }
        )
        for column in PENSION_ITEMS:
            frame[column] = yearly.loc[years, column].to_numpy()
        frames.append(frame)
    return pd.concat(frames, ignore_index=True)


def calibration_ratios(rolling: pd.DataFrame) -> pd.DataFrame:
    r"""The points that show what the calibration factor of the pensions stands for.

    .. math::

        \rho(s, t) = \frac{A_{\text{ord}}^{\text{accounts}}(t)}
            {A_{\text{ord},\,s}^{\text{model, without factor}}(t)}

    for the run with base year :math:`s` and the target year :math:`t > s`; :math:`A_{\text{ord}}`
    are the ordinary pensions (@eq-rentensumme). A factor that only covers the difference between
    the statistics and the accounts gives the same level in every point, equal to the factor
    (Entscheid C-5.2, Entscheid V-1.4).

    Parameters
    ----------
    rolling : pandas.DataFrame
        Result of :func:`rolling_pensions`.

    Returns
    -------
    pandas.DataFrame
        One row per run and target year with the columns ``start_year``, ``year``, ``horizon``
        and ``ratio`` (:math:`\rho`, without unit).
    """
    ratio = rolling["accounts"] / rolling["ordinary_pensions"]
    return rolling[["start_year", "year", "horizon"]].assign(ratio=ratio)


CALIBRATION_BAND = 0.5
"""Half width of the band around the factor in :func:`check_calibration`, percentage points. A
yardstick of the check, not a value of the model."""


class CalibrationCheck(NamedTuple):
    """Points within the band around the factor, and the slope on the horizon.

    Attributes
    ----------
    within : int
        Number of points whose ratio lies within :data:`CALIBRATION_BAND` of the factor.
    total : int
        Number of points.
    slope : float
        Slope of the ratio on the horizon, percentage points per year of horizon.
    standard_error : float
        Ordinary standard error of the slope, same unit.
    """

    within: int
    total: int
    slope: float
    standard_error: float


def check_calibration(ratios: pd.DataFrame, factor: float) -> CalibrationCheck:
    r"""Test of the calibration factor of the pensions against the points of the rolling runs.

    Counts the points of :func:`calibration_ratios` whose ratio lies within
    :data:`CALIBRATION_BAND` percentage points of the factor, and fits the slope of the ratio on
    the horizon with a level of its own for every run (:func:`fixed_effects_slope`). A factor
    must show without trend and without jump in the back-calculation (Entscheid V-1.4).

    Parameters
    ----------
    ratios : pandas.DataFrame
        Result of :func:`calibration_ratios`.
    factor : float
        The calibration factor :math:`\kappa_R` (parameter ``pension_calibration``), without
        unit (Entscheid C-5.2).

    Returns
    -------
    CalibrationCheck
        The number of points within the band, the number of points, and the slope with its
        standard error in percentage points per year of horizon.
    """
    distance = (ratios["ratio"] - factor).abs() * 100
    slope = fixed_effects_slope(ratios.assign(ratio=ratios["ratio"] * 100), "ratio")
    return CalibrationCheck(
        int((distance <= CALIBRATION_BAND).sum()), len(ratios), slope.slope, slope.standard_error
    )


def drift_by_pension_item(rolling: pd.DataFrame, statistics: pd.DataFrame) -> pd.DataFrame:
    r"""Slope of the ratio of the model without factors to the statistics, by item of pension.

    .. math::

        q_k(s, t) = 100 \cdot \frac{P_k^{\text{model}}(s, t)}{P_k^{\text{statistics}}(t)}

    for the item :math:`k`, the run with base year :math:`s` and the target year :math:`t`. The
    statistics are the sums of the year from two Decembers, as the model counts
    (:func:`pension_sums_of_the_year`, Entscheid C-5.8).
    :math:`q_k` is regressed on the horizon with a level of its own for every run
    (:func:`fixed_effects_slope`). The slope is the drift of the item (Entscheid C-2.9).

    Parameters
    ----------
    rolling : pandas.DataFrame
        Result of :func:`rolling_pensions`.
    statistics : pandas.DataFrame
        Result of :func:`pension_sums_of_the_year`.

    Returns
    -------
    pandas.DataFrame
        One row per item of :data:`PENSION_ITEMS` with the columns ``slope`` and
        ``standard_error``, in percentage points per year of horizon.
    """
    rows = {}
    for column in PENSION_ITEMS:
        reference = statistics.loc[rolling["year"], column].to_numpy()
        slope = fixed_effects_slope(
            rolling.assign(ratio=rolling[column] / reference * 100), "ratio"
        )
        rows[column] = slope._asdict()
    return pd.DataFrame.from_dict(rows, orient="index")


INCOME_FILE = paths.REFERENCE_DIR / "ahv_einkommen_2014_2025.csv"
"""AHV income 2014–2025 of the statistics of the BSV, Mio. francs
(``scripts/reference_bsv_ahv_einkommen.py``)."""


def observed_structural_factor(parameters: ResolvedParameters) -> pd.DataFrame:
    r"""Diagnosis: the structural factor the accounts show, against the one of the model.

    Entscheid V-2.4: a diagnosis, not a calibration. The AHV income :math:`L` grows with the
    wage index :math:`I_L`, the labour volume in FTE :math:`V` and the structural factor
    :math:`\sigma^{\text{Str}}` (@eq-lohnsumme), the volume as the mean of the year, so

    .. math::

        1 + \sigma^{\text{Str}}(t) =
            \frac{L(t) / L(t-1)}{\bigl(I_L(t) / I_L(t-1)\bigr)\,\bigl(V(t) / V(t-1)\bigr)}

    The observed income is the AHV income of the statistics of the BSV (:data:`INCOME_FILE`,
    sheet «VW_EC_3», row 11). Wage index and labour volume are those of the run (measured wages,
    the participation of the SAKE and the observed population of each year), both sexes
    together.

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs`).

    Returns
    -------
    pandas.DataFrame
        Index ``year`` (every year after the base year), columns ``observed`` (with the income
        of the statistics) and ``model`` (with the income of the model):
        :math:`\sigma^{\text{Str}}(t)`, share per year.
    """
    yearly = run(parameters, "actual").yearly
    volume = yearly["labour_volume_of_year_men"] + yearly["labour_volume_of_year_women"]
    wage = yearly["wage_index"]
    observed = observed_income().reindex(yearly.index)
    years = list(range(int(parameters.years[0]) + 1, int(parameters.years[-1]) + 1))

    def structure(income: pd.Series) -> pd.Series:
        """Structural factor of each year after the base year implied by an income path."""
        growth = income / income.shift(1) / (wage / wage.shift(1)) / (volume / volume.shift(1))
        return (growth - 1)[years]

    return pd.DataFrame(
        {"observed": structure(observed), "model": structure(yearly["ahv_income"])},
        index=pd.Index(years, name="year"),
    )


def casino_levy_left_out() -> dict[int, float]:
    """Casino levy of the accounts that a back-calculation leaves out of its start value.

    For each scenario file of the back-calculation: the casino levy of its base year in the
    accounts minus its start value ``casino_levy_start``. A one-off amount is no level that
    carries forward (Entscheid V-2.2); only base years with such an amount are returned.

    Returns
    -------
    dict of int to float
        Base year -> amount left out, Mio. francs; only amounts of more than 0.5 Mio. francs in
        absolute value.
    """
    actual = accounts()["casino_levy"].to_dict()
    left_out = {}
    for path in sorted(paths.SCENARIOS_DIR.glob(ROLLING_FILES)):
        parameters = load_inputs(path)
        year = int(parameters.years[0])
        amount = float(actual[year]) - parameters.at_start("casino_levy_start")
        if abs(amount) > 0.5:
            left_out[year] = amount
    return left_out


def observed_income() -> pd.Series:
    """AHV income of the statistics of the BSV (:data:`INCOME_FILE`).

    Returns
    -------
    pandas.Series
        Index ``year``, Mio. francs.
    """
    return load_reference(INCOME_FILE).set_index("year")["value"].astype(float)


def ahv_income_growth(parameters: ResolvedParameters) -> pd.DataFrame:
    """Growth of the AHV income from year to year, observed and in the model (Entscheid V-2.4).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs`).

    Returns
    -------
    pandas.DataFrame
        Index ``year`` (every year after the base year), columns ``observed`` (statistics of the
        BSV) and ``model``, share per year.
    """
    yearly = run(parameters, "actual").yearly
    years = list(range(int(parameters.years[0]) + 1, int(parameters.years[-1]) + 1))
    observed = observed_income().reindex(yearly.index)
    growth = pd.DataFrame(
        {"observed": observed.pct_change(), "model": yearly["ahv_income"].pct_change()}
    )
    return growth.loc[years]


def vat_yield_by_year(parameters: ResolvedParameters) -> pd.DataFrame:
    r"""Yield of one VAT percentage point for the AHV, from the accounts and in the model.

    The yield of the accounts is the VAT of the AHV in the operating account divided by the
    points :math:`p^{\text{AHV}}(t)` that the receipts of the year carry: a change of the points
    reaches them with the share :math:`s^{\text{Q}}` (``vat_first_year_share``) in its first
    year (@eq-mwst-quartal, Entscheid D-1.3). The yield of the model is :math:`Y^{\text{P}}(t)`
    (@eq-mwst, Entscheid D-1.2).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs`).

    Returns
    -------
    pandas.DataFrame
        One row per year, base year included, with the columns ``points`` (as the receipts
        carry them) and ``points_full`` (the points of the law, full effect in the first year),
        both percentage points, ``accounts`` (yield per point from the operating account, Mio.
        francs), ``model`` (yield per point of the model, Mio. francs), ``income`` (observed AHV
        income, Mio. francs) and ``share`` (``accounts`` as a share of ``income``).
    """
    yearly = run(parameters, "actual").yearly
    full_effect = {**parameters.values, "vat_first_year_share": np.ones(len(parameters.years))}
    full = run(replace(parameters, values=full_effect), "actual").yearly
    table = pd.DataFrame(index=yearly.index)
    table["points"] = yearly["vat_points_for_ahv"]
    table["points_full"] = full["vat_points_for_ahv"]
    table["accounts"] = accounts().loc[yearly.index, "vat"] / table["points"]
    table["model"] = yearly["vat_yield_per_point"]
    table["income"] = observed_income().reindex(yearly.index)
    table["share"] = table["accounts"] / table["income"]
    return table


def contribution_ratios(parameters: ResolvedParameters) -> pd.DataFrame:
    r"""Ratio of the contributions of the accounts to the contributions the rate would give.

    .. math::

        r(t) = \frac{C(t)}{\tau(t)\, L(t)}

    with the contributions :math:`C` of the operating account, the contribution rate
    :math:`\tau` of employees and employers together and the AHV income :math:`L` of the
    statistics. The calibration factor of the contributions is the ratio of 2025
    (@eq-kalibrierung, Entscheid B-4.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs`).

    Returns
    -------
    pandas.DataFrame
        Index ``year``, columns ``old`` (the old accounting, up to 2024) and ``new`` (the new
        one: 2024 in its adjusted version and 2025), without unit; a cell of the other
        accounting is empty.
    """
    rate = pd.Series(
        parameters["contribution_rate_employee"] + parameters["contribution_rate_employer"],
        index=parameters.years,
    )
    income = observed_income()
    old_years = {int(y): OLD_ACCOUNTING for y in parameters.years if y <= FIRST_YEAR_NEW_ACCOUNTING}
    ratios = pd.DataFrame(index=pd.Index(parameters.years, name="year"), dtype=float)
    for name, wanted in (("old", old_years), ("new", None)):
        contributions = accounts(wanted)["contributions"]
        ratio = contributions / (rate * income.reindex(contributions.index))
        ratios[name] = ratio.reindex(ratios.index)
    ratios.loc[ratios.index < FIRST_YEAR_NEW_ACCOUNTING, "new"] = np.nan
    ratios.loc[ratios.index > FIRST_YEAR_NEW_ACCOUNTING, "old"] = np.nan
    return ratios


def december_ratios() -> pd.DataFrame:
    r"""Booked ordinary pensions against the December stock of the statistics, 2016–2025.

    Two ways to turn the stock into the pensions of a year (Entscheid C-5.1): the December stock
    times twelve and the mean of two Decembers times twelve,

    .. math::

        12\,S(t) \qquad \text{and} \qquad
        12\,\tfrac12\Bigl(S(t-1)\,\frac{m_{\min}(t)}{m_{\min}(t-1)} + S(t)\Bigr),

    with the December sum :math:`S(t) = m_{\min}(t)\,Z(t)` of the statistics, francs per month,
    and the stock :math:`Z(t)` in minimum pensions (@eq-rentensumme); the second one is that of
    :func:`pension_sums_of_the_year`. The booked pensions are net of the repayment
    claims in both accountings, as the calibration factor of the pensions is measured (Entscheid
    C-5.2). The growth of the stock is real, in minimum pensions of its year:
    :math:`Z(t) / Z(t-1) - 1`.

    Returns
    -------
    pandas.DataFrame
        Index ``year`` 2016–2025, with the real growth of the stock ``stock_growth`` (share per
        year) and the ratios, without unit, ``december_old`` and ``mean_old`` (old accounting, up
        to 2024) and ``december_new`` and ``mean_new`` (new accounting, 2024 and 2025); a cell of
        the other accounting is empty.
    """
    years = pd.Index(range(2016, 2026), name="year")
    sums = december_pension_sums()
    stock = sums["ordinary_pensions"].loc[2015:2025]
    real = stock / minimum_pension_history(range(2015, 2026))
    mean = pension_sums_of_the_year(sums, range(2016, 2026))["ordinary_pensions"]
    old_years = {y: OLD_ACCOUNTING for y in range(2015, FIRST_YEAR_NEW_ACCOUNTING + 1)}
    old = accounts(old_years)["ordinary_pensions"]
    new = accounts()["ordinary_pensions"]
    table = pd.DataFrame({"stock_growth": real.pct_change()}).loc[years]
    table["december_old"] = old / stock
    table["mean_old"] = old / mean
    table["december_new"] = new / stock
    table["mean_new"] = new / mean
    table.loc[years > FIRST_YEAR_NEW_ACCOUNTING, ["december_old", "mean_old"]] = np.nan
    table.loc[years < FIRST_YEAR_NEW_ACCOUNTING, ["december_new", "mean_new"]] = np.nan
    return table


def minimum_pension_history(years: range) -> pd.Series:
    r"""Minimum pension of each year, francs per month (path of ``parameters/base.yaml``).

    Parameters
    ----------
    years : range
        Calendar years.

    Returns
    -------
    pandas.Series
        :math:`m_{\min}(t)`, index ``year``, francs per month.

    Raises
    ------
    ValueError
        If a year lies before the first year of the path (2011): the path would give its first
        value for it.
    """
    parameter = load_parameter_set(paths.BASE_PARAMETERS_FILE, load_sources(paths.SOURCES_FILE))
    spec = parameter["minimum_pension"].spec_for("base")
    first = min(int(year) for year in spec) if isinstance(spec, dict) else min(years)
    if min(years) < first:
        raise ValueError(f"Minimalrente: Der Pfad beginnt {first}, gefragt ist {min(years)}.")
    values = evaluate(spec, np.array(years))
    return pd.Series(values, index=pd.Index(years, name="year"))


def vat_deviation_2024(
    parameters: ResolvedParameters, first_year_share: float | None = None
) -> float:
    r"""Deviation of the VAT of a back-calculation from the accounts in 2024, as a share.

    2024 is the first year of the 1.4 VAT points of the AHV; how much of the change reaches the
    receipts of 2024 depends on :math:`s^{\text{Q}}` (@eq-mwst-quartal, Entscheid D-1.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs` or a file of the
        rolling back-calculation).
    first_year_share : float, optional
        :math:`s^{\text{Q}}`, the share of a change of the VAT points that reaches the receipts
        in its first year (``vat_first_year_share``), set in every year; ``None`` keeps the
        value of the parameters.

    Returns
    -------
    float
        Model / accounts − 1 for the VAT of 2024, signed share.
    """
    if first_year_share is not None:
        values = {
            **parameters.values,
            "vat_first_year_share": np.full(len(parameters.years), first_year_share),
        }
        parameters = replace(parameters, values=values)
    comparison = compare_back_calculation(parameters)
    line = comparison[(comparison["quantity"] == "vat_revenue") & (comparison["year"] == 2024)]
    return float(line["deviation"].iloc[0])


def vat_first_year_share_matching_2024(parameters: ResolvedParameters) -> float:
    r"""The first-year share of the VAT with which the back-calculation meets the accounts in 2024.

    The VAT of 2024 is linear in the share :math:`s^{\text{Q}}`: the points of 2024 are
    :math:`\bar p(2024) = s^{\text{Q}}\,p(2024) + (1 - s^{\text{Q}})\,p(2023)`
    (@eq-mwst-quartal). Two runs, with :math:`s^{\text{Q}} = 0` and :math:`s^{\text{Q}} = 1`,
    therefore give the share at which the deviation is zero. Only a diagnosis: setting the
    parameter to it would calibrate the model on the accounts (Entscheid D-1.3, Entscheid
    V-1.3).

    Parameters
    ----------
    parameters : ResolvedParameters
        Parameters of a back-calculation (:func:`back_calculation_inputs` or a file of the
        rolling back-calculation).

    Returns
    -------
    float
        :math:`s^{\text{Q}}` at which :func:`vat_deviation_2024` is zero, share.
    """
    at_zero = vat_deviation_2024(parameters, 0.0)
    at_one = vat_deviation_2024(parameters, 1.0)
    return -at_zero / (at_one - at_zero)
