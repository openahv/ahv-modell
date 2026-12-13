"""The decision catalog in ``docs/entscheidungen/``: codes, titles and pages.

Every decision of the model answers one question and has a code such as ``C-2.1``: the letter
of the model part (G, Q, A, B, C, D, L, V), the number of the topic and the number of the
decision within the topic. Each topic has one page ``<letter>-<topic>-<title>.md``. Before each
decision stands its fixed anchor and then its heading::

    <a id="c-2-1"></a>

    ## C-2.1 Treiber der Witwenrenten

A parameter cites a decision as a source of kind ``decision`` with the source ID
``entscheid_c_2_1``, the title «Entscheid C-2.1: Treiber der Witwenrenten» and the page as file.
``uv run ahv check`` uses this module to check that every code that a source, a parameter file,
a scenario file or a tolerance names stands in the catalog (Entscheid Q-1.4 (Arten von
Quellen)).
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path

PARTS = {
    "G": "Grundlagen und Arbeitsweise",
    "Q": "Quellen und Daten",
    "A": "Demografie",
    "B": "Erwerb und Beiträge",
    "C": "Leistungen",
    "D": "Finanzen",
    "L": "Langfrist und Szenarien",
    "V": "Prüfung an der Vergangenheit",
}
"""The model parts in the order of the catalog."""

CATALOG_DIR = "docs/entscheidungen"
"""Folder of the catalog, relative to the root of the repository."""

CODE = re.compile(r"\b([GQABCDLV])-(\d+)\.(\d+)\b")
"""A decision code in a text, e.g. «C-2.1»."""

PAGE_NAME = re.compile(r"^([GQABCDLV])-(\d+)-[a-z0-9-]+\.md$")
"""File name of a topic page, e.g. ``C-2-hinterlassenen-und-kinderrenten.md``."""

ANCHOR_LINE = re.compile(r'^<a id="([a-z0-9-]+)"></a>$')
HEADING = re.compile(r"^## (\S+) (.+)$")
SOURCE_ID = re.compile(r"^entscheid_([gqabcdlv])_(\d+)_(\d+)$")
"""Source ID of a decision in ``data/sources.yaml``, e.g. ``entscheid_c_2_1``."""


@dataclass(frozen=True)
class Decision:
    """One decision of the catalog, as read from the heading of its topic page."""

    code: str
    """Code, e.g. ``C-2.1``."""
    title: str
    """Title as in the heading, e.g. «Treiber der Witwenrenten»."""
    page: str
    """Page of the topic, relative to the root of the repository."""


def anchor(code: str) -> str:
    """The fixed anchor of a code: ``C-2.1`` → ``c-2-1``.

    Parameters
    ----------
    code : str
        Decision code, e.g. ``C-2.1``.

    Returns
    -------
    str
        The anchor as it stands before the heading of the decision.
    """
    return code.lower().replace(".", "-")


def source_id(code: str) -> str:
    """The source ID of a code: ``C-2.1`` → ``entscheid_c_2_1``.

    Parameters
    ----------
    code : str
        Decision code, e.g. ``C-2.1``.

    Returns
    -------
    str
        The ID under which ``data/sources.yaml`` lists the decision.
    """
    return "entscheid_" + anchor(code).replace("-", "_")


def code_of_source_id(identifier: str) -> str | None:
    """The code of a decision source ID (``entscheid_c_2_1`` → ``C-2.1``); ``None`` otherwise.

    Parameters
    ----------
    identifier : str
        A source ID of ``data/sources.yaml``.

    Returns
    -------
    str or None
        The decision code, or ``None`` if the ID is not the ID of a decision.
    """
    match = SOURCE_ID.match(identifier)
    if match is None:
        return None
    part, topic, number = match.groups()
    return f"{part.upper()}-{int(topic)}.{int(number)}"


def is_page(path: Path) -> bool:
    """True for a topic page of the catalog (not the index, the template or other pages).

    Parameters
    ----------
    path : pathlib.Path
        A file in the catalog folder.

    Returns
    -------
    bool
        Whether the file name has the form ``<letter>-<topic>-<title>.md``.
    """
    return PAGE_NAME.match(path.name) is not None


def read_page(path: Path, repo_root: Path) -> tuple[list[Decision], list[str]]:
    """The decisions on one topic page, and what is wrong with its form.

    Checked: the code of each heading belongs to the topic of the page, the line before the
    heading (after one empty line) is the anchor of the code, and the numbers run from 1
    without gap.

    Parameters
    ----------
    path : pathlib.Path
        The topic page (see :func:`is_page`).
    repo_root : pathlib.Path
        Root of the repository; the pages of the result are relative to it.

    Returns
    -------
    tuple[list[Decision], list[str]]
        The decisions in the order of the page, and one problem line per fault of form (empty
        if the page is correct).
    """
    page = path.relative_to(repo_root).as_posix()
    name = PAGE_NAME.match(path.name)
    assert name is not None
    part, topic = name.group(1), int(name.group(2))
    lines = path.read_text(encoding="utf-8").splitlines()
    decisions: list[Decision] = []
    problems: list[str] = []
    for index, line in enumerate(lines):
        heading = HEADING.match(line)
        if heading is None:
            continue
        code, title = heading.groups()
        match = CODE.fullmatch(code)
        if match is None or match.group(1) != part or int(match.group(2)) != topic:
            problems.append(f"  - {page}: «{line}» ist kein Entscheid dieses Überthemas")
            continue
        expected = len(decisions) + 1
        if int(match.group(3)) != expected:
            problems.append(f"  - {page}: {code} steht, wo {part}-{topic}.{expected} folgen müsste")
        above = lines[index - 2] if index >= 2 else ""
        found = ANCHOR_LINE.match(above)
        if found is None or found.group(1) != anchor(code) or lines[index - 1] != "":
            problems.append(
                f'  - {page}: vor «## {code}» fehlt der Anker «<a id="{anchor(code)}"></a>» '
                "mit einer Leerzeile dazwischen"
            )
        decisions.append(Decision(code=code, title=title.strip(), page=page))
    if not decisions:
        problems.append(f"  - {page}: kein Entscheid")
    return decisions, problems


def load_catalog(repo_root: Path) -> tuple[dict[str, Decision], list[str]]:
    """All decisions of the catalog by code, and the problems of its form.

    A code that appears on two pages or twice is a problem; so is a topic with two pages.

    Parameters
    ----------
    repo_root : pathlib.Path
        Root of the repository; the catalog lies in :data:`CATALOG_DIR` below it.

    Returns
    -------
    tuple[dict[str, Decision], list[str]]
        Code -> decision, and one problem line per fault (empty if the catalog is correct).
    """
    catalog: dict[str, Decision] = {}
    problems: list[str] = []
    topics: dict[str, str] = {}
    for path in sorted((repo_root / CATALOG_DIR).glob("*.md")):
        if not is_page(path):
            continue
        name = PAGE_NAME.match(path.name)
        assert name is not None
        topic = f"{name.group(1)}-{int(name.group(2))}"
        if topic in topics:
            problems.append(f"  - Überthema {topic} hat zwei Seiten: {topics[topic]}, {path.name}")
        topics[topic] = path.name
        decisions, page_problems = read_page(path, repo_root)
        problems.extend(page_problems)
        for decision in decisions:
            if decision.code in catalog:
                problems.append(f"  - {decision.code} steht doppelt im Katalog")
            catalog[decision.code] = decision
    if not topics:
        problems.append(f"  - {CATALOG_DIR}/ enthält keine Seite eines Überthemas")
    return catalog, problems


def codes_in(text: str) -> list[str]:
    """Every decision code in a text, in order (e.g. ``["C-2.1", "D-4.6"]``).

    Parameters
    ----------
    text : str
        Any text, e.g. the content of a parameter file.

    Returns
    -------
    list[str]
        The codes in their normal form (``C-2.1``), repeated if the text repeats them.
    """
    return [f"{p}-{int(t)}.{int(n)}" for p, t, n in CODE.findall(text)]


def unknown_codes(files: list[Path], catalog: dict[str, Decision], repo_root: Path) -> list[str]:
    """Problem lines for codes in the given files that the catalog does not contain.

    Parameters
    ----------
    files : list[pathlib.Path]
        The files to read (UTF-8), e.g. the parameter files.
    catalog : dict[str, Decision]
        The decisions by code, from :func:`load_catalog`.
    repo_root : pathlib.Path
        Root of the repository; the files are named relative to it in the problem lines.

    Returns
    -------
    list[str]
        One line per file and unknown code (empty if every code stands in the catalog).
    """
    problems = []
    for path in files:
        text = path.read_text(encoding="utf-8")
        for code in sorted(set(codes_in(text))):
            if code not in catalog:
                problems.append(
                    f"  - {path.relative_to(repo_root).as_posix()}: Entscheid {code} steht nicht "
                    "im Katalog (docs/entscheidungen/)"
                )
    return problems
