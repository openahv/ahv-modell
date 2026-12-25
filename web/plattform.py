"""Add the platform for experts to the built website (``web/dist/``).

The switch ``plattform`` of ``web/site.yaml`` has three states:

* ``aus``: the website as before. Not one file of the platform is in it.
* ``vorschau``: all pages of the platform, with invented people. A server that runs inside the
  browser (``static/js/plattform/attrappe.js``) answers every request, nothing is sent.
* ``an``: the pages ask the real server (folder ``server/``) at the same address.

``plattform_stufe`` (1, 2 or 3) says how much of it is open. For a build on this computer both can
be set with ``OPENAHV_PLATTFORM`` and ``OPENAHV_STUFE``.

Usage::

    uv run python web/build.py                                   # the whole website, once
    OPENAHV_PLATTFORM=vorschau uv run python web/plattform.py    # only the platform, in a second
    cd server && npm run dev                                     # look at it: localhost:8140

A page of the platform is one file in ``web/texts/<language>/plattform/seiten/`` (Markdown with
HTML). The name of the file is its address: ``anmelden.md`` becomes ``/anmelden``. Its head says::

    ---
    title: Anmelden
    description: Mit Passkey oder Mail und Passwort anmelden.
    stufe: 1                     from which stage on the page exists
    menue_ab: nie                from which stage on it is in the main navigation, or «nie»
    bereich: vorschlaege         the entry of the menu the page belongs to, if it is not one itself
    script: konten/anmelden      scripts in static/js/plattform/, separated by spaces
    style: konten                style sheets in static/css/plattform/, separated by spaces
    ersetzt: ja                  only if the website already has a page with this address
    suche: nein                  neither a search engine nor our own search leads there
    nur: vorschau                only for a page that never reaches the real site
    ---

    # Anmelden

    <div data-platz></div>

The script draws into ``<div data-platz></div>``. Title and introduction stand in the file, so they
are there at once. ``muster-notizen.md`` is a small example of a whole page.

The sentences of the scripts stand in ``web/texts/<language>/plattform/<part>.yaml``.

A line can depend on the build. In a page, in ``index.md`` or ``ueber.md`` and in the templates of
the frame (``web/templates/plattform/``) a mark at its end says when it is there::

    <li><a href="/grafiken">Grafiken</a></li> <!--wenn grafiken-->     if this page exists
    <p>Drei Vorschläge</p> <!--ab 3-->                                 from this stage on
    <li><a href="/ueber#datenschutz">…</a></li> <!--ohne datenschutz-->  if that page is missing

How it works: ``web/build.py`` writes the website as it is without the platform. This script then
puts menu, account and foot of the platform into every finished page and adds its own pages. The
untouched pages wait in ``web/dist-vorrat/heute/``, so ``aus`` brings back every byte. Pages that
read differently with the platform (lines with ``@mit`` and ``@ohne``) wait in ``…/mit/``.
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import os
import re
import shutil
import sys
import zipfile
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from markdown_it import MarkdownIt

from ahv_model.yaml_io import YamlError, read_yaml

WEB_DIR = Path(__file__).resolve().parent
DIST_DIR = WEB_DIR / "dist"
STATIC_DIR = WEB_DIR / "static"
TEXTS_DIR = WEB_DIR / "texts"
TEMPLATES_DIR = WEB_DIR / "templates" / "plattform"
SITE_FILE = WEB_DIR / "site.yaml"
MOVES = WEB_DIR / "anker-umzug.yaml"

MODEL_BUNDLE = "modell/ahv-modell.zip"
RESULT_FILE = WEB_DIR.parent / "src" / "ahv_model" / "web_result.py"
LAW_FILE = WEB_DIR / "recht" / "huerden.yaml"
"""Which way into law a value needs. It is part of every stored result."""

MODES = ("aus", "vorschau", "an")
STAGES = ("1", "2", "3")
FOLDER = "plattform"
PARTS = {
    "fakten": ("grafiken.html", "grafiken", "daten/fakten"),
    "recht": ("daten/recht",),
    "wissen": ("daten/wissen",),
}
"""The other parts of the platform (``web/<name>/bauen.py``) -> the files and folders they write."""

PREVIEW_ONLY = tuple(
    f"js/{FOLDER}/{name}" for name in ("attrappe", "attrappe.js", "vorschau.js", "beispiele.js")
)
"""The server inside the browser and the invented people. They are only in the preview."""

FRAME_PAGE = "grenzen.html"
"""A finished page of the website whose frame (head, menu, foot) the pages of the platform take."""

MENU = ("index", "rechner", "vorschlaege", "grafiken", "fragen", "quellen", "ueber")
"""The entries of the main navigation in their order. A page of the platform is among them only
from its ``menue_ab`` on."""

SECTIONS = {
    "szenarien": "quellen",
    "annahmen": "quellen",
    "aenderungen": "quellen",
    "methode": "quellen",
    "entscheide": "quellen",
    "grenzen": "quellen",
    "daten": "quellen",
    "vorstellen": "rechner",
}
"""Pages of the website that lose their own entry -> the entry they now belong to."""

ADDRESSES = {
    *("quellen", "impressum", "regeln", "datenschutz", "fragen", "meldung", "meldungen"),
    *("vorschlaege", "vorschlag", "vergleich", "person", "teilen", "veroeffentlichen"),
    *("grafiken", "grafik", "folien", "arbeitsplatz", "verwaltung"),
    *("anmelden", "konto", "konto-erstellen", "passwort"),
}
"""Every page the platform will have. A mark ``wenn`` with another name is a typing error."""

SOURCE = "quellcode"
"""Stands in a mark like a page: ``<!--wenn quellcode-->`` holds while the source code is public."""

GITHUB_LINK = re.compile(r'<a\b[^>]*\bhref="https://github\.com/[^"]*"[^>]*>(.*?)</a>', re.S)
"""A link to github.com. While the source code is not public only its text stays."""

OPEN = "noch offen"
"""What ``site.yaml`` says as long as nobody has decided it."""

RESPONSIBLE = ("impressum_name", "impressum_adresse", "impressum_kontakt")
"""Without these nobody may collect personal data (Art. 19 DSG), so ``an`` stays impossible."""

ATTACHED: Mapping[str, tuple[tuple[str, ...], tuple[str, ...]]] = {
    "fragen": (("fragen",), ("fragen/seite",)),
}
"""Page of the website -> style sheets and scripts it gets with the platform, like ``style`` and
``script`` in the head of a page of the platform. They stand in the finished page, so nothing jumps
while it loads."""

DYNAMIC = {"vorschlag": 2, "person": 2, "grafik": 3, "folien": 3}
"""Pages with a code in the address (``/vorschlag/K7M2QX``) and the stage that opens them."""

FRAME_FILE = WEB_DIR / "templates" / "frame.html"
PAGE_POLICY = re.findall(
    r'<meta http-equiv="Content-Security-Policy" content="([^"]*)">',
    FRAME_FILE.read_text(encoding="utf-8"),
)[0]
"""What a page may load, as it stands in the head of each page."""

HEADERS = {
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Strict-Transport-Security": "max-age=31536000",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": f"{PAGE_POLICY}; frame-ancestors 'none'",
}
"""Headers of every file, the same as in ``server/src/rahmen/kopfzeilen.js``.

