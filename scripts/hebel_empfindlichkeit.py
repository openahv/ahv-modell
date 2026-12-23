"""Sensitivity of the two pots «Kapital pro Geburt» and «Solidaritätsfonds für EL».

Runs the base scenario with the levers on (30 000 and 5 000 francs per birth from 2030, prices of
the start year) for other returns, payers and payouts, sets the calculation of the expert feedback
next to the model, and writes the tables to ``docs/hebel-empfindlichkeit.md``. The numbers of the
decisions D-5.1 to D-6.4 and of the pull request come from these tables.

Usage: ``uv run python scripts/hebel_empfindlichkeit.py``
"""

from __future__ import annotations

import dataclasses

import numpy as np
import pandas as pd

from ahv_model import paths
from ahv_model.model import Results, load_inputs, run
from ahv_model.parameters import ResolvedParameters
from ahv_model.reforms import pot_real_return
from ahv_model.web_pots import POTS, birth_capital, empty_year, pots

OUTPUT = paths.REPO_ROOT / "docs" / "hebel-empfindlichkeit.md"
NOMINAL_RETURNS = (0.03, 0.04, 0.05, 0.06)
"""Nominal returns of the table; inflation 1 percent and cost 0.3 percent stay as they are."""
FEEDBACK_BIRTHS = 78_000
"""Births per year in the calculation of the expert feedback."""
PAYOUT_SHIFTS = (-10, -5, 0, 5, 10)
"""Years between the reference age and the first pension of the pot «Kapital pro Geburt»."""
PAYOUT_AFTER_YEARS = (45, 55, 65, 75)
"""Years between the first payment and the first payout of the solidarity fund."""
CAPITAL = {"birth_capital_amount": 30000.0}
SOLIDARITY = {"solidarity_fund_amount": 5000.0}
PAYERS: dict[str, dict[str, float]] = {
    "AHV, Bund zahlt 20,2 % mit (Vorgabe)": {},
    "AHV allein": {"birth_capital_in_federal_base": 0.0, "solidarity_fund_in_federal_base": 0.0},
    "Bund": {"birth_capital_financed_by_ahv": 0.0, "solidarity_fund_financed_by_ahv": 0.0},
    "Bund und Kantone wie bei den EL": {
        "birth_capital_financed_by_ahv": 2.0,
        "solidarity_fund_financed_by_ahv": 2.0,
    },
}
"""Who pays the deposits: label -> settings."""


def with_values(parameters: ResolvedParameters, **changes: float) -> ResolvedParameters:
    """The parameters with some values set in every year, as a slider does."""
    values = dict(parameters.values)
    for name, value in changes.items():
        values[name] = np.full(len(parameters.years), float(value))
    return dataclasses.replace(parameters, values=values)


def number(value: float, decimals: int = 1) -> str:
    """A number in the notation of the project."""
    text = f"{value:,.{decimals}f}".replace(",", "’").replace(".", ",").replace("-", "−")
    return text


def billions(yearly: pd.DataFrame, column: str, year: int) -> str:
    """Million francs at current prices as billion francs at prices of 2025, one decimal."""
    return number(float(yearly.loc[year, column]) / float(yearly.loc[year, "price_index"]) / 1000)


def ratios(yearly: pd.DataFrame) -> str:
    """The fund of the AHV in percent of the expenditure in four years, as cells."""
    return " | ".join(number(float(yearly.loc[y, "fund_ratio"])) for y in (2040, 2070, 2100, 2130))


def table(head: list[str], rows: list[list[str]]) -> list[str]:
    """A Markdown table."""
    lines = [head, ["---"] * len(head), *rows]
    return ["| " + " | ".join(line) + " |" for line in lines]


def first_pension(results: Results, year: int) -> float:
    """First pension per month of the first cohort at prices of 2025, mean of both sexes."""
    pools = results.birth_capital
    assert pools is not None
    births = results.demography.population.births[5]
    price = float(results.yearly.loc[year, "price_index"])
    return float(np.average(pools.first_pension[5], weights=births)) / 12.0 / price


def return_rows(base: ResolvedParameters) -> tuple[list[list[str]], list[list[str]]]:
    """One row per nominal return for each pot."""
    capital, solidarity = [], []
    for nominal in NOMINAL_RETURNS:
        parameters = with_values(
            base,
            **CAPITAL,
            **SOLIDARITY,
            birth_capital_nominal_return=nominal,
            solidarity_fund_nominal_return=nominal,
        )
        results = run(parameters)
        yearly = results.yearly
        label = [
            f"{number(100 * nominal, 0)} %",
            f"{number(100 * pot_real_return(parameters, 'birth_capital'), 2)} %",
        ]
        capital.append(
            [
                *label,
                billions(yearly, "birth_capital_fund", 2095),
                number(first_pension(results, 2095), 0),
                billions(yearly, "birth_capital_relief", 2100),
                billions(yearly, "birth_capital_relief", 2130),
            ]
        )
        until_empty = run(with_values(parameters, solidarity_fund_lasting_payout=0.0)).yearly
        year = empty_year(until_empty)
        solidarity.append(
            [
                *label,
                billions(yearly, "solidarity_fund_fund", 2095),
                billions(yearly, "solidarity_fund_payouts", 2095),
                number(100 * float(yearly.loc[2095, "solidarity_fund_covered"]), 0),
                str(year) if year is not None else "nach 2130",
            ]
        )
    return capital, solidarity


