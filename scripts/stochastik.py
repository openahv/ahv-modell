"""Write the stochastic projection of the official scenarios (decisions L-4.4 and L-4.5).

Estimates the processes from the measured series, runs the model 1000 times around each official
scenario (base, low, high) with the fixed seed, checks the fan against the band of earlier
forecasts and against the past, measures the share of each process in the width of the fan and how
much the fan hangs on the choices of the method (:data:`ahv_model.stochastic.VARIANTS`), and
writes ``validation/prognosen/stochastik.json`` with its checksum
``validation/prognosen/stochastik.json.sha256``. Before, it writes the model's past errors under
today's law (``stochastik_fehler.csv``), against which the fan is checked, and the errors of the
earlier forecasts of the BSV and the model with the actual wages, prices and pension amounts
(``stochastik_rest.csv``), from which the two rests are estimated.
The parts run in two processes, so that a laptop does not overheat; together about ten minutes.

Usage::

    uv run python scripts/stochastik.py          # compute and write the files
    uv run python scripts/stochastik.py --check  # compute and compare, write nothing
"""

from __future__ import annotations

import hashlib
import io
import json
import re
import sys
from concurrent.futures import Future, ProcessPoolExecutor
from pathlib import Path
from typing import Any

import pandas as pd

from ahv_model import forecast_errors, stochastic
from ahv_model.model import load_inputs, run

SCENARIOS = ("base", "low", "high")
WORKERS = 2
"""Processes at the same time; the numbers do not depend on it."""
HINDCAST_RUNS = 200
"""Runs per start year of the test against the past: 5 start years, enough to place the actual
value among the runs to about 3 percentage points."""
DRIVER_RUNS = 200
"""Runs per process for its share in the width of the fan."""
POPULATION_SPREAD_YEAR = 2033
"""Horizon 8, up to which both rests grow."""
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


def _scenario(name: str, model: stochastic.StochasticModel, errors: pd.DataFrame) -> dict:
    """The large run of a scenario; for the base case with the checks against the past errors."""
    parameters = load_inputs(name)
    simulation = stochastic.simulate(parameters, stochastic.RUNS, stochastic.SEED, model)
    result: dict[str, Any] = {
        "scenario": stochastic.rounded_summary(stochastic.summary(simulation)),
        "guard_stops": stochastic.guard_stops(parameters, stochastic.RUNS, stochastic.SEED, model),
    }
    if name != "base":
        return result
    years = [int(year) for year in parameters.years]
    reference = run(parameters).yearly
    bands = {"v_5_1": stochastic.bands_of_v_5_1(), "today": stochastic.band_of_today(errors)}
    result["band_check"] = {
        key: _rounded_check(stochastic.band_check(simulation, reference, band, years[0]))
        for key, band in bands.items()
    }
    result["widths_the_check_allows"] = {
        key: stochastic.widths_the_check_allows(simulation, reference, band, years[0])
        for key, band in bands.items()
    }
    places = [years.index(year) for year in FINGERPRINT_YEARS]
    result["fingerprint"] = {
        "scenario": name,
        "years": list(FINGERPRINT_YEARS),
        "fund_ratio": stochastic.rounded(
            simulation.values["fund_ratio"][:FINGERPRINT_RUNS, places].tolist(), 4
        ),
    }
    gaps = {
        str(year): stochastic.median_gap(simulation, reference, year)
        for year in stochastic.DRIVER_YEARS
    }
    result["median_gap"] = {year: round(gap, 2) for year, (gap, _) in gaps.items()}
    result["median_gap_se"] = {year: round(error, 2) for year, (_, error) in gaps.items()}
    return result


def _variant(name: str, model: stochastic.StochasticModel, errors: pd.DataFrame) -> dict:
    """The fan of the base case with another choice of the method, in a few numbers.

    A variant estimated from what was known at the end of a year is also checked against the errors
    of the forecasts made after it: these numbers did not help to build it (decision L-4.5).
    """
    parameters = load_inputs("base")
    variant = stochastic.VARIANTS[name]
    simulation = stochastic.simulate(
        parameters, stochastic.RUNS, stochastic.SEED, model, variant=variant
    )
    summary = stochastic.rounded_summary(stochastic.summary(simulation))
    years = [int(year) for year in parameters.years]
    result = {"label": variant.label, **_key_numbers(summary, years)}
    if variant.known_in is not None:
        result["band_check"] = _rounded_check(
            stochastic.band_check(
                simulation,
                run(parameters).yearly,
                stochastic.band_of_today(errors),
                years[0],
            )
        )
    return result


def _key_numbers(summary: dict, years: list[int]) -> dict:
    """Percentiles 10, 50 and 90 of the fund and the probabilities the website names."""
    fan = summary["fan"]["fund_ratio"]
    rows = [stochastic.PERCENTILES.index(percentile) for percentile in (10, 50, 90)]
    return {
        "fund_ratio": {
            str(year): [fan[row][years.index(year)] for row in rows]
            for year in stochastic.DRIVER_YEARS
        },
        "below_50_in_2040": summary["below"]["50"][years.index(2040)],
        "below_0_in_2050": summary["below"]["0"][years.index(2050)],
        "empty": {key: summary["empty"][key] for key in ("never", "percentiles")},
        "failed": summary["failed"],
    }


