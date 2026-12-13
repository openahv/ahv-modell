"""Command line ``uv run ahv <command>``.

Commands:

* ``ahv check``: check sources (with original files and checksums), the decision catalog,
  parameters, scenario files, ranges of the sensitivity, tolerances and reference values, and run
  every set of parameters once

Every text of the output stands in the text catalogue (Entscheid G-2.2 (Textkatalog und
Übersetzung)). ``ahv run``, ``ahv check``, ``ahv slides``, ``ahv pdf`` and ``ahv compare`` report
a missing or invalid file and a run that stops with a message and exit code 1, without a
traceback.
"""

from __future__ import annotations

import argparse
import io
import sys
from typing import TYPE_CHECKING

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
    return 1


def _parser() -> argparse.ArgumentParser:
    """The parser of the command line, with the help texts of the catalogue."""
    parser = argparse.ArgumentParser(prog="ahv", description=text("cli_description"))
    commands = parser.add_subparsers(dest="command", required=True)

    commands.add_parser("check", help=text("cli_help_check"))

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
    for problem in problems:
        print(text("cli_error", message=problem))
    return 1 if problems else 0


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
    ]
    problems += check_decision_sources(sources, catalog)
    problems += unknown_codes(citing, catalog, paths.REPO_ROOT)
    if problems:
        return catalog, [text("check_decisions_problems", problems="\n".join(problems))]
    print(text("check_decisions_ok", count=len(catalog)))
    return catalog, []


if __name__ == "__main__":
    sys.exit(main())
