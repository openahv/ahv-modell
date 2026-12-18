"""Effect of the mixed index and growth of the expenditure (decisions L-3.5 and C-4.6).

Runs the base scenario with the weight of wages in the mixed index set to 25 percent from 2029 (the
setting a reader asked about), compares it with the reference scenario and with a hand calculation,
and writes the tables to ``docs/hebelwirkung.md``: the saving per year in billion francs (current
prices and prices of 2025), the hand calculation of the pension index, the cost of the adjustment of
2027 against the figure of the Federal Council, the split of the gain of the fund ratio into
numerator and denominator, and the growth of the expenditure by cause.

Usage: ``uv run python scripts/hebelwirkung.py``
"""

# ruff: noqa: E501  (the lines of the document are long)

from __future__ import annotations

import json
from functools import cache

import pandas as pd

from ahv_model import paths, web_export
from ahv_model.expenditure_growth import CAUSES, growth_causes
from ahv_model.model import run
from ahv_model.parameters import resolve

OUTPUT = paths.REPO_ROOT / "docs" / "hebelwirkung.md"
MIXED_INDEX = {"pension_index_wage_weight": {"reform": {"value": 0.25, "start": 2029}}}
YEARS = (2030, 2031, 2035, 2040, 2050, 2070, 2100, 2130)
GROWTH_YEARS = (2030, 2040, 2050, 2070, 2100)
FEDERAL_COUNCIL_COST_2027 = 940.0
"""Million francs: the cost of the adjustment on 1 January 2027 for the AHV (+1.59 percent), press
release of the Federal Council of 2 October 2026 (source ``bundesrat_mm_rentenanpassung_2027``)."""


@cache
def yearly(values_json: str) -> pd.DataFrame:
    """The yearly table of a run with settings of the website (base scenario)."""
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, "base", json.loads(values_json))
    return run(resolve(data.parameter_set, scenario or "base", data.tables)).yearly


def number(value: float, decimals: int = 1, signed: bool = False) -> str:
    """A number in the notation of the project: 1’234,5 and a true minus sign."""
    text = f"{abs(value):,.{decimals}f}".replace(",", "’").replace(".", ",")
    if value < 0 and float(f"{abs(value):.{decimals}f}") != 0.0:
        return "−" + text
    return ("+" + text) if signed and float(f"{abs(value):.{decimals}f}") != 0.0 else text


def hand_pension_index(weight: float, year: int, base: pd.DataFrame) -> float:
    """The pension index by hand: the mean of the levels of the wage and the price index.

    The parts of the ordinance of 2027 (261.0 and 204.4 points) belong to the indices of 2026
    (a lag of one year); from there they follow the indices of the year before.
    """
    wages = 261.0 * base["wage_index"].loc[year - 1] / base["wage_index"].loc[2026]
    prices = 204.4 * base["price_index"].loc[year - 1] / base["price_index"].loc[2026]
    return weight * wages + (1 - weight) * prices


def hand_ratio(year: int, base: pd.DataFrame) -> float:
    """The pension index with 25 percent wages over the one with 50 percent, by hand."""
    new = hand_pension_index(0.5, 2028, base) * (
        hand_pension_index(0.25, year, base) / hand_pension_index(0.25, 2028, base)
    )
    return new / hand_pension_index(0.5, year, base)


def saving_table(base: pd.DataFrame, mixed: pd.DataFrame) -> list[str]:
    """Table rows: the effect of the mixed index per year, in billion francs."""
    rows = [
        "| Jahr | Ausgaben, laufende Preise | Ausgaben, Preise 2025 | Einnahmen, Preise 2025 "
        "| Jahresergebnis, Preise 2025 | Fonds, Preise 2025 | Fonds in % Basis | Fonds in % Mischindex |",
        "|---|---|---|---|---|---|---|---|",
    ]
    for year in YEARS:
        d = {c: mixed[c].loc[year] - base[c].loc[year] for c in mixed.columns if c != "x"}
        rows.append(
            f"| {year} | {number(d['expenditure'] / 1000, 2, True)} "
            f"| {number(d['expenditure_2025_prices'] / 1000, 2, True)} "
            f"| {number(d['revenue_excl_capital_income_2025_prices'] / 1000, 2, True)} "
            f"| {number(d['pay_as_you_go_result_2025_prices'] / 1000, 2, True)} "
            f"| {number(d['fund_2025_prices'] / 1000, 1, True)} "
            f"| {number(base['fund_ratio'].loc[year])} | {number(mixed['fund_ratio'].loc[year])} |"
        )
    return rows


