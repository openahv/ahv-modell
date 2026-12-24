"""Results of the model that are typed into a decision stand there as a new run gives them (G-4.6).

The decisions are plain text. No build inserts their numbers, and a change of the model leaves them
behind. Each case holds a piece of a sentence with a gap for every number, and the runs behind it.
A case that fails shows how the sentence has to read now, unless only its words have changed.
"""

from __future__ import annotations

import json
from dataclasses import replace
from functools import cache
from unittest import mock

import numpy as np
import pandas as pd
import pytest

from ahv_model import paths, web_export
from ahv_model.formatting import format_number, format_signed
from ahv_model.model import load_inputs, run
from ahv_model.reference_age_effect import run_settings
from ahv_model.sources import load_sources
from tests.helpers import load_script

Change = tuple[str, float, int]  # a parameter, its value and the first year with it


class Typed(float):
    """A number as the decisions write it: ``{:1}`` gives 4,5 and ``{:+1}`` gives +4,5."""

    def __format__(self, spec: str) -> str:
        write = format_signed if spec.startswith("+") else format_number
        return write(float(self), int(spec or 0))


# ---- runs and what a sentence takes from them --------------------------------------------------


@cache
def yearly(*changes: Change, scenario: str = "base") -> pd.DataFrame:
    """Yearly table of a scenario or scenario file, with each change from its first year on."""
    file = paths.SCENARIOS_DIR / f"{scenario}.yaml"
    parameters = load_inputs(file if file.is_file() else scenario)
    values = dict(parameters.values)
    for name, value, first in changes:
        values[name] = np.where(parameters.years >= first, value, values[name])
    return run(replace(parameters, values=values)).yearly


def at(table: pd.DataFrame, *years: int, of: str = "fund_ratio") -> list[float]:
    return [float(table[of][year]) for year in years]


def above(a: pd.DataFrame, b: pd.DataFrame, *years: int, of: str = "fund_ratio") -> list[float]:
    return [float(a[of][year] - b[of][year]) for year in years]


def percent_below(a: pd.DataFrame, b: pd.DataFrame, *years: int, of: str) -> list[float]:
    return [100 * float(1 - a[of][year] / b[of][year]) for year in years]


def reference_age(age: float) -> tuple[Change, ...]:
    return ("reference_age_men", age, 2030), ("reference_age_women", age, 2030)


PAID, SPENT = "contributions", "expenditure"
FULL_ALLOWANCE = ("pensioner_income_below_allowance_share", 0.0, 2025)
HIGHER_ALLOWANCE = ("pensioner_allowance", 1.5 * 0.0168, 2030)
PAY_FROM_15, PAY_FROM_20 = (("contribution_first_age", age, 2030) for age in (15.0, 20.0))
CUT_4, NO_CUT = (("early_withdrawal_reduction_rate", rate, 2030) for rate in (0.04, 0.0))
OLD_CHILDREN = ("child_pension_growth_by_births", 0.0, 2025)
OLD_REACTION = ("child_pensions_by_parents_age", 0.0, 2025)
UNTIL_18 = ("child_pension_age_limit", 18.0, 2030)
YEARS_45 = ("full_pension_contribution_years", 45.0, 2030)
NO_CAP, NO_CREDITS = ("couple_pension_cap_factor", 2.0, 2030), ("credit_effect_factor", 0.0, 2030)
CAPITAL = ("birth_capital_amount", 30000.0, 2025)
HALF, LARGER = "gutschriften_halbe_hoehe", "gutschriften_anderthalbfache_hoehe"
FEW_BIRTHS = "geburtenrate_alternativ_basis"
BUTTON = {
    f"reference_age_{sex}": {"reform": {"value": 66, "start": 2030, "per_year": 0.25}}
    for sex in ("men", "women")
}


