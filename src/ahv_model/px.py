"""Reader for PC-Axis files (``.px``), the format of the data cubes of the BFS (STAT-TAB).

:func:`read_px` reads a file into a :class:`PxTable`: the dimensions with their values and one
number for every combination of values. The reader only reads. The original files in
``data/raw/`` stay as they are, identified by their checksum (decision Q-1.5). A file that
cannot be read or does not hold what it promises raises :class:`PxError`; the message is in
German and starts with the file name.

A file has a header and a data part.

**Header.** A list of entries ``KEY=value;``, ``KEY("sub key")=value;`` and, for the other
languages of the file, ``KEY[fr]=value;`` or ``KEY[fr]("sub key")=value;``. Only the default
language (the entries without a language code) is read. A value is a list of texts in double
quotes, separated by commas, or a number or a bare word (``DECIMALS=0;``). A long text may be
split into several pieces that follow each other, separated only by blanks or line breaks
(``"abc" "def"`` is the text ``abcdef``); a comma starts the next element of the list. A semicolon
or a comma inside the quotes belongs to the text. Therefore the header is read character by
character and not cut at the next semicolon.

**Dimensions.** ``STUB`` and ``HEADING`` name the dimensions (first those of ``STUB``, then those
of ``HEADING``). ``VALUES("dimension")`` lists the values of each dimension in their order.

**Data.** After ``DATA=`` the numbers follow up to the final semicolon, separated by white
space. The last dimension runs fastest (C order over the ``STUB`` dimensions, then the
``HEADING`` dimensions). Missing values are written ``"."``, ``".."``, ``"..."``, ``"...."`` or
``"-"`` (with the quotes) and become ``NaN``.

**Encoding.** The header does not tell the truth in every file (a BFS cube may call itself
``ANSI`` and ``iso-8859-15`` and still be UTF-8). The rules, in this order:

1. A file that starts with the UTF-8 byte order mark is UTF-8 (the mark is dropped).
2. Otherwise ``CODEPAGE`` of the header names the encoding.
3. Otherwise ``CHARSET="ANSI"`` (or no entry at all) means Windows-1252.

A file that cannot be decoded with the encoding found is rejected with a clear message.

Example::

    table = read_px(Path("px-x-0104000000_101.px"))
    ages = table.select({"Szenario-Variante": "Referenzszenario A-00-2025", ...})
"""

from __future__ import annotations

import codecs
import math
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import NamedTuple

import numpy as np

MISSING_MARKERS = ('"."', '".."', '"..."', '"...."', '"-"')
"""Missing values in the data part, with their quotes; they become ``NaN``."""
ANSI_ENCODING = "cp1252"
"""``CHARSET="ANSI"`` means Windows-1252."""
UTF8_WITH_BOM = "utf-8-sig"
"""Python's name for UTF-8 that drops the byte order mark."""
SHOWN_VALUES = 5
"""Values of a dimension named in a message about an unknown value."""
NOT_KEYWORDS = ("STUB", "HEADING", "TITLE")
"""Entries that have their own place in :class:`PxTable`, not in ``keywords``."""


class PxError(ValueError):
    """Raised when a PX file cannot be read or does not hold what it promises.

    A subclass of :class:`ValueError`, so the scripts that write reference values report it
    like any other problem with an original file.
    """


