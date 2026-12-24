"""Module B in the whole model: data, calibration, comparison with the BFS and the BSV.

The numbers that the method report (chapter «Erwerb und Lohnsumme») and the decisions B-1 to B-4
cite are fixed here, so the text cannot drift away from the model. The formulas themselves are
tested in ``test_labour_formulas.py``.
"""

from dataclasses import replace
from functools import cache
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from ahv_model import labour as labour_module
from ahv_model import paths
from ahv_model.demography.inputs import StartPopulation
from ahv_model.labour import YEARLY_COLUMNS
from ahv_model.labour.decomposition import contribution_growth_factors
from ahv_model.labour.participation import (
    labour_force,
    share_of_year_above,
    shift_for_reference_age,
)
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import ResolvedParameters, evaluate, load_parameter_set
from ahv_model.px import PxTable, read_px
from ahv_model.reference import ReferenceValueError, load_reference, raw_file, reference_csv
from ahv_model.sources import load_sources
from ahv_model.validation import (
    compare_contributions_with_bsv,
    compare_fte_growth_with_bsv,
    compare_wage_bill_with_bsv,
    contribution_gap_consequences,
    explain_contribution_gap_with_bsv,
)
from tests.helpers import load_script, write_yaml

SCENARIOS = ("base", "low", "high")
REGISTRY = load_sources(paths.SOURCES_FILE)
SCRIPT = load_script("processed_erwerb")
LABOUR_FORCE_CUBE = {
    "base": "Referenzszenario A-00-2025",
    "low": "'tiefes' Szenario C-00-2025",
    "high": "'hohes' Szenario B-00-2025",
}
COMMUTER_CUBE = {"base": "Referenzszenario", "low": "Tiefes Szenario", "high": "Hohes Szenario"}
SEXES = {"men": "Mann", "women": "Frau"}


@cache
def inputs(scenario: str) -> ResolvedParameters:
    return load_inputs(scenario)


@cache
def results(scenario: str, start: str = "observed") -> Results:
    return run(inputs(scenario), start)  # type: ignore[arg-type]


@cache
def cube(source_id: str) -> PxTable:
    return read_px(raw_file(REGISTRY, source_id, paths.REPO_ROOT))


# --------------------------------------------------------------------------------------
# Results: complete, calibrated, official until 2040
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_every_column_has_a_value_in_every_year(scenario: str) -> None:
    yearly = results(scenario).yearly
    labour = yearly[list(YEARLY_COLUMNS)]
    assert list(labour.index) == list(range(2025, 2131))
    assert not labour.isna().any().any()
    assert (
        (labour.drop(columns=["inflation", "real_wage_growth", "nominal_wage_growth"]) > 0)
        .all()
        .all()
    )


def test_contributions_2025_equal_the_accounts() -> None:
    """The calibration factor reproduces the contributions of the accounts 2025 (Entscheid B-4.3)."""
    accounts = load_reference(paths.REFERENCE_DIR / "ahv_betriebsrechnung_2015_2025.csv")
    paid = accounts[(accounts["quantity"] == "contributions") & (accounts["year"] == 2025)]
    for scenario in SCENARIOS:
        model = float(results(scenario).yearly["contributions"].to_numpy()[0])
        assert abs(model - float(paid["value"].iloc[0])) < 0.01  # Mio. Franken


def test_module_b_is_official_until_2040() -> None:
    assert results("base").labour.official_until == 2040


def test_nominal_wages_follow_inflation_and_real_wage_growth() -> None:
    """2030: inflation 1.0 % and real wage growth 0.6 % of the BSV give 1.606 %."""
    yearly = results("base").yearly
    assert yearly.loc[2030, "nominal_wage_growth"] == pytest.approx(0.01606, abs=1e-12)
    assert yearly.loc[2130, "nominal_wage_growth"] == pytest.approx(0.01606, abs=1e-12)


# --------------------------------------------------------------------------------------
# Labour force: tables, the BFS, the reference age
# --------------------------------------------------------------------------------------


def test_tables_are_used_unchanged_under_current_law() -> None:
    parameters = inputs("base")
    labour = results("base").labour
    table = parameters.tables["labour_force_participation"]
    np.testing.assert_array_equal(labour.participation, table.in_years(parameters.years))


@pytest.mark.parametrize("scenario", SCENARIOS)
def test_labour_force_of_the_bfs_is_reproduced(scenario: str) -> None:
    """With the population of the BFS the model hits its labour force within 0.2 percent.

    Persons and full-time equivalents, every year 2025 to 2055 (largest deviation 0.15 %).
    """
    yearly = results(scenario, "bfs_scenario").yearly
    labour_force = cube("bfs_szenarien_2025_erwerbsbevoelkerung")
    cell = {
        "Szenario-Variante": LABOUR_FORCE_CUBE[scenario],
        "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
        "Geschlecht": "Geschlecht - Total",
        "Alter": "Alter - Total",
    }
    for year in range(2025, 2056):
        for unit, suffix in (("Erwerbsbevölkerung", ""), ("Erwerbsbevölkerung in VZÄ", "fte_")):
            expected = float(
                labour_force.select({**cell, "Jahr": str(year), "Beobachtungseinheit": unit})
            )
            columns = [f"labour_force_{suffix}men", f"labour_force_{suffix}women"]
            model = float(yearly.loc[year, columns].to_numpy(dtype=float).sum())
            assert abs(model / expected - 1) < 0.002, (unit, year)


