"""Command line ``uv run ahv <command>``.

Commands:

* ``ahv run``: run the model for a scenario and print the yearly tables of modules A, C and D
* ``ahv check``: check sources (with original files and checksums), the decision catalog,
  parameters, scenario files, ranges of the sensitivity, tolerances and reference values, and run
  every set of parameters once
* ``ahv update-data``: fetch all sources again and report changes
* ``ahv calendar``: rhythm and next expected date of the sources, with ``--due`` only the due ones
* ``ahv build-docs``: write the generated parts of the method report (tables, charts, numbers)
* ``ahv slides``: make a PowerPoint file with the charts and assumptions of a scenario
* ``ahv pdf``: make a PDF of the chapter «Unklarheiten und Streitpunkte» (needs Quarto)
* ``ahv vergangenheit``: the test against the past (``validation/vergangenheit.yaml``): result of
  every threshold, errors by horizon next to the BSV, decomposition, test c
* ``ahv compare``: the key results of two checkouts side by side (used by the CI)

Every text of the output stands in the text catalogue (Entscheid G-2.2 (Textkatalog und
Übersetzung)). ``ahv run``, ``ahv check``, ``ahv slides``, ``ahv pdf`` and ``ahv compare`` report
a missing or invalid file and a run that stops with a message and exit code 1, without a
traceback.
"""

from __future__ import annotations

import argparse
import io
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import TYPE_CHECKING

import pandas as pd

from ahv_model import paths
from ahv_model.texts import text

if TYPE_CHECKING:
    from collections.abc import Mapping

    from ahv_model.decisions import Decision
    from ahv_model.demography import StartPopulation
    from ahv_model.parameters import ParameterSet, ResolvedParameters, Scenario
    from ahv_model.sources import SourceRegistry

OUT_DIR = Path("out")
"""Folder of the files that ``ahv slides`` and ``ahv pdf`` make (not in git)."""

RUN_ERRORS = (ValueError, AssertionError, ArithmeticError)
"""Errors with which a run of the model stops: inputs that do not fit together or a broken
accounting rule (Entscheid Q-2.11 (Unstimmige Eingaben brechen den Lauf ab)). ``ahv run`` and
``ahv check`` print their message instead of a traceback."""

PDF_HEADER = """---
lang: de-CH
from: markdown-raw_html
format:
  typst:
    papersize: a4
    fontsize: 9pt
    margin:
      x: 1.5cm
      y: 2cm
    toc: true
    number-sections: true
---

```{=typst}
#show table: set text(size: 7pt)
```

"""
"""Metadata of the PDF (Typst): A4, small type, still smaller in tables, table of contents; text
in angle brackets stays text, as in the web version (``docs/_quarto.yml``)."""

SEPARATOR = re.compile(r"^\|(\s*:?-+:?\s*\|)+\s*$")
"""The line under the header of a Markdown table, e.g. ``|---|---:|``."""

CELL_BORDER = re.compile(r"(?<!\\)\|")
"""A border between two cells: a ``|`` that is not escaped."""

CODE = re.compile(r"`([^`]+)`")
"""Code in a line, e.g. a parameter ID or a file name."""

LINK = re.compile(r"\[([^\]]*)\]\([^)\s]*\)")
"""A Markdown link; in the PDF only its text takes room, not its address."""

LONGEST_WORD = 30
"""A word longer than this many characters does not widen its column any further."""

SHORT_CELL = 20
"""Cells up to this many characters, such as numbers, get their whole length as width."""

MEAN_WIDTH = 50
"""Half the mean length of the cells widens a column at most this far, so that a column of long
texts does not squeeze the column of names next to it."""

ZERO_WIDTH_SPACE = "\u200b"
"""A place where Typst may break a line, invisible on the page."""

GENERATED = re.compile(r"\{\{<\s*generated\s+(\S+?)\s*>\}\}")
VARIABLE = re.compile(r"\{\{<\s*var\s+(\S+?)\s*>\}\}")
"""The shortcodes ``{{< generated file.md >}}`` and ``{{< var group.name >}}`` of the chapters."""

