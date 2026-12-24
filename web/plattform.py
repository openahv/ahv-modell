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
    script: konten/anmelden      scripts in static/js/plattform/, separated by spaces
    style: konten                style sheets in static/css/plattform/, separated by spaces
    ersetzt: ja                  only if the website already has a page with this address
    nur: vorschau                only for a page that never reaches the real site
    ---

    # Anmelden

    <div data-platz></div>

The script draws into ``<div data-platz></div>``. Title and introduction stand in the file, so they
are there at once. ``muster-notizen.md`` is a small example of a whole page.

The sentences of the scripts stand in ``web/texts/<language>/plattform/<part>.yaml``.
"""

from __future__ import annotations

import argparse
import html
import json
import os
import re
import shutil
import sys
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import yaml
from markdown_it import MarkdownIt

WEB_DIR = Path(__file__).resolve().parent
DIST_DIR = WEB_DIR / "dist"
STATIC_DIR = WEB_DIR / "static"
TEXTS_DIR = WEB_DIR / "texts"
SITE_FILE = WEB_DIR / "site.yaml"

MODES = ("aus", "vorschau", "an")
STAGES = ("1", "2", "3")
FOLDER = "plattform"
PREVIEW_ONLY = ("js/plattform/attrappe", "js/plattform/attrappe.js", "js/plattform/vorschau.js")
"""Files of the server inside the browser. They are only in the preview."""

FRAME_PAGE = "grenzen.html"
"""A finished page of the website whose frame (head, menu, foot) the pages of the platform take."""

DYNAMIC = {"vorschlag": 2, "person": 2, "grafik": 3, "folien": 3}
"""Pages with a code in the address (``/vorschlag/K7M2QX``) and the stage that opens them."""

HEADERS = {
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
    "Strict-Transport-Security": "max-age=31536000",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Permissions-Policy": "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
}
"""Headers of every file, the same as in ``server/src/rahmen/kopfzeilen.js``.

The rest of the content security policy stands in the head of each page (``frame.html``). A page
cannot say there that nobody may show it inside a frame, only a header can.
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
    scripts: tuple[str, ...]
    styles: tuple[str, ...]
    preview_only: bool
    replaces: bool
    body: str


def read_state(config: Mapping[str, Any], environment: Mapping[str, str] = os.environ) -> State:
    """The switch and the stage from ``site.yaml``, or from the environment for a local build."""
    mode = environment.get("OPENAHV_PLATTFORM") or str(config.get("plattform", "aus"))
    # YAML reads a bare «on» or «off» as a truth value. The German words stay words.
    if mode not in MODES:
        raise PlatformError(f"plattform: «{mode}» gibt es nicht, nur {', '.join(MODES)}")
    stage = environment.get("OPENAHV_STUFE") or str(config.get("plattform_stufe", 1))
    if stage not in STAGES:
        raise PlatformError(f"plattform_stufe: «{stage}» gibt es nicht, nur 1, 2 oder 3")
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
    known = {"title", "description", "stufe", "menue_ab", "script", "style", "ersetzt", "nur"}
    if unknown := set(fields) - known:
        raise PlatformError(f"{path.name}: unbekannte Angabe {', '.join(sorted(unknown))}")
    if missing := {"title", "description", "stufe"} - set(fields):
        raise PlatformError(f"{path.name}: es fehlt {', '.join(sorted(missing))}")
    menu = fields.get("menue_ab", "nie")
    if fields["stufe"] not in STAGES or menu not in (*STAGES, "nie"):
        raise PlatformError(
            f"{path.name}: stufe und menue_ab sind 1, 2 oder 3, menue_ab auch «nie»"
        )
    return Page(
        name=path.stem,
        title=fields["title"],
        description=fields["description"],
        stage=int(fields["stufe"]),
        menu_from=None if menu == "nie" else int(menu),
        scripts=tuple(fields.get("script", "").split()),
        styles=tuple(fields.get("style", "").split()),
        preview_only=fields.get("nur") == "vorschau",
        replaces=fields.get("ersetzt") == "ja",
        body=body,
    )


def all_pages(language: str) -> list[Page]:
    """Every page there is, in the order of their names."""
    folder = TEXTS_DIR / language / FOLDER / "seiten"
    return [read_page(path) for path in sorted(folder.glob("*.md"))]


def is_shown(page: Page, state: State) -> bool:
    """Whether this build shows a page."""
    return page.stage <= state.stage and (state.mode == "vorschau" or not page.preview_only)