@cache
def commuters_like_residents() -> pd.DataFrame:
    """Commuters and short-term residents grow like the resident labour force."""
    parameters = load_inputs("base")
    values = dict(parameters.values)
    for sex in ("men", "women"):
        residents = yearly()[f"contributing_labour_force_{sex}"].to_numpy()
        for group in (f"cross_border_commuters_{sex}", f"short_term_residents_{sex}"):
            values[group] = values[group][0] * residents / residents[0]
    return run(replace(parameters, values=values)).yearly


def participation_until_2075() -> list[float]:
    """The rates of the cube of the BFS after 2055, by scenario (base, low, high) and year."""
    script, years = load_script("processed_erwerb"), (2060, 2065, 2070, 2075)
    vars(script).update(SUPPORT_YEARS=years, sake_rows=lambda *args, **kwargs: [])
    registry = load_sources(paths.SOURCES_FILE)
    built = {name: build(registry, paths.REPO_ROOT) for name, build in script.TABLES.items()}
    lower = []
    for scenario in ("base", "low", "high"):
        parameters = load_inputs(scenario)
        tables = dict(parameters.tables)
        for name, rows in built.items():
            old = tables[name]
            later = rows[rows["scenario"] == scenario].sort_values(["year", "sex", "age"])
            rates = later["value"].to_numpy().reshape(len(years), *old.values.shape[1:])
            values = np.concatenate([old.values, rates])
            tables[name] = replace(old, years=np.append(old.years, years), values=values)
        cube = run(replace(parameters, tables=tables)).yearly
        lower += above(yearly(scenario=scenario), cube, 2070, 2100)
    return lower


def new_law_for_all() -> list[float]:
    """The button «Rentenalter 66» without the protection of who began before (C-1.7, point 7)."""
    everybody = "ahv_model.benefits.draws_under_the_new_law"
    with mock.patch(everybody, lambda _, age, *rest: age > 0):
        table = run(web_export.resolved_settings("base", BUTTON)).yearly
    return above(table, run_settings(BUTTON).yearly, 2040, 2070)


def old_take_up() -> pd.DataFrame:
    """Women as before C-1.6, with the calibration factor that meets the accounts of 2025."""
    old, column = ("women_take_up_rule", 0.0, 2025), "ordinary_pensions"
    factor = load_inputs("base").at_start("pension_calibration")
    factor *= float(yearly()[column][2025] / yearly(old)[column][2025])
    return yearly(old, ("pension_calibration", factor, 2025))


def range_of_the_credits() -> list[float]:
    """Halved credits, if they are worth 50, 75 or 100 francs a month today."""
    cells = []
    for francs in (50, 75, 100):
        table = yearly(("credit_effect_new_pension", 0.0464 * francs / 75, 2025), scenario=HALF)
        cells += percent_below(table, yearly(), 2040, 2070, of=SPENT) + at(table, 2040, 2070)
    return cells


def new_only_in_the_first_year() -> list[float]:
    """No cap for new pensions: each counts half a year in 2030, or a whole one as at the BSV."""
    new_only = ("couple_cap_new_pensions_only", 1.0, 2025)
    whole = [(*change, 2025) for change in load_script("plafonierung").AS_THE_BSV_COUNTS]
    half_year = above(yearly(new_only, NO_CAP), yearly(), 2030, of=SPENT)
    whole_year = above(yearly(*whole, new_only, NO_CAP), yearly(*whole), 2030, of=SPENT)
    return [value / float(yearly()["price_index"][2030]) for value in half_year + whole_year]


@cache
def emigration(persons: float) -> pd.DataFrame:
    """The sliders of the emigration on their way to a number in 2055 (Q-2.12)."""
    sliders = {"emigration": persons, "emigration_after_2055": persons}
    return run_settings(web_export.site_settings(sliders)).yearly


def emigration_row(table: pd.DataFrame) -> list[float]:
    abroad = float(table["old_age_pensions_abroad"][2070]) / 1000
    return [*at(table, 2040, 2070, 2100, 2130), abroad]


def pot_in_2095(*changes: Change) -> float:
    """Capital per birth in billion francs at prices of 2025."""
    return float(yearly(CAPITAL, *changes)["birth_capital_fund_2025_prices"][2095]) / 1000