def test_eight_support_years_against_three() -> None:
    """Chapter «Erwerb und Lohnsumme», labour force: about 0.15 percent with eight support years.

    With only 2025, 2040 and 2055 as support years the labour force of the cube would be missed by
    up to 0.9 percent (persons up to 0.8 percent), because women grow into the reference age 65
    from 2025 to 2028. Largest deviation 2025–2055 over the three scenarios, persons and FTE,
    started with the population of the BFS.
    """
    years = np.arange(2025, 2056)
    support = [2025, 2040, 2055]
    labour_force_cube = cube("bfs_szenarien_2025_erwerbsbevoelkerung")
    largest = {"eight": 0.0, "three": 0.0, "three_persons": 0.0}
    for scenario in SCENARIOS:
        population = results(scenario, "bfs_scenario").demography.population.population
        for name, unit in (
            ("labour_force_participation", "Erwerbsbevölkerung"),
            ("labour_force_participation_fte", "Erwerbsbevölkerung in VZÄ"),
        ):
            table = inputs(scenario).tables[name]
            known = np.stack([table.values[list(table.years).index(year)] for year in support])
            three = np.apply_along_axis(lambda rates: np.interp(years, support, rates), 0, known)
            cell = {
                "Szenario-Variante": LABOUR_FORCE_CUBE[scenario],
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": "Geschlecht - Total",
                "Alter": "Alter - Total",
                "Beobachtungseinheit": unit,
            }
            expected = np.array(
                [float(labour_force_cube.select({**cell, "Jahr": str(year)})) for year in years]
            )
            for label, rates in (("eight", table.in_years(years)), ("three", three)):
                model = labour_force(population[: len(years)], rates, table.first_age).sum(axis=1)
                deviation = float(np.abs(model / expected - 1).max())
                largest[label] = max(largest[label], deviation)
                if label == "three" and unit == "Erwerbsbevölkerung":
                    largest["three_persons"] = max(largest["three_persons"], deviation)
    assert largest["eight"] == pytest.approx(0.0015, abs=0.00005)
    assert largest["three"] == pytest.approx(0.0090, abs=0.00005)
    assert largest["three_persons"] == pytest.approx(0.0080, abs=0.00005)


def test_participation_changes_little_from_age_to_age_between_30_and_58() -> None:
    """Chapter «Erwerb und Lohnsumme», higher reference age (Entscheid B-2.2).

    In the table in persons, 2025–2055, all scenarios, the rate changes by less than 1.5
    percentage points from one age to the next between 30 and 58; a shift starting at 55 changes
    little there.
    """
    years = np.arange(2025, 2056)
    largest = 0.0
    for scenario in SCENARIOS:
        table = inputs(scenario).tables["labour_force_participation"]
        rates = table.in_years(years)[:, :, 30 - table.first_age : 58 - table.first_age + 1]
        largest = max(largest, float(np.abs(np.diff(rates, axis=2)).max()))
    assert largest < 1.5
    assert largest == pytest.approx(1.495, abs=0.0005)


@pytest.mark.parametrize("from_year", [2025, 2030])
def test_higher_reference_age_raises_the_labour_force_of_older_people_only(from_year: int) -> None:
    """Reference age of men 66 for the cohorts reaching 65 from ``from_year`` on.

    The value of a year applies to the cohort that turns 65 then; its participation rates move
    from the age of 55 on, so in 2026 already. The base year stays observed (shift 0)."""
    base = inputs("base")
    values = dict(base.values)
    values["reference_age_men"] = base["reference_age_men"] + (base.years >= from_year)
    later = run(replace(base, values=values))
    earlier = results("base")
    first = int(base.at_start("participation_shift_first_age"))
    young = slice(0, first - earlier.labour.first_age)
    np.testing.assert_array_equal(
        later.labour.participation[:, :, young], earlier.labour.participation[:, :, young]
    )
    women = (slice(None), 1)
    np.testing.assert_array_equal(
        later.labour.participation[women], earlier.labour.participation[women]
    )
    moved = base.years >= 2026
    for column in ("labour_force_men", "contributions"):
        assert (later.yearly[column][moved] > earlier.yearly[column][moved]).all()
        assert (later.yearly[column][~moved] == earlier.yearly[column][~moved]).all()


def test_shift_rule_reproduces_the_transition_of_women_to_65() -> None:
    """Entscheid B-2.2: women 2025 -> 2028, reference age 64.25 -> 65 (shift 0.75).

    Method report, section «Höheres Referenzalter». Rule plus the general rise of men against the
    change in the cube, in percentage points: age 63: 9.1 against 10.2; age 64: 11.2 against
    11.8; age 65: 10.5 against 9.4. With the reference age of each cohort the shift at the age of
    63 is only 0.5 (cohort 1962: 64.5, cohort 1965: 65), and the rule gives 6.2 against 10.2.
    """
    table = inputs("base").tables["labour_force_participation"]
    years = list(table.years)
    in_2025, in_2028 = table.values[years.index(2025)], table.values[years.index(2028)]
    n_ages = table.first_age + in_2025.shape[-1]

    def rule_at(age: int, shift_at_age: float) -> float:
        shift = np.zeros((1, 2, n_ages))
        shift[0, 1, age] = shift_at_age
        shifted = shift_for_reference_age(in_2025[None], table.first_age, shift, np.array([55.0]))
        k = age - table.first_age
        men_trend = in_2028[0, k] - in_2025[0, k]
        return float(shifted[0, 1, k] - in_2025[1, k] + men_trend)

    for age, rule, cube_change in ((63, 9.1, 10.2), (64, 11.2, 11.8), (65, 10.5, 9.4)):
        k = age - table.first_age
        assert rule_at(age, 0.75) == pytest.approx(rule, abs=0.05)
        assert in_2028[1, k] - in_2025[1, k] == pytest.approx(cube_change, abs=0.05)
    assert rule_at(63, 0.5) == pytest.approx(6.2, abs=0.05)


# --------------------------------------------------------------------------------------
# Parameters from the cube of cross-border commuters
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize("scenario", SCENARIOS)
@pytest.mark.parametrize("sex", list(SEXES))
def test_cross_border_commuters_equal_the_cube_in_every_year(scenario: str, sex: str) -> None:
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, REGISTRY)
    years = np.arange(2025, 2056)
    in_file = evaluate(parameter_set[f"cross_border_commuters_{sex}"].spec_for(scenario), years)
    commuters = cube("bfs_szenarien_2025_grenzgaenger")
    in_cube = [
        float(
            commuters.select(
                {"Szenario": COMMUTER_CUBE[scenario], "Geschlecht": SEXES[sex], "Jahr": str(year)}
            )
        )
        for year in years
    ]
    np.testing.assert_array_equal(in_file, in_cube)
    after = parameter_set[f"cross_border_commuters_{sex}_after_2055"].spec_for(scenario)
    assert after == in_cube[-1]


# --------------------------------------------------------------------------------------
# Comparison with the financial perspectives of the BSV (method report, table)
# --------------------------------------------------------------------------------------


