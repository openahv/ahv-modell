"""Effect of a higher reference age and the figures of the Federal Council (decision C-1.4).

Runs the base case, the button «Rentenalter 66» of the website (from 2030, 3 months a year, 66 years from
2033) with every behaviour (all go later, two thirds go later), the earlier button (66 years at once from 2026)
and the path of the pension initiative, and writes ``docs/rentenalter-66.md``: the figures year by year, the
split of the effect into its parts, the hand calculations and the comparison with the figures of the Federal
Council (message on the pension initiative, BBl 2022 1711, and the report of the BSV of 25 April 2023).

Usage: ``uv run python scripts/rentenalter66.py``
"""

# ruff: noqa: E501  (the lines of the document are long)

from __future__ import annotations

import pandas as pd

from ahv_model import paths
from ahv_model.model import Results
from ahv_model.reference_age_effect import (
    BSV_AGE_ABOVE_65,
    BSV_RESULT_GAIN,
    FEDERAL_COUNCIL_AHV21_WOMEN,
    FEDERAL_COUNCIL_INITIATIVE,
    STAGED_PER_YEAR,
    STAGED_START,
    check_parts,
    cohort_saving,
    compare_with_federal_council,
    cumulative_parts,
    effect_in_prices_of_2022,
    expenditure_parts,
    extra_contributions,
    fund_parts,
    initiative_path,
    price_ratio_2025_over_2022,
    run_paths,
    run_settings,
    staged_reform,
)

OUTPUT = paths.REPO_ROOT / "docs" / "rentenalter-66.md"
YEARS = (2026, 2030, 2035, 2040, 2050, 2070, 2100)
PART_YEARS = (2030, 2040, 2050, 2070, 2100)
LAW = ("reference_age_men", "reference_age_women")
PASS_THROUGH = "reference_age_pass_through"
FEDERAL_COUNCIL_SHARE = 0.66
"""Ecoplan 2022 (BBl 2022 1711, p. 31): the age of leaving the labour force rises by 0.66 years per year of reference age."""


def number(value: float, decimals: int = 1, signed: bool = False) -> str:
    """A number in the notation of the project: 1’234,5 and a true minus sign."""
    text = f"{abs(value):,.{decimals}f}".replace(",", "’").replace(".", ",")
    if value < 0 and float(f"{abs(value):.{decimals}f}") != 0.0:
        return "−" + text
    return ("+" + text) if signed and float(f"{abs(value):.{decimals}f}") != 0.0 else text


def billions(value: float, decimals: int = 2, signed: bool = False) -> str:
    """Million francs as billion francs."""
    return number(value / 1000, decimals, signed)


def setting(value: float = 66.0, behaviour: float = 1.0, staged: bool = True) -> dict[str, object]:
    """The settings of a run: the reference age of both sexes and the share that reaches behaviour."""
    law = staged_reform() if staged else staged_reform(value, 2026, None)
    result: dict[str, object] = {name: law for name in LAW}
    if behaviour != 1.0:
        result[PASS_THROUGH] = behaviour
    return result


