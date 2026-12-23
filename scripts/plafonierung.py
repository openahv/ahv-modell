r"""Derive the cap on the pensions of a married couple from the published numbers (decision C-3.11).

The model knows no couples. It takes the effect of a cap above 150 percent of the maximum pension
from three quantities (``src/ahv_model/benefits/couple_cap.py``):

* the form :math:`k` of the costs between 150 and 200 percent, fitted by least squares to the costs
  the Federal Council gives for 160, 170, 180 and 190 percent as a share of the cost of lifting the
  cap (message on the popular initiative, 7.3.2025, tables 16 and 17):
  :math:`h(x) = 1 - (1 - x)^k`, :math:`x = (f - 1.5) / 0.5`;
* the share :math:`\pi_s` of the old-age pensions in Switzerland that are capped pensions of a
  couple (AHV statistics 2025 and table T16) and its trend (tables T8.3 and T16, 2015 to 2024,
  decision C-3.6);
* the mean cut :math:`d` of a capped pension relative to the mean old-age pension, chosen so that
  lifting the cap from 2030 costs the same share of the expenditure of 2030 as the Federal Council
  estimates (annex of the message).

It then compares the model with the other published numbers (the years 2031 to 2035 of the Federal
Council, the study for the BSV to 2040, the mean cut of about 300 francs in 2023) and writes the
tables to ``docs/plafonierung.md``, with the effect of 175 and 200 percent from 2030.

Usage::

    uv run python scripts/plafonierung.py            # prints the derivation and writes the document
    uv run python scripts/plafonierung.py --check    # only prints
"""

# ruff: noqa: E501  (the lines of the document are long)

from __future__ import annotations

import json
import sys
from functools import cache

import numpy as np
import pandas as pd

from ahv_model import paths, web_export
from ahv_model.finance import indicators
from ahv_model.model import run
from ahv_model.parameters import Override, Reform, Scenario, SourceRef, resolve

OUTPUT = paths.REPO_ROOT / "docs" / "plafonierung.md"

# ----------------------------------------------------------------------------------------------
# Published numbers (sources in data/sources.yaml)
# ----------------------------------------------------------------------------------------------

COST_2030 = {1.6: 1388.0, 1.7: 2449.0, 1.8: 3154.0, 1.9: 3597.0, 2.0: 3843.0}
"""Extra expenditure of the AHV in 2030 by cap, million francs at prices of 2023, for new and
current pensions (``br_botschaft_ehepaarinitiative_2025``, S. 57, table 16; 2.0 is the lifting)."""
COST_2035 = {1.6: 1560.0, 1.7: 2750.0, 1.8: 3540.0, 1.9: 4030.0, 2.0: 4310.0}
"""The same for 2035 (table 17)."""

NEW_ONLY = {2030: 334.0, 2035: 1610.0}
NEW_ONLY_2026 = dict(
    zip(
        range(2030, 2041),
        (234.0, 422.0, 615.0, 833.0, 1025.0, 1260.0, 1460.0, 1690.0, 1880.0, 2110.0, 2290.0),
        strict=True,
    )
)
"""Lifting the cap only for new pensions from 2030 on, million francs in prices of 2025 (BSV,
9 December 2026, source ``bsv_fp_24078_2026``). It replaces the figures of March 2025."""
DECLINE_STEP = 0.005
"""The age profile is rounded to this step: the fit is flat."""
AS_THE_BSV_COUNTS = (("amounts_from_two_year_ends", 0.0), ("pension_calibration", 0.994592))
"""The BSV counts the pensions of December for the whole year: 234 million francs in the first year
and only 188 more in the second. The comparison with its series counts in the same way, with the
calibration factor that belongs to it (Entscheid C-5.8). Otherwise the age profile would make up for
the other way of counting."""
"""Extra expenditure of lifting the cap only for new pensions, million francs at prices of 2023
(same place, S. 59, tables 19 and 20)."""

