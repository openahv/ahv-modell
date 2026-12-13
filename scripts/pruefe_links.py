"""Check every relative link in the Markdown and Quarto files of the repository.

A link ``[text](ziel)`` must point to a file or folder that exists, and its anchor ``#anker`` to
an anchor of the target: ``<a id="anker"></a>``, a Quarto label ``{#anker}`` or the anchor that
GitHub makes from a heading. Links to the web (``https:``, ``mailto:``) are not checked. Code in
backticks and in fenced blocks is skipped, and so are the template for new decisions, whose links
are placeholders, and the texts of the website, whose links point to its built pages.

Usage::

    uv run python scripts/pruefe_links.py

Exit code 0 if every link resolves, 1 otherwise (one line per broken link).
"""

from __future__ import annotations

import re
import subprocess
import sys
from functools import cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
"""Root of the repository."""

LINK = re.compile(r"(?<!\!)\[(?:[^\]\[]|\[[^\]]*\])*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
"""A Markdown link; group 1 is the target."""

IMAGE = re.compile(r"!\[[^\]]*\]\(([^)\s]+)\)")
"""A Markdown image; group 1 is the target."""

TEMPLATES = ("docs/entscheidungen/vorlage.md",)
"""Templates whose links are placeholders, e.g. ``README.md#x-name-des-modellteils``."""

SITE_TEXTS = "web/texts/"
"""Texts of the website: their links point to the built pages (``rechner.html``), which
``tests/test_web_site.py`` checks after the build."""

HTML_ANCHOR = re.compile(r"<a\s+(?:id|name)=\"([^\"]+)\"")
QUARTO_LABEL = re.compile(r"\{#([A-Za-z0-9_:.-]+)[^}]*\}")
HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*#*\s*$")
INLINE_CODE = re.compile(r"`[^`]*`")
SHORTCODE = re.compile(r"\{\{<.*?>\}\}")


def tracked_files() -> list[Path]:
    """The Markdown and Quarto files of the repository (``git ls-files`` if there is a Git repo)."""
    try:
        listed = subprocess.run(
            ["git", "ls-files", "*.md", "*.qmd"],
            cwd=ROOT,
            capture_output=True,
            text=True,
            check=True,
        ).stdout.splitlines()
        return [ROOT / name for name in listed]
    except (OSError, subprocess.CalledProcessError):
        skip = {".venv", ".git", "_book", ".quarto", "out", ".hypothesis", ".pytest_cache"}
        return [
            p
            for p in sorted(ROOT.rglob("*"))
            if p.suffix in (".md", ".qmd") and not skip & set(p.relative_to(ROOT).parts)
        ]


def slug(heading: str) -> str:
    """The anchor GitHub makes from a heading: lower case, spaces to ``-``, punctuation dropped.

    Parameters
    ----------
    heading : str
        Text of the heading without the leading ``#``.

    Returns
    -------
    str
        The anchor, e.g. ``"herkunft-der-daten"`` for «Herkunft der Daten».
    """
    text = QUARTO_LABEL.sub("", heading)
    text = re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", text)
    text = text.replace("`", "").strip().lower()
    text = re.sub(r"[^\w\- ]", "", text)
    return text.replace(" ", "-")


@cache
def anchors(path: Path) -> frozenset[str]:
    """Every anchor of a file: HTML anchors, Quarto labels and the anchors of the headings.

    Parameters
    ----------
    path : pathlib.Path
        A Markdown or Quarto file.

    Returns
    -------
    frozenset of str
        The anchors; headings that repeat get ``-1``, ``-2`` … as on GitHub.
    """
    found: set[str] = set()
    seen: dict[str, int] = {}
    in_code = False
    for line in path.read_text(encoding="utf-8").splitlines():
        if line.lstrip().startswith(("```", "~~~")):
            in_code = not in_code
            continue
        if in_code:
            continue
        found.update(HTML_ANCHOR.findall(line))
        found.update(QUARTO_LABEL.findall(line))
        heading = HEADING.match(line)
        if heading:
            base = slug(heading.group(2))
            count = seen.get(base, 0)
            found.add(base if count == 0 else f"{base}-{count}")
            seen[base] = count + 1
    return frozenset(found)


def problems_of(path: Path) -> list[str]:
    """One line per broken relative link of a file.

    Parameters
    ----------
    path : pathlib.Path
        A Markdown or Quarto file of the repository.

    Returns
    -------
    list of str
        ``Datei:Zeile: Ziel (Grund)``; empty if every link resolves.
    """
    problems = []
    in_code = False
    for number, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
        if line.lstrip().startswith(("```", "~~~")):
            in_code = not in_code
            continue
        if in_code:
            continue
        text = SHORTCODE.sub("", INLINE_CODE.sub("", line))
        for target in [*LINK.findall(text), *IMAGE.findall(text)]:
            reason = check(path, target.strip("<>"))
            if reason:
                where = path.relative_to(ROOT).as_posix()
                problems.append(f"{where}:{number}: {target} ({reason})")
    return problems


def check(path: Path, target: str) -> str | None:
    """Why a link target does not resolve, or None if it does.

    Parameters
    ----------
    path : pathlib.Path
        The file that holds the link.
    target : str
        The target as written, e.g. ``../entscheidungen/Q-1-quellen.md#q-1-1``.

    Returns
    -------
    str or None
        The reason in German, or None.
    """
    if re.match(r"^[a-z][a-z0-9+.-]*:", target):
        return None
    file_part, _, anchor = target.partition("#")
    file_part = file_part.split("?", 1)[0]
    goal = (path.parent / file_part).resolve() if file_part else path
    if not goal.exists():
        return "Datei fehlt"
    is_text = goal.is_file() and goal.suffix in (".md", ".qmd")
    if anchor and is_text and anchor not in anchors(goal):
        return "Anker fehlt"
    return None


def main() -> int:
    """Check all files and print the broken links."""
    checked = [
        p
        for p in tracked_files()
        if p.relative_to(ROOT).as_posix() not in TEMPLATES
        and not p.relative_to(ROOT).as_posix().startswith(SITE_TEXTS)
    ]
    problems = [line for path in checked for line in problems_of(path)]
    for line in problems:
        print(line)
    print(f"{len(checked)} Dateien geprüft, {len(problems)} Verweise ins Leere")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
