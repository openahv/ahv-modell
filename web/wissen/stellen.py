"""The places of the website: everything with an address of its own that can answer a question.

A place is a section of a page, a decision, a parameter, a table, a source, a run, a term or an
uncertain assumption. The pages are read as they were built, the rest comes from the export of
the model. The text of a place is cut into pieces of at most :data:`PIECE_LENGTH` characters,
because the search and a language model both read piece by piece. A number the reader can ask
«Woher?» keeps where it comes from, so an answer can show it in the same way.

This module only reads and cuts. What the places are used for is in ``bauen.py``.
"""

from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

PIECE_LENGTH = 1400
"""Longest piece of a text in characters, about 400 tokens of a language model."""

ID_LENGTH = 110
"""Longest id of a place; the interface of the server takes 120 characters."""

ID_FORM = re.compile(r"[a-z0-9][a-z0-9_-]*(\.[a-z0-9_-]+)*")
"""Form of an id. It is the name of a file as well, so it holds no slash and no two full stops."""

FOLDER_KINDS = {"entscheide": "decision", "methode": "method", "grafiken": "chart"}
"""Folder of the website -> kind of the places on its pages; every other page is a ``page``."""

LEFT_OUT = {
    *("vorstellen", "entscheide/vorlage", "entscheide/kernzahlen", "methode/parameter"),
    "404",
}
"""Pages without a place: a tool, the empty form of a decision, a table of nothing but numbers of
runs (the number cards hold those a reader asks for), a second list of the parameters and the page
for a dead address. A page that says ``noindex`` has none either."""

EARLIER = {("aenderungen", "alle-versionen"), ("aenderungen", "")}
"""(Page, anchor) of the sections that tell how something was before."""

NOT_READ = {"script", "style", "nav", "svg", "template", "noscript"}
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "wbr"}
LINES = {"p", "li", "tr", "dt", "dd", "table", "br", "div", "ul", "ol", "figcaption", "summary"}
HEADINGS = {"h1", "h2", "h3"}
DECISION_ANCHOR = re.compile(r"([a-z])-(\d+)-(\d+)")

# A number with its origin travels through the text between these three characters.
OPEN, MIDDLE, CLOSE = "\ue000", "\ue001", "\ue002"
NUMBER = re.compile(f"{OPEN}([^{MIDDLE}]*){MIDDLE}([^{CLOSE}]*){CLOSE}")
SENTENCE_END = re.compile(r"(?<=[^\W\d]{2}[.!?»)]) (?=[A-ZÄÖÜ«])")
FORMULA = " [Formel] "

DECISION_PARTS = {
    "decided": ("Frage", "Entscheid", "Wirkung", "Regler"),
    "reasons": ("Begründung",),
    "sources": ("Quellen", "Verworfene Alternativen"),
}
"""Part of a decision in the knowledge base -> its fields in the catalog."""

DECISION_FIELD = re.compile(
    r"(?m)^(Frage|Entscheid|Begründung|Quellen|Verworfene Alternativen|Wirkung|Im Modell|Regler"
    r"|Geprüft|Festgelegt von):"
)

KIND_OF_VALUE = {
    "official": "Amtlicher Wert.",
    "assumption": "Annahme.",
    "calibration": "Geeicht, damit das Modell ein amtliches Ergebnis trifft.",
}


@dataclass
class Piece:
    """A part of the text of a place."""

    text: str
    marks: list[tuple[str, str, int]] = field(default_factory=list)
    """Numbers of the text that show where they come from: as written, address of «Woher?», start in
    the text as JavaScript counts it."""
    part: str = ""
    """Part of a decision, a key of :data:`DECISION_PARTS`; empty for every other place."""
    since: str = ""
    """The first day the text is right («2027-01-01»), if it is not right yet or was not always."""
    until: str = ""
    """The last day the text is right. The reader and the AI see it only with its date."""


@dataclass
class Place:
    """Something with an address of its own that can answer a question."""

    id: str
    kind: str
    link: str
    title: str
    pieces: list[Piece]
    page: str = ""
    """Name of the page the place stands on, for the line above its title."""
    earlier: bool = False
    """The text tells how something was before; its numbers are not those of today."""
    until: str = ""
    """The last day the text is right («2027-02-27»); the search leaves it out later."""
    compared: str = ""
    """The day somebody compared the text of a law with the original."""
    checked: str = ""
    """The last day for which somebody compared the law it rests on. Later the page says that nobody
    has read it again, and the AI gets it no more."""


def fold(text: str) -> str:
    """Lower case without accents and umlaut dots, as ``fold`` in ``static/js/suchlogik.js``."""
    decomposed = unicodedata.normalize("NFD", text.lower())
    return "".join(char for char in decomposed if unicodedata.category(char) != "Mn")