def originals(dist: Path) -> Path:
    """Where the pages of the website wait that a page of the platform stands in for."""
    return dist.with_name(f"{dist.name}-original")


def remove(dist: Path) -> None:
    """Take everything out of ``dist`` that an earlier run of :func:`build` put there."""
    listed = dist / "daten" / FOLDER / "seiten.json"
    if listed.exists():
        for name in json.loads(listed.read_text(encoding="utf-8")):
            (dist / name).unlink(missing_ok=True)
            if (original := originals(dist) / name).exists():
                original.replace(dist / name)
    shutil.rmtree(originals(dist), ignore_errors=True)
    for name in ("js", "css", "daten"):
        shutil.rmtree(dist / name / FOLDER, ignore_errors=True)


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


def write_model(dist: Path) -> None:
    """``daten/plattform/modell.json``: the model this website shows (form ``Model``).

    Every note, draft and result names it. Browser and server read the same file.
    """
    stand = json.loads((dist / "daten" / "stand.json").read_text(encoding="utf-8"))
    runs = json.loads((dist / "daten" / "laeufe.json").read_text(encoding="utf-8"))
    model = {
        "version": stand["version"],
        "commit": stand["commit"],
        "data_as_of": f"{runs['model']['base_year']}-12-31",
    }
    target = dist / "daten" / FOLDER / "modell.json"
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(model), encoding="utf-8", newline="\n")


def write_texts(dist: Path, language: str) -> None:
    """Every ``<part>.yaml`` as ``daten/plattform/texte-<part>.json``."""
    target = dist / "daten" / FOLDER
    target.mkdir(parents=True, exist_ok=True)
    for path in sorted((TEXTS_DIR / language / FOLDER).glob("*.yaml")):
        texts = yaml.safe_load(path.read_text(encoding="utf-8")) or {}
        if not all(isinstance(key, str) and isinstance(text, str) for key, text in texts.items()):
            raise PlatformError(f'{path.name}: jeder Eintrag ist «schlüssel: "Text"»')
        content = json.dumps(texts, ensure_ascii=False, separators=(",", ":"))
        (target / f"texte-{path.stem}.json").write_text(content, encoding="utf-8", newline="\n")


def replace_once(page: str, pattern: str, new: str, what: str) -> str:
    """Replace the one place that ``pattern`` finds. No place or two places stop the build."""
    changed, count = re.subn(pattern, lambda _: new, page, flags=re.S)
    if count != 1:
        raise PlatformError(f"Rahmen: {what} steht {count} Mal da, nicht einmal")
    return changed


MARK = "<!--plattform-->"
"""The end of every line that :func:`dress` adds to a finished page."""

BODY = re.compile(r'<body data-page="([^"]*)" data-root="([^"]*)"[^>]*>')
RELATIVE = re.compile(r'\b(href|src)="(?![a-z]+:|/|#)([^"]*)"')


def undress(page: str) -> str:
    """A page without the lines that an earlier run added."""
    if MARK not in page:
        return page
    return "\n".join(line for line in page.split("\n") if not line.endswith(MARK))


def dress(
    page: str, state: State, styles: tuple[str, ...] = (), scripts: tuple[str, ...] = ()
) -> str:
    """A finished page with what the platform needs: switch, stage, style sheets, scripts.

    Every line it adds ends with a mark, so a second run replaces it instead of adding it again.
    """
    page = undress(page)
    match = BODY.search(page)
    if match is None:
        raise PlatformError("Rahmen: <body> mit data-page und data-root fehlt")
    name, root = match.groups()
    extra = (
        "" if state.mode == "aus" else f' data-plattform="{state.mode}" data-stufe="{state.stage}"'
    )
    page = page.replace(match.group(0), f'<body data-page="{name}" data-root="{root}"{extra}>')
    if state.mode == "aus":
        return page
    links = [
        f'<link rel="stylesheet" href="{root}css/{FOLDER}/{name}.css">'
        for name in ("plattform", *styles)
    ]
    loads = [*(["vorschau"] if state.mode == "vorschau" else []), *scripts]
    tags = [f'<script type="module" src="{root}js/{FOLDER}/{name}.js"></script>' for name in loads]
    page = page.replace("</head>\n", "".join(f"{line}{MARK}\n" for line in links) + "</head>\n", 1)
    return page.replace("</body>\n", "".join(f"{line}{MARK}\n" for line in tags) + "</body>\n", 1)