@dataclass(frozen=True, eq=False)
class PxTable:
    """A data cube: its dimensions and one number for every combination of their values.

    ``eq=False`` because tables with arrays cannot be compared with ``==`` field by field.

    Attributes
    ----------
    title : str
        ``TITLE`` of the header; empty if there is none.
    dimensions : dict[str, tuple[str, ...]]
        Name of each dimension with its values, in the order of the file (the dimensions of
        ``STUB``, then those of ``HEADING``).
    values : numpy.ndarray
        The numbers, in the unit that the cube names in its header (for example persons or
        million francs). One axis per dimension in the same order; missing values are ``NaN``.
        The array is read-only.
    keywords : dict[str, str]
        The other header entries without sub key and language, as text (for example
        ``"LAST-UPDATED"``); a list is joined with ``", "``.
    """

    title: str
    dimensions: dict[str, tuple[str, ...]]
    values: np.ndarray
    keywords: dict[str, str]

    def index(self, dimension: str, value: str) -> int:
        """Position of ``value`` in the values of ``dimension``.

        Parameters
        ----------
        dimension : str
            Name of the dimension, as the file spells it.
        value : str
            One value of the dimension, as the file spells it.

        Returns
        -------
        int
            Position counted from 0 in the order of the file; it is the index along the axis of
            ``values`` that belongs to the dimension.

        Raises
        ------
        PxError
            If the dimension or the value does not exist. The message names the first values
            of the dimension.
        """
        known = self._values_of(dimension)
        if value not in known:
            examples = ", ".join(f"«{name}»" for name in known[:SHOWN_VALUES])
            raise PxError(
                f"Ausprägung «{value}» fehlt in der Dimension «{dimension}» "
                f"({len(known)} Ausprägungen, die ersten: {examples})"
            )
        return known.index(value)

    def select(self, fixed: Mapping[str, str]) -> np.ndarray | float:
        """Hold some dimensions at one value each.

        Parameters
        ----------
        fixed : Mapping[str, str]
            Dimension name -> value to hold it at. Dimensions that are not named stay free.

        Returns
        -------
        numpy.ndarray or float
            The part of the cube with the other dimensions, as an array whose axes keep the
            order of the file (a view, read-only), in the unit of the cube. A single number if
            every dimension is held.

        Raises
        ------
        PxError
            If a dimension or a value does not exist.
        """
        for name in fixed:
            self._values_of(name)
        position = tuple(
            self.index(name, fixed[name]) if name in fixed else slice(None)
            for name in self.dimensions
        )
        part = self.values[position]
        return part if isinstance(part, np.ndarray) else float(part)

    def _values_of(self, dimension: str) -> tuple[str, ...]:
        """The values of a dimension; ``PxError`` if there is no such dimension."""
        if dimension not in self.dimensions:
            found = ", ".join(f"«{name}»" for name in self.dimensions)
            raise PxError(f"Dimension «{dimension}» fehlt (vorhanden: {found})")
        return self.dimensions[dimension]


def read_px(path: Path) -> PxTable:
    """Read a PX file into a data cube.

    The encoding is found by the rules of the module docstring. The data part is converted
    to a read-only array whose shape is given by the dimensions of the header.

    Parameters
    ----------
    path : Path
        The ``.px`` file.

    Returns
    -------
    PxTable
        The cube. Reading a file of 36 MB takes a few seconds.

    Raises
    ------
    PxError
        If the file cannot be read or decoded, the header is malformed, ``STUB`` and
        ``HEADING`` are both missing, a dimension has no ``VALUES`` or a value twice, the
        part ``DATA`` is missing or not a list of numbers, or the number of numbers does not
        fit the dimensions. The message starts with the file name.
    """
    try:
        raw = path.read_bytes()
    except OSError as error:
        raise PxError(f"{path.name}: Datei nicht lesbar ({error.strerror})") from error
    try:
        return _parse(raw)
    except PxError as error:
        raise PxError(f"{path.name}: {error}") from error


# --------------------------------------------------------------------------------------
# From the bytes to the table
# --------------------------------------------------------------------------------------