def duration_rows(base: ResolvedParameters) -> list[list[str]]:
    """One row per duration of the investment of the pot «Kapital pro Geburt» alone."""
    rows = []
    for shift in PAYOUT_SHIFTS:
        parameters = with_values(base, **CAPITAL, birth_capital_payout_shift=shift)
        results = run(parameters)
        yearly = results.yearly
        pot = birth_capital(results, parameters)
        assert pot is not None
        rows.append(
            [
                str(pot["payout_age"]),
                str(pot["payout_year"]),
                number(pot["per_child"]["real"], 0),
                number(pot["pension_per_month"]["real"], 0),
                billions(yearly, "birth_capital_fund", int(pot["payout_year"])),
                str(pot["relief_year"]),
                billions(yearly, "birth_capital_relief", 2130),
                number(float(yearly.loc[2130, "fund_ratio"])),
            ]
        )
    return rows


def solidarity_duration_rows(base: ResolvedParameters) -> list[list[str]]:
    """One row per number of years from the first payment to the payout of the solidarity fund."""
    rows = []
    for years in PAYOUT_AFTER_YEARS:
        parameters = with_values(base, **SOLIDARITY, solidarity_fund_payout_after_years=years)
        yearly = run(parameters).yearly
        payout = int(parameters.at_start("solidarity_fund_start_year")) + years
        rows.append(
            [
                str(years),
                str(payout),
                billions(yearly, "solidarity_fund_fund", payout),
                billions(yearly, "solidarity_fund_payouts", payout),
                number(100 * float(yearly.loc[payout, "solidarity_fund_covered"]), 0),
            ]
        )
    return rows


def payer_rows(base: ResolvedParameters) -> list[list[str]]:
    """One row per way to pay the deposits, for both pots together."""
    rows = [["ohne Töpfe", ratios(run(base).yearly), "0,00", "0,00", "0,00", "0,00"]]
    for label, settings in PAYERS.items():
        parameters = with_values(base, **CAPITAL, **SOLIDARITY, **settings)
        results = run(parameters)
        yearly = results.yearly
        price = float(yearly.loc[2030, "price_index"])
        outside = "birth_capital_payments_ahv", "solidarity_fund_payments_ahv"
        paid = sum(float(yearly.loc[2030, name]) for name in outside)
        both = pots(results, parameters)
        borne = [
            sum(both[pot]["borne"][part] for pot in POTS) for part in ("ahv", "federal", "cantons")
        ]
        amounts = (number(value / price / 1000, 2) for value in (paid, *borne))
        rows.append([label, ratios(yearly), *amounts])
    return rows


def el_rows(base: ResolvedParameters) -> list[list[str]]:
    """The covered share of the EL with a faster growth of the EL per case."""
    rows = []
    for growth in (0.0, 0.004, 0.01):
        yearly = run(with_values(base, **SOLIDARITY, el_ahv_real_cost_growth=growth)).yearly
        rows.append(
            [
                f"{number(100 * growth)} %",
                billions(yearly, "el_ahv_total", 2030),
                billions(yearly, "el_ahv_total", 2095),
                number(100 * float(yearly.loc[2095, "solidarity_fund_covered"]), 0),
            ]
        )
    return rows


def feedback_rows(base: ResolvedParameters) -> list[list[str]]:
    """From the calculation of the expert feedback to the number of the model, step by step."""
    parameters = with_values(base, **SOLIDARITY)
    results = run(parameters)
    yearly = results.yearly
    real = pot_real_return(parameters, "solidarity_fund")
    nominal = (1 + real) * (1 + base["inflation"][-1]) - 1
    growth = [(1 + real) ** (2094 - year) for year in range(2030, 2095)]
    by_hand = FEEDBACK_BIRTHS * 5000 / 1e9 * sum(growth)
    half_year = by_hand * (1 + nominal / 2)
    births = results.demography.population.births.sum(axis=1)[5:70]
    model_births = float(np.dot(births, growth)) * 5000 / 1e9 * (1 + nominal / 2)
    model = (
        float(yearly.loc[2094, "solidarity_fund_fund"])
        / float(yearly.loc[2094, "price_index"])
        / 1000
    )
    mean = number(births.mean(), 0)
    steps = {
        "Rechnung der Rückmeldung: 78’000 Geburten mal 5’000 Fr., Einlage am Jahresende": by_hand,
        "dazu: Einlage im Lauf des Jahres statt am Ende (halbes Jahr mehr Rendite)": half_year,
        f"dazu: Geburten des Modells nach BFS (Mittel 2030 bis 2094: {mean})": model_births,
        "dazu: in Preisen von 2025 statt 2030, gleich dem Modell Ende 2094": model,
    }
    return [[label, number(value)] for label, value in steps.items()]


