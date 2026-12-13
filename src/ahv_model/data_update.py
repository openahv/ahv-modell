"""Fetch all sources again and report what changed (``uv run ahv update-data``).

Decision Q-1.9: one command fetches the new annual data of
the federal offices and reports what changed; that becomes a new data version, reviewed as a
pull request.

For every source in ``data/sources.yaml`` that has a URL and a file, the command downloads
the file and compares its SHA-256 checksum with the recorded one (decision Q-1.5;
``uv run ahv check`` compares the files already in the repository, see
:func:`ahv_model.sources.check_files`). Each source gets one status:

* ``unverändert``: same checksum as recorded and as the local file, nothing to do;
* ``geändert``: the office published a new file (new data year or correction), or the
  local file differs from the original and is restored with ``--apply``;
* ``neu``: no local file yet, and the download matches the recorded checksum (or none is
  recorded yet);
* ``fehler``: download failed (network, moved URL), or an ID given with ``--only`` is not in
  the register;
* ``übersprungen``: example entries and sources without address or file (decisions,
  publications without a local copy).

Without ``--apply`` nothing is written (dry run). With ``--apply`` new files are stored in
``data/raw/`` (or ``data/raw-local/`` if the terms of use forbid redistribution, decisions
Q-1.5 and Q-1.6) and checksum and retrieval date are updated in ``data/sources.yaml``; the
diff then shows every change for review in a pull request. This is the only way to change an
original file: nobody edits one by hand.
"""

from __future__ import annotations

import datetime as dt
import urllib.request
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

from ahv_model import __version__
from ahv_model.sources import Source, SourceRegistry, sha256_of, sha256_of_file

USER_AGENT = f"OpenAHV-update-data/{__version__} (+https://github.com/openahv/ahv-modell)"
"""How the command identifies itself to the servers of the offices.

It names the project, the version and the address of the repository, so an office can see who
fetches its files and why. It names no person and no private address.
"""
TIMEOUT_SECONDS = 120
"""Seconds each wait for the server (connecting, each read) may last before the download fails."""

Fetcher = Callable[[str], bytes]
"""A function that downloads an address and returns its content; tests pass a fake."""


@dataclass(frozen=True)
class UpdateResult:
    """Outcome of the check of one source (see :func:`check_source`).

    Attributes
    ----------
    source_id : str
        ID of the source in ``data/sources.yaml``.
    status : str
        One of ``unverändert``, ``geändert``, ``neu``, ``fehler`` and ``übersprungen`` (see
        the module docstring).
    message : str
        Short German explanation; empty if there is nothing to say.
    new_sha256 : str or None
        SHA-256 checksum of the download; ``None`` if there was no download.
    content : bytes or None
        The downloaded file. Set only for status ``neu`` and ``geändert``, the two statuses
        that :func:`apply_updates` writes.
    """

    source_id: str
    status: str
    message: str = ""
    new_sha256: str | None = None
    content: bytes | None = None


def fetch_url(url: str) -> bytes:
    """Download an address and return its content.

    The request carries :data:`USER_AGENT`; each wait for the server (connecting, each read)
    lasts at most :data:`TIMEOUT_SECONDS`, the whole download has no time limit.

    Parameters
    ----------
    url : str
        The address (``http`` or ``https``) of a source.

    Returns
    -------
    bytes
        The body of the response.

    Raises
    ------
    urllib.error.URLError
        If the server cannot be reached or answers with an error status
        (:class:`urllib.error.HTTPError` is a subclass).
    TimeoutError
        If the server does not answer in time.
    """
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=TIMEOUT_SECONDS) as response:
        return response.read()


def check_source(source: Source, repo_root: Path, fetch: Fetcher = fetch_url) -> UpdateResult:
    """Download one source and compare it with the recorded checksum.

    A failed download is not raised but returned with status ``fehler``, so one unreachable
    server does not stop the check of the other sources.

    Parameters
    ----------
    source : ahv_model.sources.Source
        The source to check. If it cannot be fetched (see
        :attr:`ahv_model.sources.Source.is_fetchable`) it gets status ``übersprungen``.
    repo_root : pathlib.Path
        Root of the repository; ``source.file`` is relative to it.
    fetch : Fetcher, optional
        Function that downloads an address. The default is :func:`fetch_url`; tests pass a fake
        so that no network is needed.

    Returns
    -------
    UpdateResult
        The status (see the module docstring), a message, the checksum of the download and,
        for ``neu`` and ``geändert``, the downloaded content.
    """
    if not source.is_fetchable:
        reason = "Beispiel" if source.example else f"Art «{source.kind}» ohne Datei"
        return UpdateResult(source.id, "übersprungen", reason)
    assert source.url is not None and source.file is not None
    try:
        content = fetch(source.url)
    except Exception as error:  # network errors come in many types
        return UpdateResult(source.id, "fehler", f"{type(error).__name__}: {error}")
    new_sha = sha256_of(content)
    local = repo_root / source.file
    changed = source.sha256 is not None and new_sha != source.sha256
    if not local.is_file():
        if changed:
            message = "keine lokale Datei, und der Herausgeber liefert eine andere Fassung"
            return UpdateResult(source.id, "geändert", message, new_sha, content)
        return UpdateResult(source.id, "neu", "noch keine lokale Datei", new_sha, content)
    if changed:
        return UpdateResult(source.id, "geändert", "neue Prüfsumme", new_sha, content)
    if sha256_of_file(local) != new_sha:
        message = "lokale Datei weicht vom Original ab und wird wiederhergestellt"
        return UpdateResult(source.id, "geändert", message, new_sha, content)
    return UpdateResult(source.id, "unverändert", "", new_sha)