def _parse(raw: bytes) -> PxTable:
    """The cube of the bytes of a PX file (:func:`read_px` adds the file name to an error)."""
    text = _decode(raw)
    entries, data_start = _read_header(text)
    settings = _default_entries(entries)
    dimensions = _dimensions(entries, settings)
    values = _read_numbers(text, data_start)
    shape = tuple(len(names) for names in dimensions.values())
    if values.size != math.prod(shape):
        sizes = " × ".join(str(size) for size in shape)
        raise PxError(
            f"{values.size} Zahlen in DATA, erwartet {math.prod(shape)} (Dimensionen: {sizes})"
        )
    cube = values.reshape(shape)
    cube.setflags(write=False)
    return PxTable(
        title=_as_text(settings.get("TITLE", ())),
        dimensions=dimensions,
        values=cube,
        keywords={
            key: _as_text(elements) for key, elements in settings.items() if key not in NOT_KEYWORDS
        },
    )


def _as_text(elements: tuple[str, ...]) -> str:
    """The elements of a header entry as one text, joined with ``", "``."""
    return ", ".join(elements)


# --------------------------------------------------------------------------------------
# Encoding
# --------------------------------------------------------------------------------------


def _decode(raw: bytes) -> str:
    """The text of the file, decoded with the encoding found by the rules of the module.

    Raises
    ------
    PxError
        If the header is malformed, names an unknown encoding or the bytes cannot be decoded
        with it.
    """
    if raw.startswith(codecs.BOM_UTF8):
        return _decode_as(raw, UTF8_WITH_BOM, "die Datei beginnt mit dem UTF-8-BOM")
    entries, _ = _read_header(raw.decode("latin-1"))  # first reading: every byte is a character
    encoding, origin = _encoding_of(_default_entries(entries))
    return _decode_as(raw, encoding, origin)


def _encoding_of(settings: Mapping[str, tuple[str, ...]]) -> tuple[str, str]:
    """(encoding, where it comes from) for a file without byte order mark.

    Raises
    ------
    PxError
        If ``CODEPAGE`` or ``CHARSET`` names an encoding that is not known.
    """
    codepage = _as_text(settings.get("CODEPAGE", ()))
    if codepage:
        try:
            codecs.lookup(codepage)
        except LookupError:
            raise PxError(f"unbekannter Zeichensatz «{codepage}» in CODEPAGE") from None
        return codepage, f"CODEPAGE=«{codepage}» im Kopf"
    charset = _as_text(settings.get("CHARSET", ()))
    if charset.upper() in ("", "ANSI"):
        return ANSI_ENCODING, "CHARSET=«ANSI» im Kopf oder ohne Angabe: Windows-1252"
    raise PxError(f"unbekannter Zeichensatz CHARSET=«{charset}» (ohne CODEPAGE)")


def _decode_as(raw: bytes, encoding: str, origin: str) -> str:
    """The text of ``raw`` in ``encoding``; ``origin`` says in the message where it comes from."""
    try:
        return raw.decode(encoding)
    except UnicodeDecodeError as error:
        raise PxError(
            f"Datei lässt sich nicht als «{encoding}» lesen ({origin}): {error.reason} "
            f"bei Byte {error.start}"
        ) from error


# --------------------------------------------------------------------------------------
# Header
# --------------------------------------------------------------------------------------


class _Entry(NamedTuple):
    """One entry of the header: ``KEY[language]("sub key", ...)=value;``."""

    key: str
    language: str | None
    subkeys: tuple[str, ...]
    elements: tuple[str, ...]


class _Cursor:
    """A position in the text; the header is read from it character by character."""

    def __init__(self, text: str) -> None:
        self.text = text
        self.position = 0

    def peek(self) -> str:
        """The next character; an empty text at the end."""
        return self.text[self.position : self.position + 1]

    def skip_space(self) -> None:
        """Move over white space (blanks and line breaks)."""
        while self.peek().isspace():
            self.position += 1

    def take_word(self, stops: str) -> str:
        """The characters up to the next white space or one of ``stops``."""
        start = self.position
        while (char := self.peek()) and not char.isspace() and char not in stops:
            self.position += 1
        return self.text[start : self.position]

    def expect(self, char: str) -> None:
        """Move over ``char``; ``PxError`` if the next character is another one."""
        if self.peek() != char:
            raise self.error(f"«{char}» erwartet")
        self.position += 1

    def error(self, message: str) -> PxError:
        """A ``PxError`` for the current position; the message names the line of the header."""
        line = self.text.count("\n", 0, self.position) + 1
        return PxError(f"Kopf, Zeile {line}: {message}")


