"""Effect of a higher reference age and the figures of the Federal Council (decision C-1.4).

Runs the base case, the button «Rentenalter 66» of the website (from 2030, 3 months a year, 66 years from
2033) with the defaults of the model and with the upper limit (everybody also works a full year longer and
the earliest age of early drawing rises with the reference age), the earlier button (66 years at once from
2026) and the path of the pension initiative, and writes ``docs/rentenalter-66.md``: the figures year by
year, the split of the effect into its parts, the hand calculations, the comparison with the series of the
BSV of May 2026 and with the older figures of the Federal Council (message on the pension initiative, BBl
2022 1711, message on AHV 21, BBl 2019 6305, and the report of the BSV of 25 April 2023) and the check
against the range of Ecoplan.

Usage: ``uv run python scripts/rentenalter66.py``
"""

# ruff: noqa: E501  (the lines of the document are long)

from __future__ import annotations

from dataclasses import dataclass

import pandas as pd

from ahv_model import paths, web_export
from ahv_model.finance import indicators
from ahv_model.model import Results
from ahv_model.parameters import resolve
from ahv_model.reference_age_effect import (
    BSV_AGE_ABOVE_65,
    BSV_RESULT_GAIN,
    DRAFT_REDUCTION_RATE,
    FEDERAL_COUNCIL_AHV21_WOMEN,
    FEDERAL_COUNCIL_INITIATIVE,
    LOW_INCOME_REDUCTION_RATE,
    NEUTRAL_REDUCTION_RATE,
    STAGED_PER_YEAR,
    STAGED_START,
    check_parts,
    cohort_saving,
    compare_with_federal_council,
    compare_with_the_bsv,
    cumulative_parts,
    effect_in_prices_of_2022,
    effect_without_thirteenth_pension,
    expenditure_parts,
    extra_contributions,
    fund_parts,
    initiative_path,
    price_ratio_2025_over_2022,
    run_paths,
    run_settings,
    staged_reform,
    start_age_shift,
)

OUTPUT = paths.REPO_ROOT / "docs" / "rentenalter-66.md"
YEARS = (2026, 2030, 2035, 2040, 2050, 2070, 2100)
PART_YEARS = (2030, 2040, 2050, 2070, 2100)
LAW = ("reference_age_men", "reference_age_women")
PASS_THROUGH = "reference_age_pass_through"
PASS_THROUGH_LABOUR = "reference_age_pass_through_labour"
MINIMUM_AGE_SHIFT = "early_withdrawal_minimum_age_shift"
UPPER = {PASS_THROUGH: 1.0, PASS_THROUGH_LABOUR: 1.0, MINIMUM_AGE_SHIFT: 1.0}
"""The upper limit: everybody claims and works a full year later and the earliest age of early drawing rises with the reference age."""
UPPER_PATHS = {"pass_through": 1.0, "pass_through_labour": 1.0, "minimum_age_shift": 1.0}
"""The same as the arguments of :func:`run_paths`."""
FEDERAL_COUNCIL_2022 = {"pass_through": 0.66, "pass_through_labour": 0.66}
"""Ecoplan 2022 (BBl 2022 1711, p. 31): the age of leaving the labour force rises by 0.66 years per year of reference age. Table 5 of the message fits the same share for the claim."""
ECOPLAN_RANGE = (36_000, 90_000)
"""Additional full-time equivalents in 2033 in the scenarios of Ecoplan (BBl 2022 1711, p. 31)."""
STAGED_PATH = {2026: 65.0, 2030: 65.25, 2031: 65.5, 2032: 65.75, 2033: 66.0}
"""The reference age of the button by year, for men and women (3 months a year from 2030)."""

STEP_OF_THE_BSV = {2026: 65.0, 2030: 66.0}
"""The reference age of the example of the BSV of May 2026: 66 years at once from 2030."""

STEPS = (
    (
        "Alle gehen ein ganzes Jahr später, das Fenster des Vorbezugs wandert mit, keine Kürzung",
        {**UPPER_PATHS, "reduction_rate": 0.0},
    ),
    (
        "Weitergabe 0,66 bei Bezug und Erwerb (Annahme des Bundes von 2022), das Fenster wandert mit dem Verhalten, keine Kürzung",
        {**FEDERAL_COUNCIL_2022, "minimum_age_shift": 0.66, "reduction_rate": 0.0},
    ),
    (
        "Dazu das Mindestalter des Vorbezugs bleibt bei 63 Jahren (Art. 40 AHVG), keine Kürzung",
        {**FEDERAL_COUNCIL_2022, "minimum_age_shift": 0.0, "reduction_rate": 0.0},
    ),
    (
        "Dazu die Kürzung von 6,8 % je Jahr (Art. 56bis AHVV)",
        {**FEDERAL_COUNCIL_2022},
    ),
    (
        "Voreinstellung des Modells: Weitergabe 1 beim Bezug und 0,5 beim Erwerb (BSV, Mai 2026), Mindestalter 63, Kürzung 6,8 %",
        {},
    ),
)
"""The steps from the simplest run to the assumptions of 2022 and to the defaults, as the arguments of :func:`run_paths`."""

REDUCTION_CASES = (
    ("Gesetz: 6,8 % je Jahr (Art. 56bis Abs. 1 AHVV), die Voreinstellung", None),
    (
        "Versicherungstechnisch neutral: 4,0 % je Jahr (BBl 2019 6305, Tabelle 4-7)",
        NEUTRAL_REDUCTION_RATE,
    ),
    (
        "Vorentwurf AHV 2030 im Mittel der drei Einkommensklassen: 5,1 % je Jahr",
        DRAFT_REDUCTION_RATE,
    ),
    (
        "Tiefste Einkommensklasse des Vorentwurfs AHV 2030: 2,4 % je Jahr, hier für alle",
        LOW_INCOME_REDUCTION_RATE,
    ),
    ("Keine Kürzung", 0.0),
)
"""The rates of the cut of the sensitivity: the arguments ``reduction_rate`` of :func:`run_paths` (``None`` is the default of the model, the law)."""
FIRST_AGES = (
    (55, "55 (Voreinstellung, Entscheid B-2.2)"),
    (58, "58 (Ecoplan nennt die über 58-Jährigen)"),
    (60, "60"),
    (62, "62"),
)
"""The first ages of the shift of the participation rates of the sensitivity, with their labels."""