LIFTING_BY_YEAR = {
    2030: 3843.0,
    2031: 3990.0,
    2032: 4015.0,
    2033: 4154.0,
    2034: 4170.0,
    2035: 4310.0,
}
"""Extra expenditure of lifting the cap from 2030, million francs at prices of 2023 (annex, «Finanzielle
Auswirkungen …», column «Plafonierung»)."""
LIFTING_CURRENT_PRICES = {
    2030: 4112.0,
    2031: 4312.0,
    2032: 4383.0,
    2033: 4580.0,
    2034: 4640.0,
    2035: 4840.0,
}
"""The same at current prices (annex, second table of the effects)."""
EXPENDITURE_WITHOUT = {
    2030: 62978.0,
    2031: 65694.0,
    2032: 66400.0,
    2033: 68971.0,
    2034: 69400.0,
    2035: 72000.0,
}
"""Expenditure of the AHV under current law with the 13th pension, million francs at prices of 2023
(annex, first table «Finanzperspektiven der AHV gemäss geltender Ordnung»)."""

STUDY_2030, STUDY_2040 = 3.7, 4.3
"""Extra expenditure of lifting the cap in 2030 and 2040, billion francs at prices of 2019, from the
study for the BSV (Buchmann and others 2024) as cited in the report of the BSV to the SGK-N
(``bsv_sgkn_zivilstand_2025``, S. 10)."""
CUT_2023_FRANCS = 300.0
"""Mean cut of a capped pension in 2023, francs per month, rounded («rund 300 Franken»,
``bsv_sgkn_zivilstand_2025``, S. 2)."""
MINIMUM_PENSION_2023 = 1225.0
"""Minimum pension of 2023 in francs per month (ordinance on the adjustment)."""

CAPPED_COUPLES_2025 = 384_000
"""Couples in Switzerland with two old-age pensions whose pensions are capped, December 2025
(``bsv_ahv_statistik_2025``, S. 8)."""
COUPLES_2025 = 434_000
"""Couples in Switzerland with two old-age pensions, December 2025 (same place)."""

COUPLES = {
    2015: 374_841, 2016: 382_347, 2017: 388_597, 2018: 394_643, 2019: 400_554, 2020: 406_178,
    2021: 411_299, 2022: 416_555, 2023: 422_876, 2024: 430_766, 2025: 435_057,
}  # fmt: skip
"""Couples with both partners drawing an old-age pension and living in Switzerland, December
(``bfs_ahv_t08_3_rentenhoehe_ehepaare``, row «Total», column «Mann: AV, Frau: AV»)."""
PENSIONS_MEN = {
    2015: 653_540, 2016: 669_020, 2017: 683_410, 2018: 697_586, 2019: 712_592, 2020: 726_679,
    2021: 740_779, 2022: 755_864, 2023: 772_655, 2024: 791_422, 2025: 810_729,
}  # fmt: skip
"""Old-age pensions of men in Switzerland, December (``bfs_ahv_t16_rentenart_wohnort_nationalitaet``,
row «Altersrente, Männer», column «In der Schweiz, Total»)."""
PENSIONS_WOMEN = {
    2015: 865_038, 2016: 879_296, 2017: 891_545, 2018: 904_829, 2019: 918_522, 2020: 932_591,
    2021: 945_897, 2022: 960_235, 2023: 976_779, 2024: 996_384, 2025: 1_007_429,
}  # fmt: skip
"""The same for women (row «Altersrente, Frauen»)."""
LAST_TREND_YEAR = 2024
"""Last year of the trend: 2025 is distorted by AHV 21, which the model computes itself (decision
C-3.6, point 1)."""

START = 2030
"""Start year of the initiative in the estimates of the Federal Council (in force on 1 January 2030)."""
SETTINGS = {"175 %": 1.75, "200 %": 2.0}
"""The two caps of the pull request, each from 2030 at once."""
YEARS = (2030, 2035, 2040, 2050, 2070, 2100)


# ----------------------------------------------------------------------------------------------
# Derivation
# ----------------------------------------------------------------------------------------------


def published_form() -> list[tuple[float, float]]:
    """Points :math:`(x, h)` of the Federal Council: cost of a cap over the cost of lifting it."""
    points = []
    for table in (COST_2030, COST_2035):
        for cap, cost in table.items():
            if cap < 2.0:
                points.append(((cap - 1.5) / 0.5, cost / table[2.0]))
    return points