PAST_INPUTS = "vergangenheit_"
"""Start of the names of the scenario files of the test against the past. ``ahv check`` loads them
but does not run them: they only run inside ``ahv vergangenheit``, with the tables known at their
start year (Entscheid V-3.4 (Bevölkerung und Erwerb mit dem damaligen Wissen))."""

NO_VALUE = "–"
"""Text in a table of ``ahv run`` where a column has no value in a year."""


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
    if args.command == "run":
        return _run(args.scenario, args.csv, args.every)
    if args.command == "check":
        return _check()
    if args.command == "update-data":
        return _update_data(args.apply, args.only)
    if args.command == "calendar":
        return _calendar(args.due)
    if args.command == "build-docs":
        return _build_docs(args.out)
    if args.command == "slides":
        return _slides(
            args.scenario, args.out or OUT_DIR / f"folien-{Path(args.scenario).stem}.pptx"
        )
    if args.command == "pdf":
        return _pdf(args.out)
    if args.command == "vergangenheit":
        return _hindcast()
    if args.command == "compare":
        return _compare(args.before, args.after)
    return 1


def _parser() -> argparse.ArgumentParser:
    """The parser of the command line, with the help texts of the catalogue."""
    parser = argparse.ArgumentParser(prog="ahv", description=text("cli_description"))
    commands = parser.add_subparsers(dest="command", required=True)

    run_parser = commands.add_parser("run", help=text("cli_help_run"))
    run_parser.add_argument("--scenario", default="base", help=text("cli_help_scenario"))
    run_parser.add_argument("--csv", type=Path, help=text("cli_help_csv"))
    run_parser.add_argument("--every", type=int, default=10, help=text("cli_help_every"))

    commands.add_parser("check", help=text("cli_help_check"))

    update_parser = commands.add_parser("update-data", help=text("cli_help_update_data"))
    update_parser.add_argument("--apply", action="store_true", help=text("cli_help_apply"))
    update_parser.add_argument("--only", nargs="+", metavar="ID", help=text("cli_help_only"))

    calendar_parser = commands.add_parser("calendar", help=text("cli_help_calendar"))
    calendar_parser.add_argument("--due", action="store_true", help=text("cli_help_due"))

    docs_parser = commands.add_parser("build-docs", help=text("cli_help_build_docs"))
    docs_parser.add_argument("--out", type=Path, default=paths.GENERATED_DOCS_DIR)

    slides_parser = commands.add_parser("slides", help=text("cli_help_slides"))
    slides_parser.add_argument("--scenario", default="base", help=text("cli_help_scenario"))
    slides_parser.add_argument("--out", type=Path, help=text("cli_help_slides_out"))

    pdf_parser = commands.add_parser("pdf", help=text("cli_help_pdf"))
    pdf_parser.add_argument("--out", type=Path, default=OUT_DIR / "unklarheiten.pdf")

    commands.add_parser("vergangenheit", help=text("cli_help_vergangenheit"))

    compare_parser = commands.add_parser("compare", help=text("cli_help_compare"))
    compare_parser.add_argument("before", type=Path, help=text("cli_help_compare_before"))
    compare_parser.add_argument("after", type=Path, help=text("cli_help_compare_after"))
    return parser


def start_population(parameters: ResolvedParameters, base_year: int) -> StartPopulation:
    """The population a run of a set of parameters starts with.

    A set with its own base year (the back-calculation, Entscheid V-2.1 (Rückrechnung mit
    Ist-Eingaben)) takes the observed population of every year; every other set starts with the
    observed population at the end of the base year.

    Parameters
    ----------
    parameters : ResolvedParameters
        The resolved set of parameters.
    base_year : int
        Base year of ``parameters/base.yaml``.

    Returns
    -------
    StartPopulation
        ``"actual"`` for a set with its own base year, ``"observed"`` otherwise.
    """
    return "actual" if int(parameters.years[0]) != base_year else "observed"