The policy also stands in the head of each page. As a header it holds before the first byte of the
page is read, for scripts of the calculator as well, and only a header can say that nobody may show
the page inside a frame.
"""


class PlatformError(ValueError):
    """Something in the settings, the pages or the texts of the platform is not right."""


@dataclass(frozen=True)
class State:
    """How much of the platform is in this build."""

    mode: str
    stage: int


@dataclass(frozen=True)
class Page:
    """One page of the platform."""

    name: str
    title: str
    description: str
    stage: int
    menu_from: int | None
    section: str
    scripts: tuple[str, ...]
    styles: tuple[str, ...]
    preview_only: bool
    replaces: bool
    body: str
    found: bool = True
    """Whether a search may lead there. Pages one only reaches by a link of ours say no."""


def read_mapping(path: Path) -> dict[str, Any]:
    """The entries of a YAML file, ``{}`` if it is empty."""
    try:
        content: dict[str, Any] = read_yaml(path) or {}
    except YamlError as error:
        raise PlatformError(f"{path.name}: {error}") from error
    return content


def read_state(config: Mapping[str, Any], environment: Mapping[str, str] = os.environ) -> State:
    """The switch and the stage from ``site.yaml``, or from the environment for a local build."""
    mode = environment.get("OPENAHV_PLATTFORM") or str(config.get("plattform", "aus"))
    # YAML reads a bare «on» or «off» as a truth value. The German words stay words.
    if mode not in MODES:
        raise PlatformError(f"plattform: «{mode}» gibt es nicht, nur {', '.join(MODES)}")
    stage = environment.get("OPENAHV_STUFE") or str(config.get("plattform_stufe", 1))
    if stage not in STAGES:
        raise PlatformError(f"plattform_stufe: «{stage}» gibt es nicht, nur 1, 2 oder 3")
    open_points = [key for key in RESPONSIBLE if config.get(key, OPEN) == OPEN]
    if config.get("plattform") == "an" and open_points:
        raise PlatformError(
            f"plattform: an geht erst, wenn in site.yaml steht: {', '.join(open_points)}"
        )
    return State(mode, int(stage))


def read_page(path: Path) -> Page:
    """One page file: its head and its body."""
    source = path.read_text(encoding="utf-8")
    head, mark, body = source.removeprefix("---\n").partition("\n---\n")
    if not source.startswith("---\n") or not mark:
        raise PlatformError(f"{path.name}: Seite ohne Kopf («---» in der ersten Zeile)")
    lines = [line.split(": ", 1) for line in head.splitlines() if line.strip()]
    if wrong := [line[0] for line in lines if len(line) != 2]:
        raise PlatformError(f"{path.name}: «{wrong[0]}» ist keine Zeile der Form «angabe: Wert»")
    fields = dict(lines)
    known = {"title", "description", "stufe", "menue_ab", "bereich", "script", "style"}
    only = {"ersetzt": "ja", "suche": "nein", "nur": "vorschau"}
    if unknown := set(fields) - known - set(only):
        raise PlatformError(f"{path.name}: unbekannte Angabe {', '.join(sorted(unknown))}")
    if wrong := [key for key, word in only.items() if fields.get(key, word) != word]:
        raise PlatformError(f"{path.name}: «{wrong[0]}» kennt nur «{only[wrong[0]]}»")
    if missing := {"title", "description", "stufe"} - set(fields):
        raise PlatformError(f"{path.name}: es fehlt {', '.join(sorted(missing))}")
    menu = fields.get("menue_ab", "nie")
    if fields["stufe"] not in STAGES or menu not in (*STAGES, "nie"):
        raise PlatformError(
            f"{path.name}: stufe und menue_ab sind 1, 2 oder 3, menue_ab auch «nie»"
        )
    section = fields.get("bereich", path.stem)
    if (menu != "nie" and path.stem not in MENU) or ("bereich" in fields and section not in MENU):
        raise PlatformError(f"{path.name}: das Menü hat nur {', '.join(MENU)}")
    return Page(
        name=path.stem,
        title=fields["title"],
        description=fields["description"],
        stage=int(fields["stufe"]),
        menu_from=None if menu == "nie" else int(menu),
        section=section,
        scripts=tuple(fields.get("script", "").split()),
        styles=tuple(fields.get("style", "").split()),
        preview_only=fields.get("nur") == "vorschau",
        replaces=fields.get("ersetzt") == "ja",
        body=body,
        found=fields.get("suche") != "nein" and "nur" not in fields,
    )


def all_pages(language: str) -> list[Page]:
    """Every page there is, in the order of their names."""
    folder = TEXTS_DIR / language / FOLDER / "seiten"
    return [read_page(path) for path in sorted(folder.glob("*.md"))]


def is_shown(page: Page, state: State) -> bool:
    """Whether this build shows a page."""
    return page.stage <= state.stage and (state.mode == "vorschau" or not page.preview_only)


def store(dist: Path) -> Path:
    """Where the untouched pages and those with a second wording wait, next to ``dist``."""
    return dist.with_name(f"{dist.name}-vorrat")


def is_dressed(path: Path) -> bool:
    """Whether a page carries the frame of the platform."""
    return path.is_file() and ' data-plattform="' in path.read_text(encoding="utf-8")


def finished_pages(dist: Path) -> list[Path]:
    """Every page of the website, without what the Python runtime brings along."""
    return [
        path
        for path in sorted(dist.rglob("*.html"))
        if "pyodide" not in path.relative_to(dist).parts
    ]


def remove(dist: Path) -> None:
    """Take everything out of ``dist`` that an earlier run of :func:`build` put there.

    A page that a step of the build has written anew since then stays as it is.
    """
    today = store(dist) / "heute"
    listed = dist / "daten" / FOLDER / "seiten.json"
    names = json.loads(listed.read_text(encoding="utf-8")) if listed.exists() else []
    for name in names:
        if is_dressed(dist / name):
            (dist / name).unlink()
        elif (dist / name).exists():
            (today / name).unlink(missing_ok=True)
    for page in sorted(today.rglob("*.html")):
        target = dist / page.relative_to(today)
        if is_dressed(target) or page.relative_to(today).as_posix() in names:
            page.replace(target)
    shutil.rmtree(today, ignore_errors=True)
    for name in ("js", "css", "daten"):
        shutil.rmtree(dist / name / FOLDER, ignore_errors=True)
    for name in ("_headers", "_redirects"):
        (dist / name).unlink(missing_ok=True)
    if any(is_dressed(path) for path in finished_pages(dist)):
        raise PlatformError(
            f"{store(dist).name} fehlt. Bitte die ganze Seite neu bauen: uv run python web/build.py"
        )


def remove_parts(dist: Path) -> None:
    """Take out what the other parts wrote in an earlier build, before they write it anew."""
    for target in (dist / name for names in PARTS.values() for name in names):
        if target.is_dir():
            shutil.rmtree(target)
        else:
            target.unlink(missing_ok=True)


def copy_static(dist: Path) -> None:
    """The scripts and style sheets of the platform."""
    for name in ("js", "css"):
        shutil.copytree(STATIC_DIR / name / FOLDER, dist / name / FOLDER, dirs_exist_ok=True)


def drop_preview(dist: Path, pages: list[Page]) -> None:
    """The real site carries neither the emulated server nor anything of a sample page."""
    kept = {name for page in pages if not page.preview_only for name in page.scripts}
    samples = [page for page in pages if page.preview_only]
    names = [f"js/{FOLDER}/{x}.js" for page in samples for x in page.scripts if x not in kept]
    names += [f"daten/{FOLDER}/texte-{page.name}.json" for page in samples]
    for target in (dist / name for name in (*PREVIEW_ONLY, *names)):
        if target.is_dir():
            shutil.rmtree(target)
        else:
            target.unlink(missing_ok=True)


def fingerprint(model: Mapping[str, bytes]) -> str:
    """Fingerprint of everything a stored result depends on: SHA-256 over names and contents.

    That is the model with its parameters and data (``model``, name of the file -> content), the
    code that computes a proposal, and which way into law a value needs. The same fingerprint means
    the same numbers, whatever commit the website was built from. The packing of the archive, the
    order of the files, and comments and the order of the fields in ``huerden.yaml`` do not count.
    """
    rules = json.dumps(read_mapping(LAW_FILE), sort_keys=True).encode()
    files = {**model, RESULT_FILE.name: RESULT_FILE.read_bytes(), LAW_FILE.name: rules}
    whole = hashlib.sha256()
    for name in sorted(files):
        whole.update(f"{name}\n{hashlib.sha256(files[name]).hexdigest()}\n".encode())
    return whole.hexdigest()


def bundled_model(dist: Path) -> dict[str, bytes]:
    """The model as the browser gets it, name of the file -> content."""
    if not (dist / MODEL_BUNDLE).is_file():
        raise PlatformError(f"{MODEL_BUNDLE} fehlt. Zuerst die ganze Seite bauen")
    with zipfile.ZipFile(dist / MODEL_BUNDLE) as archive:
        return {name: archive.read(name) for name in archive.namelist()}


def write_model(dist: Path) -> None:
    """``daten/plattform/modell.json``: the model this website shows (form ``Model``).

    Every note, draft and result names it. Browser and server read the same file. The commit is for
    people and changes with every build. ``fingerprint`` changes only with the model itself, so it
    alone says whether a proposal was computed with the model of today.

    People's own charts and talks also show series of our charts, and those change without the
    model. For them ``modell-grafiken.json`` holds the same with a fingerprint over both.
    """
    stand = json.loads((dist / "daten" / "stand.json").read_text(encoding="utf-8"))
    runs = json.loads((dist / "daten" / "laeufe.json").read_text(encoding="utf-8"))
    model = {
        "version": stand["version"],
        "commit": stand["commit"],
        "fingerprint": fingerprint(bundled_model(dist)),
        "data_as_of": f"{runs['model']['base_year']}-12-31",
    }
    write(dist / "daten" / FOLDER / "modell.json", json.dumps(model))
    known, series = dist / "daten" / "fakten" / "pruefwert.json", ""
    if known.parent.is_dir():  # without it nobody would notice a new number in our charts
        if not known.is_file():
            raise PlatformError("daten/fakten/pruefwert.json fehlt. Zuerst web/fakten/bauen.py")
        series = json.loads(known.read_text(encoding="utf-8"))["fingerprint"]
    both = hashlib.sha256(f"{model['fingerprint']}\n{series}\n".encode()).hexdigest()
    charts = json.dumps({**model, "fingerprint": both})
    write(dist / "daten" / FOLDER / "modell-grafiken.json", charts)


def write_moves(dist: Path) -> None:
    """``daten/plattform/anker.json``: places notes hang on, and what they are called today."""
    write(dist / "daten" / FOLDER / "anker.json", json.dumps(read_mapping(MOVES)))


def write_texts(dist: Path, language: str) -> None:
    """Every ``<part>.yaml`` as ``daten/plattform/texte-<part>.json``."""
    target = dist / "daten" / FOLDER
    for path in sorted((TEXTS_DIR / language / FOLDER).glob("*.yaml")):
        texts = read_mapping(path)
        if not all(isinstance(key, str) and isinstance(text, str) for key, text in texts.items()):
            raise PlatformError(f'{path.name}: jeder Eintrag ist «schlüssel: "Text"»')
        content = json.dumps(texts, ensure_ascii=False, separators=(",", ":"))
        write(target / f"texte-{path.stem}.json", content)


def replace_once(page: str, pattern: str, new: str, what: str) -> str:
    """Replace the one place that ``pattern`` finds. No place or two places stop the build."""
    changed, count = re.subn(pattern, lambda _: new, page, flags=re.S)
    if count != 1:
        raise PlatformError(f"Rahmen: {what} steht {count} Mal da, nicht einmal")
    return changed


BODY = re.compile(
    r'<body data-page="([^"]*)" data-root="([^"]*)"(?: data-(?!plattform)[\w-]+="[^"]*")*>'
)
"""The start of a page that is not dressed yet. What else it says stays (``js/wache.js``)."""
RELATIVE = re.compile(r'\b(href|src)="(?![a-z]+:|/|#)([^"]*)"')
KEY = re.compile(r"\{\{([a-z_.]+)\}\}")
FACT = re.compile(r"\[\[([su]) (\w+)\]\]")
RULE = re.compile(r" ?<!--(ab|wenn|ohne) ([\w-]+)-->")


@dataclass(frozen=True)
class Frame:
    """What menu, account and foot of every page are made of in one build."""

    state: State
    pages: tuple[Page, ...]
    names: frozenset[str]
    """Address of every page of this build, without ``.html``."""
    texts: Mapping[str, str]
    facts: Mapping[str, Mapping[str, Any]]
    """``s``: state of the build (``daten/stand.json``), ``u``: the settings of ``site.yaml``."""
    public: bool
    """Whether this build shows the source code (``quellcode_oeffentlich``)."""

    def template(self, name: str, **values: str) -> str:
        """A file of ``web/templates/plattform/`` with its texts, facts and rules applied."""
        source = (TEMPLATES_DIR / f"{name}.html").read_text(encoding="utf-8")

        def text(match: re.Match[str]) -> str:
            key = match.group(1)
            if key in values:
                return values[key]
            if key not in self.texts:
                raise PlatformError(f"{name}.html: der Text «{key}» fehlt")
            return html.escape(self.texts[key])

        return self.rules(self.known(KEY.sub(text, source)))

    def known(self, text: str) -> str:
        """The tokens for version, dates and addresses, which need no run of the model."""

        def fact(match: re.Match[str]) -> str:
            kind, key = match.groups()
            if key not in self.facts[kind]:
                raise PlatformError(f"{match.group(0)}: diese Angabe gibt es nicht")
            return html.escape(str(self.facts[kind][key]))

        return FACT.sub(fact, text)

    def rules(self, text: str) -> str:
        """Every line whose marks hold, without the marks (see the head of this file)."""

        def holds(rule: str, value: str) -> bool:
            if rule == "ab":
                if value not in STAGES:
                    raise PlatformError(f"<!--ab {value}-->: es gibt nur die Stufen 1, 2 und 3")
                return int(value) <= self.state.stage
            if value not in ADDRESSES | {SOURCE}:
                raise PlatformError(f"<!--{rule} {value}-->: diese Seite ist nicht vorgesehen")
            there = self.public if value == SOURCE else value in self.names
            return there == (rule == "wenn")

        lines = []
        for line in text.split("\n"):
            marks = RULE.findall(line)
            if all(holds(*mark) for mark in marks):
                lines.append(RULE.sub("", line) if marks else line)
        return "\n".join(lines)

    def menu(self, page: str) -> str:
        """The entries of the main navigation; the one the page belongs to is marked.

        A page in a folder (``grafiken/wer-bezahlt-die-ahv``) belongs to the entry of the folder.
        """
        own = {entry.name: entry for entry in self.pages}
        top = page.partition("/")[0]
        section = own[page].section if page in own else SECTIONS.get(top, top)
        items = []
        for name in MENU:
            entry = own.get(name)
            if name not in self.names or (
                entry is not None
                and not entry.replaces
                and (entry.menu_from is None or entry.menu_from > self.state.stage)
            ):
                continue
            here = {section: ' aria-current="true"', page: ' aria-current="page"'}.get(name, "")
            label = html.escape(self.texts[f"nav.{name}"])
            address = "/" if name == "index" else f"/{name}"
            items.append(f'        <li><a href="{address}"{here}>{label}</a></li>')
        return "\n".join(items)


def frame_of(dist: Path, state: State, pages: list[Page], language: str) -> Frame:
    """Collect what the frame needs from the finished website and the texts of the platform."""

    def read(name: str) -> dict[str, Any]:
        content: dict[str, Any] = json.loads(
            (dist / "daten" / f"{name}.json").read_text(encoding="utf-8")
        )
        return content

    own = read_mapping(TEXTS_DIR / language / FOLDER / "rahmen.yaml")
    today = {path.relative_to(dist).with_suffix("").as_posix() for path in finished_pages(dist)}
    return Frame(
        state=state,
        pages=tuple(pages),
        names=frozenset(today | {page.name for page in pages}),
        texts={**read("texte"), **own},
        facts={"s": read("stand"), "u": read_mapping(SITE_FILE)},
        public=read("seite")["quellcode_oeffentlich"],
    )


def moved_from(settings: Mapping[str, Any]) -> str:
    """``data-umzug``: the former and the new address. Empty as long as the site did not move."""
    old, new = settings.get("alte_adresse"), settings.get("site_url")
    if not old or not new or new == f"https://{old}":
        return ""
    return f' data-umzug="{html.escape(f"{old} {new}")}"'


def dress(
    page: str, frame: Frame, styles: tuple[str, ...] = (), scripts: tuple[str, ...] = ()
) -> str:
    """A finished page with menu, account, foot, style sheets and scripts of the platform."""
    match = BODY.search(page)
    if match is None:
        raise PlatformError("Rahmen: <body> mit data-page und data-root fehlt")
    name, root = match.groups()
    state = frame.state
    moved = moved_from(frame.facts["u"])
    extra = f' data-plattform="{state.mode}" data-stufe="{state.stage}"{moved}'
    page = page.replace(match.group(0), f"{match.group(0)[:-1]}{extra}>")
    page = replace_once(
        page,
        r'<div class="leiste" .*?(?=\n<main id="inhalt")',
        frame.template("leiste", menue=frame.menu(name)),
        "die Leiste mit dem Menü",
    )
    page = replace_once(
        page, r'<footer class="fuss">.*?</footer>\n', frame.template("fuss"), "der Fuss"
    )
    if "anmelden" in frame.names:
        page = replace_once(
            page,
            r"(?<=</p>\n)(?=  </div>\n</header>)",
            frame.template("konto"),
            "der Platz für das Konto",
        )
    links = "".join(
        f'<link rel="stylesheet" href="{root}css/{FOLDER}/{style}.css">\n'
        for style in ("plattform", *styles)
    )
    loads = ["rahmen", *scripts, *(["vorschau"] if state.mode == "vorschau" else [])]
    tags = "".join(
        f'<script type="module" src="{root}js/{FOLDER}/{script}.js"></script>\n' for script in loads
    )
    page = page.replace("</head>\n", f"{links}</head>\n", 1)
    page = frame.rules(page.replace("</body>\n", f"{tags}</body>\n", 1))
    return page if frame.public else GITHUB_LINK.sub(r"\1", page)


def in_frame(finished: str, page: Page, content: str) -> str:
    """A page of the platform in the frame of a finished page of the website, not dressed yet.

    Its links start at the top of the site, because ``/vorschlag/K7M2QX`` shows the same file.
    """
    title, description = html.escape(page.title), html.escape(page.description)
    robots = "" if page.found else '\n<meta name="robots" content="noindex">'
    finished = RELATIVE.sub(r'\1="/\2"', finished)
    for pattern, new, what in (
        (r"<title>[^<]*</title>", f"<title>{title} · OpenAHV</title>", "der Titel"),
        (
            r'<meta name="description" content="[^"]*">',
            f'<meta name="description" content="{description}">{robots}',
            "die Beschreibung",
        ),
        (
            r'(?<=<body )data-page="[^"]*" data-root="[^"]*"',
            f'data-page="{page.name}" data-root="/"',
            "der Anfang des Inhalts",
        ),
        (
            r'(?<=<main id="inhalt" class="breite inhalt">\n).*(?=</main>)',
            content,
            "der Platz für den Inhalt",
        ),
        (
            r'<script type="module" src="/js/(?!kopf\.js)[^"]*"></script>\n',
            "",
            "das Skript der Seite",
        ),
    ):
        finished = replace_once(finished, pattern, new, what)
    return finished


def render(page: Page, frame: Frame, fill: Callable[[str], str] | None) -> str:
    """The body of a page as HTML. ``fill`` puts the numbers of the model in (``[[q …]]``)."""
    content = MarkdownIt("commonmark", {"html": True}).enable("table").render(page.body)
    if page.scripts and content.count("data-platz") != 1:
        raise PlatformError(f"{page.name}: genau ein <div data-platz></div> für das Skript fehlt")
    content = frame.known(content)
    content = fill(content) if fill else re.sub(r"\[\[[^\]]*\]\]", "…", content)
    if " style=" in content:
        raise PlatformError(
            f"{page.name}: das Attribut «style» sperrt die Seite, es braucht eine Klasse"
        )
    return content


IMPORT = re.compile(r'(?m)^(?:import|export)\b(?:[^"\';]*?\bfrom)?\s*"(\.[^"]+)"')
"""A script that another one always needs. Those behind ``import(…)`` load only when used."""


def with_preloads(finished: str, dist: Path, scripts: tuple[str, ...]) -> str:
    """Name every script a page needs in its head.

    Without it the browser finds them one after the other, each a round trip later than the one
    before. On a slow phone that was half of the time until something stands on the page.
    """
    waiting = [dist / "js" / FOLDER / f"{name}.js" for name in scripts]
    seen = {path.resolve() for path in waiting}
    found: list[Path] = []
    while waiting:
        script = waiting.pop(0)
        for name in IMPORT.findall(script.read_text(encoding="utf-8")):
            path = (script.parent / name).resolve()
            if path not in seen and path.is_file():
                seen.add(path)
                found.append(path)
                waiting.append(path)
    root = dist.resolve()
    links = "".join(
        f'<link rel="modulepreload" href="/{path.relative_to(root).as_posix()}">\n'
        for path in found
    )
    return finished.replace("</head>\n", f"{links}</head>\n", 1)


def check_files(dist: Path, page: str, styles: tuple[str, ...], scripts: tuple[str, ...]) -> None:
    """Stop the build if a page names a style sheet or a script that is not there."""
    names = [f"css/{FOLDER}/{name}.css" for name in styles]
    names += [f"js/{FOLDER}/{name}.js" for name in scripts]
    if missing := [name for name in names if not (dist / name).is_file()]:
        raise PlatformError(f"{page}: {', '.join(missing)} gibt es nicht")


def write(path: Path, content: str) -> None:
    """Write a text file the same way on every system."""
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content, encoding="utf-8", newline="\n")


def build(
    dist: Path,
    state: State,
    language: str = "de",
    fill: Callable[[str], str] | None = None,
) -> list[str]:
    """Bring the platform in ``dist`` to a state and return the addresses of its pages.

    Parameters
    ----------
    dist : Path
        A finished build of the website.
    state : State
        With ``aus`` everything of the platform is taken out again.
    language : str
        Language of the texts.
    fill : callable, optional
        Fills the tokens for numbers of the model. Without it (a quick build of the platform
        alone) a number in a page of the platform shows as «…».
    """
    remove(dist)
    if state.mode == "aus":
        remove_parts(dist)
        return []
    copy_static(dist)
    write_model(dist)
    write_moves(dist)
    write_texts(dist, language)
    everything = all_pages(language)
    if state.mode != "vorschau":
        drop_preview(dist, everything)
    pages = [page for page in everything if is_shown(page, state)]
    names = [f"{page.name}.html" for page in pages]
    write(dist / "daten" / FOLDER / "seiten.json", json.dumps(names))  # first, for :func:`remove`
    frame = frame_of(dist, state, pages, language)
    around = (dist / FRAME_PAGE).read_text(encoding="utf-8")
    today, other = store(dist) / "heute", store(dist) / "mit"
    for path in finished_pages(dist):
        name = path.relative_to(dist)
        (today / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(path, today / name)
        source = other / name if (other / name).is_file() else path
        attached = ATTACHED.get(name.with_suffix("").as_posix(), ((), ()))
        check_files(dist, name.stem, *attached)
        write(path, dress(source.read_text(encoding="utf-8"), frame, *attached))
    for page in pages:
        target = dist / f"{page.name}.html"
        if target.exists() != page.replaces:
            what = "gibt es noch nicht" if page.replaces else "hat schon eine Seite (ersetzt: ja)"
            raise PlatformError(f"{page.name}: diese Adresse {what}")
        check_files(dist, page.name, page.styles, page.scripts)
        content = in_frame(around, page, render(page, frame, fill))
        finished = dress(content, frame, page.styles, page.scripts)
        write(target, with_preloads(finished, dist, page.scripts))
    lines = "".join(f"  {name}: {value}\n" for name, value in HEADERS.items())
    write(dist / "_headers", f"/*\n{lines}")
    if state.mode == "vorschau":  # no server: the web server itself shows the frame for every code
        rules = [f"/{name}/* /{name} 200\n" for name in DYNAMIC if f"{name}.html" in names]
        write(dist / "_redirects", "".join(rules))
    return names


def main() -> int:
    """Refresh the platform in a finished build."""
    parser = argparse.ArgumentParser(description=(__doc__ or "").splitlines()[0])
    parser.add_argument(
        "--dist", type=Path, default=DIST_DIR, help="gebaute Seite (Standard: web/dist)"
    )
    arguments = parser.parse_args()
    if not (arguments.dist / FRAME_PAGE).is_file():
        print("Zuerst die ganze Seite bauen: uv run python web/build.py", file=sys.stderr)
        return 1
    try:
        config = read_mapping(SITE_FILE)
        state = read_state(config)
        names = build(arguments.dist, state, str(config["language"]))
    except PlatformError as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    print(f"Plattform {state.mode}, Stufe {state.stage}: {len(names)} Seiten -> {arguments.dist}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
