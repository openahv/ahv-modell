"""Calendar of the sources (Entscheid Q-1.10): schema, defaults, due sources, the real register."""

import datetime as dt
from pathlib import Path

import pytest

from ahv_model import paths
from ahv_model.cli import main
from ahv_model.source_calendar import calendar_counts, calendar_lines, due_sources
from ahv_model.sources import Rhythm, SourceError, load_sources
from tests.helpers import write_yaml
from tests.test_sources import DATASET, OFFICIAL

PROOF = {
    "evidence": "Das Amt nennt den Termin auf seiner Seite.",
    "evidence_url": "https://www.bfs.admin.ch/termin",
}


def _load(tmp_path: Path, **entry: object):
    content = {
        "schema_version": 1,
        "official_publishers": OFFICIAL,
        "sources": {"src": {**DATASET, **entry}},
    }
    return load_sources(write_yaml(tmp_path / "sources.yaml", content))


def test_a_source_without_calendar_is_yearly_with_an_open_date(tmp_path: Path) -> None:
    registry = _load(tmp_path)
    assert registry["src"].calendar is None
    assert registry["src"].calendar_or_default.label == "jährlich, Termin offen"
    assert calendar_counts(registry) == (0, 1)


def test_a_date_with_proof_is_accepted_and_labelled(tmp_path: Path) -> None:
    registry = _load(tmp_path, calendar={"rhythm": "jährlich", "next": "2027-07", **PROOF})
    assert registry["src"].calendar_or_default.label == "jährlich, nächster Termin 2027-07"
    assert calendar_counts(registry) == (1, 0)
    assert "Beleg: https://www.bfs.admin.ch/termin" in calendar_lines(registry)[0]


def test_a_rhythm_without_a_date_but_with_proof_is_accepted(tmp_path: Path) -> None:
    registry = _load(tmp_path, calendar={"rhythm": "alle fünf Jahre", **PROOF})
    assert registry["src"].calendar_or_default.rhythm == Rhythm.FIVE_YEARLY


@pytest.mark.parametrize(
    ("calendar", "message"),
    [
        ({"rhythm": "jährlich", "next": "2027-07"}, "ohne Beleg"),
        ({"rhythm": "alle zwei Jahre"}, "ohne Beleg"),
        ({"rhythm": "jährlich", **PROOF}, "Beleg ohne Angabe"),
        ({"rhythm": "monatlich", **PROOF}, "rhythm"),
        ({"rhythm": "jährlich", "next": "2027-13", **PROOF}, "next"),
        ({"rhythm": "jährlich", "next": "2026-11", **PROOF}, "vor dem Abrufdatum"),
        (
            {"rhythm": "jährlich", "next": "2027-07", "evidence": "x", "evidence_url": "kein link"},
            "evidence_url",
        ),
    ],
)
def test_a_statement_without_proof_or_with_a_wrong_form_is_rejected(
    tmp_path: Path, calendar: dict, message: str
) -> None:
    with pytest.raises(SourceError, match=message):
        _load(tmp_path, calendar=calendar)


def test_a_date_written_without_quotes_is_read_as_text(tmp_path: Path) -> None:
    registry = _load(
        tmp_path, calendar={"rhythm": "jährlich", "next": dt.date(2027, 7, 15), **PROOF}
    )
    assert registry["src"].calendar_or_default.next == "2027-07-15"


def test_a_source_is_due_from_the_month_of_its_date(tmp_path: Path) -> None:
    registry = _load(tmp_path, calendar={"rhythm": "jährlich", "next": "2027-07", **PROOF})
    assert not due_sources(registry, dt.date(2027, 6, 30))
    assert [s.id for s in due_sources(registry, dt.date(2027, 7, 1))] == ["src"]
    assert [s.id for s in due_sources(registry, dt.date(2028, 1, 1))] == ["src"]


def test_the_register_has_the_announced_dates_and_no_unproven_one() -> None:
    registry = load_sources(paths.SOURCES_FILE)
    proven = [s for s in registry.sources.values() if s.calendar is not None]
    assert proven
    for source in proven:
        assert source.calendar and source.calendar.evidence_url, source.id
    finance = registry["bsv_fp_2026_exogene_annahmen"].calendar_or_default
    assert (finance.rhythm, finance.next) == (Rhythm.YEARLY, "2027-07")
    assert (
        registry["bfs_szenarien_2025_publikation"].calendar_or_default.rhythm == Rhythm.FIVE_YEARLY
    )


def test_the_command_lists_the_calendar_and_the_due_sources(
    capsys: pytest.CaptureFixture[str],
) -> None:
    assert main(["calendar"]) == 0
    assert (
        "bsv_fp_2026_exogene_annahmen: jährlich, nächster Termin 2027-07" in capsys.readouterr().out
    )
    assert main(["calendar", "--due"]) == 0