def test_comparison_with_the_bsv_keeps_the_documented_numbers() -> None:
    """Reference scenario, started with the population of the BFS scenario like the BSV
    (Entscheid D-4.2): −0.15 % in 2026, at most +1.10 % (2040), the only year outside ±1 %.

    With the observed population next to it: −0.15 %, at most +1.13 %, outside in 2040 as well.
    The contributions of a year follow the mean of the labour volume at both ends of the year
    (Entscheid C-5.8); with the volume of December the model was outside from 2034 on.
    """
    comparison = compare_contributions_with_bsv(inputs("base"))
    assert list(comparison["year"]) == list(range(2026, 2041))
    deviation = comparison.set_index("year")["deviation"]
    assert deviation[2026] == pytest.approx(-0.00151, abs=0.00005)
    assert deviation.max() == pytest.approx(0.01096, abs=0.00005)
    assert int(comparison["year"].to_numpy()[comparison["deviation"].to_numpy().argmax()]) == 2040
    outside = {int(year) for year in comparison.loc[~comparison["within"], "year"]}
    assert outside == {2040}
    assert (deviation.loc[2027:] > 0).all()
    observed = compare_contributions_with_bsv(inputs("base"), "observed")
    assert observed["deviation"].to_numpy()[0] == pytest.approx(-0.00147, abs=0.00005)
    assert observed["deviation"].max() == pytest.approx(0.01127, abs=0.00005)
    outside_observed = {int(year) for year in observed.loc[~observed["within"], "year"]}
    assert outside_observed == {2040}


@pytest.mark.parametrize(("scenario", "largest"), [("low", 0.00555), ("high", 0.0064)])
def test_low_and_high_keep_the_documented_numbers(scenario: str, largest: float) -> None:
    """No tolerance applies (Entscheid D-4.1); the table reports the deviations."""
    comparison = compare_contributions_with_bsv(inputs(scenario))
    assert comparison["deviation"].abs().max() == pytest.approx(largest, abs=0.00005)


def test_the_assumptions_of_the_bsv_give_more_than_its_contributions() -> None:
    """Entscheid D-4.4: the BSV's own assumptions, compounded from its contributions
    2025, lie 1.2 percent above its contributions 2040.

    Growth per year (1 + labour force in FTE)(1 + real wage growth)(1 + 0.64 σ_men + 0.36 σ_women),
    all from the table of exogenous assumptions; for 2031 to 2039 the mean 2030–2039 applies.
    Recomputed here by hand for 2026 and 2027: (1.008 · 1.004 · (1 + 0.64 · 0.003 + 0.36 · 0.006))
    and the same with 1.006 and 1.005.
    """
    tables = load_reference(paths.REFERENCE_DIR / "bsv_finanzperspektiven_2026.csv")
    paid = tables[
        (tables["quantity"] == "contributions")
        & (tables["variant"] == "geltende_ordnung")
        & (tables["price_basis"] == "konstante Preise 2025")
        & (tables["scenario"] == "base")
    ].set_index("year")["value"]
    gap = explain_contribution_gap_with_bsv(inputs("base")).set_index("year")
    structural = 1 + 0.64 * 0.003 + 0.36 * 0.006
    by_hand = float(paid[2025]) * 1.008 * 1.004 * structural / float(paid[2026]) - 1
    assert gap.loc[2026, "bsv"] == pytest.approx(by_hand, abs=1e-12)
    two_years = by_hand + 1
    two_years *= float(paid[2026]) * 1.006 * 1.005 * structural / float(paid[2027])
    assert gap.loc[2027, "bsv"] == pytest.approx(two_years - 1, abs=1e-12)
    assert gap.loc[2040, "bsv"] == pytest.approx(0.0121, abs=0.00005)


@pytest.mark.parametrize(
    ("scenario", "in_2035", "in_2040"), [("low", -0.00323, -0.00457), ("high", -0.00082, 0.00194)]
)
def test_own_assumptions_of_the_bsv_use_the_mean_of_2030_to_2039(
    scenario: str, in_2035: float, in_2040: float
) -> None:
    """The BSV names one mean for 2030–2039; in «tief» and «hoch» it differs from 2029.

    Carrying the row of 2029 through 2039 instead would move the value of 2040 to about +0.54 %
    (low) and +1.19 % (high).
    """
    gap = explain_contribution_gap_with_bsv(inputs(scenario)).set_index("year")
    assert gap.loc[2035, "bsv"] == pytest.approx(in_2035, abs=0.00001)
    assert gap.loc[2040, "bsv"] == pytest.approx(in_2040, abs=0.00001)


def test_parts_of_the_deviation_from_the_bsv_multiply_to_the_deviation() -> None:
    """Method report, table «Woher die Abweichung kommt» (Entscheid D-4.4).

    2040: deviation +1.10 % = labour volume +0.09 %, the BSV itself +1.21 %, rest −0.20 %;
    labour volume 2027 +0.21 %, 2030 +0.47 %. The volume is the mean of the year, as the
    contributions count it (Entscheid C-5.8). The rest is the weighting by sex (−0.28 %: the
    volume of the women grows faster, and in the model it weighs with their share of the income,
    36 %, not of the FTE), times the structural factor by sex (+0.08 %); the allowance adds
    nothing in 2040 (−0.001 %).
    """
    gap = explain_contribution_gap_with_bsv(inputs("base")).set_index("year")
    product = (1 + gap["start"]) * (1 + gap["volume"]) * (1 + gap["bsv"]) * (1 + gap["rest"])
    np.testing.assert_allclose(product - 1, gap["deviation"], rtol=0, atol=1e-12)
    assert gap.loc[2040, "deviation"] == pytest.approx(0.01096, abs=0.00005)
    assert gap.loc[2040, "volume"] == pytest.approx(0.00089, abs=0.00005)
    assert gap.loc[2040, "rest"] == pytest.approx(-0.00199, abs=0.00005)
    assert gap.loc[2027, "volume"] == pytest.approx(0.00206, abs=0.00005)
    assert gap.loc[2030, "volume"] == pytest.approx(0.00473, abs=0.00005)
    assert abs(float(gap["start"].to_numpy()[0])) < 0.00002
    run_base = results("base", "bfs_scenario")
    yearly = run_base.yearly
    volume = yearly[["labour_volume_of_year_men", "labour_volume_of_year_women"]].to_numpy()
    weight = run_base.labour.gross_income_start / run_base.labour.gross_income_start.sum()
    by_income = (weight * volume / volume[0]).sum(axis=1)
    by_fte = volume.sum(axis=1) / volume[0].sum()
    k = list(yearly.index).index(2040)
    weighting = by_income[k] / by_fte[k] - 1
    assert weighting == pytest.approx(-0.002818, abs=0.00001)
    allowance = contribution_growth_factors(
        inputs("base"), run_base.demography.population.population, run_base.labour
    )["allowance"]
    assert float(allowance[2040]) - 1 == pytest.approx(-0.000012, abs=0.000005)
    rest = float(gap["rest"][2040])
    by_sex = (1 + rest) / ((1 + weighting) * float(allowance[2040])) - 1
    assert by_sex == pytest.approx(0.00084, abs=0.00005)
    assert volume[0, 1] / volume[0].sum() == pytest.approx(0.41, abs=0.005)
    assert gap.loc[2035, "rounding"] == pytest.approx(1.0005**10 - 1, abs=1e-12)


