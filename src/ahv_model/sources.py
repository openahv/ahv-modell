"""Register of sources (``data/sources.yaml``): schema, rules and file checks.

No number without origin (decision Q-1.7): every parameter names one or more
source IDs, and every source ID must be an entry in ``data/sources.yaml``. An entry says
who published what, where it can be found, when it was retrieved and, for downloaded
files, the SHA-256 checksum of the original file. The chapter «Datenquellen» of the
Methodenbericht (``docs/methodenbericht/datenquellen.qmd``) lists the register.

Kinds of sources (decision Q-1.4):

* ``dataset``: downloadable file (Excel, CSV, PX). URL, file, checksum, retrieval date and
  terms of use (``license``) are required, so ``ahv update-data`` can fetch it again and
  detect changes.
* ``publication``: report or web page (e.g. a PDF of the BSV). URL, retrieval date and terms
  of use are required; a local copy with checksum is optional.
* ``law``: legal text on Fedlex. URL, retrieval date, article (field ``table``) and terms of
  use are required.
* ``decision``: a decision of the catalog in ``docs/entscheidungen/`` (for assumptions that
  are not an official value). One source per decision: ID ``entscheid_c_2_1`` for decision
  C-2.1, title «Entscheid C-2.1: <title>», file = the page of its topic.
  :func:`check_decision_sources` checks this against the catalog.

Entries marked ``example: true`` only show the format: their address is on ``example.org``
(or ``.com``, ``.net``), real sources may not use these addresses, and no parameter may cite
an example.

Official sources (decision Q-1.2): ``official_publishers`` at the top of ``data/sources.yaml``
names each official publisher (the federal offices; for laws Fedlex; the EDI) with
the web domains it publishes on. A source of such a publisher must have its address on one of
these domains. A source counts as official if it is a dataset, publication or law of an
official publisher. A parameter of kind ``official`` needs an official source for every
value.

Attachments on ``newsd.admin.ch`` (decision Q-1.3) are accepted only from the BSV or the EDI.
Their ``retrieval`` names the press release they belong to, in one phrase: who issued it, its
date, its title in «…» and its address on admin.ch; for a press release of the Federal Council
also the office of the attachment.

Original files (decisions Q-1.5 and Q-1.6): a file that may be redistributed lies in
``data/raw/<id>/``; a file whose terms of use forbid it is marked ``redistributable: false``
and lies only locally in ``data/raw-local/<id>/`` (ignored by git); the same holds for an
original larger than 50 MB. :func:`check_files` (``uv run ahv check``) verifies that every
file exists and that its SHA-256 checksum matches the register, that every decision file
exists, that ``data/raw/`` holds no unregistered files and that git tracks no local-only file.
Nobody edits an original file by hand; ``uv run ahv update-data`` fetches or restores it (see
:mod:`ahv_model.data_update`).
"""

from __future__ import annotations

import datetime as dt
import hashlib
import re
import subprocess
import unicodedata
from enum import StrEnum
from pathlib import Path
from typing import Any, Literal, Self
from urllib.parse import urlsplit

from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

from ahv_model.decisions import Decision, code_of_source_id
from ahv_model.yaml_io import YamlError, read_yaml

ID_PATTERN = r"^[a-z][a-z0-9_]*$"
"""IDs are lower case, start with a letter and contain only letters, digits and ``_``."""

SHA256_PATTERN = r"^[0-9a-f]{64}$"
"""A SHA-256 checksum: 64 lower-case hexadecimal characters (decision Q-1.5)."""
URL_PATTERN = r"^https?://[^\s\\@]+$"
"""No spaces, no ``\\`` and no ``@``: browsers and Python would read a different host."""
DOMAIN_PATTERN = r"^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$"
"""A web domain of an official publisher, e.g. ``bfs.admin.ch`` (decision Q-1.2)."""
EXAMPLE_DOMAINS = ("example.org", "example.com", "example.net")
"""Domains reserved for examples (RFC 2606)."""

ATTACHMENT_SERVER = "newsd.admin.ch"
"""Server of the attachments to press releases of the whole federal administration.

Decision Q-1.3: a source there is only accepted as an attachment of the BSV or the EDI to a
press release of the BSV, the EDI or the Federal Council (on a matter of the EDI), and it
names that press release (issuer, date, title and its address on admin.ch). Only the BSV and
the EDI list the domain among their own (``official_publishers``), so an official source of
any other publisher cannot have its address there.
"""
ATTACHMENT_PUBLISHERS = ("BSV", "EDI")
"""The only publishers of a source on the attachment server (decision Q-1.3)."""
PRESS_RELEASE_DOMAIN = "admin.ch"
"""Domain of the press releases of the Federal Council, the departments and the offices."""
ISSUER_PATTERN = r"\bMedienmitteilung des (BSV|EDI|Bundesrates|Bundesrats)\b"
"""Who issued the press release of an attachment (decision Q-1.3).

The date, the title and the address follow it in this order, in one phrase:
``Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.admin.ch/…``.
"""
DATE_AFTER_ISSUER = r"\s+vom\s+(\d{1,2})\.(\d{1,2})\.(\d{4})\b"
"""The date right after the issuer: ``vom 16.9.2024`` or ``vom 16.09.2024``."""
TITLE_AFTER_DATE = r"\s+«([^»]*)»"
"""The title in guillemets right after the date."""
ADDRESS_AFTER_TITLE = r"[\s,;(]*(https?://\S+)"
"""The address right after the title, after a comma or in parentheses.

It runs to the next space, so that a ``\\`` or an ``@`` in it stays visible to
:func:`is_press_release_address`.
"""
TRAILING_MARKS = ".,;:)»"
"""Punctuation that may close the sentence after the address and is not part of it."""
ATTACHMENT_OFFICE_PATTERN = (
    r"\bBeilage des (?:EDI|BSV)\b[^«»]*?\bzur Medienmitteilung des Bundesrat(?:e)?s\b"
)
"""The office of an attachment to a press release of the Federal Council (decision Q-1.3).

It stands in the same phrase: ``Beilage des EDI (…) zur Medienmitteilung des Bundesrates``.
"""

