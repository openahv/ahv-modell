"""Compute the invented proposals that the preview and the server on this computer show.

Reads ``web/plattform_beispiele.yaml`` (people, texts, settings), runs the model for every proposal
and writes ``web/static/js/plattform/beispiele.js``. The people do not exist, the numbers are real
runs of the model. Run it again after a change of the model::

    uv run python web/plattform_beispiele.py

The forms of the results are ``Card`` and ``Result`` of ``server/schnittstelle.yaml``. Who pays is
computed here only until the part «ergebnisse» brings ``src/ahv_model/web_result.py``. Then this
file calls it, and :func:`who_pays` goes away.
"""

from __future__ import annotations

import json
import re
import subprocess
from collections.abc import Mapping
from functools import cache
from importlib import metadata
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import yaml

from ahv_model import paths, web_export
from ahv_model.model import run
from ahv_model.reforms import mean_old_age_pension

WEB_DIR = Path(__file__).resolve().parent
SOURCE = WEB_DIR / "plattform_beispiele.yaml"
TARGET = WEB_DIR / "static" / "js" / "plattform" / "beispiele.js"

SCENARIOS = ("base", "low", "high")
WINDOWS = {"2030_2050": (2030, 2050), "2051_2070": (2051, 2070)}
CARD_YEARS = (2050, 2070)
PENSION_YEARS = (2030, 2040, 2050, 2070)
LAST_YEAR = 2070
LANDMARKS = ("fund_used_up_first", "fund_below_one_expenditure_first")
MONTHS_PER_PERCENT = 0.12
"""A fund of 100 percent of one year's expenditure lasts twelve months."""

Values = Mapping[str, Any]


@cache
def _run(scenario: str, settings: str) -> tuple[pd.DataFrame, np.ndarray, np.ndarray]:
    """One run: yearly table, share of the insured in the contributions, mean monthly pension."""
    parameters = web_export.resolved_settings(scenario, json.loads(settings))
    table = run(parameters).yearly
    employee = np.asarray(parameters["contribution_rate_employee"])
    employer = np.asarray(parameters["contribution_rate_employer"])
    people = table[
        ["old_age_pensioners_switzerland_men", "old_age_pensioners_switzerland_women"]
    ].to_numpy()
    yearly = np.asarray(mean_old_age_pension(parameters, table))
    months = 12 + np.asarray(parameters["thirteenth_pension_twelfths"])
    pension = (yearly * people).sum(axis=1) / people.sum(axis=1) / months
    return table, employee / (employee + employer), pension / table["price_index"].to_numpy()


def one_run(scenario: str, values: Values) -> tuple[pd.DataFrame, np.ndarray, np.ndarray]:
    """:func:`_run` for a setting of the calculator."""
    return _run(scenario, json.dumps(values, sort_keys=True))


def at(table: pd.DataFrame, year: int) -> int:
    """Row of a year."""
    return [int(value) for value in table.index].index(year)


def months(scenario: str, values: Values, year: int) -> float:
    """Months for which the money in the fund lasts at the end of a year."""
    table = one_run(scenario, values)[0]
    return round(float(table["fund_ratio"].iloc[at(table, year)]) * MONTHS_PER_PERCENT, 4)


def who_pays(values: Values) -> dict[str, dict[str, float]]:
    """Who carries how much more than under current law, billion francs a year, prices of 2025."""
    table, share, _ = one_run("base", values)
    law, law_share, _ = one_run("base", {})

    def real(frame: pd.DataFrame, column: str) -> np.ndarray:
        return frame[column].to_numpy() / frame["price_index"].to_numpy()

    def more(column: str) -> np.ndarray:
        return real(table, column) - real(law, column)

    paid, law_paid = real(table, "contributions"), real(law, "contributions")
    parts = {
        "employees": paid * share - law_paid * law_share,
        "employers": paid * (1 - share) - law_paid * (1 - law_share),
        "federal": more("federal_contribution"),
        "consumption": more("vat_revenue"),
        "pensioners": -more("expenditure"),
        "other": more("casino_levy") + more("other_revenue"),
    }
    rest = float(np.abs(sum(parts.values()) - more("pay_as_you_go_result")).max())
    if rest > 1e-6:  # million francs
        raise ValueError(f"Wer zahlt: Die Gruppen ergeben nicht die ganze Änderung, Rest {rest}")
    return {
        window: {
            name: round(float(part[at(table, first) : at(table, last) + 1].mean()) / 1000, 6)
            for name, part in parts.items()
        }
        for window, (first, last) in WINDOWS.items()
    }