def place_id(page: str, anchor: str = "") -> str:
    """The id of a place on a page, for people to read and safe as the name of a file.

    ``entscheide/D-2-…#d-2-1`` is ``d-2.1``, ``fragen#wann-ist-…`` is ``fragen.wann-ist-…`` and
    ``annahmen#p-fund_start`` is ``p.fund_start``.
    """
    decision = DECISION_ANCHOR.fullmatch(anchor)
    if decision and page.startswith("entscheide/"):
        return f"{decision[1]}-{decision[2]}.{decision[3]}"
    generated = re.fullmatch(r"([ptq])-([\w-]+)", anchor) if page == "annahmen" else None
    if generated:
        return f"{generated[1]}.{fold(generated[2])}"
    parts = [re.sub(r"[^a-z0-9_]+", "-", fold(part)).strip("-") for part in page.split("/")]
    if anchor:
        parts.append(re.sub(r"[^a-z0-9_]+", "-", fold(anchor)).strip("-"))
    return ".".join(part for part in parts if part)[:ID_LENGTH].rstrip("-.")


# --------------------------------------------------------------------------------------
# Reading a page
# --------------------------------------------------------------------------------------


@dataclass
class Section:
    """The text under one heading of a page."""

    anchor: str = ""
    title: str = ""
    level: str = ""
    text: str = ""


class PageReader(HTMLParser):
    """The sections of a built page, cut at its headings.

    A heading without an ``id`` has no address, so its text belongs to the section above it.
    Pictures, navigation, hidden parts and formulas on a line of their own are left out, and so is
    what a page marks with ``data-ohne-suche``, such as a table of nothing but numbers.
    """

    def __init__(self, text: str) -> None:
        super().__init__(convert_charrefs=True)
        self.sections = [Section()]
        self.anchors: set[str] = set()
        self.figures: set[str] = set()
        self.unlisted = False
        self.description = ""
        self.stage = 0  # how much of the platform the page was built for, 0 without it
        self._in_main = False
        self._skipped = ""
        self._depth = 0
        self._heading = ""
        self._before = ""
        self._above = ""
        self._number = False
        self.feed(text)
        self.close()

    def _write(self, text: str) -> None:
        if self._heading:
            self.sections[-1].title += text.replace("\n", " ")
        else:
            self.sections[-1].text += text

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        """Note the anchors, start a section at a heading and leave out what is no text."""
        attributes = {name: value or "" for name, value in attrs}
        if "id" in attributes:
            self.anchors.add(attributes["id"])
        if "data-abbildung" in attributes:
            self.figures.add(attributes["data-abbildung"])
        if tag == "main":
            self._in_main = True
        if "data-stufe" in attributes:
            self.stage = int(attributes["data-stufe"])
        if tag == "meta" and attributes.get("name") == "robots":
            self.unlisted = "noindex" in attributes.get("content", "")
        if tag == "meta" and attributes.get("name") == "description":
            self.description = attributes.get("content", "")
        if not self._in_main:
            return
        if self._skipped:
            self._depth += tag == self._skipped
            return
        block = tag == "math" and attributes.get("display") == "block"
        unseen = "hidden" in attributes or attributes.get("aria-hidden") == "true"
        unsearched = "data-ohne-suche" in attributes
        if tag in NOT_READ or block or unseen or unsearched:
            if block:
                self._write(FORMULA)
            if tag not in VOID:
                self._skipped, self._depth = tag, 1
            return
        if tag == "a" and "id" in attributes and not self._heading:
            self._before = attributes["id"]
        if tag in HEADINGS:
            self._start_section(tag, attributes.get("id", ""))
        elif tag == "button" and "data-woher" in attributes:
            self._number = True
            self._write(f"{OPEN}{attributes['data-woher']}{MIDDLE}")
        elif tag in LINES:
            self._write("\n")
        elif tag in {"td", "th"}:
            self._write(" | ")

    def _start_section(self, tag: str, own: str) -> None:
        if DECISION_ANCHOR.fullmatch(self._before):
            own = self._before
        if tag == "h1":
            own = self._above = ""
        self._above = own or self._above
        self._heading, self._before = tag, ""
        self.sections.append(Section(anchor=self._above, level=tag))

    def handle_endtag(self, tag: str) -> None:
        """Close what the start tag opened."""
        if tag == "main":
            self._in_main = False
        if self._skipped:
            self._depth -= tag == self._skipped
            if not self._depth:
                self._skipped = ""
            return
        if tag == self._heading:
            self._heading = ""
        elif tag == "button" and self._number:
            self._number = False
            self._write(CLOSE)

    def handle_data(self, data: str) -> None:
        """Text of the page; a line break in the HTML is a space."""
        if self._in_main and not self._skipped:
            self._write(re.sub(r"[ \t\r\n]+", " ", data))