RAW_DIR = "data/raw/"
"""Original files that may be redistributed (in the repository; decisions Q-1.5 and Q-1.6)."""
RAW_LOCAL_DIR = "data/raw-local/"
"""Original files whose terms of use forbid redistribution (only local, ignored by git)."""
DECISIONS_DIR = "docs/entscheidungen/"
"""Folder of the decision catalog, relative to the root of the repository."""
DECISION_FILE_PATTERN = r"^docs/entscheidungen/[GQABCDLV]-\d+-[a-z0-9-]+\.md$"
"""A decision is cited with the page of its topic in the catalog (:mod:`ahv_model.decisions`)."""
IGNORED_FILES = {"README.md", ".gitkeep", ".DS_Store", "Thumbs.db", "desktop.ini"}
"""Files in ``data/raw/`` that are not original data."""


class SourceKind(StrEnum):
    """What kind of document a source is (decision Q-1.4).

    ``DATASET`` is a downloadable file, ``PUBLICATION`` a report or web page, ``LAW`` a legal
    text and ``DECISION`` a decision of the catalog (used for assumptions).
    """

    DATASET = "dataset"
    PUBLICATION = "publication"
    LAW = "law"
    DECISION = "decision"


class Rhythm(StrEnum):
    """How often the publisher issues a new edition of a source (decision Q-1.10).

    ``YEARLY`` is also the value for a source without a stated rhythm: «jährlich, Termin offen».
    """

    YEARLY = "jährlich"
    BIENNIAL = "alle zwei Jahre"
    FIVE_YEARLY = "alle fünf Jahre"


NEXT_PATTERN = r"^\d{4}-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?$"
"""Expected date of the next edition: ``JJJJ-MM`` or ``JJJJ-MM-TT`` (decision Q-1.10)."""


