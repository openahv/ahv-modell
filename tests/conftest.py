"""Shared test fixture: a small source register."""

import pytest

from ahv_model.sources import Source, SourceRegistry

TEST_SOURCES = {
    "office_table": {
        "title": "Tabelle eines Amtes (Testeintrag)",
        "publisher": "BFS",
        "kind": "dataset",
        "url": "https://www.bfs.admin.ch/test/tabelle.xlsx",
        "retrieved": "2026-12-01",
        "file": "data/raw/office_table/test.xlsx",
        "sha256": "0" * 64,
        "license": "frei mit Quellenangabe",
    },
    "example_dataset": {
        "title": "Beispiel",
        "publisher": "Beispiel",
        "kind": "dataset",
        "url": "https://example.org/beispiel.xlsx",
        "retrieved": "2026-12-01",
        "file": "data/raw/example_dataset/beispiel.xlsx",
        "sha256": "1" * 64,
        "license": "Beispiel",
        "example": True,
    },
    "our_decision": {
        "title": "Entscheid",
        "publisher": "OpenAHV",
        "kind": "decision",
        "file": "docs/entscheidungen/Q-2-parameter.md",
    },
    "ahv_law": {
        "title": "Bundesgesetz (Testeintrag)",
        "publisher": "Fedlex",
        "kind": "law",
        "url": "https://www.fedlex.admin.ch/test/gesetz",
        "table": "Art. 1",
        "retrieved": "2026-12-01",
        "license": "frei",
    },
    "private_study": {
        "title": "Studie eines Instituts (Testeintrag)",
        "publisher": "Ein Institut",
        "kind": "publication",
        "url": "https://www.institut.test/studie.pdf",
        "retrieved": "2026-12-01",
        "license": "frei",
    },
}
OFFICIAL_PUBLISHERS = {
    "BFS": ["bfs.admin.ch"],
    "BSV": ["bsv.admin.ch"],
    "Fedlex": ["fedlex.admin.ch"],
}


@pytest.fixture
def registry() -> SourceRegistry:
    """Register with an official dataset, an example, a decision, a law and a publication of a
    publisher that is not official."""
    sources = {
        key: Source.model_validate({**entry, "id": key}) for key, entry in TEST_SOURCES.items()
    }
    return SourceRegistry(
        schema_version=1, official_publishers=OFFICIAL_PUBLISHERS, sources=sources
    )