def test_consequences_of_the_contributions_for_result_and_fund() -> None:
    """Method report, «Folgen für Umlageergebnis und Fonds» (Entscheid D-4.1).

    Current prices, started with the population of the BFS scenario: −60 Mio. francs in 2026,
    +590 Mio. in 2040 = 0.69 % of the expenditure of the BSV (limit of the pay-as-you-go result:
    1 %). Summed without interest: from 2039 on more than 5 % of a year's expenditure (limit of the
    fund), 2040 5.8 %. With the observed population: −59 and +608 Mio. francs, 0.71 %, from 2039
    on, 2040 6.0 %.
    """
    consequences = contribution_gap_consequences(inputs("base")).set_index("year")
    assert consequences.loc[2026, "difference"] == pytest.approx(-60, abs=1)
    assert consequences.loc[2040, "difference"] == pytest.approx(590, abs=1)
    assert consequences["share"].max() == pytest.approx(0.0069, abs=0.00005)
    assert (consequences["share"] < consequences["limit_result"]).all()
    above = consequences.index[consequences["cumulated_share"] > consequences["limit_fund"]]
    assert int(above.min()) == 2039
    assert consequences.loc[2040, "cumulated_share"] == pytest.approx(0.0583, abs=0.0005)
    observed = contribution_gap_consequences(inputs("base"), "observed").set_index("year")
    assert observed.loc[2026, "difference"] == pytest.approx(-59, abs=1)
    assert observed.loc[2040, "difference"] == pytest.approx(608, abs=1)
    assert observed["share"].max() == pytest.approx(0.0071, abs=0.00005)
    assert observed.loc[2040, "cumulated_share"] == pytest.approx(0.0602, abs=0.0005)


# --------------------------------------------------------------------------------------
# Tables and their script
# --------------------------------------------------------------------------------------


def test_every_table_of_module_b_has_a_file_of_the_script() -> None:
    parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, REGISTRY)
    folder = SCRIPT.TARGET_DIR.as_posix() + "/"
    files = {t.file for t in parameter_set.tables.values() if t.file.startswith(folder)}
    assert files == {(SCRIPT.TARGET_DIR / f"{name}.csv").as_posix() for name in SCRIPT.TABLES}


@pytest.mark.parametrize("name", ["labour_force_participation", "labour_force_participation_fte"])
def test_table_files_are_what_the_script_writes(name: str) -> None:
    try:
        frame = SCRIPT.with_count_check(name)(REGISTRY, paths.REPO_ROOT)
    except ReferenceValueError as error:
        pytest.skip(f"Originaldatei nicht auf diesem Rechner: {error}")
    target = Path(paths.REPO_ROOT) / SCRIPT.TARGET_DIR / f"{name}.csv"
    assert target.read_bytes().decode("utf-8") == reference_csv(frame, SCRIPT.EXTRA_COLUMNS)


# --------------------------------------------------------------------------------------
# Orders of magnitude cited in the method report
# --------------------------------------------------------------------------------------


def _contributions_with(changes: dict[str, np.ndarray]) -> pd.Series:
    base = inputs("base")
    return run(replace(base, values={**base.values, **changes})).yearly["contributions"]


def test_children_below_the_first_contributing_age_are_left_out() -> None:
    """Art. 3 para. 2 let. a AHVG (Entscheid B-2.3).

    The ages 15 to 17 are 2.42 % of the resident FTE in 2025 and 2.16 % in 2040. Counting them,
    as with a first contributing age of 15, the contributions would be lower: by 0.25 % in 2040
    and 0.20 % in 2070 and 2130 (reference scenario).
    """
    yearly = results("base").yearly
    every = yearly["labour_force_fte_men"] + yearly["labour_force_fte_women"]
    contributing = (
        yearly["contributing_labour_force_fte_men"] + yearly["contributing_labour_force_fte_women"]
    )
    share = 1 - contributing / every
    assert share[2025] == pytest.approx(0.0242, abs=0.00005)
    assert share[2040] == pytest.approx(0.0216, abs=0.00005)
    base = inputs("base")
    from_15 = {"contribution_first_age": np.full_like(base["contribution_first_age"], 15.0)}
    ratio = yearly["contributions"] / _contributions_with(from_15) - 1
    assert ratio[2040] == pytest.approx(0.0025, abs=0.00005)
    assert ratio[2070] == pytest.approx(0.0020, abs=0.00005)
    assert ratio[2130] == pytest.approx(0.0020, abs=0.00005)


def test_without_short_term_residents_contributions_are_a_little_higher() -> None:
    """Chapter «Erwerb und Lohnsumme», simplifications: +0.07 % in 2040, +0.14 % in 2130."""
    without = {
        f"short_term_residents_{sex}": np.zeros_like(inputs("base").years, float) for sex in SEXES
    }
    ratio = _contributions_with(without) / results("base").yearly["contributions"] - 1
    assert ratio[2040] == pytest.approx(0.0007, abs=0.00005)
    assert ratio[2130] == pytest.approx(0.0014, abs=0.00005)


def test_commuters_earning_ten_percent_less_lower_the_contributions() -> None:
    """Chapter «Erwerb und Lohnsumme», simplifications: −0.15 % in 2040, −0.28 % in 2055.

    With the same wage per FTE for everybody, 10 % less wage for the commuters is the same as
    10 % fewer commuters.
    """
    base = inputs("base")
    fewer = {
        name: 0.9 * base[name]
        for name in ("cross_border_commuters_men", "cross_border_commuters_women")
    }
    ratio = _contributions_with(fewer) / results("base").yearly["contributions"] - 1
    assert ratio[2040] == pytest.approx(-0.0015, abs=0.00005)
    assert ratio[2055] == pytest.approx(-0.0028, abs=0.00005)