def short_run(scenario: str, values: Values) -> dict[str, Any]:
    """The form ``Run``: only what the pages of the platform show."""
    table = one_run(scenario, values)[0]
    marks = web_export.landmarks(table)
    ratio = table["fund_ratio"].iloc[: at(table, LAST_YEAR) + 1]
    return {
        "years": {"from": int(table.index[0]), "to": LAST_YEAR},
        "yearly": {"fund_ratio": [round(float(value), 4) for value in ratio]},
        "landmarks": {name: marks[name] for name in LANDMARKS},
    }


def years_of_start(values: Values) -> list[int]:
    """The years in which something changes, the later steps of a reform too."""
    reforms = [value["reform"] for value in values.values()]
    return [step["start"] for reform in reforms for step in (reform, *reform.get("then", []))]


def card(values: Values, paths_to_law: list[str], model: dict[str, str]) -> dict[str, Any]:
    """The few numbers of a card (form ``Card``)."""
    table, _, pension = one_run("base", values)
    law_pension = one_run("base", {})[2]
    row = at(table, 2050)
    starts = years_of_start(values)
    return {
        "fund_months": {str(year): months("base", values, year) for year in CARD_YEARS},
        "fund_low_high": {
            str(year): [months("low", values, year), months("high", values, year)]
            for year in CARD_YEARS
        },
        "pension_2050": round(float(pension[row] - law_pension[row]), 3) if values else None,
        "who_pays": who_pays(values),
        "starts": min(starts, default=None),
        "latest_start": max(starts, default=None),
        "legal_path": paths_to_law,
        "measures": sorted(values),
        "model": model,
    }