def format_table(
    table: pd.DataFrame, labels: dict[str, tuple[str, str]], number: str, every: int
) -> str:
    """A yearly table as text: every ``every``-th year, German column labels, one number format.

    Parameters
    ----------
    table : pandas.DataFrame
        Yearly table, indexed by year; the columns are keys of ``labels``.
    labels : dict of str to (str, str)
        Column -> (German label, unit).
    number : str
        Format string of the numbers, e.g. ``"{:,.0f}"``.
    every : int
        Show only every n-th year, counted from the first.

    Returns
    -------
    str
        The table; a column without a value in a year shows :data:`NO_VALUE`.
    """
    shown = table[(table.index - table.index[0]) % every == 0]
    named = shown.rename(columns={c: labels[c][0] for c in table.columns})
    with pd.option_context("display.width", 200, "display.float_format", number.format):
        return named.to_string(na_rep=NO_VALUE)


def _run(scenario: str, csv: Path | None, every: int) -> int:
    """Print the yearly tables of the modules A, C and D for a scenario.

    ``scenario`` is ``base``, ``low``, ``high`` or a scenario file with deviations from
    ``parameters/base.yaml``. Values after the last year of the comparison with the BSV carry the
    note of Entscheid D-4.7 (Hinweis bei Ergebnissen nach 2040). An invalid file or a run that
    stops (:data:`RUN_ERRORS`) prints its message and returns 1.
    """
    from ahv_model.age_groups import AGE_GROUP_COLUMNS
    from ahv_model.benefits import YEARLY_COLUMNS as BENEFIT_COLUMNS
    from ahv_model.demography import YEARLY_COLUMNS
    from ahv_model.finance import YEARLY_COLUMNS as FINANCE_COLUMNS
    from ahv_model.finance_comparison import (
        last_year_of_bsv_comparison,
        note_after_bsv_comparison,
    )
    from ahv_model.model import load_inputs, run
    from ahv_model.parameters import BASE, OFFICIAL_SCENARIOS

    def show(table: pd.DataFrame, labels: dict[str, tuple[str, str]], number: str) -> None:
        print(format_table(table, labels, number, every))

    official = scenario in (BASE, *OFFICIAL_SCENARIOS)
    try:
        inputs = load_inputs(scenario if official else Path(scenario))
        base = inputs if scenario == BASE else load_inputs(BASE)
        results = run(inputs, start_population(inputs, int(base.years[0])))
    except FileNotFoundError as error:
        print(text("cli_error", message=text("scenario_file_missing", file=error.filename)))
        return 1
    except (OSError, *RUN_ERRORS) as error:
        print(text("cli_error", message=error))
        return 1
    print(text("run_module_a") + "\n")
    columns = ["population_total", "population_20_64", "population_65_plus", "births", "deaths"]
    labels = YEARLY_COLUMNS | AGE_GROUP_COLUMNS
    show(results.yearly[[*columns, "net_migration"]], labels, "{:,.0f}")
    print("\n" + text("run_official_until", year=results.demography.official_until))
    print("\n" + text("run_module_c") + "\n")
    columns = ["minimum_pension", "ordinary_pensions", "thirteenth_pension", "expenditure"]
    show(results.yearly[[*columns, "expenditure_2025_prices"]], BENEFIT_COLUMNS, "{:,.0f}")
    print("\n" + text("run_module_d") + "\n")
    columns = ["revenue_excl_capital_income", "pay_as_you_go_result", "investment_result", "fund"]
    show(results.yearly[[*columns, "fund_ratio"]], FINANCE_COLUMNS, "{:,.0f}")
    if int(results.yearly.index[-1]) > last_year_of_bsv_comparison():
        print("\n" + note_after_bsv_comparison(base))
    print(text("credits_note"))
    if csv is not None:
        try:
            results.yearly.to_csv(csv)
        except OSError as error:
            print(text("cli_error", message=error))
            return 1
        print(text("run_csv_saved", file=csv))
    return 0