def test_mean_of_two_year_ends_lowers_the_first_contributions() -> None:
    """Entscheid C-5.8: −0.41 % in 2026, −0.18 % in 2040, +0.01 % in 2055 against the December.

    The contributions follow the mean of the labour volume at both ends of the year. Until the
    final check they followed the volume of December, and this test measured what the mean would
    change with the growth of 2026 in the place of the unknown growth of 2025 (+0.25 % in 2040).
    The growth of 2025 is measured now and small (0.19 % men, 0.11 % women), the one of 2026 is
    not (1.0 %): of a strong first year the mean counts only half.
    """
    yearly = results("base").yearly
    of_december = {"amounts_from_two_year_ends": np.zeros(len(yearly))}
    ratio = yearly["contributions"] / _contributions_with(of_december) - 1
    assert ratio[2025] == pytest.approx(0, abs=1e-9)
    assert ratio[2026] == pytest.approx(-0.0041, abs=0.00005)
    assert ratio[2040] == pytest.approx(-0.0018, abs=0.00005)
    assert ratio[2055] == pytest.approx(0.0001, abs=0.00005)
    volume = (yearly["labour_volume_men"] + yearly["labour_volume_women"]).to_numpy()
    of_the_year = (
        yearly["labour_volume_of_year_men"] + yearly["labour_volume_of_year_women"]
    ).to_numpy()
    np.testing.assert_allclose(of_the_year[1:], (volume[:-1] + volume[1:]) / 2, rtol=1e-12)
    assert volume[1] / volume[0] - 1 == pytest.approx(0.0103, abs=0.00005)


def test_structural_factor_added_instead_of_multiplied() -> None:
    """Chapter «Erwerb und Lohnsumme»: 0.14 % lower in 2040 and 0.35 % lower in 2070.

    Added: each sex grows by (1 + volume growth)(1 + nominal wage growth) + σ instead of the
    product with (1 + σ).
    """
    base = inputs("base")
    run_base = results("base")
    yearly = run_base.yearly
    volume = yearly[["labour_volume_of_year_men", "labour_volume_of_year_women"]].to_numpy()
    growth = volume[1:] / volume[:-1]
    wages = 1 + yearly["nominal_wage_growth"].to_numpy()[1:, None]
    sigma = np.stack([base["structural_factor_men"], base["structural_factor_women"]], axis=1)[1:]
    start = run_base.labour.gross_income_start
    multiplied = np.cumprod(growth * wages * (1 + sigma), axis=0) @ start
    added = np.cumprod(growth * wages + sigma, axis=0) @ start
    ratio = pd.Series(added / multiplied - 1, index=yearly.index[1:])
    assert ratio[2040] == pytest.approx(-0.0014, abs=0.00005)
    assert ratio[2070] == pytest.approx(-0.0035, abs=0.00005)


@pytest.mark.parametrize(
    ("pass_through", "persons_2026", "persons_2030", "contributions_2026", "contributions_2030"),
    [(0.5, 5503, 17857, 0.0006, 0.0034), (1.0, 11005, 35713, 0.0011, 0.0063)],
)
def test_reference_age_66_for_women_moves_the_cohorts_from_1964_on(
    pass_through: float,
    persons_2026: int,
    persons_2030: int,
    contributions_2026: float,
    contributions_2030: float,
) -> None:
    """Women 66 for the cohorts reaching 65 from 2026 on: the law fixes the transition cohorts
    1961 to 1963, so the first cohort that moves is 1964; in 2026 the cohorts aged 55 to 62.

    The default is 0.5: everybody works half a year longer (decision C-1.4). With 1 behaviour
    follows the law fully. The chapters «Erwerb und Lohnsumme» and «Grenzen» name the numbers. The
    persons are those of December; the contributions of 2026 follow the mean of the year (decision
    C-5.8), so they show half of the step."""
    base = inputs("base")
    assert base.at_start("reference_age_pass_through_labour") == 0.5
    reference_age = base["reference_age_women"].copy()
    reference_age[base.years >= 2026] = 66.0
    later = run(
        replace(
            base,
            values={
                **base.values,
                "reference_age_women": reference_age,
                "reference_age_pass_through_labour": np.full(len(base.years), pass_through),
            },
        )
    )
    yearly = results("base").yearly
    persons = later.yearly["labour_force_men"] + later.yearly["labour_force_women"]
    more = persons - (yearly["labour_force_men"] + yearly["labour_force_women"])
    assert more[2026] == pytest.approx(persons_2026, abs=1)
    assert more[2030] == pytest.approx(persons_2030, abs=1)
    ratio = later.yearly["contributions"] / yearly["contributions"] - 1
    assert ratio[2026] == pytest.approx(contributions_2026, abs=0.00005)
    assert ratio[2030] == pytest.approx(contributions_2030, abs=0.00005)


def test_without_structural_factor_contributions_are_lower() -> None:
    """Chapter «Erwerb und Lohnsumme»: 6.0 percent lower in 2040, 16.9 percent in 2070."""
    base = inputs("base")
    zero = {
        name: np.zeros_like(base[name])
        for name in ("structural_factor_men", "structural_factor_women")
    }
    ratio = _contributions_with(zero) / results("base").yearly["contributions"] - 1
    assert ratio[2040] == pytest.approx(-0.060, abs=0.0005)
    assert ratio[2070] == pytest.approx(-0.169, abs=0.0005)


def test_constant_cross_border_commuters_lower_the_contributions() -> None:
    """Chapter «Erwerb und Lohnsumme»: 2.2 percent lower in 2040 if their number stays at 2025."""
    base = inputs("base")
    constant = {
        name: np.full_like(base[name], base.at_start(name))
        for name in ("cross_border_commuters_men", "cross_border_commuters_women")
    }
    ratio = _contributions_with(constant) / results("base").yearly["contributions"] - 1
    assert ratio[2040] == pytest.approx(-0.022, abs=0.0005)


def test_short_term_residents_share_of_the_labour_volume() -> None:
    """Chapter «Erwerb und Lohnsumme», simplifications: 0.73 percent of the FTE in 2025, then lower."""
    yearly = results("base").yearly
    fte = sum(
        yearly[f"contributing_labour_force_fte_{sex}"]
        / yearly[f"contributing_labour_force_{sex}"]
        * yearly[f"short_term_residents_{sex}"]
        for sex in SEXES
    )
    volume = yearly["labour_volume_men"] + yearly["labour_volume_women"]
    share = pd.Series(fte / volume)
    assert share[2025] == pytest.approx(0.0073, abs=0.00005)
    assert (share.diff().dropna() < 0).all()