def _read_header(text: str) -> tuple[list[_Entry], int]:
    """The entries before ``DATA=`` and the position of the first character after it.

    Raises
    ------
    PxError
        If an entry is malformed or the file ends in the header (no ``DATA``).
    """
    cursor = _Cursor(text)
    entries: list[_Entry] = []
    while True:
        cursor.skip_space()
        if not cursor.peek():
            raise PxError("der Teil DATA fehlt (die Datei endet im Kopf)")
        entry = _read_entry(cursor)
        if entry.key == "DATA":
            return entries, cursor.position
        entries.append(entry)


def _read_entry(cursor: _Cursor) -> _Entry:
    """One entry. For ``DATA=`` only the key is read; the numbers follow."""
    key = cursor.take_word('=[(;"')
    if not key:
        raise cursor.error("Schlüssel erwartet")
    language = None
    if cursor.peek() == "[":
        cursor.position += 1
        language = cursor.take_word("]")
        cursor.expect("]")
    subkeys: tuple[str, ...] = ()
    if cursor.peek() == "(":
        cursor.position += 1
        subkeys = _read_list(cursor, ")")
    cursor.expect("=")
    if key == "DATA":
        return _Entry(key, language, subkeys, ())
    return _Entry(key, language, subkeys, _read_list(cursor, ";"))


def _read_list(cursor: _Cursor, closing: str) -> tuple[str, ...]:
    """The elements of a value, separated by commas, up to the ``closing`` character.

    An element is one or more quoted pieces that follow each other (joined without a gap) or
    a bare word.

    Parameters
    ----------
    cursor : _Cursor
        The text, positioned after the opening character of the list.
    closing : str
        The character that ends the list (``;`` for a value, ``)`` for sub keys).

    Returns
    -------
    tuple[str, ...]
        The elements; the cursor stands after the closing character.

    Raises
    ------
    PxError
        If the text ends before the closing character, a quote is not closed, or a bare word
        follows a quoted piece.
    """
    elements: list[str] = []
    pieces: list[str] = []
    while True:
        cursor.skip_space()
        char = cursor.peek()
        if not char:
            raise cursor.error(f"Eintrag ohne «{closing}» am Ende")
        if char == '"':
            pieces.append(_read_quoted(cursor))
        elif char in (",", closing):
            cursor.position += 1
            elements.append("".join(pieces))
            pieces = []
            if char == closing:
                return tuple(elements)
        elif pieces:
            raise cursor.error("unerwartetes Wort nach einer Zeichenkette")
        else:
            pieces.append(cursor.take_word(f',"{closing}'))


def _read_quoted(cursor: _Cursor) -> str:
    """A text in double quotes; the cursor stands on the opening quote."""
    start = cursor.position + 1
    end = cursor.text.find('"', start)
    if end < 0:
        raise cursor.error("Zeichenkette ohne schliessendes Anführungszeichen")
    cursor.position = end + 1
    return cursor.text[start:end]


def _default_entries(entries: list[_Entry]) -> dict[str, tuple[str, ...]]:
    """The entries of the default language without sub key, by key (a later one wins)."""
    return {
        entry.key: entry.elements
        for entry in entries
        if entry.language is None and not entry.subkeys
    }