def _compare(before_file: Path, after_file: Path) -> int:
    """Print the key results of two checkouts as a Markdown table (``ahv compare``).

    Years after the comparison with the BSV get the note of Entscheid D-4.7 (Hinweis bei
    Ergebnissen nach 2040). A missing file, a file that is not a CSV or lacks a column, or values
    that are not numbers print a message and return 1.
    """
    from ahv_model.compare import compare_results, markdown, read_key_results
    from ahv_model.finance_comparison import (
        last_year_of_bsv_comparison,
        note_after_bsv_comparison,
    )
    from ahv_model.model import load_inputs
    from ahv_model.parameters import BASE

    try:
        before, after = read_key_results(before_file), read_key_results(after_file)
        table = markdown(compare_results(before, after))
        after_bsv = (pd.concat([before, after])["year"] > last_year_of_bsv_comparison()).any()
    except (OSError, ValueError, TypeError) as error:
        print(text("cli_error", message=error))
        return 1
    print(table, end="")
    if after_bsv:
        print("\n" + note_after_bsv_comparison(load_inputs(BASE)).replace("\n", "  \n"))
    return 0


def _hindcast() -> int:
    """Print the test against the past as the validation report shows it."""
    from ahv_model import docs_hindcast as report

    data = report.compute_hindcast_data()
    last = data.plan.last_actual_year
    parts = [
        (text("cli_hindcast_plan"), report.plan_table(data.plan)),
        (text("cli_hindcast_thresholds"), report.thresholds_table(data)),
        (text("cli_hindcast_base_rule"), report.base_rule_table(data)),
        (text("cli_hindcast_rule"), report.rule_table(data.rule_of_plan, data.rule_of_base_case)),
        (text("cli_hindcast_statistics"), report.statistics_table(data.statistics, "vintage")),
        (text("cli_hindcast_by_year"), report.by_year_table(data.errors, "vintage")),
        (
            text("cli_hindcast_decomposition"),
            report.decomposition_table(data.decomposition, "vintage", last),
        ),
        (text("cli_hindcast_cells"), report.decomposition_cells_table(data)),
        (text("cli_hindcast_test_c"), report.test_c_table(data.test_c)),
        (
            text("cli_hindcast_new_pensions"),
            report.new_pension_table(data.new_pensions, report.c3_last_year(data.plan)),
        ),
    ]
    for title, table in parts:
        print(f"## {title}")
        print()
        print(table)
    return 0


def _slides(scenario: str, out: Path) -> int:
    """Make the PowerPoint file of a scenario (charts and assumptions)."""
    from kaleido.errors import ChromeNotFoundError

    from ahv_model.slides import build_slides

    try:
        count = build_slides(scenario, out)
    except FileNotFoundError as error:
        print(text("cli_error", message=text("scenario_file_missing", file=error.filename)))
        return 1
    except ChromeNotFoundError:
        print(text("cli_error", message=text("slides_no_browser")))
        return 1
    except RUN_ERRORS as error:  # an invalid file (ParameterError) or a run that stops
        print(text("cli_error", message=error))
        return 1
    print(text("slides_saved", count=count, file=out))
    return 0


def _build_docs(out: Path) -> int:
    """Write the generated parts of the method report; 1 if a sentence does not fit its number."""
    from ahv_model.docs_build import build_docs
    from ahv_model.docs_claims import ClaimError

    try:
        written = build_docs(out)
    except ClaimError as error:
        print(text("cli_error", message=error))
        return 1
    print(text("build_docs_written", count=len(written), folder=out))
    return 0