def age_at_the_first_payout() -> list[str]:
    script = load_script("hebel_empfindlichkeit")
    rows = {row[0]: row for row in script.duration_rows(load_inputs("base"))}
    return [*rows["60"][2:4], *rows["70"][2:4], *(rows[age][-1] for age in ("60", "65", "70"))]


def three_levers() -> list[float]:
    index = {"pension_index_wage_weight": {"reform": {"value": 0.25, "start": 2029}}}
    federal = {"federal_contribution_rate": {"reform": {"value": 0.248, "start": 2028}}}
    births = {"total_fertility_rate": {"support": 1.2, "from_measured": False}}
    measured = {"total_fertility_rate": {"support": 1.2}}
    a, b, c, d, together = (
        above(run_settings(lever).yearly, yearly(), 2070)[0]
        for lever in (index, federal, births, measured, {**index, **federal, **measured})
    )
    base = at(yearly(), 2070)[0]
    return [base + together, base, a, b, c, d - c, together - a - b - d]


@cache
def stored() -> dict:
    """The stored stochastic runs, with the width of the band with 80 percent of the runs."""
    file = paths.REPO_ROOT / "validation" / "prognosen" / "stochastik.json"
    data = json.loads(file.read_text(encoding="utf-8"))
    fan, shares = data["scenarios"]["base"]["fan"]["fund_ratio"], data["percentiles"]
    width = np.subtract(fan[shares.index(90)], fan[shares.index(10)])
    return {**data, "width": dict(zip(data["years"], width.tolist(), strict=True))}


# ---- the sentences -----------------------------------------------------------------------------