def check_all(
    registry: SourceRegistry,
    repo_root: Path,
    only: list[str] | None = None,
    fetch: Fetcher = fetch_url,
) -> list[UpdateResult]:
    """Check every source (or only the listed IDs) with :func:`check_source`.

    Parameters
    ----------
    registry : ahv_model.sources.SourceRegistry
        The source register.
    repo_root : pathlib.Path
        Root of the repository.
    only : list of str, optional
        IDs of the sources to check; ``None`` checks all. An ID that is not in the register
        gets the status ``fehler``, so a typing error does not pass unnoticed.
    fetch : Fetcher, optional
        Function that downloads an address; see :func:`check_source`.

    Returns
    -------
    list of UpdateResult
        One result per checked source, in the order of the register, then one per unknown ID.
    """
    selected = [s for s in registry.sources.values() if only is None or s.id in only]
    results = [check_source(source, repo_root, fetch) for source in selected]
    unknown = [source_id for source_id in only or [] if source_id not in registry]
    return results + [UpdateResult(i, "fehler", "unbekannte Quellen-ID") for i in unknown]


def apply_updates(
    results: list[UpdateResult],
    registry: SourceRegistry,
    sources_file: Path,
    repo_root: Path,
    today: dt.date | None = None,
) -> int:
    """Store new or changed files and update checksum and date in ``sources.yaml``.

    Only results with status ``neu`` or ``geändert`` are written (decisions Q-1.5 and Q-1.9).
    Each file goes to the path in the ``file`` field of its source, in ``data/raw/`` or in
    ``data/raw-local/``. Comments and order in ``sources.yaml`` are kept.

    Parameters
    ----------
    results : list of UpdateResult
        The results of :func:`check_all`.
    registry : ahv_model.sources.SourceRegistry
        The source register, to find the file of each source.
    sources_file : pathlib.Path
        The register file, ``data/sources.yaml``; it is rewritten if anything changed.
    repo_root : pathlib.Path
        Root of the repository; the paths in ``file`` are relative to it.
    today : datetime.date, optional
        The retrieval date to record; ``None`` takes the current date.

    Returns
    -------
    int
        Number of sources written; 0 if there was nothing to write.
    """
    changed = [r for r in results if r.status in ("neu", "geändert") and r.content is not None]
    if not changed:
        return 0
    yaml = YAML()  # round-trip mode keeps comments
    yaml.preserve_quotes = True
    yaml.width = 4096
    document: Any = yaml.load(sources_file.read_text(encoding="utf-8"))
    for result in changed:
        source = registry[result.source_id]
        assert source.file is not None and result.content is not None
        target = repo_root / source.file
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_bytes(result.content)
        entry = document["sources"][result.source_id]
        entry["sha256"] = result.new_sha256
        entry["retrieved"] = today or dt.date.today()
    with sources_file.open("w", encoding="utf-8", newline="\n") as handle:
        yaml.dump(document, handle)
    return len(changed)


def format_report(results: list[UpdateResult]) -> str:
    """Format the results as a short German report: one line per source and a summary.

    Parameters
    ----------
    results : list of UpdateResult
        The results of :func:`check_all`.

    Returns
    -------
    str
        One line ``<status> <source ID>  <message>`` per result, then a line
        ``Zusammenfassung: <count> <status>, …`` with the number of sources per status.
    """
    lines = [f"{r.status:<13} {r.source_id}  {r.message}".rstrip() for r in results]
    counts: dict[str, int] = {}
    for result in results:
        counts[result.status] = counts.get(result.status, 0) + 1
    summary = ", ".join(f"{count} {status}" for status, count in sorted(counts.items()))
    lines.append(f"Zusammenfassung: {summary or 'keine Quellen'}")
    return "\n".join(lines)
