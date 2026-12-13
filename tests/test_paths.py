"""Fixed locations of the repository (``ahv_model.paths``): every one exists, and the folder of the
original files is the one that the source register uses."""

from __future__ import annotations

from pathlib import Path

import pytest

from ahv_model import paths
from ahv_model.sources import RAW_DIR, load_sources


@pytest.mark.parametrize(
    "folder",
    [
        paths.REPO_ROOT,
        paths.RAW_DATA_DIR,
        paths.PARAMETERS_DIR,
        paths.SCENARIOS_DIR,
        paths.REFERENCE_DIR,
        paths.DOCS_DIR,
    ],
)
def test_every_folder_exists(folder: Path) -> None:
    assert folder.is_dir()


@pytest.mark.parametrize(
    "file",
    [paths.SOURCES_FILE, paths.BASE_PARAMETERS_FILE, paths.TOLERANCES_FILE],
)
def test_every_file_exists(file: Path) -> None:
    assert file.is_file()


def test_the_root_is_the_folder_of_the_project() -> None:
    assert (paths.REPO_ROOT / "pyproject.toml").is_file()


def test_the_original_files_lie_where_the_source_register_puts_them() -> None:
    assert paths.RAW_DATA_DIR == paths.REPO_ROOT / RAW_DIR
    in_raw = [
        source.file
        for source in load_sources(paths.SOURCES_FILE).sources.values()
        if source.file and source.file.startswith(RAW_DIR)
    ]
    assert in_raw  # the register has files there
    for file in in_raw:
        assert (paths.REPO_ROOT / file).is_relative_to(paths.RAW_DATA_DIR)
        assert (paths.REPO_ROOT / file).is_file(), file
