"""Source register: format checks for data/sources.yaml."""

import datetime as dt
import re
from pathlib import Path

import pytest

from ahv_model import paths
from ahv_model.sources import (
    SourceError,
    check_files,
    host_of,
    load_sources,
    on_domain,
    sha256_of,
)
from tests.helpers import write_yaml


def _register(tmp_path: Path, entry: dict) -> Path:
    content = {"schema_version": 1, "official_publishers": OFFICIAL, "sources": {"src": entry}}
    return write_yaml(tmp_path / "sources.yaml", content)


OFFICIAL = {"BFS": ["bfs.admin.ch"], "Fedlex": ["fedlex.admin.ch"]}

DATASET = {
    "title": "Tabelle",
    "publisher": "BFS",
    "kind": "dataset",
    "url": "https://www.bfs.admin.ch/test/a.xlsx",
    "retrieved": "2026-12-01",
    "file": "data/raw/src/a.xlsx",
    "sha256": "a" * 64,
    "license": "frei",
}


def test_repository_register_is_valid_and_holds_real_sources_only() -> None:
    """The register holds real sources only; every source with a file has a checksum and terms of use."""
    registry = load_sources(paths.SOURCES_FILE)
    assert not [s.id for s in registry.sources.values() if s.example]
    official = [s for s in registry.sources.values() if registry.is_official(s)]
    assert len(official) >= 10
    for source in registry.sources.values():
        if source.file is not None and source.kind.value in ("dataset", "publication", "law"):
            assert source.sha256 is not None, source.id
            assert source.license, source.id


def test_example_entries_keep_working(tmp_path: Path) -> None:
    """The format also allows example entries (field ``example: true``, address on example.org)."""
    entry = {**DATASET, "example": True, "url": "https://example.org/beispiel/tabelle.xlsx"}
    registry = load_sources(_register(tmp_path, entry))
    assert registry["src"].example and not registry.is_official(registry["src"])


def test_complete_dataset_is_accepted(tmp_path: Path) -> None:
    registry = load_sources(_register(tmp_path, DATASET))
    assert registry["src"].is_fetchable


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"sha256": None}, "gehören zusammen|sha256"),
        ({"url": None}, "url"),
        ({"url": "ftp://www.bfs.admin.ch/a"}, "url"),
        ({"sha256": "XYZ"}, "sha256"),
        ({"kind": "rumour"}, "kind"),
        ({"retrieved": "gestern"}, "retrieved"),
        ({"unknown_field": 1}, "unknown_field"),
    ],
)
def test_incomplete_dataset_is_rejected(tmp_path: Path, changes: dict, message: str) -> None:
    entry = {k: v for k, v in {**DATASET, **changes}.items() if v is not None}
    with pytest.raises(SourceError, match=message):
        load_sources(_register(tmp_path, entry))


def test_law_needs_article(tmp_path: Path) -> None:
    entry = {
        "title": "AHVG",
        "publisher": "Bund",
        "kind": "law",
        "url": "https://www.fedlex.admin.ch/test/ahvg",
        "retrieved": "2026-12-01",
        "license": "frei",
    }
    with pytest.raises(SourceError, match="table"):
        load_sources(_register(tmp_path, entry))


# --- official publishers and file locations ------------------------------------------------


def test_register_needs_the_list_of_official_publishers(tmp_path: Path) -> None:
    path = write_yaml(tmp_path / "sources.yaml", {"schema_version": 1, "sources": {}})
    with pytest.raises(SourceError, match="official_publishers"):
        load_sources(path)


def test_official_means_dataset_publication_or_law_of_an_official_publisher(
    tmp_path: Path,
) -> None:
    registry = load_sources(_register(tmp_path, DATASET))
    assert registry.is_official(registry["src"])
    other = load_sources(_register(tmp_path, {**DATASET, "publisher": "Ein Institut"}))
    assert not other.is_official(other["src"])
    example = load_sources(
        _register(tmp_path, {**DATASET, "example": True, "url": "https://example.org/a.xlsx"})
    )
    assert not example.is_official(example["src"])


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"file": "data/raw/other/a.xlsx"}, "data/raw/src/"),
        ({"file": "data/a.xlsx"}, "data/raw/src/"),
        ({"file": "data/raw/src/../../a.xlsx"}, "relativer Pfad"),
        ({"file": "/data/raw/src/a.xlsx"}, "relativer Pfad"),
        ({"file": "data\\raw\\src\\a.xlsx"}, "relativer Pfad"),
        ({"file": "C:/data/raw/src/a.xlsx"}, "relativer Pfad"),
        ({"redistributable": False}, "data/raw-local/src/"),
    ],
)
def test_original_file_lies_in_the_folder_of_its_source(
    tmp_path: Path, changes: dict, message: str
) -> None:
    with pytest.raises(SourceError, match=message):
        load_sources(_register(tmp_path, {**DATASET, **changes}))