def _drivers(name: str, model: stochastic.StochasticModel) -> list[float]:
    return stochastic.drivers(
        load_inputs("base"), DRIVER_RUNS, stochastic.SEED, model, names=(name,)
    )[name]


def _hindcast(model: stochastic.StochasticModel, only: tuple[str, ...]) -> dict:
    return _coverage(stochastic.hindcast_coverage(HINDCAST_RUNS, stochastic.SEED, model, only))


def _rounded(value: Any, digits: int) -> Any:
    """Nested dictionaries and lists with every number that is no count rounded."""
    if isinstance(value, dict):
        return {key: _rounded(item, digits) for key, item in value.items()}
    return round(value, digits) if isinstance(value, float) else value


def _population_spread(model: stochastic.StochasticModel) -> dict:
    spread = stochastic.population_spread(
        load_inputs("base"), DRIVER_RUNS, stochastic.SEED, model, POPULATION_SPREAD_YEAR
    )
    return {"year": POPULATION_SPREAD_YEAR, "runs": DRIVER_RUNS, **_rounded(spread, 4)}


def build(errors: pd.DataFrame, rest: pd.DataFrame, pool: ProcessPoolExecutor) -> dict:
    """Compute everything the file holds, with the errors of earlier forecasts for the rests."""
    model = stochastic.estimate(rest=rest)
    scenarios: dict[str, Future[dict]] = {
        name: pool.submit(_scenario, name, model, errors) for name in SCENARIOS
    }
    variants = {name: pool.submit(_variant, name, model, errors) for name in stochastic.VARIANTS}
    widths = {name: pool.submit(_drivers, name, model) for name in stochastic.PROCESSES}
    selections = {
        "economic": stochastic.ECONOMIC,
        "with_rest": (*stochastic.ECONOMIC, *stochastic.RESIDUALS),
    }
    hindcast = {name: pool.submit(_hindcast, model, only) for name, only in selections.items()}
    base = scenarios["base"].result()
    years = [int(year) for year in load_inputs("base").years]
    spread = pool.submit(_population_spread, model)
    return {
        "schema_version": 3,
        "seed": stochastic.SEED,
        "runs": stochastic.RUNS,
        "percentiles": list(stochastic.PERCENTILES),
        "processes": _processes(model),
        "correlation": model.correlation.tolist(),
        "correlations": [
            {"pair": list(pair), "r": round(r, 3), "years": count, "kept": kept}
            for pair, (r, count, kept) in model.pair_estimates.items()
        ],
        "scenarios": {name: part.result()["scenario"] for name, part in scenarios.items()},
        "base_year": years[0],
        "years": years,
        **{
            key: base[key]
            for key in (
                "band_check",
                "widths_the_check_allows",
                "fingerprint",
                "median_gap",
                "median_gap_se",
            )
        },
        "guard_stops": {name: part.result()["guard_stops"] for name, part in scenarios.items()},
        "drivers": {
            "years": list(stochastic.DRIVER_YEARS),
            "runs": DRIVER_RUNS,
            "width_80": {
                name: stochastic.rounded(part.result(), 1) for name, part in widths.items()
            },
        },
        "sensitivity": {
            "base": {"label": "Vorgabe", **_key_numbers(base["scenario"], years)},
            **{name: part.result() for name, part in variants.items()},
        },
        "rest": _rounded(stochastic.rest_report(rest), 5),
        "population_spread": spread.result(),
        "hindcast": {name: part.result() for name, part in hindcast.items()},
    }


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
    """Write or check the result, its checksum and the two files of past errors."""
    if isinstance(sys.stdout, type(sys.__stdout__)) and hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]
    check = argv == ["--check"]
    print("Frühere Fehler des Modells (Test b) …", flush=True)
    errors_text = stochastic.errors_csv(stochastic.past_errors_table())
    print("Fehler früherer Prognosen ohne Lohn und Teuerung …", flush=True)
    rest_text = stochastic.errors_csv(forecast_errors.forecast_errors_table())
    if not check:  # the variants read the file of the errors in their own process
        stochastic.REST_FILE.write_text(rest_text, encoding="utf-8", newline="")
    with ProcessPoolExecutor(WORKERS) as pool:
        print(f"Simulationen in {WORKERS} Prozessen …", flush=True)
        tables = [pd.read_csv(io.StringIO(text)) for text in (errors_text, rest_text)]
        text = to_text(build(tables[0], tables[1], pool))
    files: dict[Path, str] = {
        stochastic.ERRORS_FILE: errors_text,
        stochastic.REST_FILE: rest_text,
        stochastic.RESULT_FILE: text,
        stochastic.CHECKSUM_FILE: checksum_line(text),
    }
    if check:
        old = [
            path.name
            for path, content in files.items()
            if not path.is_file() or path.read_text(encoding="utf-8") != content
        ]
        print(f"Veraltet: {', '.join(old)}." if old else "Alle Dateien aktuell.")
        return 1 if old else 0
    for path, content in files.items():
        path.write_text(content, encoding="utf-8", newline="")
        print(f"{path.name} geschrieben.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