def tidy(text: str) -> str:
    """One space between words, one line break between lines, no empty lines.

    An amount ends with a full stop («60,4 Mrd. Fr.») and closes a sentence by itself.
    """
    text = re.sub(rf"(Fr\.{CLOSE}?)\.(?!\.)", r"\1", text)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\s*\n[\s|]*", "\n", text)
    return text.strip(" \n|")


def cut(text: str, length: int = PIECE_LENGTH) -> list[str]:
    """Cut a text at its lines, and a line that is too long at the end of a sentence."""
    pieces, current = [], ""
    for line in text.split("\n"):
        while len(line) > length:
            ends = [match.start() for match in SENTENCE_END.finditer(line, 0, length)]
            stop = ends[-1] if ends and ends[-1] > length // 3 else line.rfind(" ", 1, length)
            stop = stop if stop > 0 else length
            if current:
                pieces.append(current)
                current = ""
            pieces.append(line[:stop])
            line = line[stop:].strip()
        if current and len(current) + len(line) > length:
            pieces.append(current)
            current = ""
        current = f"{current}\n{line}".strip()
    return [*pieces, current] if current else pieces


def pieces_of(raw: str, part: str = "") -> list[Piece]:
    """The pieces of a text, with the numbers that show where they come from."""
    found = []
    for piece in cut(tidy(raw)):
        origins = iter([where for where, _label in NUMBER.findall(piece)])
        # Tidy first, then take the brackets out. So every number keeps its place in the text.
        text, *rest = plain(NUMBER.sub(lambda match: f"{OPEN}{match[2]}{CLOSE}", piece)).split(OPEN)
        marks = []
        for label, after in (one.split(CLOSE, 1) for one in rest):
            where = next(origins)
            if label:
                marks.append((label, where, len(text.encode("utf-16-le")) // 2))
            text += label + after
        if re.search(r"\w", text):
            found.append(Piece(text, marks, part))
    return found


def plain(text: str) -> str:
    """The text with ordinary spaces; the pages write narrow ones inside a number."""
    return re.sub(r"[ \xa0\u202f\u2009]+", " ", text).strip()


def number(label: str, where: str) -> str:
    """A number with its origin, in the form :func:`pieces_of` reads."""
    return f"{OPEN}{where}{MIDDLE}{label}{CLOSE}"


# --------------------------------------------------------------------------------------
# Places on pages
# --------------------------------------------------------------------------------------


def decision_pieces(raw: str) -> list[Piece]:
    """The fields of a decision in three parts: what was decided, why, and from which sources."""
    text = tidy(raw)
    starts = list(DECISION_FIELD.finditer(text))
    fields = {
        start[1]: text[start.start() : following.start() if following else len(text)]
        for start, following in zip(starts, [*starts[1:], None], strict=True)
    }
    return [
        piece
        for part, names in DECISION_PARTS.items()
        for piece in pieces_of("\n".join(fields.get(name, "") for name in names), part)
    ]


def page_name(page: str, reader: PageReader) -> str:
    """The title a reader sees at the top of a page."""
    return next((tidy(s.title) for s in reader.sections if s.level == "h1"), page)


def page_places(page: str, reader: PageReader) -> Iterator[Place]:
    """The places of one built page: its introduction and every section with an address."""
    kind = FOLDER_KINDS.get(page.partition("/")[0], "page") if "/" in page else "page"
    name = page_name(page, reader)
    gathered: dict[str, Place] = {}
    for section in reader.sections:
        title = plain(NUMBER.sub(lambda match: match[2], tidy(section.title)))
        decision = kind == "decision" and DECISION_ANCHOR.fullmatch(section.anchor)
        pieces = decision_pieces(section.text) if decision else pieces_of(section.text)
        if not pieces:
            continue
        known = gathered.get(section.anchor)
        if known is None:
            gathered[section.anchor] = Place(
                id=place_id(page, section.anchor),
                kind=kind,
                link=f"{page}.html#{section.anchor}" if section.anchor else f"{page}.html",
                title=title or name,
                pieces=pieces,
                page=name,
                earlier=(page, section.anchor) in EARLIER,
            )
            continue
        # A heading without an address: its words lead its text, so the search finds them.
        if title:
            pieces[0].text = f"{title}: {pieces[0].text}"
        known.pieces += pieces
    yield from gathered.values()


def drawn_place(page: str, reader: PageReader) -> Place:
    """A page whose text a script draws: its name and the description in its head."""
    name = page_name(page, reader)
    return Place(page, "page", f"{page}.html", name, pieces_of(reader.description), page=name)


def read_pages(dist: Path) -> dict[str, PageReader]:
    """Every page of the built website by its path without ``.html``, in alphabetical order."""
    return {
        path.relative_to(dist).with_suffix("").as_posix(): PageReader(path.read_text("utf-8"))
        for path in sorted(dist.rglob("*.html"))
        if "pyodide" not in path.parts
    }


# --------------------------------------------------------------------------------------
# Places from the export
# --------------------------------------------------------------------------------------


def set_years(values: list[float | None], first: int) -> list[int]:
    """The years of a path worth naming: its start, every fifth year and its last change.

    The path of the parameter file holds one value per year up to the end of the model. After the
    last change nothing was set any more, and the model may carry the value on by a rule of its
    own (the minimum pension), so a later year would state a number nobody computed.
    """
    changes = [
        place
        for place in range(1, len(values))
        if values[place] is not None and values[place] != values[place - 1]
    ]
    last = changes[-1] if changes else 0
    chosen = {0, last, *(place for place in range(0, last + 1, 5))}
    return [first + place for place in sorted(chosen) if values[place] is not None]


def parameter_text(key: str, entry: dict[str, Any], data: dict[str, Any], builder: Any) -> str:
    """What a parameter is, its value, who set it, why, and the range of its slider."""
    where, first = f"p|{key}", data["model"]["years"][0]
    values = entry["values"]["base"]

    def shown(value: float) -> str:
        return number(builder.format_parameter(entry, value), where)

    if isinstance(values, list):
        years = set_years(values, first)
        path = ", ".join(f"{year}: {shown(values[year - first])}" for year in years)
        value = f"Wert im mittleren Szenario: {path}."
        if key in data["quantities"]:
            value += f" Danach rechnet das Modell den Wert selbst (Zahl «{entry['label']}»)."
    else:
        value = f"Wert: {shown(values)}."
    lines = [
        entry["description"],
        f"{value} Einheit: {entry['unit']}.",
        KIND_OF_VALUE[entry["kind"]],
    ]
    if entry["horizon"]:
        lines[-1] += f" Amtlich bis {entry['horizon']}, danach eine Annahme."
    slider = entry["slider"]
    if slider and slider["offered"]:
        low, high = (builder.format_parameter(entry, slider[end]) for end in ("min", "max"))
        lines.append(f"Im Rechner einstellbar von {low} bis {high}.")
    lines += [entry.get("rationale") or "", entry.get("no_alternative") or ""]
    titles = {q["id"]: data["sources"].get(q["id"], {}).get("title", "") for q in entry["sources"]}
    listed = " ".join(f"{titles[q['id']]}, {q['at']}." for q in entry["sources"] if titles[q["id"]])
    lines += [f"Quellen: {listed}" if listed else ""]
    if entry["decisions"]:
        lines.append(f"Entscheide: {', '.join(entry['decisions'])}.")
    return "\n".join(line for line in lines if line)


def export_places(
    data: dict[str, Any], uncertain: dict[str, Any], builder: Any, names: Mapping[str, str]
) -> Iterator[Place]:
    """Parameters, tables, sources, runs and uncertain assumptions, whose lists a script draws.

    ``names`` holds the title of every page (:func:`page_name`).
    """
    page = names["annahmen"]
    for key, entry in data["parameters"].items():
        pieces = pieces_of(parameter_text(key, entry, data, builder))
        yield Place(
            f"p.{fold(key)}", "parameter", f"annahmen.html#p-{key}", entry["label"], pieces, page
        )
    for key, entry in data["tables"].items():
        pieces = pieces_of(entry["description"])
        yield Place(
            f"t.{fold(key)}", "table", f"annahmen.html#t-{key}", entry["label"], pieces, page
        )
    for key, entry in data["sources"].items():
        lines = [
            f"{entry['title']}. Herausgeber: {entry['publisher']}.",
            entry.get("table") or "",
            f"Abgerufen: {entry['retrieved']}." if entry.get("retrieved") else "",
            entry.get("license") or "",
        ]
        pieces = pieces_of("\n".join(line for line in lines if line))
        yield Place(
            f"q.{fold(key)}", "source", f"annahmen.html#q-{key}", entry["title"], pieces, page
        )
    for key, entry in data["runs"].items():
        if entry.get("label"):
            pieces = pieces_of(entry["description"] or entry["label"])
            link = f"szenarien.html#lauf-{key}"
            yield Place(
                f"lauf.{fold(key)}", "run", link, entry["label"], pieces, names["szenarien"]
            )
    for entry in uncertain["assumptions"]:
        others = " ".join(alternative["text"] for alternative in entry["alternatives"])
        text = (
            f"{entry['question']}\nSo rechnet das Modell: {entry['base_text']}\n"
            f"Andere Annahme: {others}\nWarum unsicher: {entry['why']}\n"
            f"Klären könnte es: {entry['who']}."
        )
        link = f"rechner.html#u-{entry['id']}"
        pieces = pieces_of(text)
        name = f"u.{fold(entry['id'])}"
        yield Place(name, "uncertain", link, entry["title"], pieces, names["rechner"])