def test_file_without_redistribution_lies_only_locally(tmp_path: Path) -> None:
    entry = {
        **DATASET,
        "redistributable": False,
        "file": "data/raw-local/src/a.xlsx",
        "retrieval": "Datei auf der Seite des Amtes laden, Blatt «T1»",
    }
    assert not load_sources(_register(tmp_path, entry))["src"].redistributable


def test_decision_file_lies_in_the_decision_folder(tmp_path: Path) -> None:
    entry = {"title": "E", "publisher": "OpenAHV", "kind": "decision", "file": "docs/x.md"}
    with pytest.raises(SourceError, match="docs/entscheidungen/"):
        load_sources(_register(tmp_path, entry))


DECISION = {"title": "E", "publisher": "OpenAHV", "kind": "decision"}


def _repo_with_files(tmp_path: Path, sources: dict, files: dict[str, bytes]) -> Path:
    for name, content in files.items():
        (tmp_path / name).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / name).write_bytes(content)
    content = {"schema_version": 1, "official_publishers": OFFICIAL, "sources": sources}
    return write_yaml(tmp_path / "data" / "sources.yaml", content)


def _dataset(source_id: str, content: bytes, **changes: object) -> dict:
    local = changes.get("redistributable") is False
    folder = "data/raw-local" if local else "data/raw"
    if local:
        changes = {"retrieval": "Datei von Hand laden", **changes}
    return {
        **DATASET,
        "file": f"{folder}/{source_id}/table.csv",
        "sha256": sha256_of(content),
        **changes,
    }


def test_check_files_accepts_matching_files(tmp_path: Path) -> None:
    content = b"Jahr;Wert\n2025;1\n"
    register = _repo_with_files(
        tmp_path,
        {"good": _dataset("good", content)},
        {"data/raw/good/table.csv": content, "data/raw/README.md": b"# Rohdaten\n"},
    )
    assert check_files(load_sources(register), tmp_path) == ([], [])


@pytest.mark.parametrize(
    ("sources", "files", "message"),
    [
        ({"gone": _dataset("gone", b"a")}, {}, "fehlt"),
        ({"edited": _dataset("edited", b"a")}, {"data/raw/edited/table.csv": b"b"}, "Prüfsumme"),
        (
            {"d": {**DECISION, "file": "docs/entscheidungen/C-9-fehlt.md"}},
            {},
            "Entscheid",
        ),
        ({}, {"data/raw/stray/file.csv": b"x"}, "keiner Quelle"),
        (
            {"local": _dataset("local", b"a", redistributable=False)},
            {"data/raw-local/local/table.csv": b"b"},
            "Prüfsumme",
        ),
    ],
)
def test_check_files_finds_missing_changed_and_stray_files(
    tmp_path: Path, sources: dict, files: dict[str, bytes], message: str
) -> None:
    problems, _ = check_files(load_sources(_repo_with_files(tmp_path, sources, files)), tmp_path)
    assert len(problems) == 1 and message in problems[0]


def test_missing_local_only_file_is_a_note_not_a_problem(tmp_path: Path) -> None:
    sources = {"local": _dataset("local", b"a", redistributable=False)}
    problems, notes = check_files(load_sources(_repo_with_files(tmp_path, sources, {})), tmp_path)
    assert problems == [] and len(notes) == 1 and "nur lokal" in notes[0]


def test_examples_are_not_checked(tmp_path: Path) -> None:
    sources = {
        "sample": {**_dataset("sample", b"a"), "example": True, "url": "https://example.org/s"}
    }
    register = _repo_with_files(tmp_path, sources, {})
    assert check_files(load_sources(register), tmp_path) == ([], [])


def test_repository_files_match_the_register() -> None:
    problems, _ = check_files(load_sources(paths.SOURCES_FILE), paths.REPO_ROOT)
    assert problems == []