def number(value: float, decimals: int = 1, signed: bool = False) -> str:
    """A number in the notation of the project: 1’234,5 and a true minus sign."""
    text = f"{abs(value):,.{decimals}f}".replace(",", "’").replace(".", ",")
    if value < 0 and float(f"{abs(value):.{decimals}f}") != 0.0:
        return "−" + text
    return ("+" + text) if signed and float(f"{abs(value):.{decimals}f}") != 0.0 else text


def billions(value: float, decimals: int = 2, signed: bool = False) -> str:
    """Million francs as billion francs."""
    return number(value / 1000, decimals, signed)


def setting(value: float = 66.0, upper: bool = False, staged: bool = True) -> dict[str, object]:
    """The settings of a run: the reference age of both sexes and, for the upper limit, the behaviour."""
    law = staged_reform() if staged else staged_reform(value, 2026, None)
    result: dict[str, object] = {name: law for name in LAW}
    if upper:
        result |= UPPER
    return result


def runs() -> dict[str, Results]:
    """The runs of the document by name."""
    return {
        "base": run_settings({}),
        "now": run_settings(setting(upper=True, staged=False)),
        "now_default": run_settings(setting(staged=False)),
        "button_upper": run_settings(setting(upper=True)),
        "button": run_settings(setting()),
    }


def overview_table(name: str, results: Results) -> list[str]:
    """Rows: expenditure, revenue, pay-as-you-go result and fund year by year."""
    y = results.yearly
    rows = [
        f"**{name}**",
        "",
        "| Jahr | Ausgaben | Einnahmen ohne Kapitalertrag | Umlageergebnis | Umlageergebnis in % der Ausgaben | Fonds in % einer Jahresausgabe |",
        "|---|---|---|---|---|---|",
    ]
    for year in YEARS:
        rows.append(
            f"| {year} | {billions(y['expenditure'][year], 1)} | {billions(y['revenue_excl_capital_income'][year], 1)} "
            f"| {billions(y['pay_as_you_go_result'][year], 2, True)} | {number(y['pay_as_you_go_share'][year], 1, True)} "
            f"| {number(y['fund_ratio'][year], 1)} |"
        )
    return rows


def parts_tables(base: pd.DataFrame, reform: pd.DataFrame) -> list[str]:
    """Rows: the five parts, the same year and added up to the year."""
    yearly = fund_parts(base, reform)
    cumulative = cumulative_parts(yearly)
    head = "| Jahr | Renten gespart | Beiträge | Bundesbeitrag | Mehrwertsteuer und übrige | Zinsen | Summe |"
    rows = ["Im Jahr (Mrd. Franken, laufende Preise):", "", head, "|---|---|---|---|---|---|---|"]
    for year in PART_YEARS:
        r = yearly.loc[year]
        rows.append(
            f"| {year} | {billions(r['pensions'], 2, True)} | {billions(r['contributions'], 2, True)} | {billions(r['federal_contribution'], 2, True)} "
            f"| {billions(r['vat_and_other'], 2, True)} | {billions(r['interest'], 2, True)} | {billions(r['operating_result'], 2, True)} |"
        )
    rows += [
        "",
        "Von 2026 bis zum Jahr zusammengezählt, das ist die Wirkung auf den Fonds (Mrd. Franken):",
        "",
        head.replace("| Summe |", "| Fonds |"),
        "|---|---|---|---|---|---|---|",
    ]
    for year in PART_YEARS:
        r = cumulative.loc[year]
        rows.append(
            f"| {year} | {billions(r['pensions'], 1, True)} | {billions(r['contributions'], 1, True)} | {billions(r['federal_contribution'], 1, True)} "
            f"| {billions(r['vat_and_other'], 1, True)} | {billions(r['interest'], 1, True)} | {billions(r['operating_result'], 1, True)} |"
        )
    return rows


def pension_items_table(base: pd.DataFrame, reform: pd.DataFrame) -> list[str]:
    """Rows: the change of each item of the expenditure."""
    items = expenditure_parts(base, reform)
    names = {
        "old_age_switzerland": "Altersrenten Schweiz",
        "old_age_abroad": "Altersrenten Ausland",
        "thirteenth_pension": "13. Altersrente",
        "survivors_and_children": "Hinterlassenen- und Kinderrenten",
        "transition_supplements": "Rentenzuschlag",
        "helplessness_allowances": "Hilflosenentschädigung",
        "other_expenditure": "Übrige Ausgaben",
    }
    rows = [
        "| Jahr | " + " | ".join(names.values()) + " | Ausgaben zusammen |",
        "|---|" + "---|" * (len(names) + 1),
    ]
    for year in PART_YEARS:
        line = items.loc[year]
        rows.append(
            f"| {year} | "
            + " | ".join(billions(line[key], 2, True) for key in names)
            + f" | {billions(line.sum(), 2, True)} |"
        )
    return rows


def deficit_table(base: pd.DataFrame, now: pd.DataFrame, button: pd.DataFrame) -> list[str]:
    """Rows: the deficit of the base case against the saving of one cohort, in percent of the expenditure."""
    rows = [
        "| Jahr | Defizit des Basisfalls (Umlageergebnis, % der Ausgaben) | Ersparnis eines Jahrgangs (% der Ausgaben, 66 sofort) | Verhältnis Ersparnis zu Defizit |",
        "|---|---|---|---|",
    ]
    for year in (2026, 2030, 2035, 2040, 2045, 2050, 2060, 2070, 2080, 2100):
        deficit = float(base["pay_as_you_go_share"][year])
        saving = float(
            (base["expenditure"][year] - now["expenditure"][year]) / base["expenditure"][year] * 100
        )
        ratio = "" if deficit >= 0 else number(saving / -deficit, 1)
        rows.append(f"| {year} | {number(deficit, 1, True)} | {number(saving, 1)} | {ratio} |")
    return rows


