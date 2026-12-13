"""``ahv update-data``: fetch sources again, compare checksums, store changes."""

import datetime as dt
from pathlib import Path

from ahv_model import __version__
from ahv_model.data_update import (
    USER_AGENT,
    apply_updates,
    check_all,
    format_report,
    sha256_of,
)
from ahv_model.sources import load_sources
from tests.helpers import write_yaml

OLD = b"Jahr;Wert\n2024;1\n"
NEW = b"Jahr;Wert\n2024;1\n2025;2\n"


def _setup(tmp_path: Path) -> Path:
    """Register with an unchanged, a changed, a new, a moved, an edited, a broken and an
    example source."""

    def dataset(name: str, content: bytes | None) -> dict:
        file = f"data/raw/{name}/table.csv"
        if content is not None:
            (tmp_path / file).parent.mkdir(parents=True, exist_ok=True)
            (tmp_path / file).write_bytes(content)
        return {
            "title": name,
            "publisher": "Testamt",
            "kind": "dataset",
            "url": f"https://daten.amt.test/{name}.csv",
            "retrieved": dt.date(2026, 1, 1),
            "file": file,
            "sha256": sha256_of(OLD),
            "license": "frei",
        }

    sources = {
        "same": dataset("same", OLD),
        "changed": dataset("changed", OLD),
        "fresh": dataset("fresh", None),
        "moved": dataset("moved", None),
        "edited": dataset("edited", b"von Hand geaendert"),
        "broken": dataset("broken", OLD),
        "sample": {**dataset("sample", None), "example": True, "url": "https://example.org/s.csv"},
        "law": {
            "title": "Gesetz",
            "publisher": "Bund",
            "kind": "law",
            "url": "https://gesetze.amt.test/law",
            "retrieved": dt.date(2026, 1, 1),
            "table": "Art. 1",
            "license": "frei",
        },
    }
    content = {
        "schema_version": 1,
        "official_publishers": {"BFS": ["bfs.admin.ch"]},
        "sources": sources,
    }
    return write_yaml(tmp_path / "data" / "sources.yaml", content)


def fake_fetch(url: str) -> bytes:
    if "broken" in url:
        raise OSError("keine Verbindung")
    return OLD if any(name in url for name in ("same", "fresh", "edited")) else NEW


def test_report_classifies_every_source(tmp_path: Path) -> None:
    registry = load_sources(_setup(tmp_path))
    results = {r.source_id: r.status for r in check_all(registry, tmp_path, fetch=fake_fetch)}
    assert results == {
        "same": "unverändert",
        "changed": "geändert",
        "fresh": "neu",
        "moved": "geändert",  # no local file, but the office delivers another version
        "edited": "geändert",  # local file differs from the original: restored with --apply
        "broken": "fehler",
        "sample": "übersprungen",
        "law": "übersprungen",
    }


def test_dry_run_writes_nothing_and_apply_updates_files_and_register(tmp_path: Path) -> None:
    sources_file = _setup(tmp_path)
    original = sources_file.read_text(encoding="utf-8")
    registry = load_sources(sources_file)
    results = check_all(registry, tmp_path, fetch=fake_fetch)
    assert sources_file.read_text(encoding="utf-8") == original

    written = apply_updates(results, registry, sources_file, tmp_path, today=dt.date(2026, 12, 3))
    assert written == 4
    assert (tmp_path / "data/raw/changed/table.csv").read_bytes() == NEW
    assert (tmp_path / "data/raw/fresh/table.csv").read_bytes() == OLD
    assert (tmp_path / "data/raw/edited/table.csv").read_bytes() == OLD
    assert (tmp_path / "data/raw/moved/table.csv").read_bytes() == NEW
    updated = load_sources(sources_file)
    assert updated["changed"].sha256 == sha256_of(NEW)
    assert updated["changed"].retrieved == dt.date(2026, 12, 3)
    assert updated["same"].sha256 == sha256_of(OLD)


def test_apply_keeps_comments(tmp_path: Path) -> None:
    sources_file = _setup(tmp_path)
    sources_file.write_text(
        "# Kommentar bleibt\n" + sources_file.read_text(encoding="utf-8"), encoding="utf-8"
    )
    registry = load_sources(sources_file)
    apply_updates(check_all(registry, tmp_path, fetch=fake_fetch), registry, sources_file, tmp_path)
    assert sources_file.read_text(encoding="utf-8").startswith("# Kommentar bleibt")


def test_only_selected_sources_and_summary(tmp_path: Path) -> None:
    registry = load_sources(_setup(tmp_path))
    results = check_all(registry, tmp_path, only=["same"], fetch=fake_fetch)
    assert [r.source_id for r in results] == ["same"]
    assert "Zusammenfassung: 1 unverändert" in format_report(results)


def test_user_agent_names_the_project_and_its_repository() -> None:
    """The offices see the project, its version and the public repository, no person."""
    assert USER_AGENT.startswith(f"OpenAHV-update-data/{__version__} ")
    assert "(+https://github.com/openahv/ahv-modell)" in USER_AGENT
    assert "@" not in USER_AGENT


def test_unknown_source_id_is_an_error(tmp_path: Path) -> None:
    """A typing error in ``--only`` is reported, not silently skipped."""
    registry = load_sources(_setup(tmp_path))
    results = check_all(registry, tmp_path, only=["same", "smae"], fetch=fake_fetch)
    assert [(r.source_id, r.status) for r in results] == [
        ("same", "unverändert"),
        ("smae", "fehler"),
    ]