def test_official_publisher_must_publish_on_its_domain(tmp_path: Path) -> None:
    elsewhere = {**DATASET, "url": "https://github.com/x/eigene-schaetzung.md"}
    with pytest.raises(SourceError, match=re.escape("bfs.admin.ch")):
        load_sources(_register(tmp_path, elsewhere))
    with pytest.raises(SourceError, match=re.escape("example.org")):
        load_sources(_register(tmp_path, {**DATASET, "url": "https://example.org/a.xlsx"}))


ATTACHMENT = {
    "title": "Tabellen",
    "publisher": "BSV",
    "kind": "publication",
    "url": "https://www.newsd.admin.ch/newsd/message/attachments/1.pdf",
    "retrieved": "2026-12-01",
    "license": "frei",
    "retrieval": (
        "Beilage des BSV zur Medienmitteilung des BSV vom 16.09.2024 «Titel», "
        "https://www.admin.ch/gov/de/start/dokumentation/medienmitteilungen.msg-id-1.html."
    ),
}


def test_attachment_on_newsd_is_accepted_for_the_bsv_with_its_press_release(
    tmp_path: Path,
) -> None:
    """Decision Q-1.3."""
    official = {**OFFICIAL, "BSV": ["bsv.admin.ch", "newsd.admin.ch"]}
    content = {"schema_version": 1, "official_publishers": official, "sources": {"src": ATTACHMENT}}
    registry = load_sources(write_yaml(tmp_path / "sources.yaml", content))
    assert registry.is_official(registry["src"])


PRESS_RELEASE = "https://www.admin.ch/gov/de/start/dokumentation/medienmitteilungen.msg-id-1.html"


@pytest.mark.parametrize(
    ("retrieval", "missing"),
    [
        (None, "herausgab"),
        (f"Beilage vom 16.09.2024 «Titel», {PRESS_RELEASE}", "herausgab"),
        (f"Medienmitteilung vom 16.09.2024 «Titel», {PRESS_RELEASE}", "herausgab"),
        (f"Beilage zur Medienmitteilung des BSV «Titel», {PRESS_RELEASE}", "Datum"),
        (f"Medienmitteilung des BSV vom 31.02.2024 «Titel», {PRESS_RELEASE}", "Datum"),
        (f"Medienmitteilung des BSV vom 16.09.2024, {PRESS_RELEASE}", "Titel"),
        ("Medienmitteilung des BSV vom 16.09.2024 «Titel», Adresse in «url».", "Adresse"),
        (
            "Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.newsd.admin.ch/x/1",
            "Adresse",
        ),
        ("Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.example.com/x/1", "Adresse"),
        (
            r"Medienmitteilung des BSV vom 16.09.2024 «Titel», https://evil.com\@www.admin.ch/x",
            "Adresse",
        ),
        (
            "Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.admin.ch.evil.com/x",
            "Adresse",
        ),
        (
            f"Medienmitteilung des Bundesrates vom 22.05.2024 «Titel», {PRESS_RELEASE}",
            "Amt der Beilage",
        ),
        # The parts belong to the press release: they follow it in one phrase.
        (
            "Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.admin.ch@evil.example/x",
            "Adresse",
        ),
        (
            "Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.admin.ch:443@evil.com/x",
            "Adresse",
        ),
        (f"Medienmitteilung des BSV vom 16.09.2024, {PRESS_RELEASE}. Adresse in «url».", "Titel"),
        (f"Medienmitteilung des BSV vom 16.09.2024 «   », {PRESS_RELEASE}", "Titel"),
        (f"Medienmitteilung des BSV «Titel», {PRESS_RELEASE}, gelesen am 03.12.2026", "Datum"),
        (
            "Medienmitteilung des BSV vom 16.09.2024 «Titel», siehe https://www.admin.ch/de/x",
            "Adresse",
        ),
        (f"Medienmitteilung des BAG vom 16.09.2024 «Titel», {PRESS_RELEASE}", "herausgab"),
        (
            "Beilage des EFD zur Medienmitteilung des Bundesrates vom 22.05.2024 «Titel», "
            f"{PRESS_RELEASE}",
            "Amt der Beilage",
        ),
        (
            "Beilage vom EDI zur Medienmitteilung des Bundesrates vom 22.05.2024 «Titel», "
            f"{PRESS_RELEASE}",
            "Amt der Beilage",
        ),
        (
            f"Medienmitteilung des Bundesrates vom 22.05.2024 «Titel», {PRESS_RELEASE}. "
            "Beilage des EDI zur Medienmitteilung des Bundesrates.",
            "Amt der Beilage",
        ),
    ],
)
def test_attachment_on_newsd_names_its_press_release(
    tmp_path: Path, retrieval: str | None, missing: str
) -> None:
    """Each part of the press release is checked on its own (decision Q-1.3)."""
    entry = {**ATTACHMENT, "retrieval": retrieval}
    with pytest.raises(SourceError, match=f"Medienmitteilung.*Es fehlt:.*{missing}"):
        load_sources(_register(tmp_path, entry))