def form_of(x: np.ndarray, k: float) -> np.ndarray:
    """:math:`h(x) = 1 - (1 - x)^k`."""
    return 1.0 - (1.0 - x) ** k


def fitted_form() -> float:
    """Exponent :math:`k` with the least sum of squares over the eight points, to 0.01."""
    x, h = (np.array(v) for v in zip(*published_form(), strict=True))
    grid = np.round(np.arange(1.0, 4.0001, 0.01), 2)
    errors = [float(((form_of(x, k) - h) ** 2).sum()) for k in grid]
    return float(grid[int(np.argmin(errors))])


def share_2025(pensions: dict[int, int]) -> float:
    r""":math:`\pi_s(t_0)`: capped couples over the old-age pensions of the sex in 2025."""
    return CAPPED_COUPLES_2025 / pensions[2025]


def share_trend(pensions: dict[int, int]) -> float:
    r""":math:`\theta_s`: slope of the couples share 2015 to 2024 times the capped share of 2025."""
    years = np.array([year for year in COUPLES if year <= LAST_TREND_YEAR], dtype=float)
    shares = np.array([COUPLES[int(year)] / pensions[int(year)] for year in years])
    slope = float(np.polyfit(years, shares, 1)[0])
    return slope * CAPPED_COUPLES_2025 / COUPLES_2025


@cache
def yearly(values_json: str) -> pd.DataFrame:
    """The yearly table of a run with settings of the website (base scenario)."""
    data = web_export.inputs()
    scenario = web_export.slider_scenario(data.parameter_set, "base", json.loads(values_json))
    return run(resolve(data.parameter_set, scenario or "base", data.tables)).yearly


def cap_from(cap: float, start: int = START) -> str:
    """Settings of the website: the cap from a start year at once."""
    return json.dumps({"couple_pension_cap_factor": {"reform": {"value": cap, "start": start}}})


@cache
def yearly_with(cap: float, changes: tuple[tuple[str, float], ...]) -> pd.DataFrame:
    """The yearly table with the cap from 2030 and other values of the decision (sensitivity)."""
    data = web_export.inputs()
    source = [SourceRef(id="entscheid_c_3_11", at="Entscheid C-3.11")]
    overrides = {
        "couple_pension_cap_factor": Override(
            reform=Reform(value=cap, start=START),
            kind="assumption",
            sources=source,
            rationale="Empfindlichkeit des Entscheids C-3.11.",
        ),
        **{
            name: Override(value=value, sources=source, rationale="Empfindlichkeit.")
            for name, value in changes
        },
    }
    scenario = Scenario(
        schema_version=1,
        id="plafonierung_empfindlichkeit",
        label="Empfindlichkeit der Plafonierung",
        description="Empfindlichkeit des Entscheids C-3.11.",
        based_on="base",
        overrides=overrides,
    )
    return run(resolve(data.parameter_set, scenario, data.tables)).yearly


SENSITIVITIES = {
    "200 %, wie im Modell": (2.0, ()),
    "200 %, ohne Trend der Anteile, neu geeicht": (
        2.0,
        (("couple_cap_share_trend_men", 0.0), ("couple_cap_share_trend_women", 0.0)),
    ),
    "175 %, wie im Modell": (1.75, ()),
    "175 %, Form k = 2 (gleichmässig)": (1.75, (("couple_cap_form", 2.0),)),
}
"""Runs of the sensitivity: a cap from 2030 with other values of the decision. Without the trend the
mean cut is calibrated again, so that 2030 costs the same share of the expenditure."""


def recalibrated(cap: float, changes: tuple[tuple[str, float], ...]) -> pd.DataFrame:
    """The run of a sensitivity; a run without the trend gets the mean cut calibrated again."""
    table = yearly_with(cap, changes)
    if not any(name.startswith("couple_cap_share_trend") for name, _ in changes):
        return table
    base = yearly("{}")
    cost = table.at[START, "expenditure"] - base.at[START, "expenditure"]
    current = float(web_export.inputs().parameter_set["couple_cap_mean_cut"].value or 0.0)
    cut = current * target_share() * base.at[START, "expenditure"] / cost
    return yearly_with(cap, (*changes, ("couple_cap_mean_cut", cut)))


