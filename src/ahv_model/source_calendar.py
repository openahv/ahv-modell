"""Calendar of the sources: when the offices publish new editions (decision Q-1.10).

Each source may carry a block ``calendar`` in ``data/sources.yaml`` with its rhythm and the next
expected date, proven by the announcement of the office (:class:`ahv_model.sources.Calendar`).
Without a block a source counts as «jährlich, Termin offen». This module lists the calendar and
finds the sources that are due; ``uv run ahv calendar`` prints it, and the monthly source watcher
adds it to its issue.
"""

from __future__ import annotations

import datetime as dt

from ahv_model.sources import Source, SourceKind, SourceRegistry


def tracked(registry: SourceRegistry) -> list[Source]:
    """The sources that belong in the calendar: every one except decisions and examples.

    Parameters
    ----------
    registry : ahv_model.sources.SourceRegistry
        The source register.

    Returns
    -------
    list of ahv_model.sources.Source
        In the order of the register.
    """
    return [s for s in registry.sources.values() if s.kind != SourceKind.DECISION and not s.example]


def calendar_counts(registry: SourceRegistry) -> tuple[int, int]:
    """Count the sources with a proven rhythm or date and those without.

    Parameters
    ----------
    registry : ahv_model.sources.SourceRegistry
        The source register.

    Returns
    -------
    tuple of int
        Sources with a ``calendar`` block, sources counted as «jährlich, Termin offen».
    """
    sources = tracked(registry)
    proven = sum(1 for s in sources if s.calendar is not None)
    return proven, len(sources) - proven


def due_sources(registry: SourceRegistry, today: dt.date) -> list[Source]:
    """The sources whose next expected month is the current month or earlier.

    A source without a date is never due: its date is open.

    Parameters
    ----------
    registry : ahv_model.sources.SourceRegistry
        The source register.
    today : datetime.date
        The day of the check.

    Returns
    -------
    list of ahv_model.sources.Source
        In the order of the register.
    """
    month = today.isoformat()[:7]
    return [
        s
        for s in tracked(registry)
        if s.calendar_or_default.next is not None
        and (s.calendar_or_default.next or "")[:7] <= month
    ]


def calendar_lines(registry: SourceRegistry, sources: list[Source] | None = None) -> list[str]:
    """One line per source: ID and calendar, e.g. ``bsv_fp_2026_exogene_annahmen: jährlich, …``.

    Parameters
    ----------
    registry : ahv_model.sources.SourceRegistry
        The source register.
    sources : list of ahv_model.sources.Source, optional
        Only these sources; by default every tracked one.

    Returns
    -------
    list of str
        The lines, with the proof (address of the announcement) after sources that have one.
    """
    lines = []
    for source in sources if sources is not None else tracked(registry):
        calendar = source.calendar_or_default
        line = f"{source.id}: {calendar.label}"
        if calendar.evidence_url:
            line += f" (Beleg: {calendar.evidence_url})"
        lines.append(line)
    return lines