@pytest.mark.parametrize(("scenario", "largest"), [("base", 0.0015), ("high", 0.0053)])
def test_ages_from_85_with_the_rate_of_age_84(scenario: str, largest: float) -> None:
    """Chapter «Erwerb und Lohnsumme», simplifications: rate of age 84 at most 3.5 percent.

    With it, the ages from 85 would add at most 0.15 percent to the labour force (reference
    scenario) and up to 0.53 percent in «hoch» towards 2130.
    """
    run_scenario = results(scenario)
    labour = run_scenario.labour
    rate_84 = labour.participation[:, :, 84 - labour.first_age]
    population = run_scenario.demography.population.population
    added = (population[:, :, 85:] * rate_84[:, :, None] / 100).sum(axis=(1, 2))
    persons = run_scenario.yearly[["labour_force_men", "labour_force_women"]].to_numpy().sum(axis=1)
    assert (added / persons).max() == pytest.approx(largest, abs=0.00005)
    assert results("high").labour.participation[:, :, 84 - labour.first_age].max() == (
        pytest.approx(3.5, abs=0.01)
    )


def test_reconstruction_of_the_bsv_keeps_the_contributions_within_one_percent() -> None:
    """Chapter «Erwerb und Lohnsumme», threshold and reconstruction of the BSV (Entscheid D-4.5).

    Inflation, real wages and both structural factors moved by −0.02 percentage points:
    contributions 2026–2040 between −0.19 and +0.49 percent of the BSV, all within ±1 percent;
    their part of the fund in 2040 is +1.52 percent of a year's expenditure.
    """
    scenario = load_inputs(paths.REPO_ROOT / "parameters" / "scenarios" / "bsv_nachbau.yaml")
    comparison = compare_contributions_with_bsv(scenario)
    assert comparison["deviation"].min() == pytest.approx(-0.0019, abs=0.00005)
    assert comparison["deviation"].max() == pytest.approx(0.0049, abs=0.00005)
    assert comparison["within"].all()
    consequences = contribution_gap_consequences(scenario).set_index("year")
    assert consequences.loc[2040, "cumulated_share"] == pytest.approx(0.0152, abs=0.00005)


def test_nominal_wage_growth_against_the_rounded_value_of_the_bsv() -> None:
    """Chapter «Erwerb und Lohnsumme», wages: at most 0.006 percentage points apart, 2026–2040.

    The BSV gives the nominal wage growth with one decimal; for 2030 to 2039 its mean applies.
    """
    table = load_reference(paths.REFERENCE_DIR / "bsv_exogene_annahmen_2026.csv")
    rows = table[(table["quantity"] == "nominal_wage_growth") & (table["scenario"] == "base")]
    named = dict(zip(rows["year"].astype(int), rows["value"].astype(float) / 100, strict=True))
    model = results("base").yearly["nominal_wage_growth"]
    gaps = [
        abs(float(model[year]) - named[max(y for y in named if y <= year)])
        for year in range(2026, 2041)
    ]
    assert max(gaps) == pytest.approx(0.00006, abs=1e-9)


def test_other_income_2025_with_adjusted_calibration_leaves_the_contributions() -> None:
    """Chapter «Erwerb und Lohnsumme», calibration: at most 0.0004 % in 2026–2040.

    Income 2025 set so that κ_C equals the ratio of 2024 (1.0004), κ_C adjusted so that the
    contributions 2025 stay the same. Only the weight of the allowance in the start value moves.
    """
    base = inputs("base")
    factor = base.at_start("contribution_calibration") / 1.0004
    other = {
        "ahv_income_start": base["ahv_income_start"] * factor,
        "contribution_calibration": base["contribution_calibration"] / factor,
    }
    ratio = _contributions_with(other) / results("base").yearly["contributions"] - 1
    assert ratio[2025] == pytest.approx(0, abs=1e-12)
    assert ratio.loc[2026:2040].abs().max() == pytest.approx(0.0000024, abs=0.0000001)


def test_observed_population_adds_a_little_to_the_deviation_from_the_bsv() -> None:
    """Chapter «Erwerb und Lohnsumme», comparison with the BSV: 0.003 to 0.035 percentage points.

    The deviation with the observed population minus the one with the population of the BFS
    scenario, 2026–2040.
    """
    bfs = compare_contributions_with_bsv(inputs("base")).set_index("year")["deviation"]
    observed = compare_contributions_with_bsv(inputs("base"), "observed")
    difference = observed.set_index("year")["deviation"] - bfs
    assert difference.min() == pytest.approx(0.0000331, abs=0.000001)
    assert difference.max() == pytest.approx(0.00035, abs=0.000005)


def test_structural_factors_after_2040_by_sex_would_let_women_overtake_men() -> None:
    """Chapter «Erwerb und Lohnsumme», after the official horizon (Entscheid B-1.4).

    AHV income per FTE of women relative to men. With the common value after 2040 it stays at
    85 percent; with the values of 2040 continued by sex (men 0.3 %, women 0.6 %) women earn
    more from 2094 on, in 2130 11.7 percent more with the observed population at the start; with
    the population of the BFS scenario from 2093 on, in 2130 11.8 percent more.
    """

    def women_to_men(yearly: pd.DataFrame) -> pd.Series:
        women = yearly["ahv_income_women"] / yearly["labour_volume_of_year_women"]
        return women / (yearly["ahv_income_men"] / yearly["labour_volume_of_year_men"])

    common = women_to_men(results("base").yearly)
    assert common.loc[2040:].min() == pytest.approx(0.853, abs=0.0005)
    assert common.loc[2040:].max() == pytest.approx(0.853, abs=0.0005)
    base = inputs("base")
    by_sex = {}
    for sex in SEXES:
        path = base[f"structural_factor_{sex}"].copy()
        path[base.years > 2040] = path[base.years == 2040][0]
        by_sex[f"structural_factor_{sex}"] = path
    starts: tuple[tuple[StartPopulation, int, float], ...] = (
        ("observed", 2094, 0.117),
        ("bfs_scenario", 2093, 0.118),
    )
    for start, first_year, in_2130 in starts:
        separate = women_to_men(run(replace(base, values={**base.values, **by_sex}), start).yearly)
        assert int(separate.index[(separate > 1).to_numpy()].min()) == first_year
        assert separate[2130] - 1 == pytest.approx(in_2130, abs=0.0005)