def sensitivity_rows() -> list[str]:
    """Table: cost of a cap from 2030 with other values of the assumptions."""
    base = yearly("{}")
    rows = [
        "| Annahme | Kosten 2030 | 2040 | 2050 | 2070 | Fonds 2040 | Fonds 2070 |",
        "|---|---|---|---|---|---|---|",
    ]
    for label, (cap, changes) in SENSITIVITIES.items():
        table = recalibrated(cap, changes)
        cost = table["expenditure"] - base["expenditure"]
        rows.append(
            f"| {label} | "
            + " | ".join(number(cost[y] / 1000, 2) for y in (2030, 2040, 2050, 2070))
            + f" | {number(table.at[2040, 'fund_ratio'])} % | {number(table.at[2070, 'fund_ratio'])} % |"
        )
    return rows


def target_share() -> float:
    """Cost of lifting the cap in 2030 as a share of the expenditure of 2030 (Federal Council)."""
    return LIFTING_BY_YEAR[START] / EXPENDITURE_WITHOUT[START]


def calibrated_cut() -> tuple[float, float, float]:
    r""":math:`d` that gives the cost share of the Federal Council in 2030.

    The cost is proportional to :math:`d` (the pensions rise by :math:`h\,\pi_s\,d` and nothing
    in the expenditure is not proportional to them), so one run with the value of
    ``parameters/base.yaml`` gives it.

    Returns
    -------
    tuple of float
        The value of the file, the cost share it gives in 2030, and the calibrated value.
    """
    data = web_export.inputs()
    current = float(data.parameter_set["couple_cap_mean_cut"].value or 0.0)
    base = yearly("{}")
    lifted = yearly(cap_from(2.0))
    share = (lifted.at[START, "expenditure"] - base.at[START, "expenditure"]) / base.at[
        START, "expenditure"
    ]
    return current, float(share), round(current * target_share() / share, 4)


def new_only(cap: float, decline: float | None = None) -> pd.DataFrame:
    """The yearly table with the cap from 2030 only for new pensions, with another age profile."""
    changes: tuple[tuple[str, float], ...] = (("couple_cap_new_pensions_only", 1.0),)
    if decline is not None:
        changes = (*changes, ("couple_cap_age_decline", decline))
    return yearly_with(cap, changes)


def new_only_share(decline: float | None = None) -> pd.Series:
    """Cost of lifting the cap only for new pensions as a share of the cost for all pensions."""
    base = yearly("{}")["expenditure"]
    return (new_only(2.0, decline)["expenditure"] - base) / (
        yearly_with(2.0, ())["expenditure"] - base
    )


def new_only_as_the_bsv_counts(decline: float) -> pd.Series:
    """Cost of lifting the cap only for new pensions, December times twelve, prices of 2025."""
    column = "expenditure_2025_prices"
    lever = (("couple_cap_new_pensions_only", 1.0), ("couple_cap_age_decline", decline))
    base = yearly_with(1.5, AS_THE_BSV_COUNTS)
    return yearly_with(2.0, (*lever, *AS_THE_BSV_COUNTS))[column] - base[column]


def distance_to_the_bsv(decline: float) -> float:
    """Root mean square of the relative deviation from the series of the BSV, 2030 to 2040."""
    cost = new_only_as_the_bsv_counts(decline)
    ratio = np.array([cost[year] / value for year, value in NEW_ONLY_2026.items()])
    return float(np.sqrt(np.mean((ratio - 1) ** 2)))


def calibrated_decline() -> float:
    r""":math:`\delta` closest to the series of the BSV of December 2026, in steps of 0.005."""
    steps = [round(DECLINE_STEP * step, 3) for step in range(8)]
    return min(steps, key=distance_to_the_bsv)


# ----------------------------------------------------------------------------------------------
# Comparison and effect
# ----------------------------------------------------------------------------------------------


def number(value: float, decimals: int = 1, signed: bool = False) -> str:
    """A number in the notation of the project: 1’234,5 and a true minus sign."""
    text = f"{abs(value):,.{decimals}f}".replace(",", "’").replace(".", ",")
    if value < 0 and float(f"{abs(value):.{decimals}f}") != 0.0:
        return "−" + text
    return ("+" + text) if signed and float(f"{abs(value):.{decimals}f}") != 0.0 else text