def _dimensions(
    entries: list[_Entry], settings: Mapping[str, tuple[str, ...]]
) -> dict[str, tuple[str, ...]]:
    """Name and values of every dimension, in the order of ``STUB`` and ``HEADING``.

    Raises
    ------
    PxError
        If there are no dimensions, a name stands twice, ``VALUES`` is missing or belongs to
        no dimension, or a dimension has no value or a value twice.
    """
    names = [*settings.get("STUB", ()), *settings.get("HEADING", ())]
    if not names:
        raise PxError("weder STUB noch HEADING im Kopf: keine Dimensionen")
    doubled = sorted({name for name in names if names.count(name) > 1})
    if doubled:
        raise PxError(f"Dimensionen doppelt in STUB und HEADING: {_quoted(doubled)}")
    listed = _listed_values(entries)
    unknown = [name for name in listed if name not in names]
    if unknown:
        raise PxError(
            f"VALUES für Dimensionen, die nicht in STUB oder HEADING stehen: {_quoted(unknown)}"
        )
    missing = [name for name in names if name not in listed]
    if missing:
        raise PxError(f"VALUES fehlt für die Dimensionen {_quoted(missing)}")
    for name in names:
        _check_values(name, listed[name])
    return {name: listed[name] for name in names}


def _listed_values(entries: list[_Entry]) -> dict[str, tuple[str, ...]]:
    """The ``VALUES("dimension")`` entries of the default language, by dimension.

    Raises
    ------
    PxError
        If an entry has not exactly one sub key or a dimension is listed twice.
    """
    listed: dict[str, tuple[str, ...]] = {}
    for entry in entries:
        if entry.key != "VALUES" or entry.language is not None:
            continue
        if len(entry.subkeys) != 1:
            raise PxError('VALUES braucht genau einen Namen in Klammern: VALUES("Dimension")')
        name = entry.subkeys[0]
        if name in listed:
            raise PxError(f"VALUES(«{name}») steht zweimal im Kopf")
        listed[name] = entry.elements
    return listed


def _check_values(name: str, values: tuple[str, ...]) -> None:
    """``PxError`` if a dimension has no values or lists a value twice."""
    if not values or values == ("",):
        raise PxError(f"Dimension «{name}» hat keine Ausprägungen")
    doubled = sorted({value for value in values if values.count(value) > 1})
    if doubled:
        raise PxError(f"Dimension «{name}»: Ausprägungen doppelt: {_quoted(doubled)}")


def _quoted(names: list[str]) -> str:
    """The names in «» and separated by commas, for a message."""
    return ", ".join(f"«{name}»" for name in names)


# --------------------------------------------------------------------------------------
# Data
# --------------------------------------------------------------------------------------


def _read_numbers(text: str, start: int) -> np.ndarray:
    """The numbers after ``DATA=`` up to the final semicolon; missing values are ``NaN``.

    Parameters
    ----------
    text : str
        The decoded file.
    start : int
        Position of the first character after ``DATA=``.

    Returns
    -------
    numpy.ndarray
        The numbers in the order of the file, as a one-dimensional array of ``float``.

    Raises
    ------
    PxError
        If the final semicolon is missing, text follows it, a token is not a number or a number
        is infinite, or a text in quotes is not a marker of a missing value.
    """
    end = text.find(";", start)
    if end < 0:
        raise PxError("DATA ohne abschliessenden Strichpunkt")
    if text[end + 1 :].strip():
        raise PxError("Text nach dem Strichpunkt am Ende von DATA")
    body = text[start:end]
    if '"' in body:
        body = _without_markers(body)
    try:
        numbers = np.array(body.split(), dtype=float)
    except ValueError as error:
        raise PxError(f"DATA enthält etwas, das keine Zahl ist ({error})") from error
    if np.isinf(numbers).any():
        raise PxError("DATA enthält eine unendliche Zahl")
    return numbers


def _without_markers(body: str) -> str:
    """The data with every marker of a missing value replaced by ``nan``.

    Raises
    ------
    PxError
        If a quote is left after the markers are replaced.
    """
    for marker in MISSING_MARKERS:
        body = body.replace(marker, " nan ")
    stray = body.find('"')
    if stray >= 0:
        around = " ".join(body[max(0, stray - 20) : stray + 20].split())
        raise PxError(f"DATA enthält ein unbekanntes Zeichen in Anführungszeichen: «{around}»")
    return body
