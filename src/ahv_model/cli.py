"""Command line ``uv run ahv <command>``.

Commands:

* ``ahv check``: check sources (with original files and checksums), the decision catalog,
  parameters, scenario files, ranges of the sensitivity, tolerances and reference values, and run
  every set of parameters once
* ``ahv update-data``: fetch all sources again and report changes

Every text of the output stands in the text catalogue (Entscheid G-2.2 (Textkatalog und
Übersetzung)). ``ahv run``, ``ahv check``, ``ahv slides``, ``ahv pdf`` and ``ahv compare`` report
a missing or invalid file and a run that stops with a message and exit code 1, without a
traceback.
"""

from __future__ import annotations

import argparse
import io
import sys
from pathlib import Path
from typing import TYPE_CHECKING

import pandas as pd

from ahv_model import paths
from ahv_model.texts import text

if TYPE_CHECKING:
    from ahv_model.decisions import Decision
    from ahv_model.sources import SourceRegistry

def main(argv: list[str] | None = None) -> int:
    """Entry point of the ``ahv`` command.

    Parameters
    ----------
    argv : list of str, optional
        The arguments after ``ahv``; by default those of the command line.

    Returns
    -------
    int
        Exit code: 0 if the command succeeded, 1 otherwise.
    """
    if isinstance(sys.stdout, io.TextIOWrapper):
        sys.stdout.reconfigure(encoding="utf-8")  # umlauts on Windows consoles
    args = _parser().parse_args(argv)
    if args.command == "check":
        return _check()
    if args.command == "update-data":
        return _update_data(args.apply, args.only)
    return 1


def _parser() -> argparse.ArgumentParser:
    """The parser of the command line, with the help texts of the catalogue."""
    parser = argparse.ArgumentParser(prog="ahv", description=text("cli_description"))
    commands = parser.add_subparsers(dest="command", required=True)

    commands.add_parser("check", help=text("cli_help_check"))

    update_parser = commands.add_parser("update-data", help=text("cli_help_update_data"))
    update_parser.add_argument("--apply", action="store_true", help=text("cli_help_apply"))
    update_parser.add_argument("--only", nargs="+", metavar="ID", help=text("cli_help_only"))

    return parser


def _check() -> int:
    """Check every input of the model and run every set of parameters once.

    Prints one line ``ok`` per part that holds and one message per problem; a part that fails does
    not stop the others. The parts: sources with original files and checksums, the decision
    catalog with every code cited, parameters with tables, scenario files and ranges of the
    sensitivity (each also run once), tolerances and reference values.

    Returns
    -------
    int
        Exit code: 0 without problems, 1 otherwise.
    """
    from ahv_model.sources import SourceError, load_sources

    try:
        sources = load_sources(paths.SOURCES_FILE)
    except SourceError as error:
        print(text("cli_error", message=error))
        return 1
    print(text("check_sources_ok", count=len(sources.sources)))
    problems = _check_files(sources)
    _, catalog_problems = _check_catalog(sources)
    problems += catalog_problems
    problems += _check_parameters(sources)
    problems += _check_reference(sources)
    for problem in problems:
        print(text("cli_error", message=problem))
    return 1 if problems else 0


def _relative(path: Path) -> Path:
    """A path of the repository, relative to its root."""
    return path.relative_to(paths.REPO_ROOT)


def _check_files(sources: SourceRegistry) -> list[str]:
    """The original files of the sources and their checksums (Entscheid Q-1.5)."""
    from ahv_model.sources import check_files

    file_problems, notes = check_files(sources, paths.REPO_ROOT)
    problems = []
    if file_problems:
        problems.append(text("check_files_problems", problems="\n".join(file_problems)))
    else:
        with_file = sum(1 for s in sources.sources.values() if s.file and not s.example)
        print(text("check_files_ok", count=with_file))
    for note in notes:
        print(text("check_note", note=note[3:]))
    return problems


def _check_catalog(sources: SourceRegistry) -> tuple[dict[str, Decision], list[str]]:
    """The decision catalog and every code that sources and input files cite (Entscheid Q-1.4)."""
    from ahv_model.decisions import load_catalog, unknown_codes
    from ahv_model.sources import check_decision_sources

    catalog, problems = load_catalog(paths.REPO_ROOT)
    citing = [
        paths.BASE_PARAMETERS_FILE,
    ]
    problems += check_decision_sources(sources, catalog)
    problems += unknown_codes(citing, catalog, paths.REPO_ROOT)
    if problems:
        return catalog, [text("check_decisions_problems", problems="\n".join(problems))]
    print(text("check_decisions_ok", count=len(catalog)))
    return catalog, []


def _check_parameters(sources: SourceRegistry) -> list[str]:
    """Parameters, tables, scenario files and ranges; every set that loads is also run once.

    Loading checks each file against the schema; the run finds combinations of values that the
    schema cannot see, for example a population that dies out (Entscheid Q-2.11 (Unstimmige
    Eingaben brechen den Lauf ab)). The inputs of the test against the past are loaded, not run
    (:data:`PAST_INPUTS`).
    """
    from ahv_model.parameters import (
        ParameterError,
        load_parameter_set,
    )
    from ahv_model.tables import load_tables

    try:
        parameter_set = load_parameter_set(paths.BASE_PARAMETERS_FILE, sources)
    except ParameterError as error:
        return [str(error)]
    file = _relative(paths.BASE_PARAMETERS_FILE)
    print(text("check_parameters_ok", file=file, count=len(parameter_set.parameters)))
    problems: list[str] = []
    tables: dict[str, pd.DataFrame] | None = {}
    if parameter_set.tables:
        try:
            tables = load_tables(parameter_set, sources, paths.REPO_ROOT)
            values = sum(len(frame) for frame in tables.values())
            print(text("check_tables_ok", files=len(tables), values=values))
        except ParameterError as error:
            problems.append(str(error))
            tables = None
    open_ended = parameter_set.without_continuation()
    if open_ended:
        names = ", ".join(
            text("check_open_ended_item", parameter=p.id, horizon=p.horizon) for p in open_ended
        )
        print(text("check_open_ended", names=names))

    return problems


def _check_reference(sources: SourceRegistry) -> list[str]:
    """The reference values of the comparison with the BFS and the BSV (``validation/``)."""
    from ahv_model.reference import check_reference_dir

    problems, n_files, n_values = check_reference_dir(paths.REFERENCE_DIR, sources)
    if problems:
        return [text("check_reference_problems", problems="\n".join(problems))]
    print(text("check_reference_ok", files=n_files, values=n_values))
    return []


def _update_data(apply: bool, only: list[str] | None) -> int:
    """Fetch the sources again, report the changes and with ``--apply`` keep the new files."""
    from ahv_model.data_update import apply_updates, check_all, format_report
    from ahv_model.sources import load_sources

    registry = load_sources(paths.SOURCES_FILE)
    results = check_all(registry, paths.REPO_ROOT, only)
    print(format_report(results))
    if apply:
        written = apply_updates(results, registry, paths.SOURCES_FILE, paths.REPO_ROOT)
        print(text("update_saved", count=written))
    elif any(r.content is not None for r in results):  # only a new or changed source has content
        print(text("update_dry_run"))
    return 1 if any(r.status == "fehler" for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