@pytest.mark.parametrize(
    "retrieval",
    [
        f"Beilage zur Medienmitteilung des BSV vom 16.9.2024 «Titel», {PRESS_RELEASE}",
        "Medienmitteilung des EDI vom 16.09.2024 «Titel», https://WWW.ADMIN.CH:443/de/nsb?id=1",
        "Medienmitteilung des BSV vom 16.09.2024 «Titel» (https://www.bsv.admin.ch/de/nsb?id=1).",
        f"Beilage des EDI zur Medienmitteilung des Bundesrates vom 22.5.2024 «Titel», {PRESS_RELEASE}",
        f"Beilage des BSV zur Medienmitteilung des Bundesrats vom 22.5.2024 «Titel», {PRESS_RELEASE}",
        (
            "Beilage des EDI (Nr. 3, z. B. mit Anhang) zur Medienmitteilung des Bundesrates vom "
            f"22.05.2024 «Titel», {PRESS_RELEASE}"
        ),
        (
            "Beilage des EDI (Titelblatt: EDI; Tabellen im Anhang vom BSV) zur Medienmitteilung des "
            f"Bundesrates vom 22.05.2024 «Titel», {PRESS_RELEASE}. Adresse in «url»."
        ),
    ],
)
def test_attachment_on_newsd_accepts_the_ways_of_writing_date_and_address(
    tmp_path: Path, retrieval: str
) -> None:
    """Decision Q-1.3: also a press release of the Federal Council, when the
    attachment is of the EDI or the BSV."""
    registry = load_sources(_register(tmp_path, {**ATTACHMENT, "retrieval": retrieval}))
    assert registry["src"].retrieval == retrieval


def test_attachment_on_newsd_is_not_official_for_another_publisher(tmp_path: Path) -> None:
    """The BFS may not cite an attachment there: the rule of the attachment server rejects it,
    and only publishers that list newsd.admin.ch among their domains may cite it as official."""
    with pytest.raises(SourceError, match="Herausgeber BSV oder EDI"):
        load_sources(_register(tmp_path, {**ATTACHMENT, "publisher": "BFS"}))
    edi_attachment = {**ATTACHMENT, "publisher": "EDI"}
    official = {**OFFICIAL, "EDI": ["edi.admin.ch"]}
    content = {
        "schema_version": 1,
        "official_publishers": official,
        "sources": {"src": edi_attachment},
    }
    with pytest.raises(SourceError, match=re.escape("edi.admin.ch")):
        load_sources(write_yaml(tmp_path / "sources.yaml", content))


def test_attachment_on_newsd_comes_from_the_bsv_or_the_edi(tmp_path: Path) -> None:
    """The EDI is official where it lists newsd.admin.ch; any other publisher is rejected."""
    registry = load_sources(_register(tmp_path, {**ATTACHMENT, "publisher": "EDI"}))
    assert not registry.is_official(registry["src"])
    official = {**OFFICIAL, "EDI": ["edi.admin.ch", "newsd.admin.ch"]}
    content = {
        "schema_version": 1,
        "official_publishers": official,
        "sources": {"src": {**ATTACHMENT, "publisher": "EDI"}},
    }
    registry = load_sources(write_yaml(tmp_path / "sources.yaml", content))
    assert registry.is_official(registry["src"])
    with pytest.raises(SourceError, match="Herausgeber BSV oder EDI"):
        load_sources(_register(tmp_path, {**ATTACHMENT, "publisher": "BAG"}))


def test_repository_attachments_on_newsd_are_of_the_bsv_or_the_edi() -> None:
    registry = load_sources(paths.SOURCES_FILE)
    attachments = [
        s for s in registry.sources.values() if on_domain(host_of(s.url), "newsd.admin.ch")
    ]
    known = {
        "bsv_fp_2024_vernehmlassung",
        "bsv_fp_2024_korrektur",
        "edi_untersuchung_finanzperspektiven_2025",
    }
    assert known <= {s.id for s in attachments}
    assert {s.publisher for s in attachments} <= {"BSV", "EDI"}
    assert all(registry.is_official(s) for s in attachments)
    for source in attachments:
        assert source._missing_for_attachment() == [], source.id