# --------------------------------------------------------------------------------------
# Scenario files
# --------------------------------------------------------------------------------------


def test_run_with_an_own_inflation_is_official_in_no_year(tmp_path: Path) -> None:
    """A scenario file may replace an official input of module B by an own assumption."""
    decision = {"id": "entscheid_b_1_3", "at": "Entscheid B-1.3"}
    own = {"value": 0.02, "sources": [decision], "rationale": "Test", "set_by": "Projekt OpenAHV"}
    content = {
        "schema_version": 1,
        "id": "more_inflation",
        "label": "Mehr Teuerung",
        "description": "Test",
        "based_on": "base",
        "overrides": {"inflation": {**own, "kind": "assumption"}, "inflation_after_2040": own},
    }
    path = write_yaml(tmp_path / "more_inflation.yaml", content)
    result = run(load_inputs(path))
    assert result.labour.official_until == 2025
    assert result.yearly.loc[2030, "inflation"] == 0.02
    assert result.yearly.loc[2060, "inflation"] == 0.02


# --------------------------------------------------------------------------------------
# Women aged 64, working pensioners, commuters
# --------------------------------------------------------------------------------------


def test_women_aged_64_in_the_transition_to_reference_age_65() -> None:
    """AHV 21 on the contribution side, 2025 to 2028, reference scenario.

    Table (BFS cube, women, 64 years): 41.41391525 % in 2025 and 53.25791394 % in 2028.
    In between linear: 2026 = 41.41391525 + 11.84399869 / 3 = 45.36191481;
    2027 = 41.41391525 + 2 · 3.94799956 = 49.30991437. The cube itself has 45.31480511 and
    49.31003185, so the support years keep the steps of AHV 21 within 0.05 percentage points.
    Women aged 64 are below the general reference age 65 of the parameter in every one of these
    years, so by it they would count as labour force with their whole income and get no allowance
    (share of year 0). By law the women born 1960 to 1963 reach 64 to 64¾ years; the model uses the
    reference age of the cohort for them, which the next test fixes.
    """
    labour = results("base").labour
    k = 64 - labour.first_age
    rates = labour.participation[:4, 1, k]
    np.testing.assert_allclose(
        rates, [41.41391525, 45.36191481, 49.30991437, 53.25791394], rtol=0, atol=1e-7
    )
    assert abs(rates[1] - 45.31480511) < 0.05 and abs(rates[2] - 49.31003185) < 0.05
    population = results("base").demography.population.population
    women_64 = population[:4, 1, 64] * rates / 100
    assert (np.diff(women_64) > 0).all()
    reference_age = inputs("base")["reference_age_women"][:4]
    assert (reference_age == 65).all()
    assert (share_of_year_above(64 - reference_age) == 0).all()


def test_allowance_uses_the_reference_age_of_each_cohort() -> None:
    """Women born 1960 to 1963 (AHV 21): the allowance follows the reference age by cohort.

    By law (AHVG, transitional provisions of AHV 21): born 1960 or earlier 64 years, 1961 64¼,
    1962 64½, 1963 64¾, from 1964 65. With these ages and the model's ρ, population and rates
    the working pensioners of the model are recomputed by hand in every year.
    """
    base = inputs("base")
    run_base = results("base")
    labour = run_base.labour
    population = run_base.demography.population.population
    ages = labour.first_age + np.arange(labour.participation.shape[-1])
    cohort = base.years[:, None] - ages[None, :]
    legal = np.select(
        [cohort <= 1960, cohort == 1961, cohort == 1962, cohort == 1963],
        [64.0, 64.25, 64.5, 64.75],
        65.0,
    )
    women = population[:, 1, ages[0] : ages[-1] + 1] * labour.participation[:, 1, :] / 100
    by_hand = (women * share_of_year_above(ages[None, :] - legal)).sum(axis=1)
    np.testing.assert_allclose(
        run_base.yearly["working_pensioners_women"].to_numpy(), by_hand, rtol=1e-12
    )


def test_simple_share_of_the_year_changes_the_contributions_by_less_than_a_hundredth() -> None:
    """Entscheid B-4.2: the exact ρ and the start in the following month are left out.

    The exact average over the birthdays of the year, (1 + d)² / 2 below and
    1/2 + d − d² / 2 above the reference age, taken at d − 1/24 for the start in the month
    after, changes the contributions by at most 0.0062 % in every scenario up to 2130.
    """

    def exact(
        population: np.ndarray, rates: np.ndarray, first_age: int, reference_age: np.ndarray
    ) -> np.ndarray:
        ages = first_age + np.arange(rates.shape[-1])
        gap = np.clip(ages[None, None, :] - reference_age[:, :, ages] - 1 / 24, -1, 1)
        share = np.where(gap < 0, (1 + gap) ** 2 / 2, 1 / 2 + gap - gap**2 / 2)
        return labour_force(population, rates * share, first_age)

    largest = 0.0
    for scenario in SCENARIOS:
        with pytest.MonkeyPatch.context() as patch:
            patch.setattr(labour_module, "working_pensioners", exact)
            refined = run(inputs(scenario)).yearly["contributions"]
        simple = results(scenario).yearly["contributions"]
        largest = max(largest, float((refined / simple - 1).abs().max()))
    assert largest < 0.0001
    assert largest == pytest.approx(0.000062, abs=0.000001)


def test_allowance_of_working_pensioners_in_2025() -> None:
    """The allowance takes 0.43 percent of the income before it in 2025 (about 2.0 bn francs).

    62 percent of these incomes are below the allowance and are free only up to their own amount
    (Entscheid B-4.5); with the full allowance for everybody it was 0.70 percent."""
    yearly = results("base").yearly
    exempt = float(yearly["pensioner_allowance_total"].to_numpy()[0])
    income = float(yearly["ahv_income"].to_numpy()[0])
    assert exempt / (income + exempt) == pytest.approx(0.0043, abs=0.00005)
    assert exempt == pytest.approx(1970, abs=1)