def empty_year(table: pd.DataFrame) -> str:
    """First year that ends without money in the fund (decision D-2.1), or «nach 2130»."""
    used_up = table.index[indicators.used_up(table[indicators.USED_UP_COLUMN].to_numpy())]
    return str(int(used_up[0])) if len(used_up) else "nach " + str(int(table.index[-1]))


def comparison_rows() -> list[str]:
    """Table: cost of lifting the cap 2030 to 2035, model against the Federal Council."""
    base, lifted = yearly("{}"), yearly(cap_from(2.0))
    rows = [
        "| Jahr | Bundesrat, Mio. Fr. laufend | Bundesrat, % der Ausgaben | Modell, Mio. Fr. laufend | Modell, % der Ausgaben | Abweichung Betrag |",
        "|---|---|---|---|---|---|",
    ]
    for year, cost in LIFTING_CURRENT_PRICES.items():
        model = lifted.at[year, "expenditure"] - base.at[year, "expenditure"]
        share = LIFTING_BY_YEAR[year] / EXPENDITURE_WITHOUT[year]
        rows.append(
            f"| {year} | {number(cost, 0)} | {number(100 * share, 2)} | {number(model, 0)} | "
            f"{number(100 * model / base.at[year, 'expenditure'], 2)} | "
            f"{number(100 * (model / cost - 1), 1, signed=True)} % |"
        )
    return rows


def effect_rows() -> list[str]:
    """Table: effect of 175 and 200 percent from 2030 on cost, fund and the year its money is used up."""
    base = yearly("{}")
    rows = [
        "| Einstellung | Kosten 2030 | 2040 | 2050 | Kosten 2030, Preise 2025 | 2040 | 2050 | Fonds 2040 | Fonds 2070 | Geld aufgebraucht im Jahr |",
        "|---|---|---|---|---|---|---|---|---|---|",
        f"| Geltendes Recht (150 %) | – | – | – | – | – | – | {number(base.at[2040, 'fund_ratio'])} % | "
        f"{number(base.at[2070, 'fund_ratio'])} % | {empty_year(base)} |",
    ]
    for label, cap in SETTINGS.items():
        table = yearly(cap_from(cap))
        cost = table["expenditure"] - base["expenditure"]
        real = table["expenditure_2025_prices"] - base["expenditure_2025_prices"]
        rows.append(
            f"| {label} ab 2030 | "
            + " | ".join(number(cost[y] / 1000, 2) for y in (2030, 2040, 2050))
            + " | "
            + " | ".join(number(real[y] / 1000, 2) for y in (2030, 2040, 2050))
            + f" | {number(table.at[2040, 'fund_ratio'])} % | {number(table.at[2070, 'fund_ratio'])} % | "
            f"{empty_year(table)} |"
        )
    return rows


def federal_rows() -> list[str]:
    """Table: the federal contribution follows the extra expenditure."""
    base, lifted = yearly("{}"), yearly(cap_from(2.0))
    rows = [
        "| Jahr | Mehrausgaben, Mio. Fr. | Mehr Bundesbeitrag, Mio. Fr. | Anteil |",
        "|---|---|---|---|",
    ]
    for year in (2030, 2035, 2040, 2050):
        extra = lifted.at[year, "expenditure"] - base.at[year, "expenditure"]
        federal = lifted.at[year, "federal_contribution"] - base.at[year, "federal_contribution"]
        rows.append(
            f"| {year} | {number(extra, 0)} | {number(federal, 0)} | {number(100 * federal / extra, 1)} % |"
        )
    return rows


def new_only_rows() -> list[str]:
    """Table: the cap only for new pensions, model with and without an age profile."""
    profile, flat = new_only_share(), new_only_share(0.0)
    council = {year: NEW_ONLY[year] / LIFTING_BY_YEAR[year] for year in NEW_ONLY}
    rows = [
        "| Jahr | Bundesrat | Modell | Modell ohne Altersprofil |",
        "|---|---|---|---|",
    ]
    for year in (2030, 2035, 2040, 2050, 2060):
        official = f"{number(100 * council[year], 1)} %" if year in council else "–"
        rows.append(
            f"| {year} | {official} | {number(100 * profile[year], 1)} % | {number(100 * flat[year], 1)} % |"
        )
    return rows