def hand_table(base: pd.DataFrame, mixed: pd.DataFrame) -> list[str]:
    """Table rows: the pension index and the saving by hand against the model."""
    rows = [
        "| Jahr | Rentenindex Modell (Verhältnis) | Rentenindex von Hand (Verhältnis) "
        "| Ersparnis Modell (Mrd. Fr.) | Ersparnis von Hand (Mrd. Fr.) | Unterschied (% der Ausgaben) |",
        "|---|---|---|---|---|---|",
    ]
    for year in (2031, 2035, 2041, 2051, 2071, 2101):
        indexed = base["expenditure"].loc[year] - base["transition_supplements"].loc[year]
        by_hand = (1 - hand_ratio(year, base)) * indexed
        model = base["expenditure"].loc[year] - mixed["expenditure"].loc[year]
        ratio_model = mixed["pension_index"].loc[year] / base["pension_index"].loc[year]
        rows.append(
            f"| {year} | {number(ratio_model, 4)} | {number(hand_ratio(year, base), 4)} "
            f"| {number(model / 1000, 2)} | {number(by_hand / 1000, 2)} "
            f"| {number((model - by_hand) / base['expenditure'].loc[year] * 100, 2, True)} |"
        )
    return rows


def ratio_table(base: pd.DataFrame, mixed: pd.DataFrame) -> list[str]:
    """Table rows: the gain of the fund ratio split into numerator and denominator."""
    rows = [
        "| Jahr | Fonds in % Basis | Fonds in % Mischindex | Gewinn in Punkten "
        "| davon vom Fonds (Zähler) | davon von den Ausgaben (Nenner) |",
        "|---|---|---|---|---|---|",
    ]
    for year in (2040, 2050, 2070):
        before, after = base["fund"].loc[year], mixed["fund"].loc[year]
        spend_before, spend_after = base["expenditure"].loc[year], mixed["expenditure"].loc[year]
        numerator = (after - before) / spend_before * 100
        denominator = after * (1 / spend_after - 1 / spend_before) * 100
        total = mixed["fund_ratio"].loc[year] - base["fund_ratio"].loc[year]
        rows.append(
            f"| {year} | {number(base['fund_ratio'].loc[year])} "
            f"| {number(mixed['fund_ratio'].loc[year])} | {number(total, 1, True)} "
            f"| {number(numerator, 1, True)} | {number(denominator, 1, True)} |"
        )
    return rows


LABELS = {
    "prices": "Teuerung",
    "beyond_prices": "über die Teuerung hinaus (Lohnanteil des Mischindexes)",
    "pensioners": "mehr Altersrenten",
    "mean_pension": "höhere Durchschnittsrente",
    "thirteenth_pension": "13. Altersrente",
    "other": "Übriges",
}


def growth_table(name: str, frame: pd.DataFrame) -> list[str]:
    """Table rows: the growth of the expenditure since the base year by cause."""
    causes = growth_causes(frame)
    rows = [
        f"**{name}.** Wachstum der Ausgaben seit 2025 in Mrd. Franken (laufende Preise) und Anteil am Wachstum.",
        "",
        "| Ursache | " + " | ".join(str(year) for year in GROWTH_YEARS) + " |",
        "|---|" + "---|" * len(GROWTH_YEARS),
    ]
    positions = [list(frame.index).index(year) for year in GROWTH_YEARS]
    for cause in CAUSES:
        cells = [
            f"{number(causes[cause][p] / 1000, 1)} ({number(causes[cause][p] / causes['total'][p] * 100, 0)} %)"
            for p in positions
        ]
        rows.append(f"| {LABELS[cause]} | " + " | ".join(cells) + " |")
    rows.append(
        "| Wachstum insgesamt | "
        + " | ".join(number(causes["total"][p] / 1000, 1) for p in positions)
        + " |"
    )
    return rows


