"""The stochastic projection on the website (decision L-4.6).

The fan of the official scenarios comes from the stored large run
(:data:`ahv_model.stochastic.RESULT_FILE`). For an own setting the browser draws a smaller fan
itself, in steps, so the page can show the progress and stop it: :func:`fan_start_json`, then
:func:`fan_step_json` until all runs are done, then :func:`fan_result_json`. The processes are
those of the stored run, so the browser needs no measured series.
"""

from __future__ import annotations

import json
from typing import Any

import numpy as np

from ahv_model import stochastic
from ahv_model.model import run
from ahv_model.parameters import resolve

DECISIONS = ("L-4.1", "L-4.2", "L-4.3", "L-4.4", "L-4.5", "L-4.6")
"""The decisions behind the fan; the website links the first as «Methode»."""

REST_YEAR = 2040
"""The year whose width of the fan the website splits into the past errors and the rest."""

_session: dict[str, Any] = {}


def read_result() -> dict:
    """The stored large run."""
    return json.loads(stochastic.RESULT_FILE.read_text(encoding="utf-8"))


def for_site(result: dict | None = None) -> dict:
    """What the website shows of the stochastic projection, and what the browser needs to draw.

    Returns
    -------
    dict
        ``base_year``, ``runs``, ``seed``, ``percentiles``, ``browser_runs``, ``decisions``,
        ``model`` (``processes`` and ``correlation`` for the browser), ``rest`` (``year`` and
        ``share`` of the width of the 80 percent fan of the fund that comes from the past errors
        of the model, decision L-4.5) and ``scenarios`` (per official scenario: ``fan``, ``below``
        and ``empty`` of the stored run; ``empty`` also holds ``nothing_invested``, the years from
        which on nothing is invested any more, and ``never`` counts only runs in which that never
        happens either, decision D-2.1).
    """
    result = result or read_result()

    def width(variant: str) -> float:
        low, _, high = result["sensitivity"][variant]["fund_ratio"][str(REST_YEAR)]
        return high - low

    return {
        "base_year": result["base_year"],
        "runs": result["runs"],
        "seed": result["seed"],
        "percentiles": result["percentiles"],
        "browser_runs": stochastic.BROWSER_RUNS,
        "decisions": list(DECISIONS),
        "model": {"processes": result["processes"], "correlation": result["correlation"]},
        "rest": {"year": REST_YEAR, "share": 1 - width("without_rest") / width("base")},
        "scenarios": result["scenarios"],
    }


def fan_start(based_on: str, values: dict, model: dict, runs: int) -> int:
    """Start the fan of an own setting: resolve the setting, keep the generators (no run yet)."""
    from ahv_model.web_export import inputs, slider_scenario

    data = inputs()
    scenario = slider_scenario(data.parameter_set, based_on, values)
    parameters = resolve(data.parameter_set, scenario or based_on, data.tables)
    run(parameters)  # a setting the model refuses stops here, before any random run
    _session.clear()
    _session.update(
        parameters=parameters,
        model=stochastic.model_from_result(model),
        generators=stochastic.run_generators(stochastic.SEED, runs),
        rows={name: [] for name in stochastic.RUN_COLUMNS},
        failed=0,
        done=0,
    )
    return runs


def fan_step(count: int) -> int:
    """Run the next ``count`` runs of the started fan; returns the number of runs done."""
    parameters = _session["parameters"]
    steps = len(parameters.years) - 1
    generators = _session["generators"]
    for rng in generators[_session["done"] : _session["done"] + count]:
        try:
            changed = stochastic.perturbed(
                parameters, stochastic.draw(_session["model"], steps, rng)
            )
            yearly = run(changed).yearly
        except ValueError:
            _session["failed"] += 1
        else:
            for name, rows in _session["rows"].items():
                rows.append(yearly[name].to_numpy(dtype=float))
        _session["done"] += 1
    return _session["done"]


def fan_result() -> dict:
    """The rounded summary of the runs done so far (all of them, or those before «Abbrechen»)."""
    parameters = _session["parameters"]
    values = {
        name: np.array(rows) if rows else np.empty((0, len(parameters.years)))
        for name, rows in _session["rows"].items()
    }
    simulation = stochastic.Simulation(parameters.years, values, _session["failed"])
    return stochastic.rounded_summary(stochastic.summary(simulation))


def _answer(function, *arguments) -> str:
    from ahv_model.web_export import SliderError, to_json

    try:
        return to_json({"ok": True, "result": function(*arguments)})
    except SliderError as error:
        return to_json({"ok": False, "problems": error.problems})
    except (KeyError, TypeError, ValueError, AssertionError) as error:
        return to_json({"ok": False, "message": str(error)})


def fan_start_json(request: str) -> str:
    """:func:`fan_start` for the browser: ``{"based_on", "values", "model", "runs"}`` in."""
    content = json.loads(request)
    return _answer(
        fan_start,
        str(content.get("based_on", "base")),
        content.get("values", {}),
        content["model"],
        int(content.get("runs", stochastic.BROWSER_RUNS)),
    )


def fan_step_json(request: str) -> str:
    """:func:`fan_step` for the browser: ``{"count"}`` in."""
    return _answer(fan_step, int(json.loads(request).get("count", 10)))


def fan_result_json(request: str = "{}") -> str:
    """:func:`fan_result` for the browser."""
    return _answer(fan_result)
