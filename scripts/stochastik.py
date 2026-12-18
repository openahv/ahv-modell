"""Write the stochastic projection of the official scenarios (decisions L-4.4 and L-4.5).

Estimates the processes from the measured series, runs the model 1000 times around each official
scenario (base, low, high) with the fixed seed, checks the fan against the band of earlier
forecasts and against the past, measures the share of each process in the width of the fan and
writes ``validation/prognosen/stochastik.json`` with its checksum
``validation/prognosen/stochastik.json.sha256``. Before, it writes the model's past errors of the
expenditure under today's law (``validation/prognosen/stochastik_fehler.csv``), from which the
rest is estimated. Takes about ten minutes.

Usage::

    uv run python scripts/stochastik.py          # compute and write both files
    uv run python scripts/stochastik.py --check  # compute and compare, write nothing
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import sys
from pathlib import Path

import numpy as np
import pandas as pd

from ahv_model import stochastic
from ahv_model.model import load_inputs, run

SCENARIOS = ("base", "low", "high")
HINDCAST_RUNS = 200
"""Runs per start year of the test against the past: 5 start years, enough to place the actual
value among the runs to about 3 percentage points."""
DRIVER_RUNS = 200
"""Runs per process for its share in the width of the fan."""
FINGERPRINT_RUNS = 5
FINGERPRINT_YEARS = (2030, 2040, 2050)


def _processes(model: stochastic.StochasticModel) -> list[dict]:
    """The estimates in full precision: the website draws its own fan from them."""
    return [
        {
            "name": process.name,
            "kind": process.kind,
            "first_year": process.first_year,
            "last_year": process.last_year,
            "observations": process.observations,
            "phi": process.phi,
            "phi_se": process.phi_se,
            "sigma": process.sigma,
            "mean_sd": process.mean_sd,
            "hold_after": process.hold_after,
        }
        for process in model.processes
    ]


def _coverage(coverage: dict) -> dict:
    return {
        "runs": coverage["runs"],
        "processes": coverage["processes"],
        "inside_80": round(coverage["inside_80"], 3),
        "inside_90": round(coverage["inside_90"], 3),
        "by_quantity": {
            quantity: {key: round(value, 3) for key, value in entry.items()}
            for quantity, entry in coverage["by_quantity"].items()
        },
        "pairs": [{**pair, "rank": round(pair["rank"], 3)} for pair in coverage["pairs"]],
    }


def _rounded_check(check: dict[str, list[dict]]) -> dict[str, list[dict]]:
    return {
        column: [
            {
                key: (round(value, 4) if isinstance(value, float) else value)
                for key, value in line.items()
            }
            for line in lines
        ]
        for column, lines in check.items()
    }


def build(errors: pd.DataFrame) -> dict:
    """Compute everything the file holds, with the past errors of the model for the rest."""
    model = stochastic.estimate(errors=errors)
    result: dict = {
        "schema_version": 1,
        "seed": stochastic.SEED,
        "runs": stochastic.RUNS,
        "percentiles": list(stochastic.PERCENTILES),
        "processes": _processes(model),
        "correlation": model.correlation.tolist(),
        "correlations": [
            {"pair": list(pair), "r": round(r, 3), "years": years, "kept": kept}
            for pair, (r, years, kept) in model.pair_estimates.items()
        ],
        "scenarios": {},
    }
    for name in SCENARIOS:
        parameters = load_inputs(name)
        print(f"{name}: {stochastic.RUNS} Läufe …", flush=True)
        simulation = stochastic.simulate(parameters, stochastic.RUNS, stochastic.SEED, model)
        result["scenarios"][name] = stochastic.rounded_summary(stochastic.summary(simulation))
        if name == "base":
            years = [int(year) for year in parameters.years]
            result["base_year"], result["years"] = years[0], years
            reference = run(parameters).yearly
            result["band_check"] = {
                name_: _rounded_check(stochastic.band_check(simulation, reference, bands, years[0]))
                for name_, bands in (
                    ("v_5_1", stochastic.bands_of_v_5_1()),
                    ("today", stochastic.band_of_today(errors)),
                )
            }
            places = [years.index(year) for year in FINGERPRINT_YEARS]
            result["fingerprint"] = {
                "scenario": name,
                "years": list(FINGERPRINT_YEARS),
                "fund_ratio": stochastic.rounded(
                    simulation.values["fund_ratio"][:FINGERPRINT_RUNS, places].tolist(), 4
                ),
            }
            result["median_gap"] = {
                str(year): round(
                    float(
                        np.median(simulation.values["fund_ratio"][:, years.index(year)])
                        - reference["fund_ratio"].to_numpy()[years.index(year)]
                    ),
                    2,
                )
                for year in (2030, 2040, 2050, 2070, 2100)
            }
            print("Beitrag je Zufallsgrösse …", flush=True)
            result["drivers"] = {
                "years": list(stochastic.DRIVER_YEARS),
                "runs": DRIVER_RUNS,
                "width_80": {
                    key: stochastic.rounded(values, 1)
                    for key, values in stochastic.drivers(
                        parameters, DRIVER_RUNS, stochastic.SEED, model
                    ).items()
                },
            }
    print("Rückrechnung ab 2015 …", flush=True)
    economic = stochastic.ECONOMIC
    result["hindcast"] = {
        "economic": _coverage(
            stochastic.hindcast_coverage(HINDCAST_RUNS, stochastic.SEED, model, economic)
        ),
        "with_rest": _coverage(
            stochastic.hindcast_coverage(
                HINDCAST_RUNS, stochastic.SEED, model, (*economic, stochastic.RESIDUAL)
            )
        ),
    }
    return result


def to_text(result: dict) -> str:
    """JSON with one line per list of numbers, LF line ends."""
    text = json.dumps(result, ensure_ascii=False, indent=1)
    return (
        re.sub(
            r"\[\s+([-0-9.eE,\snul]+?)\s+\]",
            lambda match: "[" + ",".join(part.strip() for part in match.group(1).split(",")) + "]",
            text,
        )
        + "\n"
    )


def checksum_line(text: str) -> str:
    """The line of the checksum file: SHA-256 of the text and the file name."""
    digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
    return f"{digest}  {stochastic.RESULT_FILE.name}\n"


def main(argv: list[str]) -> int:
    """Write or check the result and its checksum."""
    if isinstance(sys.stdout, type(sys.__stdout__)) and hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    check = argv == ["--check"]
    print("Frühere Fehler des Modells (Test b) …", flush=True)
    errors_text = stochastic.errors_csv(stochastic.past_errors_table())
    errors_file: Path = stochastic.ERRORS_FILE
    if check and errors_file.read_text(encoding="utf-8") != errors_text:
        print(f"{errors_file.name} veraltet.")
        return 1
    if not check:
        errors_file.write_text(errors_text, encoding="utf-8", newline="")
    text = to_text(build(pd.read_csv(io.StringIO(errors_text))))
    target: Path = stochastic.RESULT_FILE
    checksum: Path = stochastic.CHECKSUM_FILE
    if check:
        same = target.is_file() and target.read_text(encoding="utf-8") == text
        print(f"{target.name} {'aktuell' if same else 'veraltet'}.")
        return 0 if same else 1
    target.write_text(text, encoding="utf-8", newline="")
    checksum.write_text(checksum_line(text), encoding="utf-8", newline="")
    print(f"{target.name} und {checksum.name} geschrieben.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