def hand_tables(base: Results, now: Results) -> list[str]:
    """Rows: the hand calculation of the saving and of the contributions for 2030 and 2040."""
    rows = [
        "| Jahr | Männer mit 65 | Frauen mit 65 | Bezugsquote Männer / Frauen nach 5 Jahren | Neurente Männer / Frauen (Minimalrenten) | Minimalrente (Fr. im Monat) | Handrechnung (Mio. Fr.) | Modell: Altersrenten Schweiz (Mio. Fr.) | Abweichung |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for year in (2030, 2040):
        h = cohort_saving(base, year)
        model = float(
            base.yearly["old_age_pensions_switzerland"][year]
            - now.yearly["old_age_pensions_switzerland"][year]
        )
        rows.append(
            f"| {year} | {number(h['people_men'], 0)} | {number(h['people_women'], 0)} | {number(100 * h['take_up_men'], 1)} % / {number(100 * h['take_up_women'], 1)} % "
            f"| {number(h['level_men'], 3)} / {number(h['level_women'], 3)} | {number(h['minimum_pension'], 0)} | {number(h['total'], 0)} | {number(model, 0)} | {number(100 * (h['total'] / model - 1), 1, True)} % |"
        )
    rows += [
        "",
        "| Jahr | Zusätzliche Vollzeitstellen (Handrechnung) | Einkommen je Vollzeitstelle (Fr.) | Beitragssatz | Kalibrierung | Handrechnung (Mio. Fr.) | Modell: Beiträge (Mio. Fr.) | Abweichung |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for year in (2030, 2040):
        h = extra_contributions(base, year)
        model = float(now.yearly["contributions"][year] - base.yearly["contributions"][year])
        rows.append(
            f"| {year} | {number(h['extra_volume'], 0)} | {number(h['income_per_fte'], 0)} | {number(100 * h['rate'], 1)} % | {number(h['calibration'], 4)} "
            f"| {number(h['contributions'], 0)} | {number(model, 0)} | {number(100 * (h['contributions'] / model - 1), 1, True)} % |"
        )
    return rows


def bsv_table(base: Results) -> list[str]:
    """Rows: 66 years at once from 2030, the model with the defaults and with the shares of 2022 against the BSV."""
    path = STEP_OF_THE_BSV
    default, of_2022 = (
        compare_with_the_bsv(base, run_paths(path, path, count_of_the_bsv=True, **arguments))
        for arguments in ({}, FEDERAL_COUNCIL_2022)
    )
    rows = [
        "| Jahr | BSV: eingespart, netto (Mio. Fr.) | Modell | Verhältnis | BSV: zusätzliche Beiträge (Mio. Fr.) | Modell | Verhältnis | Mit der Annahme von 2022 (0,66 und 0,66): Ersparnis / Beiträge, Verhältnis |",
        "|---|---|---|---|---|---|---|---|",
    ]

    def row(label: str, a: pd.Series, b: pd.Series) -> str:
        return (
            f"| {label} | {number(a['bsv_saving'], 0)} | {number(a['model_saving'], 0)} | {number(a['model_saving'] / a['bsv_saving'], 2)} "
            f"| {number(a['bsv_contributions'], 0)} | {number(a['model_contributions'], 0)} | {number(a['model_contributions'] / a['bsv_contributions'], 2)} "
            f"| {number(b['model_saving'] / b['bsv_saving'], 2)} / {number(b['model_contributions'] / b['bsv_contributions'], 2)} |"
        )

    for year in default.index:
        rows.append(row(str(year), default.loc[year], of_2022.loc[year]))
    rows.append(row("**2030 bis 2040**", default.sum(), of_2022.sum()))
    return rows


def window_sentence(base: Results) -> str:
    """The saving if the earliest age of early drawing rises with the reference age, as at the BSV."""
    path = STEP_OF_THE_BSV
    moved = run_paths(path, path, count_of_the_bsv=True, minimum_age_shift=1.0)
    total = compare_with_the_bsv(base, moved).sum()
    more = 100 * (total["model_saving"] / total["bsv_saving"] - 1)
    return (
        "Das BSV lässt auch das Mindestalter des Vorbezugs ein Jahr mitwandern, das Modell lässt es bei 63 Jahren und kürzt dafür mehr. "
        f"Rechnet das Modell das ebenso wie das BSV, spart es von 2030 bis 2040 {number(total['model_saving'], 0)} Mio. Franken, {number(more, 1)} % mehr als das BSV."
    )


def calibration_table(base: Results) -> list[str]:
    """Rows: the model next to table 5 of the Federal Council, step by step to its assumptions, then the defaults."""
    path = initiative_path()
    head = (
        "| Lauf | Ausgaben 2030 (Mio. Fr.) | Verhältnis | Ausgaben 2032 (Mio. Fr.) | Verhältnis "
        "| Beiträge 2030 (Mio. Fr.) | Verhältnis | Beiträge 2032 (Mio. Fr.) | Verhältnis |"
    )
    official = FEDERAL_COUNCIL_INITIATIVE
    rows = [
        head,
        "|---|---|---|---|---|---|---|---|---|",
        f"| **Bundesrat, Tabelle 5** | {number(official[2030]['expenditure'], 0, True)} | | {number(official[2032]['expenditure'], 0, True)} | "
        f"| {number(official[2030]['contributions'], 0, True)} | | {number(official[2032]['contributions'], 0, True)} | |",
    ]
    with_13th = []
    for label, arguments in STEPS:
        reform = run_paths(path, path, count_of_the_bsv=True, **arguments)
        by_year = {
            int(row["year"]): row
            for row in compare_with_federal_council(
                base, reform, FEDERAL_COUNCIL_INITIATIVE, (2030, 2032)
            )
        }
        with_13th.append((label, by_year))
        a, b = by_year[2030], by_year[2032]
        rows.append(
            f"| {label} | {number(a['model_expenditure_without_13th'], 0, True)} | {number(a['ratio_expenditure_without_13th'], 2)} "
            f"| {number(b['model_expenditure_without_13th'], 0, True)} | {number(b['ratio_expenditure_without_13th'], 2)} "
            f"| {number(a['model_contributions'], 0, True)} | {number(a['ratio_contributions'], 2)} "
            f"| {number(b['model_contributions'], 0, True)} | {number(b['ratio_contributions'], 2)} |"
        )
    of_2022 = with_13th[-2][1]
    rows += [
        "",
        f"Die Ausgaben des Modells sind ohne die 13. Altersrente gerechnet (die Tabelle des Bundes ist von 2022, die 13. Altersrente zahlt das Modell ab 2026). Mit ihr liegt der Lauf mit den Annahmen des Bundes und der Kürzung bei {number(of_2022[2030]['ratio_expenditure'], 2)} (2030) und {number(of_2022[2032]['ratio_expenditure'], 2)} (2032).",
    ]
    return rows


def ahv21_table(base: Results) -> list[str]:
    """Rows: the women of AHV 21 under three sets of assumptions, against the figure of the Federal Council."""
    women = FEDERAL_COUNCIL_AHV21_WOMEN[2030]
    rows = [
        "| Annahmen des Modells | Ausgaben ohne 13. Altersrente (Mio. Fr.) | Verhältnis | Beiträge (Mio. Fr.) | Verhältnis |",
        "|---|---|---|---|---|",
        f"| **Bundesrat (BBl 2022 1711, Tabelle 5)** | {number(women['expenditure'], 0, True)} | | {number(women['contributions'], 0, True)} | |",
    ]
    cases = (
        (
            "Alle gehen später und arbeiten länger, das Mindestalter des Vorbezugs wandert mit",
            UPPER_PATHS,
        ),
        (
            "Alle gehen später und arbeiten länger, das Mindestalter bleibt bei 63 Jahren (Gesetz)",
            {**UPPER_PATHS, "minimum_age_shift": 0.0},
        ),
        ("Weitergabe 0,66 bei Bezug und Erwerb, das Mindestalter bleibt", FEDERAL_COUNCIL_2022),
        (
            "Weitergabe 1 beim Bezug und 0,5 beim Erwerb, das Mindestalter bleibt (Voreinstellung)",
            {},
        ),
    )
    for label, arguments in cases:
        reform = run_paths(women={2026: 66.0}, count_of_the_bsv=True, **arguments)
        expenditure = effect_without_thirteenth_pension(
            base.yearly, reform.yearly, "expenditure", 2030
        )
        contributions = effect_in_prices_of_2022(base.yearly, reform.yearly, "contributions", 2030)
        rows.append(
            f"| {label} | {number(expenditure, 0, True)} | {number(expenditure / women['expenditure'], 2)} "
            f"| {number(contributions, 0, True)} | {number(contributions / women['contributions'], 2)} |"
        )
    return rows


def pay_as_you_go_table(base: Results) -> list[str]:
    """Rows: the pay-as-you-go result of the report of the BSV against the model, without the 13th old-age pension."""
    long_path = initiative_path(long=True)
    cases = {
        name: run_paths(long_path, long_path, count_of_the_bsv=True, **arguments)
        for name, arguments in (
            ("of_2022", FEDERAL_COUNCIL_2022),
            ("neutral", {**FEDERAL_COUNCIL_2022, "reduction_rate": NEUTRAL_REDUCTION_RATE}),
            ("default", {}),
        )
    }
    rows = [
        "| Jahr | Referenzalter | BSV: Umlageergebnis höher um (Mio. Fr.) | Modell mit der Annahme von 2022 (Mio. Fr.) | Verhältnis | Dasselbe mit der neutralen Kürzung von 4,0 % (Mio. Fr.) | Verhältnis | Modell, Voreinstellung (Mio. Fr.) | Verhältnis |",
        "|---|---|---|---|---|---|---|---|---|",
    ]
    for year, gain in BSV_RESULT_GAIN.items():
        if year not in BSV_AGE_ABOVE_65:
            continue
        model = {
            name: effect_without_thirteenth_pension(
                base.yearly, reform.yearly, "pay_as_you_go_result", year
            )
            for name, reform in cases.items()
        }
        rows.append(
            f"| {year} | {number(65 + BSV_AGE_ABOVE_65[year], 2)} | {number(gain, 0, True)} "
            f"| {number(model['of_2022'], 0, True)} | {number(model['of_2022'] / gain, 2)} "
            f"| {number(model['neutral'], 0, True)} | {number(model['neutral'] / gain, 2)} "
            f"| {number(model['default'], 0, True)} | {number(model['default'] / gain, 2)} |"
        )
    return rows


def full_time_equivalents(results: Results, year: int = 2033) -> float:
    """Full-time equivalents of men and women in a year."""
    y = results.yearly
    return float(y["labour_force_fte_men"].loc[year] + y["labour_force_fte_women"].loc[year])


def legal_reduction_rate() -> float:
    """The cut for one year of early drawing in the model: the law (AHVV, art. 56bis para. 1)."""
    data = web_export.inputs()
    resolved = resolve(data.parameter_set, "base", data.tables)
    return float(resolved.at_start("early_withdrawal_reduction_rate"))


@dataclass(frozen=True)
class ReductionCase:
    """One rate of the cut and what the model gives with it."""

    label: str
    fund: dict[int, float]
    """Fund in percent of a yearly expenditure of the button, by year."""
    fund_stays_positive: bool
    expenditure: dict[int, float]
    """Expenditure of the initiative with the shares of 2022, without the 13th pension, against table 5, by year (ratio)."""
    result: dict[int, float]
    """Pay-as-you-go result of the same run against the report of the BSV, by year (ratio)."""


def reduction_runs(base: Results) -> list[ReductionCase]:
    """The button and the initiative at each rate of :data:`REDUCTION_CASES`: the figures of the sensitivity.

    ``base`` counts as the BSV does; the button runs with the count of the model.
    """
    path = initiative_path()
    long_path = initiative_path(long=True)
    of_2022 = {**FEDERAL_COUNCIL_2022, "count_of_the_bsv": True}
    cases = []
    for label, rate in REDUCTION_CASES:
        button = run_paths(STAGED_PATH, STAGED_PATH, reduction_rate=rate).yearly
        initiative = run_paths(path, path, reduction_rate=rate, **of_2022)
        by_year = {
            int(row["year"]): row
            for row in compare_with_federal_council(
                base, initiative, FEDERAL_COUNCIL_INITIATIVE, (2030, 2032)
            )
        }
        long_run = run_paths(long_path, long_path, reduction_rate=rate, **of_2022)
        cases.append(
            ReductionCase(
                label=label,
                fund={year: float(button["fund_ratio"][year]) for year in (2040, 2070, 2100)},
                fund_stays_positive=bool((button["fund"] >= 0).all()),
                expenditure={
                    year: float(by_year[year]["ratio_expenditure_without_13th"])
                    for year in (2030, 2032)
                },
                result={
                    year: effect_without_thirteenth_pension(
                        base.yearly, long_run.yearly, "pay_as_you_go_result", year
                    )
                    / BSV_RESULT_GAIN[year]
                    for year in (2030, 2032, 2035, 2040)
                },
            )
        )
    return cases


def reduction_table(base: Results) -> list[str]:
    """Rows: the button with the defaults at each rate of the cut, and the run of 2022 against the figures of the Federal Council."""
    rows = [
        "| Kürzung je Jahr des Vorbezugs | Fonds 2040 (%) | Fonds 2070 (%) | Fonds 2100 (%) | Mit der Annahme von 2022: Ausgaben 2030 / 2032 gegen Tabelle 5 | Umlageergebnis 2030 / 2032 / 2035 / 2040 gegen den Bericht des BSV von 2023 |",
        "|---|---|---|---|---|---|",
    ]
    for case in reduction_runs(base):
        rows.append(
            f"| {case.label} | {number(case.fund[2040], 1)} | {number(case.fund[2070], 1)} | {number(case.fund[2100], 1)} "
            f"| {number(case.expenditure[2030], 2)} / {number(case.expenditure[2032], 2)} "
            f"| {' / '.join(number(case.result[year], 2) for year in (2030, 2032, 2035, 2040))} |"
        )
    return rows


def first_age_rows(base: Results) -> list[dict[str, float]]:
    """The contributions at four first ages of the shift of the participation rates, with the count of the BSV.

    For each age of :data:`FIRST_AGES`: the contributions of the step of the BSV of 2026 in its
    first year and over 2030 to 2040 (defaults), those of the pension initiative in 2030 and 2032 and
    of the women of AHV 21 in 2030 against the Federal Council (shares of 2022), and the additional
    full-time equivalents of the initiative in 2033.
    """
    path = initiative_path()
    women = FEDERAL_COUNCIL_AHV21_WOMEN[2030]["contributions"]
    of_2022 = {**FEDERAL_COUNCIL_2022, "count_of_the_bsv": True}
    rows = []
    for age, _ in FIRST_AGES:
        step = compare_with_the_bsv(
            base,
            run_paths(
                STEP_OF_THE_BSV,
                STEP_OF_THE_BSV,
                first_shifting_age=float(age),
                count_of_the_bsv=True,
            ),
        )
        initiative = run_paths(path, path, first_shifting_age=float(age), **of_2022)
        by_year = {
            int(row["year"]): row
            for row in compare_with_federal_council(
                base, initiative, FEDERAL_COUNCIL_INITIATIVE, (2030, 2032)
            )
        }
        of_women = run_paths(women={2026: 66.0}, first_shifting_age=float(age), **of_2022)
        rows.append(
            {
                "age": float(age),
                "step_2030": float(
                    step["model_contributions"][2030] / step["bsv_contributions"][2030]
                ),
                "step_all": float(
                    step["model_contributions"].sum() / step["bsv_contributions"].sum()
                ),
                "initiative_2030": float(by_year[2030]["ratio_contributions"]),
                "initiative_2032": float(by_year[2032]["ratio_contributions"]),
                "women_2030": effect_in_prices_of_2022(
                    base.yearly, of_women.yearly, "contributions", 2030
                )
                / women,
                "extra_fte_2033": full_time_equivalents(initiative) - full_time_equivalents(base),
            }
        )
    return rows


def first_age_table(base: Results) -> list[str]:
    """Rows: the contributions against the Federal Council at four first ages of the shift."""
    rows = [
        "| Erstes Alter der Verschiebung | Ein Jahr mehr ab 2030 gegen das BSV: Beiträge 2030 | Beiträge 2030 bis 2040 | Beiträge Renteninitiative 2030 (Annahme und Zahl des Bundes von 2022) | Beiträge Renteninitiative 2032 | Beiträge der Frauen von AHV 21 im Jahr 2030 | Zusätzliche Vollzeitstellen 2033 (Ecoplan: 36’000 bis 90’000) |",
        "|---|---|---|---|---|---|---|",
    ]
    for (_, label), row in zip(FIRST_AGES, first_age_rows(base), strict=True):
        rows.append(
            f"| {label} | {number(row['step_2030'], 2)} | {number(row['step_all'], 2)} | {number(row['initiative_2030'], 2)} | {number(row['initiative_2032'], 2)} "
            f"| {number(row['women_2030'], 2)} | +{number(row['extra_fte_2033'], 0)} |"
        )
    return rows


def behaviour_table(base: Results) -> list[str]:
    """Rows: additional full-time equivalents in 2033 and the shift of the start of the pension."""
    path = initiative_path()
    cases = (
        (
            "Obere Grenze (alle beziehen und arbeiten ein Jahr später, das Mindestalter wandert mit)",
            UPPER_PATHS,
            1.0,
            1.0,
        ),
        (
            "Annahme des Bundes von 2022 (0,66 bei Bezug und Erwerb, das Mindestalter bleibt)",
            FEDERAL_COUNCIL_2022,
            0.66,
            0.0,
        ),
        (
            "Voreinstellung (1 beim Bezug, 0,5 beim Erwerb, das Mindestalter bleibt)",
            {},
            1.0,
            0.0,
        ),
    )
    rows = [
        f"| Annahmen des Modells | Zusätzliche Vollzeitstellen 2033 (Ecoplan: {number(ECOPLAN_RANGE[0], 0)} bis {number(ECOPLAN_RANGE[1], 0)}) | Der Rentenbeginn rückt je Jahr Referenzalter um (Männer / Frauen) |",
        "|---|---|---|",
    ]

    for label, arguments, share, minimum in cases:
        reform = run_paths(path, path, **arguments)
        shift = start_age_shift(base, share, minimum)
        rows.append(
            f"| {label} | +{number(full_time_equivalents(reform) - full_time_equivalents(base), 0)} | {number(shift['men'], 2)} / {number(shift['women'], 2)} Jahre |"
        )
    return rows


def federal_council_tables() -> list[str]:
    """Rows: the model next to the Federal Council, at prices of 2022."""
    base = run_paths(count_of_the_bsv=True)
    rows = [
        "Der Bundesrat und das BSV zählen den Rentenbestand vom Dezember für das ganze Jahr, das Modell nimmt das Mittel zweier Jahresenden (Entscheid C-5.8). Im ersten Jahr einer Erhöhung zeigt es darum rund die Hälfte. In diesem Abschnitt zählt das Modell wie der Bund, sonst verglichen die Tabellen zwei Zählweisen.",
        "",
        "### 5.1 Ein Jahr mehr ab 2030 nach dem BSV (Mai 2026)",
        "",
        "Das BSV rechnet im Hintergrunddokument vom 20. Mai 2026 ein Beispiel: Referenzalter 66 statt 65 für Männer und Frauen, sofort ab 2030, ohne Ausgleich für die ersten Jahrgänge. Es nimmt an, dass sich der Bezug der Rente ganz verschiebt und der Erwerb zur Hälfte. Diese zwei Werte sind die Voreinstellung des Modells. Die Beträge sind zu Preisen von 2025, die Ersparnis nach Abzug des tieferen Bundesbeitrags. Das BSV veröffentlicht die Reihen nur als Grafik (G.2 und G.4), abgelesen auf rund 2 Mio. Franken genau.",
        "",
        *bsv_table(base),
        "",
        window_sentence(base),
        "",
        "Das BSV nennt seine Reihe illustrativ und eine grobe Obergrenze, weil eine Erhöhung ohne Ausgleich kaum durchsetzbar sei.",
        "",
        "### 5.2 Tabelle 5 der Botschaft zur Renteninitiative (2022)",
        "",
        f"Die Preise der Tabellen des Bundes sind jene von 2022, die konstanten Preise des Modells jene von 2025 (Faktor {number(price_ratio_2025_over_2022(), 4)}); das Modell ist hier auf Preise von 2022 umgerechnet. Zeitplan wie in der Botschaft (BBl 2022 1711, Tabelle 2, mit AHV 21): beide Geschlechter 65 Jahre und 2 Monate im Jahr 2028, dann 2 Monate mehr pro Jahr, 66 Jahre ab 2033.",
        "",
        "Der Bund nahm 2022 an, dass zwei Drittel der Erhöhung im Verhalten ankommen. Mit dieser Annahme trifft das Modell seine Ausgaben. Jeder Schritt nimmt einen Wert aus dem Gesetz oder aus einer Quelle dazu, keiner ist an die Zahlen des Bundes angepasst. Mit der neuen Voreinstellung spart es mehr, weil das BSV seit 2026 anders rechnet. Verhältnis ist Modell durch Bundesrat.",
        "",
        *calibration_table(base),
        "",
        "### 5.3 Gegenprobe mit den Frauen von AHV 21",
        "",
        "Ein ganzes Jahr der Frauen im Jahr 2030 (Referenzalter 64 auf 65; Bund: BBl 2022 1711, Tabelle 5, Spalten «Referenzalter»; Modell: Referenzalter der Frauen 66 statt 65, ein ganzes Jahr). Das BSV rechnete 2019 mit allen, die später gehen und länger arbeiten, und bucht den leichteren Vorbezug in einer eigenen Spalte. Zu vergleichen ist darum die erste Zeile.",
        "",
        *ahv21_table(base),
        "",
        "Im Modell werden die Renten der Ehemänner später gekürzt, wenn die Frauen später beziehen (Entscheid C-3.12). Ob die Zahl des Bundes das enthält, ist offen. Sie prüft diesen Punkt darum nicht.",
        "",
        "### 5.4 Umlageergebnis nach dem Bericht des BSV von 2023",
        "",
        "Das Umlageergebnis nach dem Bericht des BSV an die SGK-N vom 25. April 2023 (Preise 2022, Referenzszenario): Unterschied zwischen dem Ergebnis mit der Renteninitiative und mit AHV 21 allein. Zeitplan: 66 Jahre im Jahr 2033, dann gerade bis 67 Jahre im Jahr 2043. Das Modell ohne 13. Altersrente. Der Bericht rechnet mit der Annahme von 2022 und mit angepassten Kürzungssätzen.",
        "",
        *pay_as_you_go_table(base),
        "",
        "### 5.5 Verhalten",
        "",
        "Ecoplan rechnet für die Renteninitiative mit 36’000 bis 90’000 zusätzlichen Vollzeitstellen im Jahr 2033 (BBl 2022 1711, S. 31).",
        "",
        *behaviour_table(base),
    ]
    return rows


def combination_table(base: pd.DataFrame) -> list[str]:
    """Rows: reference age 66 with and without 45 years for the full pension."""
    law = {"full_pension_contribution_years": staged_reform(45.0, STAGED_START, None)}
    cases = {
        "Basisfall": base,
        "Referenzalter 66 (Knopf)": run_settings(setting()).yearly,
        "Referenzalter 66 und 45 Beitragsjahre ab 2030": run_settings({**setting(), **law}).yearly,
        "Nur 45 Beitragsjahre ab 2030": run_settings(law).yearly,
    }
    rows = [
        "| Lauf | Fonds 2040 (%) | Fonds 2070 (%) | Geld aufgebraucht im Jahr |",
        "|---|---|---|---|",
    ]
    for name, y in cases.items():
        used_up = [
            int(year) for year in y.index if indicators.used_up(y[indicators.USED_UP_COLUMN][year])
        ]
        rows.append(
            f"| {name} | {number(y['fund_ratio'][2040], 1)} | {number(y['fund_ratio'][2070], 1)} | {used_up[0] if used_up else 'nie'} |"
        )
    return rows


def render() -> str:
    """The document as text."""
    r = runs()
    base, now, button_upper, button = (
        r[key].yearly for key in ("base", "now", "button_upper", "button")
    )
    check_parts(base, now)
    check_parts(base, button_upper)
    check_parts(base, button)
    lines = [
        "# Wirkung des Referenzalters 66 und Abgleich mit dem Bundesrat",
        "",
        f"Erzeugt von `scripts/rentenalter66.py`; Basisszenario «BFS Referenz». Beträge in Mrd. Franken zu laufenden Preisen, wenn nichts anderes steht; «Fonds in %» in Prozent einer Jahresausgabe. Die Zahlen des Entscheids [C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4) stammen aus diesen Tabellen. Der Knopf «Rentenalter 66» der Webseite setzt das Referenzalter von Männern und Frauen ab {STAGED_START} um je {number(STAGED_PER_YEAR * 12, 0)} Monate pro Jahr hoch, also auf 66 Jahre ab {STAGED_START + 3}, und rechnet mit den Voreinstellungen des Modells: Alle beziehen die Rente um so viel später (Weitergabe 1) und arbeiten halb so viel länger (Weitergabe 0,5), wie das BSV seit Mai 2026 rechnet. Das Mindestalter des Vorbezugs bleibt bei 63 Jahren (Art. 40 AHVG), die Kürzung beträgt 6,8 % je Jahr (Art. 56bis AHVV). Die «obere Grenze» nimmt an, dass alle auch ein ganzes Jahr länger arbeiten und dass das Mindestalter des Vorbezugs mit dem Referenzalter steigt.",
        "",
        "## 1. Die Läufe nebeneinander",
        "",
        *overview_table("Basisfall", r["base"]),
        "",
        *overview_table(
            "Referenzalter 66 sofort ab 2026 (früherer Knopf), obere Grenze",
            r["now"],
        ),
        "",
        *overview_table(f"Knopf: 66 ab {STAGED_START + 3}, obere Grenze", r["button_upper"]),
        "",
        *overview_table(
            "Knopf mit den Voreinstellungen: Weitergabe 1 beim Bezug und 0,5 beim Erwerb, Mindestalter 63, Kürzung",
            r["button"],
        ),
        "",
        "## 2. Wie sich ein Jahr Referenzalter zusammensetzt",
        "",
        "Fünf Teile, die sich zur Veränderung des Fonds zusammenzählen (Entscheid C-1.4): die eingesparten Renten, die zusätzlichen Beiträge, der Bundesbeitrag (20,2 % der Ausgaben, er fällt mit der Ersparnis), die Mehrwertsteuer samt übrigen Einnahmen und die Zinsen auf dem höheren Fonds.",
        "",
        "**Referenzalter 66 sofort ab 2026, obere Grenze**",
        "",
        *parts_tables(base, now),
        "",
        "Die eingesparten Renten nach Posten (Mrd. Franken, laufende Preise):",
        "",
        *pension_items_table(base, now),
        "",
        f"**Knopf (66 ab {STAGED_START + 3}) mit den Voreinstellungen**",
        "",
        *parts_tables(base, button),
        "",
        "## 3. Defizit des Basisfalls und Ersparnis eines Jahrgangs",
        "",
        *deficit_table(base, now, button_upper),
        "",
        "## 4. Handrechnung",
        "",
        "Die Ersparnis ist ein Jahrgang von 65-Jährigen mal Bezugsquote mal Neurente mal 12 Monate. Die Beiträge sind die zusätzlichen Vollzeitstellen mal Einkommen je Stelle mal Beitragssatz. Die Handrechnung nimmt nur die Jahrgangsgrösse und die Tabellen des Basisfalls, nicht die Verschiebung des Modells; sie gilt für die obere Grenze.",
        "",
        *hand_tables(r["base"], r["now"]),
        "",
        "## 5. Abgleich mit dem Bund",
        "",
        *federal_council_tables(),
        "",
        "## 6. Zusammen mit 45 Beitragsjahren für die volle Rente",
        "",
        *combination_table(base),
        "",
        "## 7. Annahmen im Vergleich (Referenzalter 66 ab 2030)",
        "",
        "| Annahmen | Fonds 2040 (%) | Fonds 2070 (%) | Umlageergebnis 2040 (% der Ausgaben) | Geld aufgebraucht im Jahr |",
        "|---|---|---|---|---|",
    ]
    staged = run_paths(STAGED_PATH, STAGED_PATH)
    cases = (
        ("Basisfall", base),
        (
            "Obere Grenze: alle beziehen und arbeiten ein Jahr später, das Mindestalter wandert mit",
            button_upper,
        ),
        (
            "Alle beziehen und arbeiten ein Jahr später, das Mindestalter bleibt bei 63 Jahren",
            run_paths(STAGED_PATH, STAGED_PATH, pass_through_labour=1.0).yearly,
        ),
        (
            "Voreinstellung: Weitergabe 1 beim Bezug und 0,5 beim Erwerb, Mindestalter 63, Kürzung",
            staged.yearly,
        ),
        (
            "Annahme des Bundes von 2022: Weitergabe 0,66 bei Bezug und Erwerb, Mindestalter 63, Kürzung",
            run_paths(STAGED_PATH, STAGED_PATH, **FEDERAL_COUNCIL_2022).yearly,
        ),
        (
            "Voreinstellung ohne Kürzung",
            run_paths(STAGED_PATH, STAGED_PATH, reduction_rate=0.0).yearly,
        ),
    )
    for name, y in cases:
        used_up = [
            int(year) for year in y.index if indicators.used_up(y[indicators.USED_UP_COLUMN][year])
        ]
        lines.append(
            f"| {name} | {number(y['fund_ratio'][2040], 1)} | {number(y['fund_ratio'][2070], 1)} | {number(y['pay_as_you_go_share'][2040], 1, True)} | {used_up[0] if used_up else 'nie'} |"
        )
    lines += ["", upper_limit_sentence(cases[1][1], cases[2][1]), ""]
    counted = run_paths(count_of_the_bsv=True)
    lines += reduction_section(r["base"], counted)
    lines += first_age_section(counted)
    return "\n".join(lines)


def upper_limit_sentence(upper: pd.DataFrame, minimum_age_stays: pd.DataFrame) -> str:
    """Until which year the upper limit gives the highest fund.

    Later the run with the minimum age of 63 years is above it: a cut for one more year of early drawing saves more than
    a pension that begins one year later.
    """
    higher = minimum_age_stays["fund_ratio"] > upper["fund_ratio"]
    first = int(higher.idxmax())
    if not higher.loc[first:].all():
        raise ValueError(
            "Die beiden Läufe kreuzen sich mehr als einmal, der Satz stimmt nicht mehr."
        )
    return f"Die obere Grenze gibt bis {first - 1} den höchsten Fonds. Ab {first} liegt er mit dem Mindestalter von 63 Jahren höher, weil ein Jahr mehr Vorbezug mit der Kürzung des Gesetzes die AHV auf lange Sicht entlastet."


def reduction_section(base: Results, counted: Results) -> list[str]:
    """Section 8: the sensitivity to the rate of the cut, with its legal state and the reason why it saves so much.

    ``counted`` is the base case with the count of the BSV, for the comparison with its figures.
    """
    cases = reduction_runs(counted)
    law, neutral, uncut = cases[0], cases[1], cases[-1]
    spread = [value for case in cases for value in case.expenditure.values()]
    low, high = min(spread), max(spread)
    gain = law.fund[2070] - uncut.fund[2070]
    total = law.fund[2070] - float(base.yearly["fund_ratio"][2070])
    rate = legal_reduction_rate()
    only_cut = run_paths(
        STAGED_PATH, STAGED_PATH, pass_through=0.0, pass_through_labour=0.0, minimum_age_shift=0.0
    )
    one_year_later = run_paths(STAGED_PATH, STAGED_PATH, **UPPER_PATHS)
    saved = {
        name: 1
        - float(
            run.yearly["old_age_pensions_switzerland"][2070]
            / base.yearly["old_age_pensions_switzerland"][2070]
        )
        for name, run in (("cut", only_cut), ("later", one_year_later))
    }
    return [
        "## 8. Empfindlichkeit gegenüber der Kürzung beim Vorbezug",
        "",
        f"Die Kürzung wirkt ein Leben lang. Mit der Voreinstellung trifft sie, wer wie heute vorbezieht, im längeren Fenster ab 63 Jahren aber für drei statt zwei Jahre. Kommt nur ein Teil der Erhöhung beim Bezug an, zählt sie viel stärker. Das Gesetz setzt sie auf {number(100 * rate, 1)} % je Jahr des Vorbezugs (Art. 56bis Abs. 1 AHVV); die Sätze wurden zuletzt mit der 10. AHV-Revision auf 1997 angepasst und sind in der Fassung der AHVV vom 1. Januar 2027 (Änderung vom 2. Oktober 2026, AS 2026 541) dieselben. Das Parlament lässt eine Neufestsetzung frühestens auf den 1. Januar 2027 zu (Übergangsbestimmung e zur Änderung vom 17. Dezember 2021), und der Bundesrat verzichtet darauf, die Sätze vor der Reform AHV 2030 anzupassen (Erläuternder Bericht vom 20. Mai 2026, S. 45). Die versicherungstechnisch neutralen Sätze der Botschaft zu AHV 21 sind {number(100 * NEUTRAL_REDUCTION_RATE, 1)} % für ein Jahr, 7,7 % für zwei und 11,1 % für drei Jahre (BBl 2019 6305, Tabelle 4-7); das Modell rechnet sie als {number(100 * NEUTRAL_REDUCTION_RATE, 1)} % je Jahr. Der Vorentwurf AHV 2030 sieht 2,4, 6,8 oder 7,5 % je nach Einkommen vor; mit den Einkommensklassen der Altersrenten vom Dezember 2025 (42,8, 25,8 und 31,4 %, AHV-Statistik, Tabellen T9.1 bis T9.3) sind es im Mittel {number(100 * DRAFT_REDUCTION_RATE, 1)} %. Seine tiefste Einkommensklasse (Einkommen bis 60’480 Franken) hat {number(100 * LOW_INCOME_REDUCTION_RATE, 1)} % je Jahr (Erläuternder Bericht, S. 46); sie ist kein Recht und steht hier als untere Grenze einer Begleitmassnahme für alle. Die Tabelle rechnet den Knopf mit den Voreinstellungen bei jedem Satz; der Abgleich mit Tabelle 5 und mit dem Bericht des BSV rechnet mit der Renteninitiative, der Annahme des Bundes von 2022 und ohne die 13. Altersrente.",
        "",
        *reduction_table(counted),
        "",
        f"Die Kürzung nach Gesetz macht beim Fonds 2070 {number(gain, 1)} Prozentpunkte aus, {number(100 * gain / total, 0)} % der ganzen Wirkung des Knopfes von {number(total, 1)} Prozentpunkten gegenüber dem Basisfall. Bis 2040 sind es nur {number(law.fund[2040] - uncut.fund[2040], 1)} Prozentpunkte, weil die Kürzung mit den Jahrgängen wächst, die sie trifft. Tabelle 5 des Bundes reicht bis 2032 und trennt die Sätze darum kaum: Die Ausgaben liegen bei {number(low, 2)} bis {number(high, 2)} des Bundes, mit jedem der fünf Sätze. Der Bund selbst rechnete in Tabelle 5 mit angepassten Sätzen (Anmerkung 3: «Die Kürzungssätze werden angepasst») und das BSV in seinem Bericht mit «Änderungen der Kürzungssätze nach 2027» (Fussnote 2); die Zeile mit dem neutralen Satz ist darum der genauere Vergleich ({number(neutral.expenditure[2030], 2)} und {number(neutral.expenditure[2032], 2)}).",
        "",
        f"Warum eine lebenslange Kürzung mehr sparen kann als ein Jahr späterer Rentenbeginn: Ein Jahr später spart der AHV eine Jahresrente, eine Kürzung von {number(100 * NEUTRAL_REDUCTION_RATE, 1)} % je Jahr zahlt auf der Grundlage der Botschaft genau eine Jahresrente zurück, und die gesetzlichen {number(100 * rate, 1)} % sparen das {number(rate / NEUTRAL_REDUCTION_RATE, 1)}fache davon (Fonds 2070 mit dem neutralen Satz {number(neutral.fund[2070], 1)} % statt {number(law.fund[2070], 1)} %). Im Modell zeigt es der Vergleich zweier Grenzfälle des Knopfes: Gehen alle wie bisher mit 65 und sind dafür gekürzt, liegen die Altersrenten in der Schweiz 2070 um {number(100 * saved['cut'], 1)} % unter dem Basisfall, gehen alle ein Jahr später und ohne Kürzung (das Mindestalter wandert mit), um {number(100 * saved['later'], 1)} %.",
        "",
    ]


def first_age_section(base: Results) -> list[str]:
    """Section 9: the sensitivity of the early contributions to the first age of the shift."""
    rows = first_age_rows(base)
    first, last = rows[0], rows[-1]
    in_range = all(ECOPLAN_RANGE[0] <= row["extra_fte_2033"] <= ECOPLAN_RANGE[1] for row in rows)
    return [
        "## 9. Empfindlichkeit gegenüber dem ersten Alter der Verschiebung der Erwerbsquoten",
        "",
        "Die Erwerbsquoten verschieben sich ab dem Alter `participation_shift_first_age` mit dem Referenzalter (Voreinstellung 55, Entscheid B-2.2). In der Reihe des BSV von 2026 trifft das Modell mit 55 die Beiträge der Jahre 2030 bis 2040 zusammen und liegt nur im ersten Jahr darüber: Es lässt die Jahrgänge schon vor dem Referenzalter länger arbeiten. Dasselbe zeigt der Vergleich mit den Zahlen des Bundes von 2022, gerechnet mit seiner Annahme von damals (Weitergabe 0,66). Ein höheres erstes Alter senkt die Beiträge des ersten Jahres, aber auch jene aller Jahre zusammen. Der Basisfall ist für jedes erste Alter derselbe, weil die Verschiebung null ist, solange das Referenzalter dem Recht folgt (Test `test_a_later_first_age_leaves_the_base_case_as_it_is`).",
        "",
        *first_age_table(base),
        "",
        f"Das erste Alter {number(first['age'], 0)} trifft die Reihe des BSV über alle Jahre ({number(first['step_all'], 2)}) und die Beiträge der Frauen von AHV 21 ({number(first['women_2030'], 2)}). Mit {number(last['age'], 0)} Jahren liegt das erste Jahr näher ({number(last['step_2030'], 2)} statt {number(first['step_2030'], 2)}), dafür fehlen {number(100 * (1 - last['step_all']), 0)} % der Beiträge aller Jahre. Die zusätzlichen Vollzeitstellen liegen {'in jeder Zeile' if in_range else 'nicht in jeder Zeile'} in der Spanne von Ecoplan. Der Unterschied im ersten Jahr bleibt eine bekannte Grenze (Entscheid C-1.4).",
        "",
    ]


def main() -> None:
    """Write the document."""
    OUTPUT.write_text(render(), encoding="utf-8", newline="\n")
    print(f"geschrieben: {OUTPUT}")


if __name__ == "__main__":
    main()