def test_commuters_growing_like_residents_give_the_contributions_without_them() -> None:
    """Commuters at 10 percent of the resident labour force in every year count only once.

    Their income is in the measured income of 2025; if they grow like the residents, the
    contributions equal those of a run without commuters and without short-term residents.
    """
    base = inputs("base")
    labour_force = {
        sex: results("base").yearly[f"contributing_labour_force_{sex}"].to_numpy()
        for sex in ("men", "women")
    }
    without = {f"short_term_residents_{sex}": np.zeros_like(base.years, float) for sex in SEXES}
    without |= {f"cross_border_commuters_{sex}": np.zeros_like(base.years, float) for sex in SEXES}
    with_commuters = dict(without)
    with_commuters |= {
        f"cross_border_commuters_{sex}": 0.1 * labour_force[sex] for sex in ("men", "women")
    }
    np.testing.assert_allclose(
        _contributions_with(with_commuters).to_numpy(),
        _contributions_with(without).to_numpy(),
        rtol=1e-12,
    )


def test_contributions_2025_do_not_depend_on_the_number_of_commuters() -> None:
    """Doubling the commuters in every year leaves the measured year 2025 unchanged."""
    base = inputs("base")
    doubled = {
        name: 2 * base[name]
        for name in ("cross_border_commuters_men", "cross_border_commuters_women")
    }
    paid = _contributions_with(doubled)
    assert float(paid.to_numpy()[0]) == pytest.approx(
        float(results("base").yearly["contributions"].to_numpy()[0]), abs=1e-6
    )
    assert float(paid[2040]) > float(results("base").yearly["contributions"][2040])


# --------------------------------------------------------------------------------------
# Intermediate quantities against the BSV, growth by driver
# --------------------------------------------------------------------------------------


def test_wage_bill_against_the_one_implied_by_the_bsv() -> None:
    """Contributions / rate against expenditure / «Ausgaben in % der AHV-Lohnsumme» (no tolerance).

    Started with the population of the BFS scenario: 2026 −0.70 %, 2040 +1.11 %; the share of the
    BSV has one decimal (about ±0.4 percent). With the observed population: −0.69 % and +1.14 %.
    """
    comparison = compare_wage_bill_with_bsv(inputs("base")).set_index("year")
    assert list(comparison.index) == list(range(2026, 2041))
    assert comparison.loc[2026, "deviation"] == pytest.approx(-0.0070, abs=0.00005)
    assert comparison.loc[2040, "deviation"] == pytest.approx(0.0111, abs=0.00005)
    assert (comparison["rounding"] > 0.0037).all() and (comparison["rounding"] < 0.0043).all()


def test_fte_growth_against_the_assumption_of_the_bsv() -> None:
    """With commuters the labour volume grows about like the BSV assumes, except in 2026 and 2027.

    Both as the mean of the year, as the contributions count (Entscheid C-5.8). 2026: model
    0.59 %, BSV 0.8 %; 2027: 1.01 % against 0.6 %, together 1.61 against 1.40 %. Residents of all
    ages alone 0.54 % in 2026 and 0.91 % in 2027. 2030–2039: model 0.66 %, residents alone 0.54 %,
    BSV 0.7 %.
    """
    comparison = compare_fte_growth_with_bsv(inputs("base")).set_index("period")
    assert comparison.loc["2026", "difference"] == pytest.approx(-0.21, abs=0.005)
    assert comparison.loc["2027", "difference"] == pytest.approx(0.41, abs=0.005)
    assert comparison.loc["2026", "resident"] == pytest.approx(0.0054, abs=0.00005)
    assert comparison.loc["2027", "resident"] == pytest.approx(0.0091, abs=0.00005)
    assert comparison.loc["2030-2039", "volume"] == pytest.approx(0.0066, abs=0.00005)
    assert comparison.loc["2030-2039", "resident"] == pytest.approx(0.0054, abs=0.00005)
    assert (comparison.loc[["2028", "2029", "2030-2039", "2040"], "difference"].abs() < 0.16).all()


def test_growth_factors_multiply_to_the_growth_of_the_contributions() -> None:
    """Decomposition 2025 → 2040: contributions +47.6 %; population +6.1 %, structure +6.4 %.

    Method report: population, participation and commuters together about 11 percent, structural
    factor and real wages 6.4 and 9.1 percent.

    The product equals the growth of the contributions by construction (the allowance factor is what
    remains); the pinned factors are what can fail. Allowance: −0.002 % in 2040, +0.32 % in 2130.
    """
    run_base = results("base")
    factors = contribution_growth_factors(
        inputs("base"), run_base.demography.population.population, run_base.labour
    )
    paid = run_base.yearly["contributions"]
    np.testing.assert_allclose(factors.prod(axis=1), paid / paid.iloc[0], rtol=1e-12)
    in_2040 = factors.to_dict(orient="index")[2040]
    assert in_2040["population"] == pytest.approx(1.0607, abs=0.00005)
    assert in_2040["participation"] == pytest.approx(1.0290, abs=0.00005)
    assert in_2040["non_residents"] == pytest.approx(1.0156, abs=0.00005)
    assert in_2040["structure"] == pytest.approx(1.0639, abs=0.00005)
    assert in_2040["real_wages"] == pytest.approx(1.0906, abs=0.00005)
    labour_force_together = in_2040["population"] * in_2040["participation"]
    assert labour_force_together * in_2040["non_residents"] == pytest.approx(1.1085, abs=0.0005)
    assert float(np.prod(list(in_2040.values()))) == pytest.approx(1.4755, abs=0.00005)
    assert in_2040["allowance"] == pytest.approx(0.999981, abs=0.000001)
    assert factors.loc[2130, "allowance"] == pytest.approx(1.00318, abs=0.00001)
    assert (factors["rate"] == 1).all()


def test_without_allowance_its_growth_factor_is_one() -> None:
    """The factor «allowance» is what remains after the other factors.

    With an allowance of 0 it must be exactly 1; a wrong factor before it would show up here.
    """
    base = inputs("base")
    none = replace(
        base, values={**base.values, "pensioner_allowance": np.zeros_like(base.years, float)}
    )
    result = run(none)
    factors = contribution_growth_factors(
        none, result.demography.population.population, result.labour
    )
    np.testing.assert_allclose(factors["allowance"], 1, rtol=0, atol=1e-12)
    paid = result.yearly["contributions"]
    np.testing.assert_allclose(factors.prod(axis=1), paid / paid.iloc[0], rtol=1e-12)