def _pdf(out: Path) -> int:
    """Make a PDF of the chapter «Unklarheiten und Streitpunkte» with Quarto and Typst.

    Writes the generated parts of the report first (``ahv build-docs``). The chapter inserts them
    with the shortcodes ``generated`` and ``var``, which only work inside the Quarto project of
    the report. So the command resolves both itself, writes a standalone document next to the PDF
    (``out`` with the ending ``.qmd``) and renders that.
    """
    quarto = shutil.which("quarto")
    if quarto is None:
        print(text("cli_error", message=text("pdf_no_quarto")))
        return 1
    from ahv_model.docs_build import build_docs
    from ahv_model.docs_claims import ClaimError
    from ahv_model.docs_decisions import github_links

    try:
        build_docs()
    except ClaimError as error:
        print(text("cli_error", message=error))
        return 1
    chapter = paths.DOCS_DIR / "methodenbericht" / "unklarheiten.qmd"
    try:
        document = PDF_HEADER + _resolve_shortcodes(chapter.read_text(encoding="utf-8"))
    except (KeyError, OSError) as error:
        print(text("cli_error", message=text("pdf_chapter_incomplete", error=error)))
        return 1
    document = pdf_tables(pdf_links(github_links(document)))
    source = out.with_suffix(".qmd")
    source.parent.mkdir(parents=True, exist_ok=True)
    source.write_text(document, encoding="utf-8")
    if subprocess.run([quarto, "render", str(source), "--to", "typst"]).returncode:
        print(text("cli_error", message=text("pdf_failed")))
        return 1
    print(text("pdf_saved", file=out))
    return 0


CHAPTER_LINK = re.compile(r"\[([^\]]+)\]\((?!https?:)[^)\s#]*\.(?:qmd|md)(?:#[^)]*)?\)")
"""A link to another chapter or file of the report: ``[Validierung](validierung.qmd#sec-x)``."""


def pdf_links(document: str) -> str:
    """Turn links to other chapters into plain text, with a note where to find them.

    The PDF holds one chapter; a link to another chapter or to a decision would lead nowhere.
    Links inside the chapter (``#sec-…``) stay.

    Parameters
    ----------
    document : str
        The chapter as Markdown, starting with :data:`PDF_HEADER`.

    Returns
    -------
    str
        The chapter with the note after the header and without links to other files.
    """
    body = CHAPTER_LINK.sub(lambda match: match.group(1), document)
    return body.replace(PDF_HEADER, PDF_HEADER + text("pdf_links_note") + "\n\n", 1)


def pdf_tables(document: str) -> str:
    """Fit the Markdown tables of a document to a page of the PDF.

    Pandoc gives each column the share of the page that its dashes have in the line under the
    header. Each column gets as many dashes as the most of: its widest word (at most
    :data:`LONGEST_WORD`), its longest cell below the header (at most :data:`SHORT_CELL`) and half
    the mean length of its cells (at most :data:`MEAN_WIDTH`). So text columns get room, and short
    entries such as numbers stay on one line without taking more than they need. Identifiers in
    code in a table become text with places to break after each ``_``, so that a long name does
    not run into the next column.

    Parameters
    ----------
    document : str
        A document in Markdown.

    Returns
    -------
    str
        The document with new separator lines and breakable identifiers in its tables.
    """
    lines = document.split("\n")
    for index, line in enumerate(lines):
        if index == 0 or not SEPARATOR.match(line) or not lines[index - 1].startswith("|"):
            continue
        end = index + 1
        while end < len(lines) and lines[end].startswith("|"):
            lines[end] = _breakable(lines[end])
            end += 1
        lines[index - 1] = _breakable(lines[index - 1])
        rows = [_cells(row) for row in (lines[index - 1], *lines[index + 1 : end])]
        lines[index] = _separator(_cells(line), rows)
    return "\n".join(lines)


def _cells(row: str) -> list[str]:
    """The cells of a table row, without the outer borders."""
    return [cell.strip() for cell in CELL_BORDER.split(row.strip().strip("|"))]


def _breakable(row: str) -> str:
    """A table row with code turned into text that may break after each ``_``."""
    return CODE.sub(lambda match: match.group(1).replace("_", "\\_" + ZERO_WIDTH_SPACE), row)


def _separator(alignments: list[str], rows: list[list[str]]) -> str:
    """The line under the header, with dashes in proportion to the room each column needs."""
    parts = []
    for column, alignment in enumerate(alignments):
        cells = [LINK.sub(r"\1", row[column]) for row in rows if column < len(row)]
        words = [word for cell in cells for word in cell.replace(ZERO_WIDTH_SPACE, " ").split()]
        widest = min(LONGEST_WORD, max((len(word) for word in words), default=3))
        mean = sum(len(cell) for cell in cells) / max(len(cells), 1)
        short = min(SHORT_CELL, max((len(cell) for cell in cells[1:]), default=0))
        dashes = "-" * max(3, round(max(widest, short, min(mean / 2, MEAN_WIDTH))))
        left = ":" if alignment.startswith(":") else ""
        right = ":" if alignment.endswith(":") else ""
        parts.append(left + dashes + right)
    return "|" + "|".join(parts) + "|"