def effects_of(values: Values, steps: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Each step on its own, and what comes from their working together."""
    groups = {step["id"]: step["levers"] for step in steps if len(step["levers"]) > 1}
    computed = web_export.effects("base", values, groups, "fund_ratio")
    law = computed["reference"]["level"]
    alone = {lever["id"]: lever["level"] for lever in computed["levers"]}
    table = one_run("base", {})[0]
    rows = {str(year): at(table, year) for year in CARD_YEARS}
    entries = []
    for step in steps:
        level = alone.get(step["id"]) or alone[step["levers"][0]]
        entries.append(
            {
                "step": step["id"],
                "by_year": {year: round(level[row] - law[row], 4) for year, row in rows.items()},
                "who_pays": who_pays({lever: values[lever] for lever in step["levers"]}),
                "legal": step["legal"],
            }
        )
    total = computed["total"]["level"]
    together = {
        year: round(total[row] - law[row] - sum(entry["by_year"][year] for entry in entries), 4)
        for year, row in rows.items()
    }
    return [*entries, {"step": "together", "by_year": together}]


MARK = re.compile(r"\[\[(q|m|need) ([a-z_0-9]+) (alles|ohne|m\d+)(?: (\d{4}))?\]\]")


def placeholders(proposal: dict[str, Any]) -> dict[str, float | int | None]:
    """The value of every mark in the texts of a proposal (``[[need vat_points m1 2050]]``)."""
    steps = {step["id"]: step["levers"] for step in proposal["steps"]}
    found = {}
    for match in MARK.finditer(json.dumps(proposal, ensure_ascii=False)):
        kind, name, which, year = match.groups()
        values = proposal["values"] if which == "alles" else {}
        if which in steps:
            values = {lever: proposal["values"][lever] for lever in steps[which]}
        table = one_run("base", values)[0]
        if kind == "q":
            value = round(float(table[name].iloc[at(table, int(year))]), 6)
        elif kind == "m":
            value = web_export.landmarks(table)[name]
        else:
            need = web_export.financing_need("base", values, table, year=int(year))
            value = round(float(need[name]), 6)
        found[match.group(0)[2:-2]] = value
    return found


def published(day: str) -> str:
    """A day as a moment, nine o'clock in the morning."""
    return f"{day}T09:00:00.000Z"


def example(proposal: dict[str, Any], model: dict[str, str]) -> dict[str, Any]:
    """One proposal with its text (form ``Content``) and its numbers."""
    values = proposal["values"]
    settings = {"scenario": "base", "values": values}
    law = [step["legal"] for step in proposal["steps"]]
    own = ("code", "owner", "title", "summary", "editions", "values")
    content = {
        "format": 1,
        "settings": settings,
        "model": model,
        "summary": proposal["summary"],
        **{name: value for name, value in proposal.items() if name not in own},
    }
    content["steps"] = [
        {name: value for name, value in step.items() if name != "legal"}
        for step in proposal["steps"]
    ]
    table, _, pension = one_run("base", values)
    law_pension = one_run("base", {})[2]
    editions = [
        {
            "number": number,
            "published_at": published(edition["published_on"]),
            "change_note": edition["change_note"],
        }
        for number, edition in enumerate(proposal["editions"], start=1)
    ]
    return {
        **{name: proposal[name] for name in ("code", "owner", "title", "summary")},
        "kind": "proposal",
        "editions": editions,
        "content": content,
        "card": card(values, list(dict.fromkeys(entry["path"] for entry in law)), model),
        "result": {
            "model": model,
            "runs": {scenario: short_run(scenario, values) for scenario in SCENARIOS},
            "without": {scenario: short_run(scenario, {}) for scenario in SCENARIOS},
            "effects": effects_of(values, proposal["steps"]),
            "who_pays": who_pays(values),
            "pension": {
                str(year): {
                    "with": round(float(pension[at(table, year)]), 3),
                    "without": round(float(law_pension[at(table, year)]), 3),
                }
                for year in PENSION_YEARS
            },
            "placeholders": placeholders(proposal),
            "turning_points": {},
            "computed_at": editions[-1]["published_at"],
        },
    }


def model_state() -> dict[str, str]:
    """Version and commit of the model: the last commit that touched it."""
    commit = subprocess.run(
        ["git", "log", "-1", "--format=%H", "--", "src/ahv_model", "parameters", "data"],
        cwd=paths.REPO_ROOT,
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    return {
        "version": metadata.version("ahv-model"),
        "commit": commit,
        "data_as_of": f"{one_run('base', {})[0].index[0]}-12-31",
    }


ACCOUNTS = [
    ("beispiel-team", "T", {"what": "Team", "role": "team"}),
    ("beispiel-team-2", "U", {"what": "Team, zweite Person", "role": "team"}),
    ("beispiel-h", "H", {"what": "Konto, Bestätigung wartet", "role": "member", "pending": True}),
    ("beispiel-i", "I", {"what": "Konto, noch nicht bestätigt", "role": "member"}),
    ("beispiel-j", "J", {"what": "gesperrt", "role": "member", "blocked": True}),
]
"""Accounts without a proposal: identifier, letter of the name, what they are for."""

HEAD = """\
// biome-ignore-all format: erzeugt, eine Reihe von Zahlen bleibt auf einer Zeile
// biome-ignore-all lint/suspicious/noThenProperty: «then» heisst im Rechner «danach»
// Erzeugt von web/plattform_beispiele.py aus web/plattform_beispiele.yaml. Nicht von Hand ändern.
//
// Beispiele für die Vorschau im Browser (attrappe.js) und für den Server auf dem Laptop
// (server/werkzeuge/beispiele.js). Personen und Texte sind erfunden. Die Zahlen sind echte Läufe
// des Modells, welche Fassung es war, steht in MODEL.
"""

NOTES = {
    "MODEL": "",
    "REFERENCE": "/** Fonds, Rente und Verlauf mit geltendem Recht, zum Vergleich. */\n",
    "PEOPLE": "",
    "ACCOUNTS": "/** Alle, als die man die Vorschau ansehen oder angemeldet sein kann. */\n",
    "PROPOSALS": (
        "/** Veröffentlichte Vorschläge, einer je Person. Die ersten sechs sind kurz, "
        "der letzte ist eine ganze Begründung. */\n"
    ),
}

NUMBER = r"(?:-?[\d.]+(?:e-?\d+)?|null)"
NUMBER_LIST = re.compile(rf"\[\s+({NUMBER}(?:,\s+{NUMBER})*)\s+\]")


def as_js(content: Any) -> str:
    """JSON that a person can read: one value per line, a series of numbers on one line."""
    text = json.dumps(content, ensure_ascii=False, indent=1)
    return NUMBER_LIST.sub(lambda match: f"[{' '.join(match.group(1).split())}]", text)


def accounts(people: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Everyone one can be in the preview: team, people with a proposal, special cases."""
    given = [
        {"id": name, "name": f"Beispielperson {letter}", **what} for name, letter, what in ACCOUNTS
    ]
    known = {"what": "bestätigte Person mit einem Vorschlag", "role": "member", "verified": True}
    authors = [{"id": person["id"], "name": person["name"], **known} for person in people]
    team = [account for account in given if account["role"] == "team"]
    return [*team, *authors, *(account for account in given if account["role"] != "team")]


def main() -> None:
    """Compute everything and write the file."""
    source = yaml.safe_load(SOURCE.read_text(encoding="utf-8"))
    model = model_state()
    content = {
        "MODEL": model,
        "REFERENCE": {
            "card": card({}, [], model),
            "runs": {scenario: short_run(scenario, {}) for scenario in SCENARIOS},
        },
        "PEOPLE": source["people"],
        "ACCOUNTS": accounts(source["people"]),
        "PROPOSALS": [example(proposal, model) for proposal in source["proposals"]],
    }
    parts = [
        f"{NOTES[name]}export const {name} = {as_js(part)};\n" for name, part in content.items()
    ]
    TARGET.write_text("\n".join([HEAD, *parts]), encoding="utf-8", newline="\n")
    print(
        f"{len(source['proposals'])} Vorschläge, Modell {model['version']} ({model['commit'][:7]})"
    )


if __name__ == "__main__":
    main()