def document() -> str:
    """The text of ``docs/hebelwirkung.md``."""
    base, mixed = yearly("{}"), yearly(json.dumps(MIXED_INDEX, sort_keys=True))
    indexed_2027 = base["expenditure"].loc[2027] - base["transition_supplements"].loc[2027]
    step = 1 - base["minimum_pension"].loc[2026] / base["minimum_pension"].loc[2027]
    cost = indexed_2027 * step
    lines = [
        "# Wirkung des Mischindexes und Wachstum der Ausgaben",
        "",
        "Erzeugt von `scripts/hebelwirkung.py`; Basisszenario, Gewicht der Löhne im Mischindex 25 % statt 50 % ab 2029, "
        "sofort. Beträge in Mrd. Franken, Veränderung gegenüber dem Basisszenario; «Fonds in %» in Prozent einer "
        "Jahresausgabe. Die Zahlen der Entscheide [L-3.5](entscheidungen/L-3-sensitivitaet-und-unsicherheit.md#l-3-5) "
        "und [C-4.6](entscheidungen/C-4-rentenanpassung.md#c-4-6) stammen aus diesen Tabellen.",
        "",
        "## Wirkung des Mischindexes allein",
        "",
        *saving_table(base, mixed),
        "",
        "## Handrechnung des Rentenindexes und der Ersparnis",
        "",
        "Der Rentenindex ist das Mittel der Stände von Lohn- und Preisindex (Art. 33ter Abs. 2 AHVG); die Teilstände der "
        "Verordnung 2027 sind 261,0 und 204,4 Punkte. Mit 25 % Löhnen wächst er ab 2029 vom Stand des Vorjahres aus "
        "langsamer. Die Ersparnis ist der Unterschied der Indizes mal die Ausgaben, die der Minimalrente folgen. Der "
        "Unterschied zum Modell kommt von der Rundung der Minimalrente auf 5 Franken (zwei Beträge, je höchstens "
        "0,2 %).",
        "",
        *hand_table(base, mixed),
        "",
        "## Eichwert des Bundesrates",
        "",
        "Die Anpassung auf den 1. Januar 2027 (+1,59 %) kostet die AHV laut Bundesrat "
        f"{number(FEDERAL_COUNCIL_COST_2027, 0)} Millionen Franken "
        "(Medienmitteilung vom 2. Oktober 2026). Das Modell rechnet für dieselbe Anpassung "
        f"{number(cost, 0)} Millionen Franken, ein Prozent höhere Renten kosten 2027 "
        f"{number(cost / (1 / (1 - step) - 1) / 100, 0)} Millionen Franken.",
        "",
        "## Der Fonds in Prozent: Zähler und Nenner",
        "",
        "Der Fonds in Prozent einer Jahresausgabe ist der Bestand dividiert durch die Ausgaben desselben Jahres. "
        "Der Gewinn in Punkten teilt sich auf in den Teil, der vom höheren Bestand kommt (Zähler: die Ersparnisse "
        "aller Jahre samt Zins, bezogen auf die Ausgaben des Basisszenarios), und den Teil, der von den tieferen "
        "Ausgaben kommt (Nenner).",
        "",
        *ratio_table(base, mixed),
        "",
        "## Woraus das Wachstum der Ausgaben besteht",
        "",
        *growth_table("Basisszenario", base),
        "",
        *growth_table("Mischindex 25 % ab 2029", mixed),
        "",
    ]
    return "\n".join(lines)


def main() -> None:
    """Write the document."""
    OUTPUT.write_text(document(), encoding="utf-8")
    print(f"Geschrieben: {OUTPUT}")


if __name__ == "__main__":
    main()