def not_a_list_marker(match: re.Match[str], value: str) -> str:
    """Keep a number that a shortcode puts at the start of a line from starting a list.

    Pandoc reads «2006. Der Anteil» or «(1999) fällt» at the start of a line as an item of a
    numbered list. The chapter is written with the shortcode there, so the number only appears
    when the PDF fills in the values. A backslash before the following «.» or «)» keeps the
    text as it is.

    Parameters
    ----------
    match : re.Match of str
        The shortcode ``var`` in the chapter.
    value : str
        The value of the variable.

    Returns
    -------
    str
        The value, with a backslash after it where it would start a list.
    """
    text_before = match.string[: match.start()]
    line_before = text_before[text_before.rfind("\n") + 1 :].strip()
    following = match.string[match.end() : match.end() + 1]
    if line_before in ("", "(") and value.isdigit() and following in (".", ")"):
        return value + "\\"
    return value


def _resolve_shortcodes(chapter: str) -> str:
    """The chapter with ``generated`` replaced by the file's content, ``var`` by its value.

    Reads ``docs/_generated/`` and ``docs/_variables.yml``, both written by ``ahv build-docs``.

    Raises
    ------
    KeyError
        If a variable is missing or a shortcode of another kind is left.
    OSError
        If a generated file is missing.
    """
    from ahv_model.yaml_io import read_yaml

    variables = read_yaml(paths.DOCS_DIR / "_variables.yml")

    def generated(match: re.Match[str]) -> str:
        return (paths.DOCS_DIR / "_generated" / match.group(1)).read_text(encoding="utf-8")

    def variable(match: re.Match[str]) -> str:
        value = variables
        for part in match.group(1).split("."):
            value = value[part]
        return not_a_list_marker(match, str(value))

    resolved = VARIABLE.sub(variable, GENERATED.sub(generated, chapter))
    if "{{<" in resolved:
        left = resolved[resolved.index("{{<") :][:60]
        raise KeyError(text("pdf_shortcode_unresolved", shortcode=left))
    return resolved