def runs() -> dict[str, Results]:
    """The runs of the document by name."""
    return {
        "base": run_settings({}),
        "now": run_settings(setting(staged=False)),
        "button": run_settings(setting()),
        "button_two_thirds": run_settings(setting(behaviour=FEDERAL_COUNCIL_SHARE)),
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


def federal_council_tables() -> list[str]:
    """Rows: the model next to the Federal Council, at prices of 2022."""
    base = run_settings({})
    path = initiative_path()
    full = run_paths(path, path)
    two_thirds = run_paths(path, path, FEDERAL_COUNCIL_SHARE)
    ratio = price_ratio_2025_over_2022()
    rows = [
        f"Die Preise der Tabellen des Bundes sind jene von 2022, die konstanten Preise des Modells jene von 2025 (Faktor {number(ratio, 4)}); das Modell ist hier auf Preise von 2022 umgerechnet. Zeitplan wie in der Botschaft (BBl 2022 1711, Tabelle 2, mit AHV 21): beide Geschlechter 65 Jahre und 2 Monate im Jahr 2028, dann 2 Monate mehr pro Jahr, 66 Jahre ab 2033.",
        "",
        "| Grösse | Jahr | Bundesrat (Mio. Fr.) | Modell, alle gehen später (Mio. Fr.) | Verhältnis | Modell, zwei Drittel gehen später (Mio. Fr.) | Verhältnis |",
        "|---|---|---|---|---|---|---|",
    ]
    all_rows = compare_with_federal_council(base, full, FEDERAL_COUNCIL_INITIATIVE, (2030, 2032))
    third_rows = compare_with_federal_council(
        base, two_thirds, FEDERAL_COUNCIL_INITIATIVE, (2030, 2032)
    )
    for label, column in (("Ausgaben", "expenditure"), ("Beiträge", "contributions")):
        for a, t in zip(all_rows, third_rows, strict=True):
            rows.append(
                f"| {label} | {int(a['year'])} | {number(a['official_' + column], 0, True)} | {number(a['model_' + column], 0, True)} | {number(a['ratio_' + column], 2)} "
                f"| {number(t['model_' + column], 0, True)} | {number(t['ratio_' + column], 2)} |"
            )
    women_run = run_settings({"reference_age_women": staged_reform(66.0, 2026, None)})
    women = FEDERAL_COUNCIL_AHV21_WOMEN[2030]
    expenditure = effect_in_prices_of_2022(base.yearly, women_run.yearly, "expenditure", 2030)
    without_13th = expenditure - effect_in_prices_of_2022(
        base.yearly, women_run.yearly, "thirteenth_pension", 2030
    )
    contributions = effect_in_prices_of_2022(base.yearly, women_run.yearly, "contributions", 2030)
    rows += [
        "",
        "Gegenprobe mit den Frauen (AHV 21, Referenzalter 64 auf 65, ein ganzes Jahr, 2030; Bund: BBl 2022 1711, Tabelle 5, Spalten «Referenzalter»; Modell: Referenzalter der Frauen 66 statt 65, ein ganzes Jahr):",
        "",
        "| Grösse | Bundesrat (Mio. Fr.) | Modell (Mio. Fr.) | Verhältnis |",
        "|---|---|---|---|",
        f"| Ausgaben | {number(women['expenditure'], 0, True)} | {number(expenditure, 0, True)} | {number(expenditure / women['expenditure'], 2)} |",
        f"| Ausgaben ohne 13. Altersrente (die es 2022 nicht gab) | {number(women['expenditure'], 0, True)} | {number(without_13th, 0, True)} | {number(without_13th / women['expenditure'], 2)} |",
        f"| Beiträge | {number(women['contributions'], 0, True)} | {number(contributions, 0, True)} | {number(contributions / women['contributions'], 2)} |",
    ]
    long_path = initiative_path(long=True)
    long_full = run_paths(long_path, long_path)
    long_third = run_paths(long_path, long_path, FEDERAL_COUNCIL_SHARE)
    rows += [
        "",
        "Das Umlageergebnis nach dem Bericht des BSV an die SGK-N vom 25. April 2023 (Preise 2022, Referenzszenario): Unterschied zwischen dem Ergebnis mit der Renteninitiative und mit AHV 21 allein. Zeitplan: 66 Jahre im Jahr 2033, dann gerade bis 67 Jahre im Jahr 2043.",
        "",
        "| Jahr | Referenzalter | BSV: Umlageergebnis höher um (Mio. Fr.) | Modell, alle gehen später (Mio. Fr.) | Verhältnis | Modell, zwei Drittel gehen später (Mio. Fr.) | Verhältnis |",
        "|---|---|---|---|---|---|---|",
    ]
    for year, gain in BSV_RESULT_GAIN.items():
        if year not in BSV_AGE_ABOVE_65:
            continue
        model_all = effect_in_prices_of_2022(
            base.yearly, long_full.yearly, "pay_as_you_go_result", year
        )
        model_third = effect_in_prices_of_2022(
            base.yearly, long_third.yearly, "pay_as_you_go_result", year
        )
        age = number(65 + BSV_AGE_ABOVE_65[year], 2)
        rows.append(
            f"| {year} | {age} | {number(gain, 0, True)} | {number(model_all, 0, True)} | {number(model_all / gain, 2)} | {number(model_third, 0, True)} | {number(model_third / gain, 2)} |"
        )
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
        "| Lauf | Fonds 2040 (%) | Fonds 2070 (%) | Fonds unter null im Jahr |",
        "|---|---|---|---|",
    ]
    for name, y in cases.items():
        negative = [int(year) for year in y.index if y["fund"][year] < 0]
        rows.append(
            f"| {name} | {number(y['fund_ratio'][2040], 1)} | {number(y['fund_ratio'][2070], 1)} | {negative[0] if negative else 'nie'} |"
        )
    return rows


