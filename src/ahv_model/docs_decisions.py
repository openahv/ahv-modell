"""Index of the decisions for the chapter «Unklarheiten und Streitpunkte» and its PDF.

The decision catalog (``docs/entscheidungen/``) belongs to the repository, not to the Quarto book
of the method report. The chapter «Unklarheiten und Streitpunkte» therefore ends with an index of
every decision: code, title and a fixed link to its page on GitHub with the anchor of its code
(Entscheid L-3.4, Unklarheiten und Streitpunkte; Entscheid G-1.6 for the fixed anchors). In the PDF
of the chapter (``uv run ahv pdf``) the links of the text to a page of the catalog lead there too
(:func:`github_links`); links to other chapters become text (:func:`ahv_model.cli.pdf_links`).
"""

from __future__ import annotations

import re
from functools import cache

from ahv_model import paths
from ahv_model.decisions import PARTS, anchor, load_catalog
from ahv_model.parameters import ParameterError
from ahv_model.texts import text
from ahv_model.yaml_io import read_yaml

QUARTO_FILE = paths.DOCS_DIR / "_quarto.yml"
"""The configuration of the method report; ``book.repo-url`` is the address of the repository."""
BRANCH = "main"
"""The branch whose pages the links show."""
CATALOG_LINK = re.compile(
    r"\]\((?:\.\./)?entscheidungen/([GQABCDLV]-\d+-[a-z0-9-]+\.md)(#[a-z0-9-]+)?\)"
)
"""A Markdown link of a chapter to a page of the catalog (``../entscheidungen/<page>.md#v-1-3``)."""


@cache
def repository_url() -> str:
    """The address of the repository on GitHub, as the method report names it.

    Returns
    -------
    str
        ``book.repo-url`` of ``docs/_quarto.yml``, without a closing ``/``.
    """
    return str(read_yaml(QUARTO_FILE)["book"]["repo-url"]).rstrip("/")


def page_url(page: str, fragment: str = "") -> str:
    """The address of a file of the repository on GitHub.

    Parameters
    ----------
    page : str
        The file, relative to the root of the repository (``docs/entscheidungen/V-1-….md``).
    fragment : str
        An anchor with its ``#`` (``#v-1-3``), or empty.

    Returns
    -------
    str
        ``<repository>/blob/main/<page><fragment>``.
    """
    return f"{repository_url()}/blob/{BRANCH}/{page}{fragment}"


def decision_index() -> str:
    """The index of every decision of the catalog, one table per model part.

    Returns
    -------
    str
        Markdown: per model part a line in bold and a table with the code (linked to its page on
        GitHub with the anchor of the code) and the title of each decision, in the order of the
        catalog.

    Raises
    ------
    ParameterError
        If the catalog is not well formed (:func:`ahv_model.decisions.load_catalog`).
    """
    catalog, problems = load_catalog(paths.REPO_ROOT)
    if problems:
        raise ParameterError(text("decision_index_catalog") + "\n" + "\n".join(problems))
    blocks = [text("decision_index_note")]
    for part, name in PARTS.items():
        rows = [
            f"| [{code}]({page_url(decision.page, '#' + anchor(code))}) | {_cell(decision.title)} |"
            for code, decision in catalog.items()
            if code.startswith(f"{part}-")
        ]
        header = f"| {text('decision_index_code')} | {text('decision_index_title')} |"
        blocks.append("\n".join([f"**{part} {name}**", "", header, "|---|---|", *rows]))
    return "\n\n".join(blocks) + "\n"


def _cell(text_of_cell: str) -> str:
    """Text for a cell of a Markdown table: a ``|`` would end the cell."""
    return text_of_cell.replace("|", "\\|")


def github_links(document: str) -> str:
    """The links of a chapter to pages of the catalog as fixed links on GitHub.

    The PDF holds one chapter; a relative link to ``../entscheidungen/`` would lead nowhere. With
    the address of the repository the link keeps its anchor and opens the decision.

    Parameters
    ----------
    document : str
        Markdown of a chapter of ``docs/methodenbericht/``.

    Returns
    -------
    str
        The same text with every link to a page of the catalog on GitHub.
    """

    def on_github(match: re.Match[str]) -> str:
        page = f"docs/entscheidungen/{match.group(1)}"
        return f"]({page_url(page, match.group(2) or '')})"

    return CATALOG_LINK.sub(on_github, document)