# --------------------------------------------------------------------------------------
# ahv check
# --------------------------------------------------------------------------------------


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
    from ahv_model.source_calendar import calendar_counts

    proven, open_count = calendar_counts(sources)
    print(text("check_calendar_ok", proven=proven, open=open_count))
    problems = _check_files(sources)
    catalog, catalog_problems = _check_catalog(sources)
    problems += catalog_problems
    problems += _check_parameters(sources)
    problems += _check_tolerances(catalog)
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
    from ahv_model.scenarios import SENSITIVITY_FILE
    from ahv_model.sources import check_decision_sources

    catalog, problems = load_catalog(paths.REPO_ROOT)
    citing = [
        paths.BASE_PARAMETERS_FILE,
        paths.ASSUMPTIONS_FILE,
        SENSITIVITY_FILE,
        *sorted(paths.SCENARIOS_DIR.glob("*.yaml")),
        paths.TOLERANCES_FILE,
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
    from ahv_model.assumptions import load_assumptions
    from ahv_model.parameters import (
        BASE,
        OFFICIAL_SCENARIOS,
        ParameterError,
        load_parameter_set,
        load_scenario,
    )
    from ahv_model.scenarios import SENSITIVITY_FILE, range_scenarios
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

    runs: list[tuple[str, str | Scenario]] = [(name, name) for name in (BASE, *OFFICIAL_SCENARIOS)]
    for scenario_file in sorted(paths.SCENARIOS_DIR.glob("*.yaml")):
        try:
            scenario = load_scenario(scenario_file, parameter_set, sources)
        except ParameterError as error:
            problems.append(str(error))
            continue
        if scenario.website_settings:
            problems.append(text("check_website_settings_in_repo", file=_relative(scenario_file)))
            continue
        if not scenario_file.name.startswith(PAST_INPUTS):
            runs.append((str(_relative(scenario_file)), scenario))
        print(text("check_scenario_ok", file=_relative(scenario_file)))
    try:
        ranges = range_scenarios(SENSITIVITY_FILE, parameter_set, sources)
    except ParameterError as error:
        problems.append(str(error))
    else:
        print(text("check_sensitivity_ok", file=_relative(SENSITIVITY_FILE), count=len(ranges)))
        for _, low, high in ranges.values():
            runs += [(f"{_relative(SENSITIVITY_FILE)}: {side.id}", side) for side in (low, high)]
    try:
        assumptions = load_assumptions(paths.ASSUMPTIONS_FILE, parameter_set, sources)
    except ParameterError as error:
        problems.append(str(error))
    else:
        file = _relative(paths.ASSUMPTIONS_FILE)
        print(text("check_assumptions_ok", file=file, count=len(assumptions.assumptions)))
        runs += [(f"{file}: {side.label}", side) for side in assumptions.scenarios()]
    if tables is not None:
        problems += _run_problems(parameter_set, tables, runs)
    return problems


def _run_problems(
    parameter_set: ParameterSet,
    tables: Mapping[str, pd.DataFrame],
    runs: list[tuple[str, str | Scenario]],
) -> list[str]:
    """Run every set of parameters once; a run that stops is a problem with its message.

    Parameters
    ----------
    parameter_set : ParameterSet
        The checked parameters of ``parameters/base.yaml``.
    tables : Mapping of str to pandas.DataFrame
        The checked tables by age and sex.
    runs : list of (str, str or Scenario)
        Name for the message and the scenario: ``base``, ``low``, ``high`` or a checked
        scenario.

    Returns
    -------
    list of str
        One line per run that stops; empty if every run gets through.
    """
    from ahv_model.model import run
    from ahv_model.parameters import resolve

    problems = []
    for name, scenario in runs:
        try:
            parameters = resolve(parameter_set, scenario, tables)
            run(parameters, start_population(parameters, parameter_set.years.start))
        except RUN_ERRORS as error:
            problems.append(text("check_run_failed", name=name, message=error))
    if not problems:
        print(text("check_runs_ok", count=len(runs)))
    return problems


def _check_tolerances(catalog: dict[str, Decision]) -> list[str]:
    """The tolerances of the comparison with official figures (``validation/tolerances.yaml``)."""
    from ahv_model.validation import check_tolerances, load_tolerances

    try:
        tolerances = load_tolerances(paths.TOLERANCES_FILE)
    except ValueError as error:
        return [f"{paths.TOLERANCES_FILE}: {error}"]
    problems = check_tolerances(tolerances, catalog)
    if problems:
        return [text("check_tolerances_problems", problems="\n".join(problems))]
    print(text("check_tolerances_ok", count=len(tolerances.tolerances)))
    return []


def _check_reference(sources: SourceRegistry) -> list[str]:
    """The reference values of the comparison with the BFS and the BSV (``validation/``)."""
    from ahv_model.reference import check_reference_dir

    problems, n_files, n_values = check_reference_dir(paths.REFERENCE_DIR, sources)
    if problems:
        return [text("check_reference_problems", problems="\n".join(problems))]
    print(text("check_reference_ok", files=n_files, values=n_values))
    return []


def _calendar(due_only: bool) -> int:
    """Print the calendar of the sources, or only the sources that are due (Entscheid Q-1.10)."""
    import datetime as dt

    from ahv_model.source_calendar import calendar_lines, due_sources
    from ahv_model.sources import load_sources

    registry = load_sources(paths.SOURCES_FILE)
    if not due_only:
        print("\n".join(calendar_lines(registry)))
        return 0
    due = due_sources(registry, dt.date.today())
    print("\n".join(calendar_lines(registry, due)) if due else text("calendar_none_due"))
    return 0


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