def main() -> None:
    """Write the tables."""
    base = load_inputs("base")
    capital, solidarity = return_rows(base)
    text = "\n".join(
        [
            "# Empfindlichkeit der zwei Töpfe",
            "",
            "Erzeugt von `scripts/hebel_empfindlichkeit.py`; Basisszenario, Einlagen ab 2030, "
            "Beträge zu Preisen von 2025, «AHV-Fonds» in Prozent einer Jahresausgabe. Vorgabe: "
            "Rendite 5 % nominal, Teuerung 1 %, Kosten 0,3 %, real 3,66 %; die AHV zahlt die "
            "Einlagen.",
            "",
            "## Kapital pro Geburt (30’000 Franken pro Geburt)",
            "",
            *table(
                [
                    "Rendite nominal",
                    "real",
                    "Topf Ende 2095 (Mrd. Fr.)",
                    "Rente des Jahrgangs 2030 ab 2095 (Fr. pro Monat)",
                    "Ersetzte AHV-Renten 2100 (Mrd. Fr.)",
                    "2130 (Mrd. Fr.)",
                ],
                capital,
            ),
            "",
            "## Kapital pro Geburt: wie lange das Geld angelegt ist",
            "",
            "Referenzalter 65, Rendite wie in der Vorgabe, die AHV zahlt die Einlagen; ohne "
            "Solidaritätsfonds. Beginnt die Auszahlung mit 65 Jahren, war das Geld 65 Jahre "
            "angelegt.",
            "",
            *table(
                [
                    "Auszahlung ab Alter",
                    "Jahrgang 2030: ab",
                    "Wert pro Kind davor (Fr.)",
                    "Rente daraus (Fr. pro Monat)",
                    "Topf Ende dieses Jahres (Mrd. Fr.)",
                    "Entlastung der AHV ab",
                    "Ersetzte AHV-Renten 2130 (Mrd. Fr.)",
                    "AHV-Fonds 2130 (%)",
                ],
                duration_rows(base),
            ),
            "",
            "## Solidaritätsfonds (5’000 Franken pro Geburt, Auszahlung ab 2095)",
            "",
            *table(
                [
                    "Rendite nominal",
                    "real",
                    "Topf Ende 2095 (Mrd. Fr.)",
                    "dauerhafte Auszahlung pro Jahr (Mrd. Fr.)",
                    "Anteil der EL zur AHV 2095 (%)",
                    "leer im Jahr, wenn er alle EL zahlt",
                ],
                solidarity,
            ),
            "",
            "## Solidaritätsfonds: wie lange das Geld angelegt ist",
            "",
            "Erste Einlage 2030, dauerhafte Auszahlung, Rendite wie in der Vorgabe.",
            "",
            *table(
                [
                    "Jahre bis zur Auszahlung",
                    "Auszahlung ab",
                    "Topf Ende dieses Jahres (Mrd. Fr.)",
                    "dauerhafte Auszahlung pro Jahr (Mrd. Fr.)",
                    "Anteil der EL zur AHV in diesem Jahr (%)",
                ],
                solidarity_duration_rows(base),
            ),
            "",
            "## Gegenprobe: 100 oder 110 Milliarden Franken im Jahr 2095",
            "",
            *table(["Schritt", "Topf Ende 2094 (Mrd. Fr.)"], feedback_rows(base)),
            "",
            "## Wer die Einlagen zahlt (beide Töpfe)",
            "",
            *table(
                [
                    "Zahler",
                    *(f"AHV-Fonds {year} (%)" for year in (2040, 2070, 2100, 2130)),
                    "Ausgabe der AHV 2030 (Mrd. Fr.)",
                    "Es tragen: AHV-Fonds (Mrd. Fr.)",
                    "Bund (Mrd. Fr.)",
                    "Kantone (Mrd. Fr.)",
                ],
                payer_rows(base),
            ),
            "",
            "## Wenn die EL schneller wachsen als die Renten",
            "",
            *table(
                [
                    "Zusätzliches Wachstum der EL je Person und Jahr",
                    "EL 2030 (Mrd. Fr.)",
                    "EL 2095 (Mrd. Fr.)",
                    "Anteil, den der Solidaritätsfonds 2095 zahlt (%)",
                ],
                el_rows(base),
            ),
            "",
        ]
    )
    OUTPUT.write_text(text, encoding="utf-8", newline="\n")
    print(f"{OUTPUT} geschrieben")


if __name__ == "__main__":
    main()