class Calendar(BaseModel):
    """When the publisher issues the next edition of a source, with proof (decision Q-1.10).

    Without this block a source counts as «jährlich, Termin offen». A stated rhythm other than
    yearly, or a date, needs the proof: a sentence from the announcement of the office and the
    address where it stands.

    Attributes
    ----------
    rhythm : Rhythm
        How often a new edition appears.
    next : str or None
        Expected month (``JJJJ-MM``) or day (``JJJJ-MM-TT``) of the next edition; ``None`` if the
        office names no date.
    evidence : str or None
        What the office announced, in one sentence, with the page it stands on.
    evidence_url : str or None
        Address of the announcement (``http`` or ``https``).
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    rhythm: Rhythm = Field(
        default=Rhythm.YEARLY, description="Rhythmus: jährlich, alle zwei Jahre, alle fünf Jahre."
    )
    next: str | None = Field(
        default=None,
        pattern=NEXT_PATTERN,
        description="Nächster erwarteter Termin, `JJJJ-MM` oder `JJJJ-MM-TT`; fehlt, wenn offen.",
    )
    evidence: str | None = Field(
        default=None, description="Beleg: was das Amt angekündigt hat, in einem Satz."
    )
    evidence_url: str | None = Field(
        default=None, pattern=URL_PATTERN, description="Adresse der Ankündigung des Amts."
    )

    @field_validator("next", mode="before")
    @classmethod
    def _date_as_text(cls, value: Any) -> Any:
        """Take a full date written without quotes in YAML as text (``2027-07-15``)."""
        return value.isoformat() if isinstance(value, dt.date) else value

    @model_validator(mode="after")
    def _evidence_for_every_statement(self) -> Self:
        """Require the proof for a rhythm other than yearly and for every date."""
        needs_proof = self.rhythm != Rhythm.YEARLY or self.next is not None
        has_proof = bool(self.evidence and self.evidence.strip()) and self.evidence_url is not None
        if needs_proof and not has_proof:
            raise ValueError(
                "Rhythmus oder Termin ohne Beleg: «evidence» (Satz aus der Ankündigung des Amts) "
                "und «evidence_url» angeben, sonst gilt «jährlich, Termin offen»"
            )
        if not needs_proof and (self.evidence or self.evidence_url):
            raise ValueError("Beleg ohne Angabe: «jährlich, Termin offen» braucht keinen Beleg")
        return self

    @property
    def label(self) -> str:
        """The calendar in one phrase, e.g. «jährlich, nächster Termin 2027-07»."""
        return f"{self.rhythm.value}, " + (
            f"nächster Termin {self.next}" if self.next else "Termin offen"
        )


OFFICIAL_KINDS = (SourceKind.DATASET, SourceKind.PUBLICATION, SourceKind.LAW)
"""Kinds that can be official; a source of kind ``decision`` never is (decision Q-1.2)."""


class SourceError(ValueError):
    """Raised when ``data/sources.yaml`` is invalid.

    The message lists every problem, one per line.
    """


def host_of(url: str | None) -> str:
    """Return the lower-case host of a URL, without port and trailing dot.

    Parameters
    ----------
    url : str or None
        The address. ``None`` or an empty string means there is none.

    Returns
    -------
    str
        The host, e.g. ``"www.bfs.admin.ch"``; the empty string if there is none.

    Raises
    ------
    ValueError
        If the address cannot be split (for example an unclosed IPv6 literal such as
        ``http://[::1``).
    """
    if not url:
        return ""
    return (urlsplit(url).hostname or "").lower().rstrip(".")


def is_date(day: str, month: str, year: str) -> bool:
    """Check that three text parts make a real calendar date (no 31 February).

    Parameters
    ----------
    day : str
        Day of the month as digits (``"16"`` or ``"6"``).
    month : str
        Month as digits (``"9"`` or ``"09"``).
    year : str
        Four-digit year as digits.

    Returns
    -------
    bool
        True if the parts name an existing date; False if one is not a number or the date does
        not exist.
    """
    try:
        dt.date(int(year), int(month), int(day))
    except ValueError:
        return False
    return True


def is_press_release_address(address: str) -> bool:
    """Check that an address is a press release address (decision Q-1.3).

    The press release of an attachment stands on ``admin.ch``, the site of the Federal
    Council, and not on the attachment server ``newsd.admin.ch``, which holds only the
    attachments.

    Parameters
    ----------
    address : str
        The address from the ``retrieval`` field; dots at its end are ignored.

    Returns
    -------
    bool
        True for a valid ``http(s)`` address on ``admin.ch`` outside ``newsd.admin.ch``.
    """
    address = address.rstrip(".")
    if not re.fullmatch(URL_PATTERN, address):
        return False
    try:
        host = host_of(address)
    except ValueError:
        return False
    return on_domain(host, PRESS_RELEASE_DOMAIN) and not on_domain(host, ATTACHMENT_SERVER)


def _missing_after_issuer(rest: str) -> list[str]:
    """List what the phrase of a press release lacks after its issuer: date, title, address.

    Each part must follow the one before (:data:`DATE_AFTER_ISSUER`, :data:`TITLE_AFTER_DATE`,
    :data:`ADDRESS_AFTER_TITLE`); a missing part is reported, and the next one is looked for
    where the missing one would have ended (decision Q-1.3).

    Parameters
    ----------
    rest : str
        The text of ``retrieval`` right after the issuer («Medienmitteilung des BSV»).

    Returns
    -------
    list of str
        One German description per missing part; empty if the phrase is complete.
    """
    missing = []
    date = re.match(DATE_AFTER_ISSUER, rest)
    if date is None or not is_date(*date.groups()):
        missing.append(
            "ein gültiges Datum direkt nach der Medienmitteilung («vom T.M.JJJJ» oder "
            "«vom TT.MM.JJJJ») in «retrieval»"
        )
    if date is not None:
        rest = rest[date.end() :]
    title = re.match(TITLE_AFTER_DATE, rest)
    if title is None or not re.search(r"\w\w\w", title.group(1)):
        missing.append("der Titel der Medienmitteilung in «…» nach dem Datum in «retrieval»")
    if title is not None:
        rest = rest[title.end() :]
    address = re.match(ADDRESS_AFTER_TITLE, rest)
    if address is None or not is_press_release_address(address.group(1).rstrip(TRAILING_MARKS)):
        missing.append(
            f"die Adresse der Medienmitteilung auf {PRESS_RELEASE_DOMAIN}, nicht auf "
            f"{ATTACHMENT_SERVER}, nach dem Titel in «retrieval»"
        )
    return missing


def on_domain(host: str, domain: str) -> bool:
    """Check that a host is a domain or one of its subdomains (``www.bfs.admin.ch``).

    Parameters
    ----------
    host : str
        Lower-case host, e.g. from :func:`host_of`.
    domain : str
        Lower-case domain, e.g. ``"bfs.admin.ch"``.

    Returns
    -------
    bool
        True if ``host`` is ``domain`` or ends in ``.`` plus ``domain``. A host that only
        ends in the same letters (``evilbfs.admin.ch``) does not match.
    """
    return host == domain or host.endswith("." + domain)


class Source(BaseModel):
    """One entry of the source register (decision Q-1.4).

    The field descriptions (in German) are the schema of ``data/sources.yaml``. The checks
    after the fields enforce which fields each kind needs, where original files lie and how an
    attachment on ``newsd.admin.ch`` is documented. The object is immutable.

    Attributes
    ----------
    id : str
        Short name of the source, e.g. ``bfs_scenarios_2025``; the key of the entry in the
        YAML file. Lower case, starts with a letter (:data:`ID_PATTERN`).
    title : str
        Title as the publisher uses it.
    publisher : str
        The issuing body, e.g. ``BFS``. A source counts as official only if the publisher is
        in ``official_publishers`` and the address lies on one of its domains (decision Q-1.2).
    kind : SourceKind
        Kind of the document (decision Q-1.4).
    url : str or None
        Address at the publisher (``http`` or ``https``, :data:`URL_PATTERN`).
    table : str or None
        Table, sheet, section or, for a law, the article within the source.
    retrieved : datetime.date or None
        Date of retrieval (for a law: the version in force). Not later than tomorrow.
    file : str or None
        Path of the original file relative to the repository root, ``data/raw/<id>/<file>``
        or ``data/raw-local/<id>/<file>`` (decision Q-1.5); for a decision, the page of its
        topic.
    sha256 : str or None
        SHA-256 checksum of the original file, 64 lower-case hexadecimal characters.
    license : str or None
        Terms of use of the source (decision Q-1.6).
    redistributable : bool
        Whether the original file may lie in the repository. ``False`` if the terms of use
        forbid it; then the file lies only in ``data/raw-local/`` and ``retrieval`` says how
        to fetch it (decisions Q-1.5 and Q-1.6).
    retrieval : str or None
        How to fetch the original file if it does not lie in the repository. For an
        attachment on ``newsd.admin.ch`` it names the press release (decision Q-1.3).
    example : bool
        True for an entry that only shows the format; its address is on ``example.org``.
    calendar : Calendar or None
        Rhythm and next expected date of the publisher, with proof (decision Q-1.10). ``None``
        means «jährlich, Termin offen». Not allowed for a decision or an example.
    notes : str or None
        Remarks, e.g. limits of the source.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    id: str = Field(
        pattern=ID_PATTERN, description="Kurzname der Quelle, z. B. `bfs_scenarios_2025`."
    )
    title: str = Field(min_length=1, description="Titel, wie ihn der Herausgeber verwendet.")
    publisher: str = Field(min_length=1, description="Herausgeber, z. B. BFS, BSV, ZAS.")
    kind: SourceKind = Field(description="Art: dataset, publication, law oder decision.")
    url: str | None = Field(
        default=None, pattern=URL_PATTERN, description="Adresse beim Herausgeber."
    )
    table: str | None = Field(
        default=None,
        description="Tabelle, Blatt, Abschnitt oder Gesetzesartikel innerhalb der Quelle.",
    )
    retrieved: dt.date | None = Field(default=None, description="Abrufdatum (bei Gesetzen: Stand).")
    file: str | None = Field(
        default=None, description="Pfad der Originaldatei im Repo, z. B. `data/raw/<id>/<datei>`."
    )
    sha256: str | None = Field(
        default=None, pattern=SHA256_PATTERN, description="SHA-256-Prüfsumme der Originaldatei."
    )
    license: str | None = Field(default=None, description="Nutzungsbedingungen der Quelle.")
    redistributable: bool = Field(
        default=True,
        description="Darf die Originaldatei im Repo liegen? `false`: Die Lizenz erlaubt keine "
        "Weitergabe, die Datei liegt nur lokal in `data/raw-local/` und kommt mit "
        "`uv run ahv update-data`.",
    )
    retrieval: str | None = Field(
        default=None,
        description="Ladeanleitung: wie man die Originaldatei holt, wenn sie nicht im Repo liegt "
        "(Pflicht bei `redistributable: false`). Nach dem Laden prüft `ahv check` die Prüfsumme. "
        "Bei einer Beilage auf newsd.admin.ch nennt sie die Medienmitteilung in einem Satz: "
        "«Medienmitteilung des BSV vom 16.09.2024 «Titel», https://www.admin.ch/…» (Herausgeber "
        "BSV, EDI oder Bundesrat), beim Bundesrat «Beilage des EDI … zur Medienmitteilung des "
        "Bundesrates vom …» (Entscheid Q-1.3).",
    )
    example: bool = Field(default=False, description="`true` markiert einen Beispiel-Eintrag.")
    calendar: Calendar | None = Field(
        default=None,
        description="Kalender: Rhythmus und nächster erwarteter Termin, je mit Beleg aus der "
        "Ankündigung des Amts (Entscheid Q-1.10). Fehlt er, gilt «jährlich, Termin offen».",
    )
    notes: str | None = Field(
        default=None, description="Hinweise, z. B. Einschränkungen der Quelle."
    )

    @field_validator("title", "license", "table", "notes", "retrieval", mode="after")
    @classmethod
    def _not_blank(cls, value: str | None) -> str | None:
        """Reject a text field that holds only white space."""
        if value is not None and not value.strip():
            raise ValueError("darf nicht leer sein")
        return value

    @field_validator("retrieved", mode="after")
    @classmethod
    def _not_in_future(cls, value: dt.date | None) -> dt.date | None:
        """Reject a retrieval date after tomorrow."""
        # One day of slack: the CI runs in UTC, an entry made after midnight Swiss time is
        # still «yesterday» there.
        if value is not None and value > dt.date.today() + dt.timedelta(days=1):
            raise ValueError(f"Abrufdatum {value} liegt in der Zukunft")
        return value

    @field_validator("sha256", mode="before")
    @classmethod
    def _lower_case_checksum(cls, value: Any) -> Any:
        """Strip and lower-case a checksum before the pattern is checked."""
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("publisher", mode="after")
    @classmethod
    def _clean_publisher(cls, value: str) -> str:
        """Normalise the publisher name (Unicode NFKC, single spaces) and reject an empty one."""
        cleaned = " ".join(unicodedata.normalize("NFKC", value).split())
        if not cleaned:
            raise ValueError("«publisher» ist leer")
        return cleaned

    @model_validator(mode="after")
    def _check_fields_required_by_kind(self) -> Self:
        """Check the fields each kind needs, the examples, the file and the attachment rules.

        The required fields follow decision Q-1.4, the file rules decisions Q-1.5 and Q-1.6,
        the rules for an attachment on ``newsd.admin.ch`` decision Q-1.3 and the rules for
        examples the module docstring.
        """
        required: dict[SourceKind, tuple[str, ...]] = {
            SourceKind.DATASET: ("url", "retrieved", "file", "sha256", "license"),
            SourceKind.PUBLICATION: ("url", "retrieved", "license"),
            SourceKind.LAW: ("url", "retrieved", "table", "license"),
            SourceKind.DECISION: ("file",),
        }
        missing = [name for name in required[self.kind] if getattr(self, name) is None]
        if missing:
            raise ValueError(f"Art «{self.kind}» verlangt die Felder: {', '.join(missing)}")
        if (self.file is None) != (self.sha256 is None) and self.kind != SourceKind.DECISION:
            raise ValueError("«file» und «sha256» gehören zusammen: beide angeben oder keines")
        example_host = any(on_domain(host_of(self.url), d) for d in EXAMPLE_DOMAINS)
        if self.example and self.url is not None and not example_host:
            raise ValueError("Ein Beispiel-Eintrag hat seine Adresse auf example.org")
        if not self.example and example_host:
            raise ValueError("Adressen auf example.org sind Beispielen vorbehalten")
        if self.calendar is not None and (self.kind == SourceKind.DECISION or self.example):
            raise ValueError("Ein Entscheid oder Beispiel hat keinen Kalender")
        if (
            self.calendar is not None
            and self.calendar.next is not None
            and self.retrieved is not None
            and self.calendar.next[:7] < self.retrieved.isoformat()[:7]
        ):
            raise ValueError("Der nächste Termin liegt vor dem Abrufdatum der Quelle")
        if self.file is not None:
            self._check_file_location(self.file)
        elif not self.redistributable:
            raise ValueError("«redistributable: false» gilt nur für eine Quelle mit Datei")
        if not self.redistributable and self.retrieval is None:
            raise ValueError(
                "Datei ohne Erlaubnis zur Weitergabe: «retrieval» (Ladeanleitung) angeben, damit "
                "andere die Datei holen und ihre Prüfsumme prüfen können"
            )
        if on_domain(host_of(self.url), ATTACHMENT_SERVER):
            missing = self._missing_for_attachment()
            if missing:
                raise ValueError(
                    f"Eine Quelle auf {ATTACHMENT_SERVER} ist eine Beilage des BSV oder des EDI "
                    "zu einer Medienmitteilung (Entscheid Q-1.3). Es fehlt: " + "; ".join(missing)
                )
        return self

    def _missing_for_attachment(self) -> list[str]:
        """List what a source on the attachment server lacks (decision Q-1.3).

        The publisher is the BSV or the EDI, and ``retrieval`` names the press release in one
        phrase: who issued it («Medienmitteilung des BSV», «des EDI» or «des Bundesrates»), then
        its date («vom T.M.JJJJ» or «vom TT.MM.JJJJ», a real date), its title in «…» and its
        address on admin.ch outside the attachment server. A press release of the Federal
        Council counts when the attachment itself is of the EDI or the BSV («Beilage des EDI …
        zur Medienmitteilung des Bundesrates»). Whether the names are true, the code cannot
        see; the person entering the source checks it on the page and on the title page of the
        attachment.

        Returns
        -------
        list of str
            One German description per missing or wrong part; empty if the source is
            documented completely.
        """
        text = self.retrieval or ""
        missing = []
        if self.publisher not in ATTACHMENT_PUBLISHERS:
            missing.append(
                f"Herausgeber {' oder '.join(ATTACHMENT_PUBLISHERS)} (nicht «{self.publisher}»)"
            )
        issuer = re.search(ISSUER_PATTERN, text)
        if issuer is None:
            missing.append(
                "wer die Medienmitteilung herausgab («Medienmitteilung des BSV», «des EDI» oder "
                "«des Bundesrates», gefolgt von «vom <Datum> «<Titel>», <Adresse>») in «retrieval»"
            )
            return missing
        offices = re.finditer(ATTACHMENT_OFFICE_PATTERN, text)
        if issuer.group(1).startswith("Bundesrat") and not any(
            office.end() == issuer.end() for office in offices
        ):
            missing.append(
                "bei einer Medienmitteilung des Bundesrates das Amt der Beilage («Beilage des EDI» "
                "oder «Beilage des BSV» zur Medienmitteilung des Bundesrates) in «retrieval»"
            )
        return missing + _missing_after_issuer(text[issuer.end() :])

    @property
    def calendar_or_default(self) -> Calendar:
        """The calendar of the source; «jährlich, Termin offen» if the entry has none."""
        return self.calendar or Calendar()

    @property
    def has_original(self) -> bool:
        """True if the original file is registered with its SHA-256 checksum (decision Q-1.5)."""
        return self.file is not None and self.sha256 is not None

    def _check_file_location(self, file: str) -> None:
        """Check the path of ``file``: a plain relative path with ``/`` in a fixed folder.

        An original file lies in ``data/raw/<id>/`` if it may be redistributed and in
        ``data/raw-local/<id>/`` if not (decisions Q-1.5 and Q-1.6). The file of a decision is
        the page of its topic in ``docs/entscheidungen/`` and always lies in the repository.

        Parameters
        ----------
        file : str
            The value of the field ``file``.

        Raises
        ------
        ValueError
            If the path is not a plain relative path, or lies in the wrong folder for the kind
            and for ``redistributable``.
        """
        parts = file.split("/")
        if (
            "\\" in file
            or file.startswith("/")
            or ":" in file
            or any(part in ("", ".", "..") for part in parts)
            or any(part != part.strip() or part.endswith(".") for part in parts)
            or file != unicodedata.normalize("NFC", file)
        ):
            raise ValueError(
                f"«file» «{file}»: einfacher relativer Pfad mit «/» verlangt "
                "(ohne «.», «..», Leerzeichen oder Punkt am Ende eines Teils)"
            )
        if self.kind == SourceKind.DECISION:
            if not re.fullmatch(DECISION_FILE_PATTERN, file):
                raise ValueError(
                    f"Ein Entscheid liegt auf der Seite seines Überthemas «{DECISIONS_DIR}"
                    f"X-n-titel.md», nicht «{file}»"
                )
            if not self.redistributable:
                raise ValueError("Ein Entscheid ist immer im Repo («redistributable» weglassen)")
            return
        folder = (RAW_DIR if self.redistributable else RAW_LOCAL_DIR) + self.id + "/"
        if not file.startswith(folder):
            raise ValueError(
                f"Originaldatei «{file}» gehört nach «{folder}…» "
                f"(redistributable: {str(self.redistributable).lower()})"
            )

    @property
    def is_fetchable(self) -> bool:
        """True if ``ahv update-data`` can download this source again (decision Q-1.9).

        That needs an address and a file, and the entry must not be an example.
        """
        return not self.example and self.url is not None and self.file is not None


class SourceRegistry(BaseModel):
    """All sources, keyed by ID (content of ``data/sources.yaml``).

    The register also checks that each source of an official publisher has its address on one
    of the publisher's domains (decision Q-1.2). The object is immutable and behaves like a
    read-only mapping: ``source_id in registry`` and ``registry[source_id]``.

    Attributes
    ----------
    schema_version : int
        Version of the file format; only ``1`` exists.
    official_publishers : dict of str to list of str
        Each official publisher with the web domains it publishes on (decision Q-1.2).
        Changes only by decision.
    sources : dict of str to Source
        The entries, keyed by their ID.
    """

    model_config = ConfigDict(extra="forbid", frozen=True)

    schema_version: Literal[1]
    official_publishers: dict[str, list[str]] = Field(
        min_length=1,
        description="Amtliche Herausgeber und die Web-Domains, auf denen sie publizieren "
        "(Gesetze: Fedlex; Entscheid Q-1.2). Ändern nur per Entscheid.",
    )
    sources: dict[str, Source]

    @field_validator("official_publishers", mode="after")
    @classmethod
    def _check_publishers(cls, value: dict[str, list[str]]) -> dict[str, list[str]]:
        """Check that each publisher has well-formed domains and none is an example domain."""
        for publisher, domains in value.items():
            if not publisher or publisher != " ".join(publisher.split()):
                raise ValueError(f"Herausgeber «{publisher}»: leer oder mit Leerzeichen")
            if not domains or any(not re.fullmatch(DOMAIN_PATTERN, d) for d in domains):
                raise ValueError(f"Herausgeber «{publisher}»: Domains fehlen oder ungültig")
            if any(on_domain(e, d) or on_domain(d, e) for d in domains for e in EXAMPLE_DOMAINS):
                raise ValueError(f"Herausgeber «{publisher}»: example.org ist nicht amtlich")
        return value

    @model_validator(mode="after")
    def _check_official_addresses(self) -> Self:
        """Check that a source of an official publisher lies on its domains (decision Q-1.2)."""
        problems = []
        for source in self.sources.values():
            domains = self.official_publishers.get(source.publisher)
            if domains is None or source.example or source.kind not in OFFICIAL_KINDS:
                continue
            if not any(on_domain(host_of(source.url), d) for d in domains):
                problems.append(
                    f"Quelle «{source.id}»: Herausgeber «{source.publisher}» publiziert auf "
                    f"{', '.join(domains)}, die Adresse «{source.url}» liegt nicht dort"
                )
        if problems:
            raise ValueError("; ".join(problems))
        return self

    def __contains__(self, source_id: object) -> bool:
        """True if ``source_id`` is the ID of a source in the register."""
        return source_id in self.sources

    def __getitem__(self, source_id: str) -> Source:
        """Return the source with this ID; raises ``KeyError`` if there is none."""
        return self.sources[source_id]

    def is_official(self, source: Source) -> bool:
        """Check whether a source counts as official (decision Q-1.2).

        Official is a dataset, publication or law (not an example, not a decision) of an
        official publisher with its address on one of the publisher's domains.

        Parameters
        ----------
        source : Source
            An entry of this register.

        Returns
        -------
        bool
            True if the source is official. Whether it can carry a value also depends on its
            original file (see :func:`ahv_model.parameters.carries_official_value`).
        """
        domains = self.official_publishers.get(source.publisher)
        return (
            not source.example
            and source.kind in OFFICIAL_KINDS
            and domains is not None
            and any(on_domain(host_of(source.url), d) for d in domains)
        )


def load_sources(path: Path) -> SourceRegistry:
    """Load and check the source register.

    The ID of each entry is its key in the YAML file. Every entry is validated as a
    :class:`Source`, then the register as a whole as a :class:`SourceRegistry`.

    Parameters
    ----------
    path : pathlib.Path
        The register file, usually ``data/sources.yaml``.

    Returns
    -------
    SourceRegistry
        The validated register.

    Raises
    ------
    SourceError
        If the file cannot be read or an entry is incomplete or malformed. The message lists
        all problems.
    """
    try:
        raw = read_yaml(path)
    except YamlError as error:
        raise SourceError(f"{path}: {error}") from error
    if not isinstance(raw, dict):
        raise SourceError(f"{path}: erwartet eine Zuordnung mit «schema_version» und «sources»")
    entries = raw.get("sources") or {}
    if not isinstance(entries, dict):
        raise SourceError(f"{path}: «sources» muss eine Zuordnung ID → Eintrag sein")

    problems: list[str] = []
    sources: dict[str, Source] = {}
    for source_id, entry in entries.items():
        if entry is not None and not isinstance(entry, dict):
            problems.append(f"  - Quelle «{source_id}»: erwartet eine Zuordnung (Feld: Wert)")
            continue
        try:
            sources[source_id] = Source.model_validate({**(entry or {}), "id": source_id})
        except ValidationError as error:
            problems.extend(_describe(f"Quelle «{source_id}»", error))
    if problems:
        raise SourceError(f"{path}:\n" + "\n".join(problems))
    try:
        return SourceRegistry.model_validate(
            {
                "schema_version": raw.get("schema_version"),
                "official_publishers": raw.get("official_publishers"),
                "sources": sources,
            }
        )
    except ValidationError as error:
        raise SourceError(f"{path}:\n" + "\n".join(_describe("Kopf", error))) from error


def sha256_of(content: bytes) -> str:
    """Compute the SHA-256 checksum of some bytes (decision Q-1.5).

    Parameters
    ----------
    content : bytes
        The content, e.g. a downloaded file.

    Returns
    -------
    str
        The checksum as 64 lower-case hexadecimal characters.
    """
    return hashlib.sha256(content).hexdigest()


def sha256_of_file(path: Path) -> str:
    """Compute the SHA-256 checksum of a file, read in blocks of 1 MiB (decision Q-1.5).

    Parameters
    ----------
    path : pathlib.Path
        The file.

    Returns
    -------
    str
        The checksum as 64 lower-case hexadecimal characters.

    Raises
    ------
    OSError
        If the file cannot be opened or read.
    """
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def check_files(registry: SourceRegistry, repo_root: Path) -> tuple[list[str], list[str]]:
    """Check the original files of all sources (``uv run ahv check``).

    * Every file of a non-example source exists, and its SHA-256 checksum matches
      (decision Q-1.5).
    * Files that may not be redistributed (``data/raw-local/``) may be missing; then a note
      (decision Q-1.6).
    * Every decision file exists.
    * Every file in ``data/raw/`` (except ``README.md`` and system files) belongs to a
      non-example source.
    * Git tracks no file in ``data/raw-local/`` (checked if git is available).

    Parameters
    ----------
    registry : SourceRegistry
        The source register.
    repo_root : pathlib.Path
        Root of the repository; the paths in ``file`` are relative to it.

    Returns
    -------
    problems : list of str
        German lines, one per problem; any problem makes the check fail.
    notes : list of str
        German lines that are only shown, e.g. a local-only file that is not on this computer.
    """
    problems: list[str] = []
    notes: list[str] = []
    registered: set[str] = set()
    for source in registry.sources.values():
        if source.file is None or source.example:
            continue
        registered.add(source.file)
        path = repo_root / source.file
        if not path.is_file():
            if source.kind == SourceKind.DECISION:
                problems.append(f"  - Quelle «{source.id}»: Entscheid «{source.file}» fehlt")
            elif source.redistributable:
                problems.append(
                    f"  - Quelle «{source.id}»: Originaldatei «{source.file}» fehlt "
                    f"(holen mit «uv run ahv update-data --only {source.id} --apply»)"
                )
            else:
                notes.append(
                    f"  - Quelle «{source.id}»: Datei nur lokal (keine Weitergabe erlaubt) und "
                    f"hier nicht vorhanden; holen mit «uv run ahv update-data --only {source.id} "
                    "--apply»"
                )
            continue
        if source.sha256 is not None and sha256_of_file(path) != source.sha256:
            problems.append(
                f"  - Quelle «{source.id}»: Prüfsumme von «{source.file}» stimmt nicht mit "
                "data/sources.yaml überein. Rohdaten nie von Hand ändern; die Originaldatei "
                f"stellt «uv run ahv update-data --only {source.id} --apply» wieder her"
            )
    raw_dir = repo_root / RAW_DIR
    if raw_dir.is_dir():
        for path in sorted(p for p in raw_dir.rglob("*") if p.is_file()):
            relative = path.relative_to(repo_root).as_posix()
            if path.name not in IGNORED_FILES and relative not in registered:
                problems.append(f"  - Datei «{relative}» gehört zu keiner Quelle in sources.yaml")
    for tracked in git_tracked(repo_root, RAW_LOCAL_DIR):
        problems.append(
            f"  - «{tracked}» ist im Repo, liegt aber in {RAW_LOCAL_DIR} (keine Weitergabe "
            "erlaubt). Mit «git rm --cached» aus dem Repo nehmen"
        )
    return problems, notes


def check_decision_sources(registry: SourceRegistry, catalog: dict[str, Decision]) -> list[str]:
    """Check every source of kind ``decision`` against the catalog (``uv run ahv check``).

    The ID names the code (``entscheid_c_2_1`` for C-2.1), the code stands in the catalog, the
    file is the page of its topic and the title is «Entscheid C-2.1: <title in the catalog>»
    (decision Q-1.4).

    Parameters
    ----------
    registry : SourceRegistry
        The source register.
    catalog : dict of str to ahv_model.decisions.Decision
        The decision catalog by code, e.g. ``"C-2.1"``.

    Returns
    -------
    list of str
        One problem line per source that does not match; empty if all match.
    """
    problems = []
    for source in registry.sources.values():
        if source.kind != SourceKind.DECISION or source.example:
            continue
        code = code_of_source_id(source.id)
        if code is None:
            problems.append(
                f"  - Quelle «{source.id}»: Die ID eines Entscheids heisst "
                "«entscheid_<teil>_<n>_<m>», z. B. «entscheid_c_2_1» für Entscheid C-2.1"
            )
            continue
        decision = catalog.get(code)
        if decision is None:
            problems.append(f"  - Quelle «{source.id}»: Entscheid {code} steht nicht im Katalog")
            continue
        if source.file != decision.page:
            problems.append(
                f"  - Quelle «{source.id}»: Entscheid {code} steht auf «{decision.page}», "
                f"nicht «{source.file}»"
            )
        title = f"Entscheid {code}: {decision.title}"
        if source.title != title:
            problems.append(f"  - Quelle «{source.id}»: Titel muss «{title}» heissen")
    return problems


def git_tracked(repo_root: Path, folder: str) -> list[str]:
    """List the files under a folder that git tracks (decision Q-1.6).

    Used to make sure that no file whose terms of use forbid redistribution is in the
    repository.

    Parameters
    ----------
    repo_root : pathlib.Path
        Root of the repository.
    folder : str
        Folder relative to ``repo_root``, e.g. ``"data/raw-local/"``.

    Returns
    -------
    list of str
        Paths relative to ``repo_root``, separated by ``/``. Empty if nothing is tracked, if
        git is not available or if ``git ls-files`` fails.
    """
    try:
        result = subprocess.run(
            ["git", "-C", str(repo_root), "ls-files", "-z", "--", folder],
            capture_output=True,
            timeout=30,
            check=False,
        )
    except (OSError, subprocess.SubprocessError):
        return []
    if result.returncode != 0:
        return []
    return [name for name in result.stdout.decode("utf-8", "replace").split("\0") if name]


def _describe(context: str, error: ValidationError) -> list[str]:
    """Turn a pydantic error into short German lines: ``context, field: message``.

    Parameters
    ----------
    context : str
        What was validated, e.g. ``"Quelle «bfs_x»"``.
    error : pydantic.ValidationError
        The error; each of its items becomes one line.

    Returns
    -------
    list of str
        One line per item, starting with two spaces and a dash.
    """
    lines = []
    for item in error.errors():
        location = ".".join(str(part) for part in item["loc"])
        where = f"{context}, Feld «{location}»" if location else context
        message = item["msg"].removeprefix("Value error, ")
        lines.append(f"  - {where}: {message}")
    return lines
