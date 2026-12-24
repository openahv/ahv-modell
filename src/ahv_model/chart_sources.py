"""Sources of the fact charts: the register of the model and what only the charts use.

``data/sources.yaml`` says what the model rests on. A source that only a chart of the platform
needs would change the method report, the website and the package for the browser there. So it is
in a register of its own, ``web/fakten/data/sources.yaml``, with the same format, and its original
file lies in ``web/fakten/data/raw/``.

The calculator does not load this module (``PLATFORM_MODULES`` in ``web/build.py``).
"""

from __future__ import annotations

from functools import cache
from pathlib import Path

from pydantic import ValidationError

from ahv_model import paths, reference
from ahv_model.sources import Source, SourceError, SourceRegistry, load_sources
from ahv_model.yaml_io import read_yaml

CHARTS_DIR = paths.REPO_ROOT / "web" / "fakten"
"""The paths of the original files in the register of the charts are relative to this folder."""

CHART_SOURCES_FILE = CHARTS_DIR / "data" / "sources.yaml"


@cache
def load_charts_only() -> SourceRegistry:
    """Load the sources only the charts use, checked like those of the model.

    Returns
    -------
    SourceRegistry
        The entries of ``web/fakten/data/sources.yaml`` with the official publishers of the model.

    Raises
    ------
    SourceError
        If an entry is wrong, or if the register of the model has a source with the same ID.
    """
    model = load_sources(paths.SOURCES_FILE)
    raw = read_yaml(CHART_SOURCES_FILE)
    if twice := sorted(set(raw["sources"]) & set(model.sources)):
        raise SourceError(
            f"{CHART_SOURCES_FILE}: steht schon in data/sources.yaml: {', '.join(twice)}"
        )
    try:
        return SourceRegistry(
            schema_version=raw["schema_version"],
            official_publishers=model.official_publishers,
            sources={
                name: Source.model_validate({**entry, "id": name})
                for name, entry in raw["sources"].items()
            },
        )
    except ValidationError as error:
        raise SourceError(f"{CHART_SOURCES_FILE}: {error}") from error


def load_chart_sources() -> SourceRegistry:
    """Load everything a chart may cite: the sources of the model and those of the charts.

    Returns
    -------
    SourceRegistry
        Both registers in one.
    """
    model = load_sources(paths.SOURCES_FILE)
    return SourceRegistry(
        schema_version=model.schema_version,
        official_publishers=model.official_publishers,
        sources={**model.sources, **load_charts_only().sources},
    )


def folder_of(source_id: str, repo_root: Path = paths.REPO_ROOT) -> Path:
    """Return the folder the field ``file`` of a source is relative to.

    Parameters
    ----------
    source_id : str
        ID of a source in one of the two registers.
    repo_root : pathlib.Path
        Root of the repository, the folder for the sources of the model.

    Returns
    -------
    pathlib.Path
        :data:`CHARTS_DIR` for a source only the charts use, otherwise ``repo_root``.
    """
    return CHARTS_DIR if source_id in load_charts_only() else repo_root


def raw_file(registry: SourceRegistry, source_id: str, repo_root: Path) -> Path:
    """Return the path of the original file, like :func:`ahv_model.reference.raw_file`.

    Parameters
    ----------
    registry : SourceRegistry
        What :func:`load_chart_sources` returns.
    source_id : str
        ID of a source in one of the two registers.
    repo_root : pathlib.Path
        Root of the repository.

    Returns
    -------
    pathlib.Path
        The path of the file, which exists.

    Raises
    ------
    ahv_model.reference.ReferenceValueError
        If the ID is unknown, the source has no original file or the file is not on this computer.
    """
    if source_id not in load_charts_only():
        return reference.raw_file(registry, source_id, repo_root)
    source = registry[source_id]
    path = CHARTS_DIR / (source.file or "")
    if not path.is_file():
        raise reference.ReferenceValueError(
            f"Originaldatei «web/fakten/{source.file}» der Quelle «{source_id}» fehlt. "
            f"{source.retrieval or 'Sie gehört ins Repo.'}"
        )
    return path
