"""Compare every scenario of the model with another state of the code, bit for bit.

A change of the mechanics that is meant to leave the projection as it is must keep every
scenario bit-identical (Entscheid G-4.5 (Verschiebung der Ergebnisse in jedem Pull Request)).
This script checks it: base, low, high and every scenario file of the other checkout, except the
inputs of the test against the past, run once with the code and files of that checkout and once
with this one. Every column of the yearly results of the other checkout must be equal, exactly;
a column that only this checkout has is new, not a change, and is listed.

Usage::

    git worktree add ../ahv-main origin/main
    uv run python scripts/vergleich_mit_main.py ../ahv-main

Exit code 0 if every run is equal, 1 otherwise.
"""

from __future__ import annotations

import argparse
import io
import os
import pickle
import subprocess
import sys
import tempfile
from functools import cache
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    import pandas as pd

PAST_INPUTS = "vergangenheit_"
"""Prefix of the scenario files that hold the inputs of the test against the past. They only run
inside ``ahv vergangenheit``, with the tables known at their start year (Entscheid V-3.4
(Bevölkerung und Erwerb mit dem damaligen Wissen)); a plain run of them is no result, so they are
not compared."""


def scenarios(root: Path) -> list[str | Path]:
    """Base, low, high and the scenario files of a checkout (without the inputs of the past).

    Parameters
    ----------
    root : pathlib.Path
        Root of a checkout of the repository.

    Returns
    -------
    list[str or pathlib.Path]
        The names ``"base"``, ``"low"``, ``"high"`` and the paths of the scenario files, as
        :func:`ahv_model.model.load_inputs` takes them.
    """
    files = sorted((root / "parameters" / "scenarios").glob("*.yaml"))
    return [
        "base",
        "low",
        "high",
        *(path for path in files if not path.name.startswith(PAST_INPUTS)),
    ]


def yearly_results(root: Path) -> dict[str, object]:
    """The yearly results of every scenario of a checkout, with the code that is imported.

    Parameters
    ----------
    root : pathlib.Path
        Root of a checkout of the repository; the scenarios come from its files.

    Returns
    -------
    dict[str, object]
        Scenario name or file name -> yearly table (``pandas.DataFrame``).
    """
    return {Path(name).name: yearly_of(name) for name in scenarios(root)}


def yearly_of(name: str | Path) -> pd.DataFrame:
    """The yearly results of one scenario, run as ``ahv run`` runs it.

    A scenario file with its own base year (the back-calculation) starts with the observed
    population of every year (``"actual"``), every other one with the observed population at the
    end of the base year. Uses only ``load_inputs`` and ``run``, which every version of the model
    has.

    Parameters
    ----------
    name : str or pathlib.Path
        ``"base"``, ``"low"``, ``"high"`` or the path of a scenario file.

    Returns
    -------
    pandas.DataFrame
        The yearly table.
    """
    from ahv_model.model import load_inputs, run

    parameters = load_inputs(name)
    own_base_year = int(parameters.years[0]) != _base_year()
    return run(parameters, "actual" if own_base_year else "observed").yearly


@cache
def _base_year() -> int:
    """Base year of ``parameters/base.yaml`` of the checkout whose code runs."""
    from ahv_model.model import load_inputs

    return int(load_inputs("base").years[0])


def dump(root: Path, store: Path) -> None:
    """Write the results of the other checkout (run with its own code) to a file.

    Parameters
    ----------
    root : pathlib.Path
        Root of the other checkout.
    store : pathlib.Path
        File that receives the results (pickle of :func:`yearly_results`).
    """
    store.write_bytes(pickle.dumps(yearly_results(root)))


def compare(other: Path) -> int:
    """Run the other checkout with its code in a subprocess, this one here, and compare.

    Parameters
    ----------
    other : pathlib.Path
        Root of the other checkout, e.g. a worktree of ``origin/main``.

    Returns
    -------
    int
        0 if every scenario is bit-identical, 1 otherwise.
    """
    import pandas as pd

    from ahv_model import paths

    with tempfile.TemporaryDirectory() as folder:
        store = Path(folder) / "results.pickle"
        environment = {**os.environ, "PYTHONPATH": str(other.resolve() / "src")}
        subprocess.run(
            [sys.executable, __file__, "--dump", str(other), str(store)],
            check=True,
            env=environment,
            cwd=other,
        )
        before = pickle.loads(store.read_bytes())
    equal, different, added = 0, [], set()
    here = {Path(name).name for name in scenarios(paths.REPO_ROOT)}
    for name, old in before.items():
        if name not in here:
            different.append(f"{name}: fehlt in diesem Stand")
            continue
        target = name if name in ("base", "low", "high") else paths.SCENARIOS_DIR / name
        now = yearly_of(target)
        missing = [column for column in old.columns if column not in now.columns]
        if missing:
            different.append(f"{name}: Spalten fehlen in diesem Stand: {', '.join(missing)}")
            continue
        added |= set(now.columns) - set(old.columns)
        try:  # a new column is no change of the results; every old one must stay exactly
            pd.testing.assert_frame_equal(now[list(old.columns)], old, check_exact=True)
            equal += 1
        except AssertionError as error:
            different.append(f"{name}: {str(error).splitlines()[0]}")
    print(f"bitgleich {equal} von {len(before)} (alle Spalten des anderen Stands)")
    for line in different:
        print(f"  FEHLER  {line}")
    for column in sorted(added):
        print(f"  neue Spalte, nicht verglichen: {column}")
    for name in sorted(here - set(before)):
        print(f"  neu, nicht verglichen: {name}")
    return 0 if not different else 1


def main(argv: list[str] | None = None) -> int:
    """Compare with another checkout, or (internal) write its results.

    Parameters
    ----------
    argv : list[str], optional
        The command line without the program name; ``None`` reads ``sys.argv``.

    Returns
    -------
    int
        The exit code: 0 if every scenario is bit-identical (or after writing the results),
        1 otherwise.
    """
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Alle Szenarien bitgleich zu einem anderen Stand?")
    parser.add_argument("other", type=Path, help="Pfad zu einem anderen Checkout, etwa von main")
    parser.add_argument("store", type=Path, nargs="?", help=argparse.SUPPRESS)
    parser.add_argument("--dump", action="store_true", help=argparse.SUPPRESS)
    arguments = parser.parse_args(argv)
    if arguments.dump:
        dump(arguments.other, arguments.store)
        return 0
    return compare(arguments.other)


if __name__ == "__main__":
    sys.exit(main())