def new_only_effect_rows() -> list[str]:
    """Table: cost and fund of both caps for all pensions and only for new pensions."""
    base = yearly("{}")
    rows = [
        "| Einstellung | Kosten 2030 | 2040 | 2050 | Fonds 2040 | Fonds 2070 | Geld aufgebraucht im Jahr |",
        "|---|---|---|---|---|---|---|",
    ]
    for label, cap in SETTINGS.items():
        for who, table in (("alle Renten", yearly_with(cap, ())), ("neue Renten", new_only(cap))):
            cost = (table["expenditure"] - base["expenditure"]) / 1000
            rows.append(
                f"| {label}, {who} | "
                + " | ".join(number(cost[year], 2) for year in (2030, 2040, 2050))
                + f" | {number(table.at[2040, 'fund_ratio'])} % | {number(table.at[2070, 'fund_ratio'])} %"
                f" | {empty_year(table)} |"
            )
    return rows


def checks() -> dict[str, float]:
    """The cross checks of the decision."""
    base, lifted = yearly("{}"), yearly(cap_from(2.0))
    real = lifted["expenditure_2025_prices"] - base["expenditure_2025_prices"]
    data = web_export.inputs()
    cut = float(data.parameter_set["couple_cap_mean_cut"].value or 0.0)
    mean_2025 = (
        base.at[2025, "mean_pension_switzerland_men"] * PENSIONS_MEN[2025]
        + base.at[2025, "mean_pension_switzerland_women"] * PENSIONS_WOMEN[2025]
    ) / (PENSIONS_MEN[2025] + PENSIONS_WOMEN[2025])
    return {
        "growth_model_2030_2040": float(real[2040] / real[2030] - 1),
        "growth_study_2030_2040": STUDY_2040 / STUDY_2030 - 1,
        "growth_model_2030_2035": float(real[2035] / real[2030] - 1),
        "growth_council_2030_2035": LIFTING_BY_YEAR[2035] / LIFTING_BY_YEAR[2030] - 1,
        "cut_francs_2023": float(cut * mean_2025 * MINIMUM_PENSION_2023),
        "mean_pension_2025": float(mean_2025),
    }