LARGEST_ORIGINAL = 50_000_000
"""Bytes; a larger original goes to data/raw-local with an extract in the repository (decision
Q-1.5)."""


def test_no_original_in_the_repository_is_larger_than_50_mb() -> None:
    files = [f for f in paths.RAW_DATA_DIR.rglob("*") if f.is_file()]
    assert files
    too_large = [str(f) for f in files if f.stat().st_size > LARGEST_ORIGINAL]
    assert too_large == []


def test_official_publishers_and_their_domains_change_only_by_decision() -> None:
    """Decision Q-1.2: the federal offices, Fedlex and the EDI, each with its domains.

    A new publisher or a new domain needs a decision; this test changes with it.
    """
    registry = load_sources(paths.SOURCES_FILE)
    publishers = {name: list(domains) for name, domains in registry.official_publishers.items()}
    assert publishers == {
        "BFS": ["bfs.admin.ch", "disseminate.stats.swiss"],
        "BSV": ["bsv.admin.ch", "sozialversicherungen.admin.ch", "newsd.admin.ch"],
        "EDI": ["edi.admin.ch", "newsd.admin.ch"],
        "ZAS": ["zas.admin.ch"],
        "compenswiss": ["compenswiss.ch"],
        "EFV": ["efv.admin.ch"],
        "ESTV": ["estv.admin.ch"],
        "SEM": ["sem.admin.ch"],
        "SECO": ["seco.admin.ch"],
        "Fedlex": ["fedlex.admin.ch", "fedlex.data.admin.ch"],
    }


def test_checksum_is_compared_in_lower_case(tmp_path: Path) -> None:
    entry = {**DATASET, "sha256": "A" * 64}
    assert load_sources(_register(tmp_path, entry))["src"].sha256 == "a" * 64


def test_key_written_twice_is_an_error_not_a_crash(tmp_path: Path) -> None:
    path = tmp_path / "sources.yaml"
    path.write_text("schema_version: 1\nschema_version: 1\n", encoding="utf-8")
    with pytest.raises(SourceError, match="YAML"):
        load_sources(path)


# --- blank fields, addresses, entries and retrieval -----------------------------------------


@pytest.mark.parametrize(
    ("changes", "message"),
    [
        ({"title": " "}, "title"),
        ({"license": ""}, "license"),
        ({"retrieved": "2099-01-01"}, "Zukunft"),
        ({"url": "https://evil.example\\@www.bfs.admin.ch/x"}, "url"),
        ({"url": "https://user@www.bfs.admin.ch/x"}, "url"),
        ({"redistributable": False, "file": "data/raw-local/src/a.xlsx"}, "retrieval"),
    ],
)
def test_blank_fields_odd_addresses_and_missing_retrieval_are_rejected(
    tmp_path: Path, changes: dict, message: str
) -> None:
    with pytest.raises(SourceError, match=message):
        load_sources(_register(tmp_path, {**DATASET, **changes}))


def test_law_article_may_not_be_blank(tmp_path: Path) -> None:
    entry = {
        "title": "AHVG",
        "publisher": "Fedlex",
        "kind": "law",
        "url": "https://www.fedlex.admin.ch/test/ahvg",
        "retrieved": "2026-12-01",
        "table": " ",
        "license": "frei",
    }
    with pytest.raises(SourceError, match="table"):
        load_sources(_register(tmp_path, entry))


@pytest.mark.parametrize("entry", [["eine", "Liste"], "ein Text"])
def test_source_that_is_not_a_mapping_is_reported(tmp_path: Path, entry: object) -> None:
    path = write_yaml(
        tmp_path / "sources.yaml",
        {"schema_version": 1, "official_publishers": OFFICIAL, "sources": {"src": entry}},
    )
    with pytest.raises(SourceError, match="erwartet eine Zuordnung"):
        load_sources(path)


def test_retrieval_date_allows_one_day_for_time_zones(tmp_path: Path) -> None:
    """The CI runs in UTC, Switzerland is up to two hours ahead."""
    tomorrow = dt.date.today() + dt.timedelta(days=1)
    later = dt.date.today() + dt.timedelta(days=2)
    load_sources(_register(tmp_path, {**DATASET, "retrieved": tomorrow.isoformat()}))
    with pytest.raises(SourceError, match="Zukunft"):
        load_sources(_register(tmp_path, {**DATASET, "retrieved": later.isoformat()}))
