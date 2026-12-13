"""Tolerances: the file in the repository and the format checks of ``validation/tolerances.yaml``."""

import datetime as dt
from pathlib import Path
from typing import Any

import pytest
from pydantic import ValidationError

from ahv_model import paths
from ahv_model.decisions import Decision, load_catalog
from ahv_model.validation import check_tolerances, load_tolerances
from tests.helpers import write_yaml

DECISION = "D-4.1"


def tolerance_of(**changes: Any) -> dict[str, Any]:
    """A complete, valid tolerance as YAML data; keyword arguments replace fields."""
    data: dict[str, Any] = {
        "id": "expenditure",
        "quantity": "Ausgaben",
        "reference": "BSV-Finanzperspektiven vom 2.7.2026",
        "scenarios": ["base"],
        "first_year": 2026,
        "last_year": 2040,
        "measure": "relative",
        "limit": 0.01,
        "decision": DECISION,
        "decided": dt.date(2026, 11, 26),
    }
    data.update(changes)
    return data


def _file(tmp_path: Path, *tolerances: dict[str, Any], **header: Any) -> Path:
    """Write a tolerance file with schema version 2; ``header`` adds or replaces top-level fields."""
    content = {"schema_version": 2, **header, "tolerances": list(tolerances)}
    return write_yaml(tmp_path / "tolerances.yaml", content)


# --- the file in the repository ------------------------------------------------------------------


def test_repository_file_is_valid() -> None:
    tolerances = load_tolerances(paths.TOLERANCES_FILE)
    ids = [t.id for t in tolerances.tolerances]
    assert tolerances.schema_version == 2
    assert len(ids) == 10
    assert len(set(ids)) == 10
    assert all(t.decision for t in tolerances.tolerances)
    catalog, _ = load_catalog(paths.REPO_ROOT)
    assert check_tolerances(tolerances, catalog) == []


def test_repository_file_names_its_decisions() -> None:
    """Thresholds against the BSV (D-4.1), the BFS (A-4.1) and for the back calculation (V-2.3)."""
    tolerances = load_tolerances(paths.TOLERANCES_FILE)
    assert {t.decision for t in tolerances.tolerances} == {"D-4.1", "A-4.1", "V-2.3"}


# --- accepted and rejected tolerances ------------------------------------------------------------


def test_complete_tolerance_is_accepted(tmp_path: Path) -> None:
    tolerances = load_tolerances(_file(tmp_path, tolerance_of()))
    assert tolerances.tolerances[0].decided == dt.date(2026, 11, 26)


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"decided": None}, "decided"),
        ({"limit": None}, "limit"),
        ({"first_year": None}, "first_year"),
        ({"scenarios": None}, "scenarios"),
        ({"limit": 0}, "limit"),
        ({"limit": -0.01}, "limit"),
        ({"scenarios": []}, "scenarios"),
        ({"scenarios": ["base", "base"]}, "mehrmals"),
        ({"scenarios": ["middle"]}, "scenarios"),
        ({"first_year": 2041}, "liegt nach"),
        ({"decision": "docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md"}, "decision"),
        ({"decision": "D-4"}, "decision"),
        ({"decision": "X-4.1"}, "decision"),
        ({"decision": None}, "decision"),
        ({"measure": "absolute"}, "measure"),
        ({"unknown_field": 1}, "unknown_field"),
    ],
)
def test_invalid_tolerance_is_rejected(
    tmp_path: Path, changes: dict[str, Any], message: str
) -> None:
    path = _file(tmp_path, tolerance_of(**changes))
    with pytest.raises(ValidationError, match=message):
        load_tolerances(path)


def test_duplicate_id_is_rejected(tmp_path: Path) -> None:
    path = _file(tmp_path, tolerance_of(), tolerance_of(quantity="Noch einmal"))
    with pytest.raises(ValidationError, match="mehrmals vergeben: expenditure"):
        load_tolerances(path)


def test_empty_list_is_rejected(tmp_path: Path) -> None:
    with pytest.raises(ValidationError, match="tolerances"):
        load_tolerances(_file(tmp_path))


@pytest.mark.parametrize(
    ("header", "message"),
    [
        ({"decided": dt.date(2026, 11, 26)}, "decided"),
        ({"decision": DECISION}, "decision"),
        ({"schema_version": 1}, "schema_version"),
    ],
)
def test_old_or_unknown_header_is_rejected(
    tmp_path: Path, header: dict[str, Any], message: str
) -> None:
    path = _file(tmp_path, tolerance_of(), **header)
    with pytest.raises(ValidationError, match=message):
        load_tolerances(path)


# --- decisions in the catalog ---------------------------------------------------------------------


def test_decision_missing_in_the_catalog_is_reported(tmp_path: Path) -> None:
    tolerances = load_tolerances(_file(tmp_path, tolerance_of()))
    assert check_tolerances(tolerances, {}) == [
        "  - Toleranz «expenditure»: Entscheid D-4.1 steht nicht im Katalog"
    ]


def test_decision_in_the_catalog_is_not_reported(tmp_path: Path) -> None:
    page = "docs/entscheidungen/D-4-abgleich-mit-dem-bsv.md"
    catalog = {DECISION: Decision(code=DECISION, title="Prüfschwellen", page=page)}
    tolerances = load_tolerances(_file(tmp_path, tolerance_of()))
    assert check_tolerances(tolerances, catalog) == []