def document() -> str:
    """The text of ``docs/plafonierung.md``."""
    k = fitted_form()
    x, h = (np.array(v) for v in zip(*published_form(), strict=True))
    form_lines = [
        "| Plafond | Bundesrat 2030 | Bundesrat 2035 | Formel |",
        "|---|---|---|---|",
    ]
    for cap in (1.6, 1.7, 1.8, 1.9):
        fx = (cap - 1.5) / 0.5
        form_lines.append(
            f"| {number(100 * cap, 0)} % | {number(COST_2030[cap] / COST_2030[2.0], 3)} | "
            f"{number(COST_2035[cap] / COST_2035[2.0], 3)} | {number(float(form_of(np.array(fx), k)), 3)} |"
        )
    largest = float(np.abs(form_of(x, k) - h).max())
    c = checks()
    lines = [
        "# Höchstbetrag der Renten eines Ehepaars: Herleitung und Wirkung",
        "",
        "Erzeugt von `scripts/plafonierung.py` (Entscheid [C-3.11](entscheidungen/C-3-hoehe-der-altersrenten.md#c-3-11)). "
        "Beträge in Millionen oder Milliarden Franken; «laufend» heisst zu laufenden Preisen.",
        "",
        "## Form der Kosten zwischen 150 und 200 Prozent",
        "",
        f"Kosten eines Plafonds im Verhältnis zur Aufhebung (Bundesrat, Botschaft 2025, Tabellen 16 und 17) und die Formel "
        f"h = 1 − (1 − x)^k mit k = {number(k, 2)}; grösste Abweichung {number(100 * largest, 1)} Prozentpunkte.",
        "",
        *form_lines,
        "",
        "## Eichung am Bundesrat",
        "",
        "Kosten der Aufhebung ab 2030 (Plafond 200 Prozent) im Modell und beim Bundesrat. Das Modell ist so geeicht, dass "
        "der Anteil an den Ausgaben 2030 gleich ist; die Abweichung im Betrag kommt von den tieferen Ausgaben des Modells "
        "(neuere Finanzperspektiven).",
        "",
        *comparison_rows(),
        "",
        "## Gegenproben",
        "",
        f"- Wachstum der Kosten zu Preisen von 2025, 2030 bis 2035: Modell {number(100 * c['growth_model_2030_2035'], 1, signed=True)} %, "
        f"Bundesrat {number(100 * c['growth_council_2030_2035'], 1, signed=True)} % (zu Preisen von 2023).",
        f"- Wachstum 2030 bis 2040: Modell {number(100 * c['growth_model_2030_2040'], 1, signed=True)} %, Studie für das BSV "
        f"{number(100 * c['growth_study_2030_2040'], 1, signed=True)} % (3,7 und 4,3 Mrd. Franken zu Preisen von 2019).",
        f"- Mittlere Kürzung einer plafonierten Rente: Modell {number(c['cut_francs_2023'], 0)} Franken im Monat bei der "
        f"Minimalrente von 2023, BSV «rund 300 Franken» (2023).",
        "",
        "## Wirkung bei 175 und 200 Prozent ab 2030",
        "",
        "Kosten in Milliarden Franken pro Jahr (laufend und zu Preisen von 2025), Fonds in Prozent einer Jahresausgabe.",
        "",
        *effect_rows(),
        "",
        "## Nur für neue Renten",
        "",
        "Kosten der Aufhebung nur für neue Renten im Verhältnis zur Aufhebung für alle Renten. Das Altersprofil (ältere "
        "Rentnerinnen und Rentner sind seltener plafoniert, weil mehr von ihnen verwitwet sind) ist an der Reihe des "
        "BSV vom 9.12.2026 für 2030 bis 2040 ausgerichtet (Entscheid C-3.11). Die Zahlen des Bundesrates vom März 2025 "
        "(Botschaft, Tabellen 16, 17, 19 und 20) liegen höher und stehen nur zum Vergleich. Dazu zählt der Bundesrat "
        "eine neue Rente im ersten Jahr ganz, das Modell im Mittel halb (Entscheid C-5.8).",
        "",
        *new_only_rows(),
        "",
        "Wirkung ab 2030; Kosten in Milliarden Franken zu laufenden Preisen, Fonds in Prozent einer Jahresausgabe.",
        "",
        *new_only_effect_rows(),
        "",
        "## Empfindlichkeit",
        "",
        "Plafond ab 2030 mit anderen Werten der Annahmen; Kosten in Milliarden Franken zu laufenden Preisen. Ohne Trend "
        "ist die mittlere Kürzung neu geeicht, damit 2030 wieder 6,10 Prozent der Ausgaben kostet. Die mittlere Kürzung "
        "selbst wirkt im Verhältnis: 10 Prozent mehr geben 10 Prozent höhere Kosten.",
        "",
        *sensitivity_rows(),
        "",
        "## Der Bundesbeitrag geht mit",
        "",
        "Aufhebung ab 2030: Der Bund trägt seinen Anteil an den Mehrausgaben von selbst, weil sein Beitrag an den "
        "Ausgaben hängt (Entscheid D-1).",
        "",
        *federal_rows(),
        "",
    ]
    return "\n".join(lines)


def main() -> int:
    """Print the derivation and write the document."""
    k = fitted_form()
    print(f"Form k = {k}")
    for name, pensions in (("Männer", PENSIONS_MEN), ("Frauen", PENSIONS_WOMEN)):
        print(
            f"{name}: Anteil 2025 {share_2025(pensions):.4f}, Trend {share_trend(pensions):.5f} pro Jahr"
        )
    current, share, cut = calibrated_cut()
    print(
        f"Kürzung: Datei {current}, Anteil an den Ausgaben 2030 {share:.5f}, "
        f"Ziel {target_share():.5f}, geeicht {cut}"
    )
    print(f"Rückgang mit dem Alter: geeicht {calibrated_decline()}")
    print("\n".join(comparison_rows()))
    print(checks())
    if "--check" not in sys.argv:
        OUTPUT.write_text(document(), encoding="utf-8", newline="\n")
        print(f"geschrieben: {OUTPUT.relative_to(paths.REPO_ROOT)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