def render() -> str:
    """The document as text."""
    r = runs()
    base, now, button, third = (
        r[key].yearly for key in ("base", "now", "button", "button_two_thirds")
    )
    check_parts(base, now)
    check_parts(base, button)
    lines = [
        "# Wirkung des Referenzalters 66 und Abgleich mit dem Bundesrat",
        "",
        f"Erzeugt von `scripts/rentenalter66.py`; Basisszenario «BFS Referenz». Beträge in Mrd. Franken zu laufenden Preisen, wenn nichts anderes steht; «Fonds in %» in Prozent einer Jahresausgabe. Die Zahlen des Entscheids [C-1.4](entscheidungen/C-1-rentenalter-und-rentenbezug.md#c-1-4) stammen aus diesen Tabellen. Der Knopf «Rentenalter 66» der Webseite setzt das Referenzalter von Männern und Frauen ab {STAGED_START} um je {number(STAGED_PER_YEAR * 12, 0)} Monate pro Jahr hoch, also auf 66 Jahre ab {STAGED_START + 3}, und rechnet mit der Weitergabe {number(FEDERAL_COUNCIL_SHARE, 2)} (Annahme des Bundes, Entscheid C-1.4). Früher wirkte er sofort ab 2026 für alle und mit der Weitergabe 1.",
        "",
        "## 1. Die Läufe nebeneinander",
        "",
        *overview_table("Basisfall", r["base"]),
        "",
        *overview_table(
            "Referenzalter 66 sofort ab 2026 (früherer Knopf), alle gehen später", r["now"]
        ),
        "",
        *overview_table(
            f"Knopf: 66 ab {STAGED_START + 3}, alle gehen später (Weitergabe 100 %)", r["button"]
        ),
        "",
        *overview_table(
            f"Knopf mit der Annahme des Bundes: zwei Drittel gehen später (Weitergabe {number(100 * FEDERAL_COUNCIL_SHARE, 0)} %)",
            r["button_two_thirds"],
        ),
        "",
        "## 2. Wie sich ein Jahr Referenzalter zusammensetzt (Referenzalter 66 sofort ab 2026, alle gehen später)",
        "",
        "Fünf Teile, die sich zur Veränderung des Fonds zusammenzählen (Entscheid C-1.4): die eingesparten Renten, die zusätzlichen Beiträge, der Bundesbeitrag (20,2 % der Ausgaben, er fällt mit der Ersparnis), die Mehrwertsteuer samt übrigen Einnahmen und die Zinsen auf dem höheren Fonds.",
        "",
        *parts_tables(base, now),
        "",
        "Die eingesparten Renten nach Posten (Mrd. Franken, laufende Preise):",
        "",
        *pension_items_table(base, now),
        "",
        f"Dasselbe für den Knopf (66 ab {STAGED_START + 3}, alle gehen später):",
        "",
        *parts_tables(base, button),
        "",
        "## 3. Defizit des Basisfalls und Ersparnis eines Jahrgangs",
        "",
        *deficit_table(base, now, button),
        "",
        "## 4. Handrechnung",
        "",
        "Die Ersparnis ist ein Jahrgang von 65-Jährigen mal Bezugsquote mal Neurente mal 12 Monate. Die Beiträge sind die zusätzlichen Vollzeitstellen mal Einkommen je Stelle mal Beitragssatz. Die Handrechnung nimmt nur die Jahrgangsgrösse und die Tabellen des Basisfalls, nicht die Verschiebung des Modells.",
        "",
        *hand_tables(r["base"], r["now"]),
        "",
        "## 5. Abgleich mit dem Bundesrat",
        "",
        *federal_council_tables(),
        "",
        "## 6. Zusammen mit 45 Beitragsjahren für die volle Rente",
        "",
        *combination_table(base),
        "",
        "## 7. Zwei Annahmen im Vergleich (Referenzalter 66 ab 2030)",
        "",
        "| Weitergabe | Fonds 2040 (%) | Fonds 2070 (%) | Umlageergebnis 2040 (% der Ausgaben) | Fonds unter null im Jahr |",
        "|---|---|---|---|---|",
    ]
    for name, y in (
        ("Basisfall", base),
        ("100 %", button),
        (f"{number(100 * FEDERAL_COUNCIL_SHARE, 0)} %", third),
    ):
        negative = [int(year) for year in y.index if y["fund"][year] < 0]
        lines.append(
            f"| {name} | {number(y['fund_ratio'][2040], 1)} | {number(y['fund_ratio'][2070], 1)} | {number(y['pay_as_you_go_share'][2040], 1, True)} | {negative[0] if negative else 'nie'} |"
        )
    lines.append("")
    return "\n".join(lines)


def main() -> None:
    """Write the document."""
    OUTPUT.write_text(render(), encoding="utf-8", newline="\n")
    print(f"geschrieben: {OUTPUT}")


if __name__ == "__main__":
    main()