def in_frame(frame: str, page: Page, state: State, content: str) -> str:
    """A page of the platform in the frame of a finished page of the website.

    Its links start at the top of the site, because ``/vorschlag/K7M2QX`` shows the same file.
    """
    title, description = html.escape(page.title), html.escape(page.description)
    frame = RELATIVE.sub(r'\1="/\2"', undress(frame))
    frame = replace_once(
        frame, r"<title>[^<]*</title>", f"<title>{title} · OpenAHV</title>", "der Titel"
    )
    frame = replace_once(
        frame,
        r'<meta name="description" content="[^"]*">',
        f'<meta name="description" content="{description}">',
        "die Beschreibung",
    )
    frame = replace_once(
        frame,
        BODY.pattern,
        f'<body data-page="{page.name}" data-root="/">',
        "der Anfang des Inhalts",
    )
    frame = replace_once(
        frame,
        r'(?<=<main id="inhalt" class="breite inhalt">\n).*(?=</main>)',
        content,
        "der Platz für den Inhalt",
    )
    frame = replace_once(
        frame,
        r'<script type="module" src="/js/(?!kopf\.js)[^"]*"></script>\n',
        "",
        "das Skript der Seite",
    )
    frame = frame.replace(' aria-current="page"', "")
    return dress(frame, state, page.styles, page.scripts)


def render(page: Page, fill: Callable[[str], str] | None) -> str:
    """The body of a page as HTML. ``fill`` puts the numbers of the model in (``[[q …]]``)."""
    content = MarkdownIt("commonmark", {"html": True}).enable("table").render(page.body)
    if page.scripts and content.count("data-platz") != 1:
        raise PlatformError(f"{page.name}: genau ein <div data-platz></div> für das Skript fehlt")
    content = fill(content) if fill else re.sub(r"\[\[[^\]]*\]\]", "…", content)
    if " style=" in content:
        raise PlatformError(
            f"{page.name}: das Attribut «style» sperrt die Seite, es braucht eine Klasse"
        )
    return content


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
        alone) a number shows as «…».
    """
    remove(dist)
    for name in ("_headers", "_redirects"):
        (dist / name).unlink(missing_ok=True)
    for path in sorted(dist.rglob("*.html")):
        if "pyodide" not in path.relative_to(dist).parts:
            source = path.read_text(encoding="utf-8")
            if (dressed := dress(source, state)) != source:
                path.write_text(dressed, encoding="utf-8", newline="\n")
    if state.mode == "aus":
        return []
    copy_static(dist)
    write_model(dist)
    write_texts(dist, language)
    everything = all_pages(language)
    if state.mode != "vorschau":
        drop_preview(dist, everything)
    pages = [page for page in everything if is_shown(page, state)]
    frame = (dist / FRAME_PAGE).read_text(encoding="utf-8")
    for page in pages:
        target = dist / f"{page.name}.html"
        if target.exists() != page.replaces:
            what = "gibt es noch nicht" if page.replaces else "hat schon eine Seite (ersetzt: ja)"
            raise PlatformError(f"{page.name}: diese Adresse {what}")
        if page.replaces:
            originals(dist).mkdir(exist_ok=True)
            shutil.copy2(target, originals(dist) / target.name)
        for name in (
            *(f"js/{FOLDER}/{x}.js" for x in page.scripts),
            *(f"css/{FOLDER}/{x}.css" for x in page.styles),
        ):
            if not (dist / name).is_file():
                raise PlatformError(f"{page.name}: {name} gibt es nicht")
        target.write_text(
            in_frame(frame, page, state, render(page, fill)), encoding="utf-8", newline="\n"
        )
    names = [f"{page.name}.html" for page in pages]
    (dist / "daten" / FOLDER / "seiten.json").write_text(
        json.dumps(names), encoding="utf-8", newline="\n"
    )
    lines = "".join(f"  {name}: {value}\n" for name, value in HEADERS.items())
    (dist / "_headers").write_text(f"/*\n{lines}", encoding="utf-8", newline="\n")
    if state.mode == "vorschau":  # no server: the web server itself shows the frame for every code
        rules = [f"/{name}/* /{name} 200\n" for name in DYNAMIC if f"{name}.html" in names]
        (dist / "_redirects").write_text("".join(rules), encoding="utf-8", newline="\n")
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
    config = yaml.safe_load(SITE_FILE.read_text(encoding="utf-8"))
    try:
        state = read_state(config)
        names = build(arguments.dist, state, str(config["language"]))
    except PlatformError as error:
        print(f"Fehler: {error}", file=sys.stderr)
        return 1
    print(f"Plattform {state.mode}, Stufe {state.stage}: {len(names)} Seiten -> {arguments.dist}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