CASES = [
    (
        "B-1",
        "die Beiträge 2040 um {:1} und 2070 um {:1} Prozent tiefer, der Fonds um {:1} und {:1} Prozentpunkte",
        lambda: (
            percent_below(commuters_like_residents(), yearly(), 2040, 2070, of=PAID)
            + above(yearly(), commuters_like_residents(), 2040, 2070)
        ),
    ),
    (
        "B-1",
        "läge der Fonds 2050 um {:1}, 2070 um {:1} und 2100 um {:1} Prozentpunkte einer Jahresausgabe",
        lambda: above(
            yearly(),
            yearly(
                ("structural_factor_men", 0.003, 2041), ("structural_factor_women", 0.003, 2041)
            ),
            *(2050, 2070, 2100),
        ),
    ),
    (
        "B-2",
        "der Fonds 2070 um {0:1} («tief»: {2:1}, «hoch»: {4:1}) und 2100 um {1:1} («tief»: {3:1}, «hoch»: {5:1})",
        participation_until_2075,
    ),
    (
        "B-2",
        "stiegen die Beiträge 2040 um {:1} Prozent, und der Fonds läge 2040 um {:1} und 2070 um {:1} Punkte einer "
        "Jahresausgabe höher. Mit 20 Jahren ab 2030 läge er 2040 um {:1} und 2070 um {:1} Punkte tiefer.",
        lambda: [
            -percent_below(yearly(PAY_FROM_15), yearly(), 2040, of=PAID)[0],
            *above(yearly(PAY_FROM_15), yearly(), 2040, 2070),
            *above(yearly(), yearly(PAY_FROM_20), 2040, 2070),
        ],
    ),
    (
        "B-4",
        "die Beiträge 2040 um {:2}, 2070 um {:2} und 2130 um {:2} Prozent tiefer. Der Fonds liegt "
        "2040 um {:1}, 2070 um {:1} und 2130 um {:1} Punkte einer Jahresausgabe tiefer.",
        lambda: (
            percent_below(yearly(), yearly(FULL_ALLOWANCE), 2040, 2070, 2130, of=PAID)
            + above(yearly(FULL_ALLOWANCE), yearly(), 2040, 2070, 2130)
        ),
    ),
    (
        "B-4",
        "höherer Freibetrag kostet 2030 {0} statt {2} und 2070 {1} statt {3} Mio. Franken",
        lambda: (
            above(yearly(), yearly(HIGHER_ALLOWANCE), 2030, 2070, of=PAID)
            + above(
                yearly(FULL_ALLOWANCE),
                yearly(FULL_ALLOWANCE, HIGHER_ALLOWANCE),
                2030,
                2070,
                of=PAID,
            )
        ),
    ),
    (
        "C-1",
        "läge der Fonds beim Knopf 2040 um {:1} und 2070 um {:1} Punkte höher",
        new_law_for_all,
    ),
    (
        "C-1",
        "Fonds 2040 {0:1} statt {2:1} %, 2070 {1:1} statt {3:1} % einer Jahresausgabe",
        lambda: at(yearly(*reference_age(64)), 2040, 2070) + at(yearly(), 2040, 2070),
    ),
    (
        "C-1",
        "2030 {0} Mio. Franken mehr, 2040 {1} und 2070 {2} Mio. weniger. Der Fonds liegt im Basisfall 2030 um "
        "{3:1} Punkte einer Jahresausgabe tiefer, 2040 um {4:1}, 2050 um {5:1} und 2070 um {6:1} Punkte höher",
        lambda: (
            above(yearly(), old_take_up(), 2030, of=SPENT)
            + above(old_take_up(), yearly(), 2040, 2070, of=SPENT)
            + above(old_take_up(), yearly(), 2030)
            + above(yearly(), old_take_up(), 2040, 2050, 2070)
        ),
    ),
    (
        "C-1",
        "kostet 2040 {} und 2070 {} Mio. Franken, der Fonds liegt 2040 um {:1} und 2070 um {:1} Punkte "
        "einer Jahresausgabe tiefer. Ganz ohne Kürzung sind es {:1} und {:1} Punkte",
        lambda: (
            above(yearly(CUT_4), yearly(), 2040, 2070, of=SPENT)
            + above(yearly(), yearly(CUT_4), 2040, 2070)
            + above(yearly(), yearly(NO_CUT), 2040, 2070)
        ),
    ),
    (
        "C-2",
        "2030 {}, 2040 {} und 2070 {} Mio. Franken mehr als mit dem Treiber des Auslands. Der Fonds liegt "
        "2040 um {:1} und 2070 um {:1} Prozentpunkte",
        lambda: (
            above(yearly(), yearly(OLD_CHILDREN), 2030, 2040, 2070, of=SPENT)
            + above(yearly(OLD_CHILDREN), yearly(), 2040, 2070)
        ),
    ),
    (
        "C-2",
        "sinken die Ausgaben 2040 um {} Mio. Franken, und der Fonds liegt 2040 um {:1} und 2070 um {:1} "
        "Punkte höher. Mit der früheren Regel waren es {} Mio. Franken, {:1} und {:1} Punkte.",
        lambda: (
            above(yearly(), yearly(UNTIL_18), 2040, of=SPENT)
            + above(yearly(UNTIL_18), yearly(), 2040, 2070)
            + above(yearly(OLD_REACTION), yearly(OLD_REACTION, UNTIL_18), 2040, of=SPENT)
            + above(yearly(OLD_REACTION, UNTIL_18), yearly(OLD_REACTION), 2040, 2070)
        ),
    ),
    (
        "C-3",
        "die Ausgaben 2040 um {0:2}, 2070 um {1:2} und 2130 um {2:2} Prozent; der Fonds liegt 2040 bei {3:1} "
        "statt {5:1} Prozent einer Jahresausgabe und 2070 bei {4:1} statt {6:1}.",
        lambda: (
            percent_below(yearly(scenario=HALF), yearly(), 2040, 2070, 2130, of=SPENT)
            + at(yearly(scenario=HALF), 2040, 2070)
            + at(yearly(), 2040, 2070)
        ),
    ),
    (
        "C-3",
        "der Fonds liegt 2040 bei {0:1}, 2070 bei {1:1} Prozent. Auf 2130 wirkt die Annahme über Jahrzehnte "
        "aufsummiert: {3:1} und {2:1} Prozent statt {4:1}.",
        lambda: (
            at(yearly(scenario=LARGER), 2040, 2070, 2130)
            + at(yearly(scenario=HALF), 2130)
            + at(yearly(), 2130)
        ),
    ),
    (
        "C-3",
        "| 50 Franken im Monat | −{:2} % | −{:2} % | {:1} % | {:1} % | | **75 Franken (Voreinstellung)** | "
        "**−{:2} %** | **−{:2} %** | **{:1} %** | **{:1} %** | "
        "| 100 Franken | −{:2} % | −{:2} % | {:1} % | {:1} % |",
        range_of_the_credits,
    ),
    (
        "C-3",
        "mit A bei {:1} und {:1} Prozent, mit B bei {:1} und {:1}. Das Referenzalter 66 ab 2030 sofort "
        "gibt mit und ohne B dieselben Zahlen ({:1} und {:1} Prozent)",
        lambda: (
            at(yearly(("contribution_years_earlier", 1.0, 2030)), 2040, 2070)
            + at(yearly(YEARS_45), 2040, 2070)
            + at(yearly(YEARS_45, *reference_age(66)), 2040, 2070)
        ),
    ),
    (
        "C-3",
        "bei {:1} statt {:1} Prozent einer Jahresausgabe. Mit den Grenzen der Elastizität, 0,31 und 1,0, "
        "wären es {:1} und {:1} Prozent",
        lambda: [
            at(yearly(("credit_fertility_elasticity", link, 2025), scenario=FEW_BIRTHS), 2130)[0]
            for link in (0.65, 0.0, 0.31, 1.0)
        ],
    ),
    (
        "C-3",
        "Darum kostet die Aufhebung dort 2030 {} statt {} Mio. Franken.",
        new_only_in_the_first_year,
    ),
    (
        "C-3",
        "Der Bund trägt davon 20,2 Prozent von selbst (2030 {} Mio. Franken;",
        lambda: above(yearly(NO_CAP), yearly(), 2030, of="federal_contribution"),
    ),
    (
        "C-3",
        "der Fonds 2040 bei {:1} und 2070 bei {:1} Prozent einer Jahresausgabe. Ohne diese Regel wären es "
        "{:1} und {:1} Prozent",
        lambda: (
            at(yearly(NO_CAP, NO_CREDITS), 2040, 2070)
            + at(yearly(NO_CAP, NO_CREDITS, ("credit_effect_capped", 0.0, 2025)), 2040, 2070)
        ),
    ),
    (
        "C-6",
        "| 60’000 | {:1} | {:1} | {:1} | {:1} | {:1} | | 120’000 (Referenz) | {:1} | {:1} | {:1} | {:1} | "
        "{:1} | | 180’000 | {:1} | {:1} | {:1} | {:1} | {:1} |",
        lambda: (
            emigration_row(emigration(60_000))
            + emigration_row(yearly())
            + emigration_row(emigration(180_000))
        ),
    ),
    (
        "C-6",
        "Auswanderungen sinken die Beiträge 2130 um {:1} Prozent, die Ausgaben um {:1} Prozent.",
        lambda: (
            percent_below(emigration(180_000), yearly(), 2130, of=PAID)
            + percent_below(emigration(180_000), yearly(), 2130, of=SPENT)
        ),
    ),
    (
        "D-5",
        "liegen Ende 2095 {} Mrd. Franken im Topf (Preise von 2025), davon 170 Mrd. einbezahlt. Bei 4 Prozent "
        "nominal (2,67 Prozent real) sind es {}, bei 3 Prozent {} und bei 6 Prozent {} Mrd. Franken.",
        lambda: [
            pot_in_2095(("birth_capital_nominal_return", rate, 2025))
            for rate in (0.05, 0.04, 0.03, 0.06)
        ],
    ),
    (
        "D-5",
        "Mit Auszahlung ab 60 sind es {} Franken pro Kind und {} Franken Rente pro Monat ab 2090, mit "
        "Auszahlung ab 70 {} und {} Franken ab 2100. Der AHV-Fonds steht 2130 bei {} (ab 60), {} (ab 65) und "
        "{} Prozent",
        age_at_the_first_payout,
    ),
    (
        "D-6",
        "{} Mio. Franken 2025, {} Mio. 2050 und {} Mio. 2100 zu laufenden Preisen ({} Mio. zu Preisen von 2025)",
        lambda: (
            at(yearly(), 2025, 2050, 2100, of="el_ahv_total")
            + at(yearly(), 2100, of="el_ahv_total_2025_prices")
        ),
    ),
    (
        "D-6",
        "das Modell auf {} Mio., also 9 bis 13 Prozent weniger (Preise von 2025)",
        lambda: at(yearly(), 2030, of="el_ahv_total_2025_prices"),
    ),
    (
        "D-6",
        "zu Preisen von 2025 von {} auf {} und {} Mio.",
        lambda: at(yearly(), 2025, 2050, 2100, of="el_ahv_total_2025_prices"),
    ),
    (
        "D-6",
        "Prozent tiefer ({} und {}).",  # without the costs of illness: 3293.3 of 3639.7 million in 2025
        lambda: [
            3293.3 / 3639.7 * value
            for value in at(yearly(), 2027, 2030, of="el_ahv_total_2025_prices")
        ],
    ),
    (
        "D-6",
        "(er trüge {} statt {} Mio. Franken)",  # five eighths of all
        lambda: [
            5 / 8 * at(yearly(), 2025, of="el_ahv_total")[0],
            *at(yearly(), 2025, of="el_ahv_federal"),
        ],
    ),
    (
        "D-6",
        "2025 trägt der Bund {} und tragen die Kantone {} Mio. Franken; 2100 sind es {} und {} Mio.",
        lambda: [
            at(yearly(), year, of=f"el_ahv_{payer}")[0]
            for year in (2025, 2100)
            for payer in ("federal", "cantons")
        ],
    ),
    (
        "L-3",
        "heben den Fonds 2070 auf {:1} Prozent (Basisfall: {:1}). Allein bringt der Mischindex {:+1} Punkte, "
        "der Bundesbeitrag {:+0}, die Geburtenziffer {:+0} und ihr Start beim Messwert {:+0}; das "
        "Zusammenwirken ist {:+0}.",
        three_levers,
    ),
    (
        "L-4",
        "mit dem Recht von damals ±{:1} Prozentpunkte breit, mit dem Recht von heute ±{:1}.",
        lambda: [
            next(x["band"] for x in stored()["band_check"][law]["fund_ratio"] if x["year"] == 2033)
            for law in ("v_5_1", "today")
        ],
    ),
    (
        "L-4",
        "ist 2030 {} Punkte breit (erwartet 45 bis 50), 2040 {} (erwartet 260 bis 275) und 2050 {} (erwartet",
        lambda: [stored()["width"][year] for year in (2030, 2040, 2050)],
    ),
    (
        "L-4",
        "Der 80-Prozent-Fächer des Fonds ist 2040 {} Prozentpunkte breit.",
        lambda: [stored()["width"][2040]],
    ),
    (
        "L-4",
        "liegt 2030 {:1} und 2040 {:1} Prozentpunkte unter dem Szenario und 2050 {:1}, 2070 {:1} und 2100 {:1}",
        lambda: [abs(stored()["median_gap"][str(year)]) for year in (2030, 2040, 2050, 2070, 2100)],
    ),
]


@pytest.mark.parametrize("case", CASES, ids=[f"{case[0]}-{i}" for i, case in enumerate(CASES)])
def test_a_typed_result_is_that_of_a_new_run(case: tuple) -> None:
    group, sentence, values = case
    page = next((paths.REPO_ROOT / "docs" / "entscheidungen").glob(f"{group}-*.md"))
    numbers = [value if isinstance(value, str) else Typed(value) for value in values()]
    expected = sentence.format(*numbers)
    assert expected in " ".join(page.read_text(encoding="utf-8").split()), expected
