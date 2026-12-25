"""Build of the website: every link leads somewhere, nothing comes from another server, the fixed
sentences are on every page, the numbers in the texts are those of the model, the text catalogue
has every key the code asks for, and the model bundle is what the browser needs."""

import functools
import gzip
import http.client
import http.server
import importlib.util
import itertools
import json
import marshal
import os
import random
import re
import shutil
import subprocess
import sys
import textwrap
import threading
import typing
import zipfile
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from types import ModuleType
from typing import Any, NamedTuple
from urllib.parse import unquote

import pandas as pd
import pytest

from ahv_model import __version__, paths, web_export, web_pots
from ahv_model.decisions import Decision, load_catalog
from ahv_model.decisions import anchor as fixed_anchor
from ahv_model.effects import FLOWS, SUMS
from ahv_model.expenditure_growth import CAUSES
from ahv_model.model import run as run_model
from ahv_model.parameters import ParameterKind, ParameterSet, SetBy
from ahv_model.sources import SourceKind
from ahv_model.yaml_io import read_yaml

WEB_DIR = paths.REPO_ROOT / "web"
JS_DIR = WEB_DIR / "static" / "js"
FRAME_FILE = WEB_DIR / "templates" / "frame.html"
TEXTS_FILE = WEB_DIR / "texts" / "de" / "ui.yaml"
SLIDERS_FILE = WEB_DIR / "sliders.yaml"
SITE_FILE = WEB_DIR / "site.yaml"
PIN_FILE = WEB_DIR / "pyodide.json"
VENDOR_DIR = WEB_DIR / "vendor" / "pyodide"
CATALOG_DIR = paths.REPO_ROOT / "docs" / "entscheidungen"

DATA_SENTENCE = (
    "Alle Daten des Modells stammen aus öffentlichen Quellen offizieller Herausgeber; "
    "internationale Quellen und Fachliteratur dienen nur zum Vergleich und für Bandbreiten."
)
REVIEW_SENTENCE = "Bisher nur von KI geprüft; eine Prüfung durch Fachleute steht aus."
NBSP = " "


def load_web_module(name: str, file: str) -> ModuleType:
    """Load a script of ``web/`` (it is not a package) under a name of its own."""
    spec = importlib.util.spec_from_file_location(name, WEB_DIR / file)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module  # dataclasses look their module up here
    spec.loader.exec_module(module)
    return module


build = load_web_module("web_build", "build.py")
serve = load_web_module("web_serve", "serve.py")
fetch_pyodide = load_web_module("web_fetch_pyodide", "fetch_pyodide.py")
translate_packages = load_web_module("web_translate_packages", "translate_packages.py")


# --------------------------------------------------------------------------------------
# The built site, read the way a browser reads it
# --------------------------------------------------------------------------------------


class Built(NamedTuple):
    """The folder of one build and what ``build.build`` returned."""

    dist: Path
    result: dict[str, Any]


@pytest.fixture(scope="module")
def built(tmp_path_factory: pytest.TempPathFactory) -> Built:
    """The whole site, built once for this module (takes up to a minute)."""
    dist = tmp_path_factory.mktemp("dist")
    return Built(dist, build.build(dist))


class PageParser(HTMLParser):
    """What the tests ask of a page: its tags, its ids and the buttons that show a number."""

    def __init__(self, text: str) -> None:
        super().__init__(convert_charrefs=True)
        self.text = text
        self.tags: list[tuple[str, dict[str, str]]] = []
        self.ids: set[str] = set()
        self.numbers: list[tuple[str, str]] = []  # (data-woher, text shown in the button)
        self._open: list[str] | None = None
        self.feed(text)
        self.close()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {name: value or "" for name, value in attrs}
        self.tags.append((tag, attributes))
        if "id" in attributes:
            self.ids.add(attributes["id"])
        if (
            tag == "button"
            and "zahl" in attributes.get("class", "").split()
            and "data-woher" in attributes
        ):
            self._open = [attributes["data-woher"], ""]

    def handle_data(self, data: str) -> None:
        if self._open is not None:
            self._open[1] += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "button" and self._open is not None:
            self.numbers.append((self._open[0], self._open[1]))
            self._open = None

    def references(self) -> list[tuple[str, str]]:
        """Every ``href`` and ``src`` as (tag, value)."""
        return [
            (tag, attributes[name])
            for tag, attributes in self.tags
            for name in ("href", "src")
            if name in attributes
        ]

    def meta(self, http_equiv: str) -> list[str]:
        """The ``content`` of every ``<meta http-equiv=...>`` of the page."""
        return [
            attributes.get("content", "")
            for tag, attributes in self.tags
            if tag == "meta" and attributes.get("http-equiv", "").lower() == http_equiv.lower()
        ]


def site_files(dist: Path, pattern: str) -> list[Path]:
    """Files of the site that match the pattern, without the Python runtime (``pyodide/``)."""
    return sorted(
        path for path in dist.rglob(pattern) if "pyodide" not in path.relative_to(dist).parts
    )


@pytest.fixture(scope="module")
def pages(built: Built) -> dict[str, PageParser]:
    """Every built page, parsed, by its path relative to the site."""
    return {
        path.relative_to(built.dist).as_posix(): PageParser(path.read_text(encoding="utf-8"))
        for path in site_files(built.dist, "*.html")
    }


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


# --------------------------------------------------------------------------------------
# Links and files
# --------------------------------------------------------------------------------------

SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*:")
SETTING = re.compile(r"[a-z0-9_]+=[^&=]+(?:&[a-z0-9_]+=[^&=]+)*")
"""A fragment such as ``#reference_age_men=66&s=low`` is no anchor: the calculator reads it as a
setting of its sliders (``tests/test_web_ux.py`` checks the settings the pages link to)."""
OUTSIDE = ("http:", "https:", "mailto:")


def broken_reference(
    dist: Path, source: Path, value: str, pages: dict[str, PageParser]
) -> str | None:
    """Why an internal reference of the page ``source`` leads nowhere, or ``None``."""
    target, _, fragment = value.partition("#")
    target = target.partition("?")[0]
    # Only the page for a missing address starts at the root: it is shown under any folder.
    if target.startswith("/") != (source.name == "404.html" and bool(target)):
        return "starts at the root of the server" if target.startswith("/") else "not from the root"
    folder = dist if target.startswith("/") else source.parent
    path = Path(os.path.normpath(folder / unquote(target).lstrip("/"))) if target else source
    if not path.is_relative_to(os.path.normpath(dist)):
        return "leaves the site"
    if path.is_dir():
        path = path / "index.html"
    if not path.is_file():
        return "no such file"
    if fragment and not SETTING.fullmatch(unquote(fragment)):
        parsed = pages.get(path.relative_to(os.path.normpath(dist)).as_posix())
        if parsed is None:
            return "anchor in a file that is not a page"
        if unquote(fragment) not in parsed.ids:
            return f"no id «{unquote(fragment)}» in the target page"
    return None


def test_every_internal_link_and_anchor_of_every_page_exists(
    built: Built, pages: dict[str, PageParser]
) -> None:
    problems: list[str] = []
    internal = outside = 0
    for name, page in pages.items():
        for tag, value in page.references():
            if value.lower().startswith(OUTSIDE):
                outside += 1  # counted, never fetched
            elif value.lower().startswith("data:"):
                continue
            elif SCHEME.match(value):
                problems.append(f"{name}: <{tag}> {value}: scheme the site does not use")
            else:
                internal += 1
                reason = broken_reference(built.dist, built.dist / name, value, pages)
                if reason:
                    problems.append(f"{name}: <{tag}> {value}: {reason}")
    assert len(pages) > 30 and internal > 500 and outside > 10, (len(pages), internal, outside)
    assert not problems, "\n".join(sorted(set(problems)))


def test_no_page_has_a_style_attribute_the_content_security_policy_would_block(
    pages: dict[str, PageParser],
) -> None:
    """The frame allows styles from the site's own files only (``style-src 'self'``)."""
    problems = [
        f'{name}: <{tag} style="{attributes["style"]}">'
        for name, page in pages.items()
        for tag, attributes in page.tags
        if "style" in attributes
    ]
    assert not problems, "\n".join(sorted(set(problems)))


def test_the_check_of_links_finds_a_missing_file_and_a_missing_anchor(tmp_path: Path) -> None:
    (tmp_path / "a.html").write_text('<h1 id="here">a</h1>', encoding="utf-8")
    (tmp_path / "sub").mkdir()
    (tmp_path / "sub" / "index.html").write_text("<p>b</p>", encoding="utf-8")
    pages = {"a.html": PageParser('<h1 id="here">a</h1>'), "sub/index.html": PageParser("<p>b</p>")}
    source = tmp_path / "sub" / "index.html"

    def check(value: str) -> str | None:
        return broken_reference(tmp_path, source, value, pages)

    assert check("../a.html#here") is None
    assert check("../a.html") is None
    assert check("#top") is not None  # «top» is no id of this page
    assert check("") is None
    assert check("../a.html#gone") == "no id «gone» in the target page"
    assert check("../b.html") == "no such file"
    assert check("../../outside.html") == "leaves the site"
    assert check("./") is None  # a folder is its index.html
    assert check("/a.html") == "starts at the root of the server"
    source = tmp_path / "404.html"
    assert check("/a.html#here") is None
    assert check("/sub/") is None
    assert check("/b.html") == "no such file"
    assert check("a.html") == "not from the root"  # under /sub/ it would lead to /sub/a.html


def local_answers(folder: Path, *addresses: str) -> dict[str, tuple[int, str | None, bytes]]:
    """What the local server answers from a folder: status, new address and content."""
    handler = functools.partial(serve.Handler, directory=str(folder))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    answers = {}
    try:
        for address in addresses:
            connection = http.client.HTTPConnection("127.0.0.1", server.server_port, timeout=10)
            connection.request("GET", address, headers={"Accept-Encoding": "gzip"})
            response = connection.getresponse()
            answers[address] = (response.status, response.getheader("Location"), response.read())
            connection.close()
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=10)
    return answers


def test_an_address_that_does_not_exist_shows_a_page_of_the_site(built: Built) -> None:
    """Without ``404.html`` the web server answers every wrong address with the start page, under
    ``/entscheide/`` even without its styles. The local server does the same as the real one."""
    text = (built.dist / "404.html").read_text(encoding="utf-8")
    assert '<body data-page="404" data-root="/" ' in text
    assert 'href="/css/site.css"' in text and 'src="/js/kopf.js"' in text
    assert "404.html" not in (built.dist / "daten" / "suche.json").read_text(encoding="utf-8")
    answers = local_answers(built.dist, "/entscheide/gibt-es-nicht.html", "/index.html")
    status, _, content = answers["/entscheide/gibt-es-nicht.html"]
    assert (status, content.decode("utf-8")) == (404, text)
    assert answers["/index.html"][0] == 200


def test_no_page_refers_into_the_runtime_folder(pages: dict[str, PageParser]) -> None:
    """The runtime is fetched by a script; in the CI it is not there at all."""
    for name, page in pages.items():
        assert not [v for _, v in page.references() if "pyodide/" in v], name


# --------------------------------------------------------------------------------------
# Nothing from foreign servers
# --------------------------------------------------------------------------------------

FOREIGN = r"""\s*["'`]\s*(?:https?:|wss?:)?//"""
FOREIGN_CSS = [re.compile(r"@import", re.I), re.compile(r"url\(\s*[\"']?\s*(?:https?:)?//", re.I)]
FOREIGN_JS = [
    re.compile(r"\bfetch\(" + FOREIGN),
    re.compile(r"\bimport\b[^;\n]*\bfrom" + FOREIGN),
    re.compile(r"\bimport\s*\(?" + FOREIGN),
    re.compile(r"\bimportScripts\(" + FOREIGN),
    re.compile(r"\bnew\s+(?:Worker|SharedWorker|EventSource|WebSocket)\(" + FOREIGN),
    re.compile(r"\bsendBeacon\(" + FOREIGN),
]
LOADED_BY = {"script", "img", "iframe", "embed", "source", "video", "audio", "track"}
LOADING_RELS = {
    "stylesheet",
    "icon",
    "preload",
    "prefetch",
    "modulepreload",
    "preconnect",
    "dns-prefetch",
    "manifest",
    "apple-touch-icon",
}
FOREIGN_ADDRESS = re.compile(r"^\s*(?:https?:)?//", re.I)


def foreign_loads(page: PageParser) -> list[str]:
    """What a page loads from outside: scripts, styles, images, frames and the like."""
    found = []
    for tag, attributes in page.tags:
        if tag in LOADED_BY and FOREIGN_ADDRESS.match(attributes.get("src", "")):
            found.append(f"<{tag} src={attributes['src']}>")
        rels = set(attributes.get("rel", "").lower().split())
        if (
            tag == "link"
            and rels & LOADING_RELS
            and FOREIGN_ADDRESS.match(attributes.get("href", ""))
        ):
            found.append(f"<link rel={attributes['rel']} href={attributes['href']}>")
        if FOREIGN_CSS[1].search(attributes.get("style", "")):
            found.append(f"<{tag} style={attributes['style']}>")
    return found


def test_no_file_of_the_site_is_loaded_from_another_server(
    built: Built, pages: dict[str, PageParser]
) -> None:
    problems = [f"{name}: {load}" for name, page in pages.items() for load in foreign_loads(page)]
    styles = site_files(built.dist, "*.css")
    scripts = site_files(built.dist, "*.js")
    assert styles and len(scripts) >= 8, (styles, scripts)  # the scan has something to scan
    for files, patterns in ((styles, FOREIGN_CSS), (scripts, FOREIGN_JS)):
        for path in files:
            text = path.read_text(encoding="utf-8")
            for pattern in patterns:
                for match in pattern.finditer(text):
                    problems.append(f"{path.relative_to(built.dist).as_posix()}: {match.group(0)}")
    assert not problems, "\n".join(problems)


@pytest.mark.parametrize(
    "html",
    [
        '<script src="https://cdn.example/x.js"></script>',
        '<link rel="stylesheet" href="//cdn.example/x.css">',
        '<link href="http://example.org/x.svg" rel="icon">',
        '<link rel="preconnect" href="https://fonts.example">',
        '<img src="https://example.org/x.png" alt="">',
        '<iframe src="https://example.org/"></iframe>',
        '<p style="background: url(https://example.org/x.png)">x</p>',
    ],
)
def test_the_scan_finds_what_a_page_loads_from_outside(html: str) -> None:
    assert foreign_loads(PageParser(html))


def test_the_scan_leaves_ordinary_links_and_own_files_alone() -> None:
    page = PageParser(
        '<a href="https://example.org/">x</a><link rel="canonical" href="https://example.org/">'
        '<script type="module" src="js/start.js"></script><img src="bild/x.svg" alt="">'
        '<link rel="icon" href="../bild/zeichen.svg">'
    )
    assert foreign_loads(page) == []


@pytest.mark.parametrize(
    "text",
    [
        'fetch("https://example.org/a.json")',
        "fetch('//example.org/a.json')",
        'import { a } from "https://example.org/a.js";',
        'import("https://example.org/a.js")',
        'importScripts("https://example.org/a.js")',
        'new Worker("https://example.org/w.js")',
        'new WebSocket("wss://example.org/")',
    ],
)
def test_the_scan_finds_a_script_that_loads_from_outside(text: str) -> None:
    assert any(pattern.search(text) for pattern in FOREIGN_JS)


@pytest.mark.parametrize(
    "text",
    [
        "fetch(`${root}daten/${name}.json`)",
        'fetch("/daten/x.json")',
        'import { t } from "./kern.js";',
        'new Worker(new URL("./rechen-worker.js", import.meta.url), { type: "module" })',
        'const SVG_NS = "http://www.w3.org/2000/svg";',
    ],
)
def test_the_scan_leaves_the_scripts_of_the_site_alone(text: str) -> None:
    assert not any(pattern.search(text) for pattern in FOREIGN_JS)


def test_the_scan_of_styles_finds_an_import_and_a_foreign_url_only() -> None:
    assert FOREIGN_CSS[0].search("@import url(a.css);")
    assert FOREIGN_CSS[1].search("background: url('https://example.org/a.png')")
    assert not FOREIGN_CSS[1].search(
        'background: url("../bild/a.svg"); mask: url(data:image/svg+xml,x)'
    )


# --------------------------------------------------------------------------------------
# What every page carries
# --------------------------------------------------------------------------------------


def test_every_page_has_both_fixed_sentences_the_security_policy_and_its_language(
    pages: dict[str, PageParser],
) -> None:
    problems = []
    for name, page in pages.items():
        for sentence in (DATA_SENTENCE, REVIEW_SENTENCE):
            if sentence not in page.text:
                problems.append(f"{name}: sentence missing: {sentence}")
        policies = page.meta("Content-Security-Policy")
        if len(policies) != 1 or "default-src 'self'" not in policies[0]:
            problems.append(f"{name}: security policy: {policies}")
        html_tags = [attributes for tag, attributes in page.tags if tag == "html"]
        if [attributes.get("lang") for attributes in html_tags] != ["de"]:
            problems.append(f"{name}: lang is not «de»")
    assert not problems, "\n".join(problems)


def test_the_policy_of_the_local_server_is_the_policy_of_the_frame() -> None:
    frame = FRAME_FILE.read_text(encoding="utf-8")
    meta = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]*)"', frame)
    assert meta is not None
    assert meta.group(1) == serve.POLICY


def test_no_token_and_no_placeholder_is_left_in_a_page(pages: dict[str, PageParser]) -> None:
    left = re.compile(r"\[\[[a-z] |\{\{")
    problems = [
        f"{name}: {match.group(0)!r} in «{page.text[match.start() - 30 : match.end() + 30]}»"
        for name, page in pages.items()
        for match in left.finditer(page.text)
    ]
    assert not problems, "\n".join(problems)


# --------------------------------------------------------------------------------------
# Numbers in the texts come from the model
# --------------------------------------------------------------------------------------


def shown(value: float | None, unit: str, texts: dict[str, str]) -> str:
    """The number as the page writes it: spaces inside a number are non-breaking."""
    return build.format_quantity(value, unit, texts).replace(" ", NBSP)


def test_the_numbers_in_the_texts_are_the_numbers_of_the_model(
    built: Built, pages: dict[str, PageParser]
) -> None:
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    runs = {**laeufe["runs"], **read_json(folder / "szenariodateien.json")["runs"]}
    texts = read_json(folder / "texte.json")
    parameters = read_json(folder / "annahmen.json")["parameters"]
    base_year = laeufe["model"]["base_year"]
    problems: list[str] = []
    counts = {"q": 0, "m": 0, "p": 0}
    for name, page in pages.items():
        for woher, text in page.numbers:
            kind, *rest = woher.split("|")
            counts[kind] = counts.get(kind, 0) + 1
            if kind == "q":
                column, run_id, year = rest[0], rest[1], int(rest[2])
                value = runs[run_id]["yearly"][column][year - base_year]
                expected = shown(value, laeufe["quantities"][column]["unit"], texts)
            elif kind == "m":
                expected = str(runs[rest[1]]["landmarks"][rest[0]])
            elif kind == "p":  # the page writes the value of a scenario and a year: not recomputed
                if rest[0] not in parameters:
                    problems.append(f"{name}: {woher}: no such parameter")
                continue
            else:
                problems.append(f"{name}: {woher}: unknown kind")
                continue
            if text != expected:
                problems.append(f"{name}: {woher}: «{text}» instead of «{expected}»")
    assert counts["q"] >= 20 and counts["m"] >= 5 and counts["p"] >= 1, counts
    assert not problems, "\n".join(problems)


def test_the_start_page_shows_the_fund_ratio_of_2040_and_the_first_year_below_zero(
    built: Built, pages: dict[str, PageParser]
) -> None:
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    texts = read_json(folder / "texte.json")
    base = laeufe["runs"]["base"]
    ratio = base["yearly"]["fund_ratio"][2040 - laeufe["model"]["base_year"]]
    unit = laeufe["quantities"]["fund_ratio"]["unit"]
    shown_by_key = dict(pages["index.html"].numbers)
    assert shown_by_key["q|fund_ratio|base|2040"] == shown(ratio, unit, texts)
    assert shown_by_key["q|fund_ratio|base|2040"].endswith(f"{NBSP}%")
    used_up = base["landmarks"]["fund_used_up_first"]
    negative = base["landmarks"]["fund_negative_first"]
    assert used_up is not None and negative is not None and used_up < negative
    assert shown_by_key["m|fund_used_up_first|base"] == str(used_up)
    assert shown_by_key["m|fund_negative_first|base"] == str(negative)

    # Next to it: the fund without the loan to the IV and what the running revenue still covers.
    def percent(value: float, decimals: int) -> str:
        return f"{build.format_number(value, decimals)}{build.NARROW_SPACE}%"

    yearly, base_year = base["yearly"], laeufe["model"]["base_year"]
    money = yearly["fund_excl_iv_debt"][2040 - base_year]
    without_loan = percent(100 * money / yearly["expenditure"][2040 - base_year], 1)
    covered = percent(100 + yearly["pay_as_you_go_share"][used_up - base_year], 0)
    text = re.sub(r"<[^>]+>", "", (built.dist / "index.html").read_text(encoding="utf-8"))
    assert f"ohne das Darlehen an die IV {without_loan}" in text
    assert f"decken die laufenden Einnahmen {covered} der Ausgaben" in text


def rendering_site(built: Built) -> Any:
    """A :class:`build.Site` from the files of the build, to fill single tokens."""
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    data = {
        **laeufe,
        **read_json(folder / "annahmen.json"),
        "runs": {**laeufe["runs"], **read_json(folder / "szenariodateien.json")["runs"]},
    }
    texts = read_json(folder / "texte.json")
    return build.Site(data=data, texts=texts, config={}, stand={}, language="de")


def test_what_a_point_brings_is_the_yield_of_the_model(built: Built) -> None:
    """The page divides nothing itself; the build divides two columns of the export. The model
    knows the yield of a VAT point directly, at current prices."""
    site = rendering_site(built)
    yearly = run_model(web_export.resolved_settings(web_export.BASE, {})).yearly
    real = yearly["pay_as_you_go_result_2025_prices"] / yearly["pay_as_you_go_result"]
    rates = (0.0435 + 0.0435) * 100  # both halves of the contribution, in points
    wages = yearly["contributions"] / rates * real
    for year in (2031, 2040):
        for name, worth in (
            ("mehrwertsteuer", yearly["vat_yield_per_point"] * real),
            ("lohnprozent", wages),
        ):
            text = site.token("g", f"{name} {year}", "").removesuffix(f"{build.NARROW_SPACE}Fr.")
            number = float(text.split(build.NARROW_SPACE)[0].replace(",", "."))
            assert number == pytest.approx(worth[year] / 1000, abs=0.06), (name, year)


def test_the_lowest_fund_the_texts_name_is_the_lowest_of_the_run(built: Built) -> None:
    site = rendering_site(built)
    run, years = site.data["runs"]["base"], site.data["model"]["years"]
    ratio = run["yearly"]["fund_ratio"]
    lowest = min(ratio[1:])
    assert site.token("a", "tief_jahr base", "") == str(years[ratio.index(lowest)])
    assert site.token("a", "tief base", "") == (
        f"{build.format_number(lowest, 1)}{build.NARROW_SPACE}%"
    )


def test_a_share_among_the_parameters_can_stand_in_percent(built: Built) -> None:
    site = rendering_site(built)
    shown_value = re.sub(
        r"<[^>]+>", "", site.token("p", "federal_contribution_rate base 2040 1%", "")
    )
    assert shown_value == f"20,2{build.NARROW_SPACE}%"
    plain = re.sub(r"<[^>]+>", "", site.token("p", "federal_contribution_rate base 2040 3", ""))
    assert plain == "0,202"


def test_a_threshold_that_holds_in_every_year_stops_a_sentence_on_its_first_missed_year(
    built: Built,
) -> None:
    site = rendering_site(built)
    assert site.token("v", "fund", "") == str(site.data["bsv"]["missed"]["fund"][0])
    with pytest.raises(build.BuildError, match="expenditure"):
        site.token("v", "expenditure", "")


@pytest.mark.parametrize(
    ("share", "words"),
    [
        (0.736, "rund 7"),
        (0.547, "5 bis 6"),
        (0.381, "rund 4"),
        (0.356, "3 bis 4"),
        (0.123, "rund 1"),
        (0.06, "rund 1"),
        (0.0, "weniger als 1"),
        (0.94, "rund 9"),
        (1.0, "mehr als 9"),
    ],
)
def test_a_share_of_the_runs_in_tenths(share: float, words: str) -> None:
    assert build.tenths(share, read_yaml(TEXTS_FILE)) == words


def test_the_simulation_gives_its_shares_in_percent_and_in_tenths(built: Built) -> None:
    site = rendering_site(built)
    empty = site.data["stochastic"]["scenarios"]["low"]["empty"]
    until = sum(empty["by_year"][: 2050 - site.data["model"]["base_year"] + 1])
    assert site.token("w", "bis 2050 low", "").startswith(build.format_number(100 * until))
    assert site.token("w", "zehntel bis 2050 low", "") == build.tenths(until, site.texts)
    assert site.token("w", "zehntel nie low", "") == build.tenths(empty["never"], site.texts)


def test_the_texts_of_the_interface_hold_numbers_and_no_token(built: Built) -> None:
    """A token of ``ui.yaml`` reaches the scripts as plain words: they set it as text."""
    source = read_yaml(TEXTS_FILE)
    filled = read_json(built.dist / "daten" / "texte.json")
    with_tokens = [key for key, text in source.items() if build.TOKEN.search(text)]
    assert "marke.fund_negative_first.erklaerung" in with_tokens
    for key in with_tokens:
        assert not build.TOKEN.search(filled[key]) and "<" not in filled[key], key
    run = read_json(built.dist / "daten" / "laeufe.json")["runs"]["base"]
    lowest = build.format_number(min(run["yearly"]["fund_ratio"][1:]), 1)
    assert lowest in filled["marke.fund_negative_first.erklaerung"]


# --------------------------------------------------------------------------------------
# Numbers as text: the build and the browser write the same
# --------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("value", "decimals", "expected"),
    [
        (1234.5, 1, "1’234,5"),
        (-0.04, 1, "0,0"),  # no minus in front of a zero
        (-3.96, 1, "−4,0"),  # the true minus sign U+2212
        (0.5, 0, "1"),
        (2.5, 0, "3"),  # half away from zero, not to even
        (-0.5, 0, "−1"),
        (-2.5, 0, "−3"),
        (9996748, 0, "9’996’748"),
        (0, 2, "0,00"),
        (-0.0, 0, "0"),
        (1000, 0, "1’000"),
        (999, 0, "999"),
    ],
)
def test_format_number_writes_the_swiss_notation(
    value: float, decimals: int, expected: str
) -> None:
    assert build.format_number(value, decimals) == expected


def test_format_quantity_puts_the_number_into_the_text_of_its_unit() -> None:
    texts = read_yaml(TEXTS_FILE)
    assert build.format_quantity(35.84, "percent_of_expenditure", texts) == "35,8 %"
    assert build.format_quantity(30900.0, "chf_million", texts) == "30,9 Mrd. Fr."
    assert build.format_quantity(None, "chf_million", texts) == texts["zahl.kein_wert"]


def test_every_unit_of_a_quantity_has_a_format() -> None:
    assert {q.unit for q in web_export.QUANTITIES} <= set(build.UNIT_FORMATS)


PARITY_SCRIPT = """\
import { readFileSync } from "node:fs";

const [formatModule, casesFile] = process.argv.slice(2);
const format = await import(formatModule);
const cases = JSON.parse(readFileSync(casesFile, "utf8"));
process.stdout.write(JSON.stringify({
  numbers: cases.numbers.map(([value, decimals]) => format.formatNumber(value, decimals)),
  quantities: cases.quantities.map(
    ([value, unit]) => format.formatQuantity(value, unit, cases.texts)),
  tenths: cases.tenths.map((share) => format.formatTenths(share, cases.texts)),
  unitFormats: format.UNIT_FORMATS,
}));
"""


def number_cases() -> list[tuple[float, int]]:
    """Values and decimals: the edge cases by hand, the rest from a fixed seed."""
    # fmt: off
    edge = [
        0.5, 1.5, 2.5, 3.5, -0.5, -1.5, -2.5, 0.05, 0.15, 0.25, 0.35, 0.45, -0.05, -0.04,
        -3.96, -0.0, 0.0, 1.005, 2.675, 999.995, 0.005, 0.015, 1234.5, 9996748, 999999.5,
        -999999.5, 1e15, -1e15, 123456789.125, -123456789.125, 1e-7, -1e-7, 1 / 3, -2 / 3,
        99.95, 99.949999, 0.9995, 1000, 999.9999, 12345678.9,
    ]
    # fmt: on
    cases = [(value, decimals) for value in edge for decimals in range(5)]
    rng = random.Random(20261213)
    for _ in range(150):
        magnitude = rng.choice([1e-3, 1e-1, 1, 10, 100, 1e3, 1e5, 1e7, 1e9])
        cases.append((rng.uniform(-1, 1) * magnitude, rng.randint(0, 4)))
    for _ in range(100):  # exact halves and quarters: the cases that depend on the rounding rule
        cases.append((rng.randint(-200000, 200000) / 2 ** rng.randint(0, 5), rng.randint(0, 3)))
    return cases


AXIS_SCRIPT = """
const [formatUrl, chartUrl] = process.argv.slice(2);
const { UNIT_FORMATS, axisLabels, axisPad } = await import(formatUrl);
const { ticksFor } = await import(chartUrl);
const read = (text) => Number(text.replaceAll("’", "").replace(",", ".").replace("−", "-"));
const problems = [];
let labels = 0;
let quarters = 0;
for (const [unit, [factor]] of Object.entries(UNIT_FORMATS))
  for (const wanted of [4, 5])
    for (let power = -2; power <= 7; power += 1)
      for (let digits = 1; digits < 10; digits += 0.37)
        for (const share of [0, 0.3, 1]) {
          const top = digits * 10 ** power;
          const ticks = ticksFor(-share * top, top, wanted);
          const said = axisLabels(ticks, unit);
          if (new Set(said.map((text) => text.split(",")[1]?.length ?? 0)).size > 1) problems.push([unit, said]);
          for (const [place, tick] of ticks.entries()) {
            const exact = tick * factor;
            labels += 1;
            if (/[27]?5$/.test(said[place])) quarters += 1;
            const isSame = Math.abs(read(said[place]) - exact) <= 1e-9 * Math.max(Math.abs(exact), factor * top);
            if (!isSame) problems.push([unit, tick, said[place]]);
          }
        }
console.log(JSON.stringify({
  labels, quarters, problems: problems.slice(0, 5),
  example: axisLabels(ticksFor(0, 12000, 5), "chf_million"),
  small: axisLabels(ticksFor(0, 1, 4), "percent_of_expenditure"),
  zeros: Object.keys(UNIT_FORMATS).flatMap((unit) =>
    [4, 5].map((wanted) => axisLabels(ticksFor(0, axisPad(0, 0, unit), wanted), unit))),
}));
"""


def test_every_label_at_an_axis_says_the_value_of_its_line(tmp_path: Path) -> None:
    """Steps may be 2,5 or 0,25. Rounded, «13» stood at the line for 12,5."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    source = (JS_DIR / "grafik.js").read_text(encoding="utf-8")
    ticks = re.search(r"^export function ticksFor\(.*?^}$", source, re.M | re.S)
    assert ticks, "grafik.js: ticksFor is gone"
    assert "axisLabels(ticks, config.unit)" in source, "the chart must use the tested labels"
    assert "axisPad(min, max, config.unit)" in source
    chart = tmp_path / "ticks.mjs"
    chart.write_text(ticks.group(), encoding="utf-8")
    module = tmp_path / "format.mjs"
    module.write_text((JS_DIR / "format.js").read_text(encoding="utf-8"), encoding="utf-8")
    script = tmp_path / "axis.mjs"
    script.write_text(AXIS_SCRIPT, encoding="utf-8")
    done = subprocess.run(
        [node, str(script), module.as_uri(), chart.as_uri()],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    answer = json.loads(done.stdout)
    assert answer["problems"] == []
    assert answer["labels"] > 10_000
    assert answer["quarters"] > 1_000
    assert answer["example"] == ["0,0", "2,5", "5,0", "7,5", "10,0", "12,5"]
    assert answer["small"] == ["0,00", "0,25", "0,50", "0,75", "1,00"]
    # A series of nothing but zeros gets an axis up to 1 in the unit shown, not «0,00025».
    fifths = ["0,0", "0,2", "0,4", "0,6", "0,8", "1,0"]
    assert answer["zeros"] == [answer["small"], fifths] * (len(answer["zeros"]) // 2)


def test_the_notation_of_the_build_and_of_the_browser_are_the_same(tmp_path: Path) -> None:
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    source = (JS_DIR / "format.js").read_text(encoding="utf-8")
    assert not re.search(r"^import\b", source, re.M), "format.js must stand alone for this test"
    module = tmp_path / "format.mjs"  # the same text; node reads «.mjs» as a module everywhere
    module.write_text(source, encoding="utf-8")
    script = tmp_path / "parity.mjs"
    script.write_text(PARITY_SCRIPT, encoding="utf-8")
    texts = read_yaml(TEXTS_FILE)
    numbers = number_cases()
    quantities = [
        (value, unit)
        for unit in build.UNIT_FORMATS
        for value in (None, 0, 12.345, -7.5, 0.04321, 1234567.8, -0.0004)
    ]
    shares = [step / 1000 for step in range(1001)]
    cases = tmp_path / "cases.json"
    content = {"numbers": numbers, "quantities": quantities, "tenths": shares, "texts": texts}
    cases.write_text(json.dumps(content), encoding="utf-8")
    done = subprocess.run(
        [node, str(script), module.as_uri(), str(cases)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    answer = json.loads(done.stdout)
    assert len(numbers) >= 200
    different = [
        (value, decimals, build.format_number(value, decimals), browser)
        for (value, decimals), browser in zip(numbers, answer["numbers"], strict=True)
        if build.format_number(value, decimals) != browser
    ]
    assert not different, different[:10]
    different = [
        (value, unit, build.format_quantity(value, unit, texts), browser)
        for (value, unit), browser in zip(quantities, answer["quantities"], strict=True)
        if build.format_quantity(value, unit, texts) != browser
    ]
    assert not different, different[:10]
    assert {unit: list(fmt) for unit, fmt in build.UNIT_FORMATS.items()} == answer["unitFormats"]
    assert [build.tenths(share, texts) for share in shares] == answer["tenths"]


# --------------------------------------------------------------------------------------
# The text catalogue
# --------------------------------------------------------------------------------------

FRAME_VALUES = {"lang", "root", "page", "title", "description", "navigation", "content", "script"}
RUN_IDS = ["base", "low", "high", "eigen", "beobachtet", "rueckrechnung"]
RULES = [*web_export.INDICATORS, "investment_result"]
"""How an observed value is derived from official items (``woher.regel.<rule>``)."""
PROBLEM_CODES = [
    "bad_request",
    "bad_near_year",
    "same_year_twice",
    "unknown_scenario",
    "unknown_parameter",
    "no_slider",
    "not_a_number",
    "outside_range",
    "not_on_site",
    "support_needed",
    "no_support",
    "no_reform",
    "bad_start",
    "bad_per_year",
    "bad_stages",
    "unknown_assumption",
    "unknown_alternative",
    "assumption_base_only",
    "no_deviation",
]
LANDMARKS = [
    "fund_below_one_expenditure_first",
    "fund_used_up_first",
    "fund_used_up_last",
    "fund_debt_interest_first",
    "fund_negative_first",
    "fund_negative_last",
    "pay_as_you_go_negative_first",
    "solidarity_fund_empty_first",
]
STATUS_STEPS = ["laufzeit", "pakete", "modell", "prueft", "selbsttest"]
KINDS = ["official", "assumption", "calibration"]
SET_BY = ["KI (Claude)", "Projekt OpenAHV"]
SOURCE_KINDS = ["dataset", "publication", "law"]
FIGURES = ["fonds", "umlage", "fluesse", "franken", "luecke"]
AXES = ["chf_million", "chf_million_2025_prices"]
ZONES = ["beobachtet", "amtlich", "gemischt", "fortgeschrieben"]
"""The four origins of the years of a chart (``KINDS`` in ``herkunft.js``), in the order of time."""
ZONE_TEXTS = ["", ".kurz", ".mini", ".tipp"]
"""Texts of a zone: legend, band (short and shortest) and pointer."""
CONTINUATION_FILE = WEB_DIR / "weiterrechnen.yaml"
DYNAMIC_PREFIXES = {
    "abb.",
    "achse.y.",
    "art.",
    "beispiel.fonds_oben.",
    "blatt.typ.",
    "kachel.",
    "karte.einheit.",
    "einheit.",
    "einheit_wahl.",
    "festgelegt.",
    "grafik.toepfe_preise_",
    "groesse.",
    "lauf.",
    "linie.",
    "marke.",
    "nav.",
    "problem.",
    "quelle.art.",
    "rechner.gruppe.",
    "rechner.status_",
    "rohwert.",
    "toepfe.",
    "toepfe.birth_capital.text",
    "toepfe.traeger_",
    "toepfe.zahler_",
    "topfkarte.",
    "topfkarte.dauer",
    "topfkarte.gruppe.",
    "vortrag.teil.",
    "wahl.",
    "weiterrechnen.",
    "werzahlt.",
    "werzahlt.kopf_",
    "woher.regel.",
    "woher.zone.",
    "zone.",
}
"""Keys that the code builds from a name (``t(`groesse.${column}`)``); ``required_keys`` lists them."""


def talk_parts() -> list[str]:
    """The sections of the page «Vorstellen» one can leave out (``PARTS`` in ``vorstellen.js``)."""
    source = (JS_DIR / "vorstellen.js").read_text(encoding="utf-8")
    listed = re.search(r"const PARTS = \[([^\]]+)\]", source)
    assert listed
    return re.findall(r'"(\w+)"', listed.group(1))


def pot_keys() -> set[str]:
    """The keys of the pots (``toepfe.js``): per pot, per row of «Wer zahlt was?», per setting.

    A setting with the range 0 to 1 or 0 to 2 in steps of one has a name for every choice.
    """
    pots = web_pots.POTS
    keys = {f"grafik.toepfe_preise_{prices}" for prices in ("2025", "laufend")}
    keys |= {
        f"toepfe.{pot}.{part}"
        for pot in pots
        for part in ("titel", "grafik", "text", "lesen", "zusammenfassung")
    } | {f"toepfe.solidarity_fund.lesen_{state}" for state in ("leer", "offen")}
    keys |= {f"toepfe.zahler_{payer}" for payer in web_pots.PAYERS.values()}
    keys |= {f"toepfe.traeger_{payer}" for payer in (*web_pots.PAYERS.values(), "ahv_allein")}
    keys |= {
        f"{key}{timing}"
        for key in ("toepfe.birth_capital.text", "topfkarte.dauer")
        for timing in ("", "_frueh", "_spaet")
    }
    parts = ("topf", "zahlt", "geld", "entlastet")
    keys |= {f"werzahlt.kopf_{part}" for part in parts}
    keys |= {
        f"werzahlt.{row}.{part}" for row in ("ahv", "gutschriften", "el", *pots) for part in parts
    }
    keys |= {f"topfkarte.{pot}.{part}" for pot in pots for part in ("wozu", "wer")}
    keys |= {
        f"topfkarte.gruppe.{group}"
        for group in ("einlage", "dauer", "rendite", "zahler", "auszahlung")
    }
    parameters = web_export.inputs().parameter_set
    for lever, setting in read_yaml(SLIDERS_FILE)["settings"].items():
        for parameter_id in setting["parameters"]:
            keys.add(f"topfkarte.{parameter_id.removeprefix(lever.removesuffix('amount'))}")
            slider = parameters[parameter_id].slider
            assert slider is not None
            if slider.min == 0.0 and slider.step == 1.0 and slider.max <= 2.0:
                choices = range(int(slider.max) + 1)
                keys |= {f"wahl.{parameter_id}.{choice}" for choice in choices}
    return keys


def required_keys() -> set[str]:
    """Every key the code builds from a column, a unit, a code, a group or a page of the site."""
    quantities = (*web_export.QUANTITIES, *web_export.GAP_QUANTITIES)
    columns = [q.column for q in quantities]
    units = sorted({q.unit for q in quantities})
    groups = [group["id"] for group in read_yaml(SLIDERS_FILE)["groups"]] + ["alle"]
    keys = {f"groesse.{column}" for column in columns}
    keys |= {f"{family}.{unit}" for family in ("einheit", "rohwert") for unit in units}
    keys |= {f"einheit_wahl.{q.column}" for q in web_export.GAP_QUANTITIES}
    keys |= {f"achse.y.{q.column}" for q in web_export.GAP_QUANTITIES}
    keys |= {f"problem.{code}" for code in PROBLEM_CODES}
    keys |= {f"marke.{name}" for name in LANDMARKS}
    keys |= {f"marke.{name}.erklaerung" for name in LANDMARKS}
    keys |= {f"lauf.{run_id}" for run_id in RUN_IDS}
    keys |= {f"woher.regel.{rule}" for rule in RULES}
    keys |= {f"rechner.status_{step}" for step in STATUS_STEPS}
    keys |= {f"rechner.gruppe.{group}" for group in groups}
    keys |= {f"rechner.gruppe.{group}.text" for group in groups}
    keys |= {f"art.{kind}" for kind in KINDS} | {f"art.{kind}.erklaerung" for kind in KINDS}
    keys |= {f"festgelegt.{who}" for who in SET_BY}
    keys |= {f"quelle.art.{kind}" for kind in SOURCE_KINDS}
    keys |= {f"nav.{page}" for page in read_yaml(SITE_FILE)["navigation"]}
    keys |= {
        f"beispiel.fonds_oben.{example['id']}"
        for example in read_yaml(WEB_DIR / "examples.yaml")["examples"]
        if "upper" in example
    }
    for figure in FIGURES:
        keys |= {f"abb.{figure}.{part}" for part in ("titel", "untertitel", "zusammenfassung")}
    keys |= {f"achse.{axis}" for axis in AXES}
    keys |= {f"achse.y.{unit}" for unit in units} | {
        "achse.y.fund_ratio",
        "achse.y.pay_as_you_go_share",
    }
    keys |= {"kachel.fund_used_up_first", "kachel.fund_ratio"}
    keys |= {f"vortrag.teil.{part}" for part in talk_parts()}
    keys |= {f"karte.einheit.{unit['unit']}" for unit in web_export.PACE_DISPLAY.values()}
    keys |= {
        f"blatt.typ.{kind}"
        for kind in (
            "measured",
            "official",
            "law",
            "assumption",
            "technical",
            "development",
            "rate",
        )
    }
    keys |= {f"linie.{run_id}{part}" for run_id in RUN_IDS[:3] for part in ("", ".kurz")}
    keys |= {f"zone.{zone}{part}" for zone in ZONES for part in ZONE_TEXTS}
    keys |= {f"woher.zone.{zone}" for zone in ZONES[1:]}  # observed years have their own dialog
    keys |= pot_keys()
    groups = [group["id"] for group in read_yaml(CONTINUATION_FILE)["groups"]]
    keys |= {f"weiterrechnen.{group}{part}" for group in groups for part in ("", ".text")}
    return keys


BLOCK_COMMENT = re.compile(r"/\*.*?\*/", re.S)
LINE_COMMENT = re.compile(r"(?m)(?<![:\w\"'`/])//.*$")
KEY_LITERAL = re.compile(r"[\"'`]([a-z]+(?:\.[a-z_0-9]+)+)[\"'`]")
FILE_NAME = re.compile(r"\.(?:html|js|json|csv|svg|css|mjs|zip|png)$")


@pytest.fixture(scope="module")
def catalogue() -> dict[str, str]:
    return read_yaml(TEXTS_FILE)


@pytest.fixture(scope="module")
def scripts() -> str:
    """All scripts of the site, without comments."""
    text = "\n".join(path.read_text(encoding="utf-8") for path in sorted(JS_DIR.glob("*.js")))
    return LINE_COMMENT.sub("", BLOCK_COMMENT.sub("", text))


@pytest.fixture(scope="module")
def build_source() -> str:
    return (WEB_DIR / "build.py").read_text(encoding="utf-8")


def test_every_key_of_the_frame_is_in_the_catalogue(catalogue: dict[str, str]) -> None:
    frame = FRAME_FILE.read_text(encoding="utf-8")
    keys = set(re.findall(r"\{\{([a-z_.]+)\}\}", frame)) - FRAME_VALUES
    assert len(keys) > 20
    assert sorted(keys - set(catalogue)) == []


def test_every_key_the_scripts_name_is_in_the_catalogue(
    scripts: str, build_source: str, catalogue: dict[str, str]
) -> None:
    groups = {key.split(".")[0] for key in catalogue}
    named = {
        key
        for key in KEY_LITERAL.findall(scripts)
        if key.split(".")[0] in groups and (key in catalogue or not FILE_NAME.search(key))
    }
    named |= set(re.findall(r"texts\[\s*\"([a-z_.]+)\"\s*\]", build_source))
    assert len(named) > 100
    assert sorted(named - set(catalogue)) == []


def test_the_catalogue_has_every_key_the_code_builds_from_a_name(
    catalogue: dict[str, str],
) -> None:
    assert sorted(required_keys() - set(catalogue)) == []


def test_the_keys_built_from_a_name_follow_the_model(built: Built) -> None:
    """The lists behind ``required_keys`` are the ones the model has."""
    assert set(typing.get_args(SetBy)) == set(SET_BY)
    assert {kind.value for kind in ParameterKind} == set(KINDS)
    assert {kind.value for kind in SourceKind} - {"decision"} == set(SOURCE_KINDS)
    laeufe = read_json(built.dist / "daten" / "laeufe.json")
    for run in laeufe["runs"].values():
        counts = {"fund_negative_years", "fund_used_up_years"}
        assert set(run["landmarks"]) - counts == set(LANDMARKS)
    package = paths.REPO_ROOT / "src" / "ahv_model"
    source = "".join(
        (package / name).read_text(encoding="utf-8") for name in ("web_export.py", "assumptions.py")
    )
    codes = set(re.findall(r'"code": "(\w+)"', source))
    assert codes <= set(PROBLEM_CODES)
    assert laeufe["model"]["official"] == RUN_IDS[:3]
    observed = laeufe["observed"]["quantities"].values()
    assert {entry["rule"] for entry in observed} - {None} == set(RULES)
    assert list(laeufe["bsv"]["scenarios"]) == ["base"]  # the reference scenario only (Q-3.1)
    published = [
        entry for columns in laeufe["bsv"]["scenarios"].values() for entry in columns.values()
    ]
    published += [e for v in laeufe["bsv"]["earlier"].values() for e in v["quantities"].values()]
    assert {entry["rule"] for entry in published} - {None} <= set(RULES)


def test_the_code_builds_keys_only_from_the_names_this_test_knows(
    scripts: str, build_source: str, catalogue: dict[str, str]
) -> None:
    """A new family of keys built in the code (``t(`x.${y}`)``) must be added to the lists above."""
    groups = {key.split(".")[0] for key in catalogue}
    found = set(re.findall(r"`([a-z_.]+)\$\{", scripts)) | set(
        re.findall(r"\bf\"([a-z_.]+)\{", build_source)
    )
    found = {prefix for prefix in found if "." in prefix and prefix.split(".")[0] in groups}
    assert found == DYNAMIC_PREFIXES


def rows_of(script: str, name: str) -> list[str]:
    """The first entries of a list of pairs in a script: ``const NAME = [["a", …], ["b", …]]``."""
    block = re.search(rf"const {name} = \[(.*?)\n\];", script, re.S)
    assert block is not None, name
    return re.findall(r"\[(\"\w+\"|[A-Z]+),", block.group(1))


def test_the_page_has_a_line_for_every_cause_of_the_growth_and_every_part_of_the_fund() -> None:
    """The lines add up to the total only if none is missing: the payments into the pots stood
    under the survivors' pensions (08-G1), a different start value in no line (06-10)."""
    causes = rows_of((JS_DIR / "kern.js").read_text(encoding="utf-8"), "GROWTH_CAUSES")
    assert [name.strip('"') for name in causes] == [*CAUSES, "pots"]
    effects = (JS_DIR / "wirkung.js").read_text(encoding="utf-8")
    assert 'const START = "sum_start";' in effects
    parts = [name.strip('"') for name in rows_of(effects, "ADDED_UP")]
    assert ["sum_start" if name == "START" else name for name in parts] == list(SUMS)
    assert [name.strip('"') for name in rows_of(effects, "PER_YEAR")] == list(FLOWS)


def test_the_names_in_the_selection_of_the_figure_differ(catalogue: dict[str, str]) -> None:
    """The calculator drops the addition in brackets from a name, but not the unit of the gap."""
    assert "isGap(column) ? t(`groesse.${column}`)" in (JS_DIR / "rechner.js").read_text("utf-8")
    gaps = {quantity.column for quantity in web_export.GAP_QUANTITIES}
    names = []
    for quantity in (*web_export.QUANTITIES, *web_export.GAP_QUANTITIES):
        name = catalogue[f"groesse.{quantity.column}"]
        names.append(name if quantity.column in gaps else re.sub(r" \(.*\)$", "", name))
    assert len(set(names)) == len(names)


def test_every_text_of_the_catalogue_is_used(
    scripts: str, build_source: str, catalogue: dict[str, str]
) -> None:
    frame = FRAME_FILE.read_text(encoding="utf-8")
    built_from_names = required_keys()

    def used(key: str) -> bool:
        literal = any(f"{q}{key}{q}" in scripts or f"{q}{key}{q}" in build_source for q in "\"'`")
        return literal or "{{" + key + "}}" in frame or key in built_from_names

    unused = [key for key in catalogue if not used(key)]
    assert not unused, "unused keys in ui.yaml:\n" + "\n".join(unused)


# --------------------------------------------------------------------------------------
# The selection of sliders
# --------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def parameter_set() -> ParameterSet:
    return web_export.inputs().parameter_set


def test_every_entry_of_the_slider_selection_is_a_parameter_with_a_slider_once(
    parameter_set: ParameterSet,
) -> None:
    problems = []
    seen: set[str] = set()
    for group in read_yaml(SLIDERS_FILE)["groups"]:
        for parameter_id in group["parameters"]:
            if parameter_id not in parameter_set.parameters:
                problems.append(f"{parameter_id}: no such parameter")
            elif parameter_set[parameter_id].slider is None:
                problems.append(f"{parameter_id}: no slider")
            if parameter_id in seen:
                problems.append(f"{parameter_id}: twice")
            seen.add(parameter_id)
    assert len(seen) > 15
    assert not problems, "\n".join(problems)


def test_the_continuation_of_an_official_path_has_no_card_of_its_own_but_belongs_to_its_card(
    parameter_set: ParameterSet,
) -> None:
    """The assumption after a horizon is set in the card of the official path (support point 2130)."""
    listed = [
        parameter_id
        for group in read_yaml(SLIDERS_FILE)["groups"]
        for parameter_id in group["parameters"]
    ]
    problems = []
    checked = 0
    for parameter_id in listed:
        parameter = parameter_set[parameter_id]
        continuation = parameter_set.continuation_of(parameter_id)
        if (
            parameter.kind != ParameterKind.OFFICIAL
            or parameter.horizon is None
            or continuation is None
        ):
            continue
        checked += 1
        if continuation.id in listed:
            problems.append(
                f"{continuation.id} continues {parameter_id} and stands in the list too"
            )
        if continuation.slider is None or not continuation.slider.offered_on_site:
            problems.append(f"{continuation.id}: the card of {parameter_id} needs its slider")
    assert checked >= 4
    assert not problems, "\n".join(problems)


def test_the_sliders_on_values_of_the_law_come_after_the_assumptions_with_their_hint(
    parameter_set: ParameterSet, catalogue: dict[str, str]
) -> None:
    """A slider on a value of the law is a reform with start year and transition (at once without
    them); it is not shown first (Entscheid Q-2.13 (Reformen mit Startjahr und Übergang))."""
    groups = read_yaml(SLIDERS_FILE)["groups"]
    assert [group["id"] for group in groups][-1] == "gesetz" and len(groups) >= 3
    *assumptions, law = groups
    for group in [
        g for g in assumptions if g["id"] != "wichtig"
    ]:  # «wichtig» mixes law and assumptions
        for parameter_id in group["parameters"]:
            parameter = parameter_set[parameter_id]
            # an assumption, or an official path that an assumption continues after its horizon
            assert parameter.kind == ParameterKind.ASSUMPTION or (
                parameter.horizon is not None and parameter_set.continuation_of(parameter_id)
            ), (group["id"], parameter_id)
    levers = read_yaml(SLIDERS_FILE).get("settings", {})
    for parameter_id in [p for p in law["parameters"] if p not in levers]:
        parameter = parameter_set[parameter_id]
        assert parameter.kind == ParameterKind.OFFICIAL and parameter.horizon is None, parameter_id
    hint = catalogue["rechner.gruppe.gesetz.text"]
    assert "Reform" in hint and "ab {jahr}" in hint and "Startjahr" in hint and "Übergang" in hint


# --------------------------------------------------------------------------------------
# The model bundle
# --------------------------------------------------------------------------------------


def test_the_bundle_holds_the_files_of_the_model_unchanged_and_nothing_else(built: Built) -> None:
    expected = {path.relative_to(paths.REPO_ROOT).as_posix(): path for path in build.model_files()}
    with zipfile.ZipFile(built.dist / "modell" / "ahv-modell.zip") as archive:
        names = archive.namelist()
        assert len(names) == len(set(names))
        assert set(names) == set(expected)
        assert [name for name in names if name.startswith(("docs/", "data/raw", "tests/"))] == []
        different = [name for name in names if archive.read(name) != expected[name].read_bytes()]
    assert different == []
    assert {"src/ahv_model/model.py", "parameters/base.yaml", "data/sources.yaml"} <= set(names)


def test_the_bundle_computes_the_base_run_when_unpacked_alone(built: Built, tmp_path: Path) -> None:
    """The browser unpacks the bundle and imports the model from it; so does this test."""
    with zipfile.ZipFile(built.dist / "modell" / "ahv-modell.zip") as archive:
        archive.extractall(tmp_path)
    code = textwrap.dedent(
        """
        import json, sys
        sys.path.insert(0, sys.argv[1] + "/src")
        import ahv_model
        from ahv_model import web_export
        answer = json.loads(web_export.calculate_json('{"based_on": "base", "values": {}}'))
        forbidden = ["plotly", "pptx", "kaleido", "openpyxl", "pypdf", "markdown_it", "latex2mathml"]
        print(json.dumps({
            "file": ahv_model.__file__,
            "ok": answer["ok"],
            "fund_ratio": answer["result"]["yearly"]["fund_ratio"],
            "loaded": [name for name in forbidden if name in sys.modules],
        }))
        """
    )
    done = subprocess.run(
        [sys.executable, "-c", code, str(tmp_path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=300,
        cwd=tmp_path,
        check=False,
    )
    assert done.returncode == 0, done.stderr[-2000:]
    answer = json.loads(done.stdout.strip().splitlines()[-1])
    assert Path(answer["file"]).is_relative_to(tmp_path)
    assert answer["ok"] is True
    assert answer["loaded"] == []  # the browser has only numpy, pandas, pydantic, ruamel.yaml
    laeufe = read_json(built.dist / "daten" / "laeufe.json")
    assert answer["fund_ratio"] == laeufe["runs"]["base"]["yearly"]["fund_ratio"]


def test_a_table_with_umlauts_says_that_it_is_utf_8(built: Built) -> None:
    """Without the mark Excel shows «Ã¼» for «ü». Our own readers and pandas still find the first
    column."""
    folder = built.dist / "daten"
    marked = []
    for table in sorted(folder.glob("*.csv")):
        content = table.read_bytes()
        has_mark = content.startswith(b"\xef\xbb\xbf")
        assert has_mark == any(byte > 127 for byte in content), table.name
        if has_mark:
            marked.append(table.name)
            assert "\ufeff" not in pd.read_csv(table, nrows=2).columns[0]
    assert marked == ["annahmenblatt.csv", "beobachtet.csv", "bsv.csv"]
    assert pd.read_csv(folder / "annahmenblatt.csv", nrows=2).columns[0] == "id"
    scripts = {
        name: (JS_DIR / name).read_text(encoding="utf-8") for name in ("grafik.js", "vorstellen.js")
    }
    for name, script in scripts.items():
        assert re.search(r'new Blob\(\[CSV_MARK, .+\], \{ type: "text/csv', script), name


def test_words_nobody_explained_have_an_explanation(built: Built) -> None:
    pages = {path.name: path.read_text(encoding="utf-8") for path in built.dist.glob("*.html")}
    for page, words in {
        "fragen.html": ("Mischindex", "Schuldzins", "Vorbezug", "compenswiss", "Repo"),
        "index.html": ("Monte-Carlo-Simulation", "Mischindex", "Vorbezug"),
        "szenarien.html": ("Repo", "BFS"),
        "daten.html": ("compenswiss",),
    }.items():
        for word in words:
            assert f'data-erklaerung="{word}: ' in pages[page], (page, word)


def test_a_page_is_called_by_its_name(built: Built) -> None:
    """Two texts called the page «Annahmen und Quellen»; its title is another one."""
    [title] = re.findall(
        r"(?m)^title: (.+)$",
        (build.TEXTS_DIR / "de" / "pages" / "annahmen.md").read_text(encoding="utf-8"),
    )
    for path in built.dist.glob("*.html"):
        assert "Annahmen und Quellen" not in path.read_text(encoding="utf-8"), path.name
    assert f">{title}</a> zeigt jeden" in (built.dist / "index.html").read_text(encoding="utf-8")


# --------------------------------------------------------------------------------------
# The decision catalog as pages
# --------------------------------------------------------------------------------------


def test_the_changes_show_what_matters_most_and_fold_the_rest(built: Built) -> None:
    """The page opened on «Unveröffentlicht» and 8800 words with the numbers of internal tasks."""
    log = (paths.REPO_ROOT / "CHANGELOG.md").read_text(encoding="utf-8")
    released = re.findall(r"(?m)^## \[(\d[\d.]*)\]", log)
    assert released[0] == __version__  # the version the site computes with has its entry
    assert not re.search(r"Auftrag \d", log)
    page = (built.dist / "aenderungen.html").read_text(encoding="utf-8")
    newest = page.split('<details class="aenderung" open>')[1].split('<details class="aenderung">')[
        0
    ]
    first, folded = newest.split('<details class="technisch">')
    assert __version__ in first and "<h3" not in first and "<h4" not in first
    words = re.sub(r"<[^>]+>", " ", first).split()
    assert 40 < len(words) < 160, len(words)
    assert "Schlussprüfung" in folded and "Alle Änderungen dieser Version" in folded


def test_every_file_of_the_catalog_is_a_page_and_every_page_a_file(built: Built) -> None:
    """The pattern for new decisions is no page: The index links to its file in the repo."""
    files = sorted(path for path in CATALOG_DIR.glob("*.md") if path.name != "vorlage.md")
    assert len(files) > 25
    index = (built.dist / "entscheide" / "index.html").read_text(encoding="utf-8")
    assert "/blob/main/docs/entscheidungen/vorlage.md" in index
    expected = {"index.html" if path.name == "README.md" else path.stem + ".html" for path in files}
    written = {path.name for path in (built.dist / "entscheide").glob("*.html")}
    assert written == expected


def test_every_decision_has_its_anchor_in_its_page(
    built: Built, pages: dict[str, PageParser]
) -> None:
    decisions = read_json(built.dist / "daten" / "annahmen.json")["decisions"]
    assert len(decisions) > 150
    missing = []
    for code, decision in decisions.items():
        target = f"entscheide/{build.catalog_target(decision['page'])}"
        if target not in pages or decision["anchor"] not in pages[target].ids:
            missing.append(f"{code}: id «{decision['anchor']}» not in {target}")
    assert not missing, "\n".join(missing)


@pytest.fixture(scope="module")
def decision_catalog() -> dict[str, Decision]:
    """The decision catalog as the model reads it, without what holds only with the platform."""
    loaded, problems = load_catalog(paths.REPO_ROOT)
    assert not problems, "\n".join(problems)
    hidden = build.platform_decisions()
    return {code: decision for code, decision in loaded.items() if code not in hidden}


def catalog_page(decision: Decision) -> str:
    """Path of the page of a decision inside the website."""
    return f"entscheide/{build.catalog_target(Path(decision.page).name)}"


def test_the_decisions_of_the_site_are_the_catalog_of_the_model(
    built: Built, decision_catalog: dict[str, Decision]
) -> None:
    exported = read_json(built.dist / "daten" / "annahmen.json")["decisions"]
    assert exported == {
        code: {
            "title": decision.title,
            "page": Path(decision.page).name,
            "anchor": fixed_anchor(code),
        }
        for code, decision in decision_catalog.items()
    }


HEADING_AFTER_ANCHOR = re.compile(r'<a id="([a-z0-9-]+)"></a></p>\s*<h2[^>]*>(.*?)</h2>', re.S)
TAG = re.compile(r"<[^>]+>")


def test_the_anchor_of_every_decision_stands_before_the_heading_of_that_decision(
    built: Built, decision_catalog: dict[str, Decision]
) -> None:
    """A link to ``#d-1-2`` lands on «D-1.2 …» with the title of the catalog, not on another one."""
    problems = []
    for code, decision in decision_catalog.items():
        text = (built.dist / catalog_page(decision)).read_text(encoding="utf-8")
        headings = {
            anchor: unescape(TAG.sub("", heading))
            for anchor, heading in HEADING_AFTER_ANCHOR.findall(text)
        }
        found = headings.get(fixed_anchor(code))
        if found != f"{code} {decision.title}":
            problems.append(f"{code}: after id «{fixed_anchor(code)}» stands «{found}»")
    assert not problems, "\n".join(problems)


def test_a_decision_and_a_module_of_the_platform_come_only_with_it(built: Built) -> None:
    """Without the platform no page, no list, no search and no bundle of today knows of them."""
    hidden = build.platform_decisions()
    assert {"D-3.3", "D-3.4"} <= hidden
    waiting = build.plattform.store(built.dist) / "mit"
    for code in hidden:
        page = f"entscheide/{build.catalog_target(Path(load_catalog(paths.REPO_ROOT)[0][code].page).name)}"
        marks = (f'<a href="#{fixed_anchor(code)}"', f'id="{fixed_anchor(code)}"')
        today, other = (
            (folder / page).read_text(encoding="utf-8") for folder in (built.dist, waiting)
        )
        assert [mark for mark in marks if mark in today] == []
        assert [mark for mark in marks if mark not in other] == []
    counts = [
        re.findall(
            r'D-3 Kennzahlen</a> <span class="klein">(\d+) ', page.read_text(encoding="utf-8")
        )
        for page in (
            built.dist / "entscheide" / "index.html",
            waiting / "entscheide" / "index.html",
        )
    ]
    assert counts == [["2"], ["4"]]
    names = re.compile("|".join(rf"{re.escape(code)}\b|#{fixed_anchor(code)}\b" for code in hidden))
    for kind in ("*.html", "*.json"):
        for path in site_files(built.dist, kind):
            assert not names.search(path.read_text(encoding="utf-8")), path.name
    with zipfile.ZipFile(built.dist / "modell" / "ahv-modell.zip") as archive:
        packed = {name.rsplit("/", 1)[-1] for name in archive.namelist()}
    assert {"web_export.py", *build.PLATFORM_MODULES} - packed == set(build.PLATFORM_MODULES)
    folder = paths.REPO_ROOT / "src" / "ahv_model"
    assert all((folder / name).is_file() for name in build.PLATFORM_MODULES)


DECISION_LINK = re.compile(r'<a class="entscheid" href="([^"]+)">([^<]+)</a>')


def test_every_decision_link_of_a_text_names_its_decision_and_leads_to_its_anchor(
    built: Built, decision_catalog: dict[str, Decision]
) -> None:
    links = 0
    problems = []
    for path in sorted(built.dist.glob("*.html")):
        for href, label in DECISION_LINK.findall(path.read_text(encoding="utf-8")):
            links += 1
            code = label.split()[0]
            decision = decision_catalog.get(code)
            if decision is None:
                problems.append(f"{path.name}: {code} is not in the catalog")
                continue
            if href != f"{catalog_page(decision)}#{fixed_anchor(code)}":
                problems.append(f"{path.name}: {code} links to {href}")
            if unescape(label) not in (code, f"{code} {decision.title}"):
                problems.append(f"{path.name}: {code} is shown as «{label}»")
    assert links >= 40, links
    assert not problems, "\n".join(problems)


def test_every_decision_the_site_names_by_hand_is_the_one_it_means(
    decision_catalog: dict[str, Decision],
) -> None:
    """``web/decisions.yaml`` holds the title meant for every code typed into the site."""
    titles = {code: decision.title for code, decision in decision_catalog.items()}
    named = build.named_decisions("de")
    assert len(named) > 50
    assert {"D-1.1", "D-3.1", web_export.SLIDER_DECISION} <= set(named)
    assert build.named_decision_problems(titles, "de") == []


def test_the_check_of_named_decisions_finds_a_renumbered_and_a_removed_decision(
    decision_catalog: dict[str, Decision],
) -> None:
    titles = {code: decision.title for code, decision in decision_catalog.items()}
    # A renumbering: a new decision takes D-1.1 and the one that stood there moves to D-1.2.
    renumbered = {**titles, "D-1.1": "Neuer Entscheid", "D-1.2": titles["D-1.1"]}
    problems = build.named_decision_problems(renumbered, "de")
    assert len(problems) == 2
    assert problems[0].startswith(
        f"D-1.1 heisst im Katalog «Neuer Entscheid», die Seite meint «{titles['D-1.1']}»"
    )
    assert problems[1].startswith(f"D-1.2 heisst im Katalog «{titles['D-1.1']}»")
    assert "Grösse federal_contribution" in problems[0]
    removed = {code: title for code, title in titles.items() if code != "Q-2.10"}
    problems = build.named_decision_problems(removed, "de")
    assert len(problems) == 1 and problems[0].startswith("Q-2.10 steht nicht im Katalog")
    assert "texts/de/pages/rechner.md" in problems[0]


def test_the_check_of_named_decisions_finds_a_code_without_title_and_a_title_without_code(
    decision_catalog: dict[str, Decision], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    titles = {code: decision.title for code, decision in decision_catalog.items()}
    meant = dict(read_yaml(build.DECISIONS_FILE)["decisions"])
    unnamed = next(code for code in sorted(titles) if code not in meant)
    del meant["Q-2.10"]
    meant[unnamed] = titles[unnamed]
    changed = tmp_path / "decisions.yaml"
    changed.write_text(json.dumps({"decisions": meant}, ensure_ascii=False), encoding="utf-8")
    monkeypatch.setattr(build, "DECISIONS_FILE", changed)
    problems = build.named_decision_problems(titles, "de")
    assert len(problems) == 2
    assert problems[0].startswith("Q-2.10 fehlt in web/decisions.yaml")
    assert (
        problems[1] == f"{unnamed} steht in web/decisions.yaml, die Seite nennt ihn aber nirgends"
    )


def test_formulas_of_the_catalog_are_mathml_and_no_dollar_sign_is_left(
    pages: dict[str, PageParser],
) -> None:
    catalog_pages = {name: page for name, page in pages.items() if name.startswith("entscheide/")}
    assert len(catalog_pages) > 25
    problems = [
        f"{name}: {marker}"
        for name, page in catalog_pages.items()
        for marker in ("$\\", "MATHPLACEHOLDER")
        if marker in page.text
    ]
    assert not problems, "\n".join(problems)
    assert sum(page.text.count("<math") for page in catalog_pages.values()) >= 100


# --------------------------------------------------------------------------------------
# The files of daten/
# --------------------------------------------------------------------------------------


def test_the_data_files_hold_every_run_and_the_selection_of_sliders(built: Built) -> None:
    folder = built.dist / "daten"
    run_ids = [site_run.id for site_run in web_export.site_runs()]
    assert run_ids[:3] == ["base", "low", "high"] and len(run_ids) > 10
    assert set(read_json(folder / "laeufe.json")["runs"]) == {"base", "low", "high"}
    assert set(read_json(folder / "szenariodateien.json")["runs"]) == set(run_ids[3:])
    assert {path.name for path in folder.glob("lauf-*.csv")} == {
        f"lauf-{run_id}.csv" for run_id in run_ids
    }
    stand = read_json(folder / "stand.json")
    assert all(stand[key] for key in ("version", "commit", "sources_until"))
    assert read_json(folder / "regler.json") == {
        **read_yaml(SLIDERS_FILE),
        "without_effect": list(web_export.sliders_without_effect()),
        "real_returns": web_export.default_pot_returns(),
        "measured_start": web_export.measured_start_levels(),
        "examples": read_json(folder / "regler.json")["examples"],  # checked in test_web_ux.py
        "prepared": read_json(folder / "regler.json")["prepared"],  # in test_web_vorab.py
    }


def test_the_uncertain_assumptions_come_with_texts_and_settings_the_model_takes(
    built: Built,
) -> None:
    """Entscheid L-3.6; the numbers themselves are checked in tests/test_assumptions.py."""
    content = read_json(built.dist / "daten" / "unsicher.json")
    listed = web_export.inputs()
    assert {entry["id"] for entry in content["assumptions"]} == set(listed.assumptions.assumptions)
    alternatives = [a for entry in content["assumptions"] for a in entry["alternatives"]]
    for item in (*alternatives, *content["together"]):
        assert not web_export.slider_problems(listed.parameter_set, "base", item["values"])
    for entry in content["assumptions"]:
        for key in ("title", "question", "base_text", "why", "who"):
            assert entry[key] and "{" not in entry[key]
        assert entry["overlap"] is None or content["overlaps"][entry["overlap"]]
    assert all(a["text"] and "{" not in a["text"] for a in (*alternatives, *content["together"]))


def test_the_data_files_hold_the_observed_years_and_the_back_calculation(built: Built) -> None:
    """The charts of the past read ``laeufe.json``; the same values stand in two CSV files."""
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    observed, back = laeufe["observed"], laeufe["back_calculation"]
    assert observed == json.loads(web_export.to_json(web_export.observed()))
    assert back == json.loads(web_export.to_json(web_export.back_calculation()))
    assert observed["years"][-1] == laeufe["model"]["base_year"] == back["years"][-1]
    for run in laeufe["runs"].values():
        assert set(run["periods"]) == {"until_fund_used_up", "fastest_ageing"}
    table = pd.read_csv(folder / "beobachtet.csv", keep_default_na=False)
    assert len(table) == len(observed["quantities"]) * len(observed["years"])
    for column, entry in observed["quantities"].items():
        lines = table[table["quantity"] == column]
        assert list(lines["year"]) == observed["years"], column
        assert [float(value) for value in lines["value"]] == entry["values"], column
        assert all(lines["source_id"]) and all(lines["at"]), column
    back_table = pd.read_csv(folder / "rueckrechnung.csv", index_col="year")
    assert list(back_table.index) == back["years"]
    for column, values in back["yearly"].items():
        assert [float(value) for value in back_table[column]] == values, column


def test_the_data_files_hold_the_financial_perspectives_of_the_bsv(built: Built) -> None:
    """The charts read them from ``laeufe.json``; ``bsv.csv`` holds the same values with sources."""
    folder = built.dist / "daten"
    bsv = read_json(folder / "laeufe.json")["bsv"]
    assert bsv == json.loads(web_export.to_json(web_export.bsv_projections()))
    table = pd.read_csv(folder / "bsv.csv", dtype={"version": str}, keep_default_na=False)
    for scenario, columns in bsv["scenarios"].items():
        lines = table[(table["version"] == "current") & (table["scenario"] == scenario)]
        assert len(lines) == len(columns) * len(bsv["years"]), scenario
        for column, entry in columns.items():
            values = lines[lines["quantity"] == column]
            assert list(values["year"]) == bsv["years"], column
            assert [float(value) for value in values["value"]] == entry["values"], column
            assert all(values["source_id"]) and all(values["at"]), column
    for vintage, entry in bsv["earlier"].items():
        lines = table[table["version"] == vintage]
        assert len(lines) == len(entry["quantities"]) * len(entry["years"]), vintage
        for column, quantity in entry["quantities"].items():
            values = lines[lines["quantity"] == column]
            assert [float(value) for value in values["value"]] == quantity["values"], column


RANGE_SCRIPT = """\
import { readFileSync } from "node:fs";

const [rangeModule, casesFile] = process.argv.slice(2);
const rules = await import(rangeModule);
const cases = JSON.parse(readFileSync(casesFile, "utf8"));
const limits = cases.limits;
process.stdout.write(
  JSON.stringify({
    read: cases.hashes.map((hash) => rules.readRange(hash, limits)),
    written: cases.writes.map(([hash, von, bis, flags]) => rules.writeView(hash, { von, bis }, flags, limits)),
    flags: cases.hashes.map((hash) => rules.readFlags(hash, ["bsv", "rueck"])),
    valid: cases.ranges.map(([von, bis]) => rules.validRange(von, bis, limits)),
    values: cases.years.map((year) => rules.valueOf(cases.config.series[0], year)),
    shown: rules.shownSeries(cases.config).map((series) => series.id),
    csv: rules.csvOf(cases.config, { year: "Jahr", unit: "Prozent" }),
  }),
);
"""

RANGE_LIMITS = {"first": 2015, "last": 2130, "standard": {"von": 2025, "bis": 2070}}
STANDARD_RANGE = {"von": 2025, "bis": 2070}
HASHES = {
    "": STANDARD_RANGE,
    "#von=2015&bis=2040": {"von": 2015, "bis": 2040},
    "#bis=2100": {"von": 2025, "bis": 2100},
    "#von=2030": {"von": 2030, "bis": 2070},
    "#s=low&von=2020&bis=2050&reference_age_men=66": {"von": 2020, "bis": 2050},
    "#von=2040&bis=2040": STANDARD_RANGE,  # a period has at least two years
    "#von=2010&bis=2040": STANDARD_RANGE,  # before the first observed year
    "#von=2025&bis=2131": STANDARD_RANGE,  # after the last year of the model
    "#von=abc&bis=2040": STANDARD_RANGE,
    "#von=2025.5&bis=2040": STANDARD_RANGE,
    "#bsv": STANDARD_RANGE,  # a jump target of the page, not a period
}
"""Hash of an address -> the period the charts show."""

OFF = {"bsv": False, "rueck": False}
WRITES = [
    (["", 2015, 2040, OFF], "#von=2015&bis=2040"),
    (["#von=2015&bis=2040", 2025, 2070, OFF], ""),  # the standard is not written
    (["#bsv", 2015, 2040, OFF], "#von=2015&bis=2040"),  # «#bsv» alone is a jump target
    (
        ["#s=low&reference_age_men=66", 2020, 2050, OFF],
        "#s=low&reference_age_men=66&von=2020&bis=2050",
    ),
    (
        ["#s=low&von=2015&bis=2040&reference_age_men=66", 2025, 2070, OFF],
        "#s=low&reference_age_men=66",
    ),
    (["#s=low&von=2015&bis=2040", 2016, 2041, OFF], "#s=low&von=2016&bis=2041"),
    (["", 2025, 2070, {"bsv": True, "rueck": False}], "#bsv=1"),
    (["#von=2015&bis=2040&bsv=1&rueck=1", 2015, 2040, OFF], "#von=2015&bis=2040"),
    (
        ["#s=high&bsv=1", 2015, 2040, {"bsv": True, "rueck": True}],
        "#s=high&bsv=1&von=2015&bis=2040&rueck=1",
    ),
]
"""(hash before, start, end, switches) -> hash after; the values of the calculator stay."""

FLAGS = {
    "#bsv=1": {"bsv": True, "rueck": False},
    "#von=2015&bis=2040&bsv=1&rueck=1": {"bsv": True, "rueck": True},
    "#bsv=0&rueck=ja": OFF,  # only «1» switches on
    "#bsv": OFF,
}
"""Hash of an address -> the switches of the comparison series."""

RANGES = {(2015, 2016): True, (2015, 2015): False, (2014, 2030): False, (2025, 2130): True}
CHART = {
    "from": 2016,
    "to": 2019,
    "series": [
        {"id": "a", "label": "A", "first": 2015, "values": [1, 2, None, 4]},
        {"id": "b", "label": "B", "first": 2019, "values": [7.5, 8]},  # one year in the period
        {"id": "c", "label": "C", "legend": 'C, "x"', "first": 2018, "values": [0.1, -0.25, 3]},
    ],
}


TABLE_YEARS_SCRIPT = """\
import { readFileSync } from "node:fs";
const { tableYears } = await import(process.argv[2]);
const { limits, cases } = JSON.parse(readFileSync(process.argv[3], "utf8"));
const answers = cases.map(([von, bis, since, most]) => tableYears({ von, bis }, since, limits, most));
process.stdout.write(JSON.stringify(answers));
"""

TABLE_YEARS: tuple[tuple[tuple[int, int, int | None, int], list[int]], ...] = (
    ((2025, 2070, 2029, 5), [2029, 2030, 2040, 2050, 2070]),  # an effect from 2029 on
    ((2025, 2070, 2029, 4), [2029, 2030, 2050, 2070]),  # on a phone
    ((2025, 2040, 2029, 5), [2029, 2030, 2035, 2040]),
    ((2025, 2070, 2026, 5), [2026, 2030, 2040, 2050, 2070]),
    ((2025, 2070, None, 5), [2030, 2040, 2050, 2060, 2070]),
    ((2025, 2070, 2095, 5), [2030, 2040, 2050, 2060, 2070]),  # no effect in the period
    ((1990, 2130, 2095, 5), [2095, 2100, 2120, 2130]),
    ((2060, 2070, 2029, 5), [2060, 2065, 2070]),
    ((2015, 2020, 2029, 5), [2029, 2030, 2040, 2050, 2070]),  # only the past: the standard period
)
"""Period of the figure, first year with an effect, most columns -> years of the table."""


def test_the_years_of_the_effect_follow_the_figure(tmp_path: Path) -> None:
    """The table of the effect shows the period of the figure, the first year with an effect in
    front, and ends in the last year of the figure (Entscheid L-3.5, point 6)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    module, script, cases = (tmp_path / name for name in ("zeitreihen.mjs", "years.mjs", "c.json"))
    module.write_text((JS_DIR / "zeitreihen.js").read_text(encoding="utf-8"), encoding="utf-8")
    script.write_text(TABLE_YEARS_SCRIPT, encoding="utf-8")
    limits = {"first": 2026, "standard": {"von": 2025, "bis": 2070}}
    content = {"limits": limits, "cases": [case for case, _ in TABLE_YEARS]}
    cases.write_text(json.dumps(content), encoding="utf-8")
    done = subprocess.run(
        [node, str(script), module.as_uri(), str(cases)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    assert json.loads(done.stdout) == [expected for _, expected in TABLE_YEARS]


SPANS_SCRIPT = """\
import { readFileSync } from "node:fs";
const { spansBelow } = await import(process.argv[2]);
const cases = JSON.parse(readFileSync(process.argv[3], "utf8"));
const answers = cases.map(([first, values]) => spansBelow({ first, values }, 100));
process.stdout.write(JSON.stringify(answers.map((spans) => spans.map(({ von, bis }) => [von, bis]))));
"""

SPANS: tuple[tuple[tuple[int, list[float | None]], list[list[int]]], ...] = (
    ((2026, [104.0, 99.5, 97.7, 100.0, 101.0]), [[2027, 2028]]),  # 100 itself is enough
    ((2026, [99.0, 101.0, 98.0, 97.0]), [[2026, 2026], [2028, 2029]]),
    ((2026, [120.0, 110.0]), []),
    ((2026, [99.0, None, 98.0]), [[2026, 2026], [2028, 2028]]),
)
"""First year and fund ratios -> periods below one year of expenditure."""


def test_the_periods_below_one_year_of_expenditure(tmp_path: Path) -> None:
    """«Reicht das?» names the years in which the fund lies below the guide value of the law."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    module, script, cases = (tmp_path / name for name in ("zeitreihen.mjs", "spans.mjs", "c.json"))
    module.write_text((JS_DIR / "zeitreihen.js").read_text(encoding="utf-8"), encoding="utf-8")
    script.write_text(SPANS_SCRIPT, encoding="utf-8")
    cases.write_text(json.dumps([case for case, _ in SPANS]), encoding="utf-8")
    done = subprocess.run(
        [node, str(script), module.as_uri(), str(cases)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    assert json.loads(done.stdout) == [expected for _, expected in SPANS]


def test_the_answer_to_a_higher_reference_age_exists(built: Built) -> None:
    """The link of «Reicht das?» leads to a question of the page «Fragen»."""
    link = re.search(r'"fragen\.html#([^"]+)"', (JS_DIR / "reicht.js").read_text(encoding="utf-8"))
    assert link is not None
    page = (built.dist / "fragen.html").read_text(encoding="utf-8")
    assert f'id="{link[1]}"' in page


def test_period_address_and_series_follow_their_rules(tmp_path: Path) -> None:
    """Period from and to the address, values of a series by year, the CSV of a chart."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    source = (JS_DIR / "zeitreihen.js").read_text(encoding="utf-8")
    assert not re.search(r"^import\b", source, re.M), "zeitreihen.js must stand alone for this test"
    module = tmp_path / "zeitreihen.mjs"
    module.write_text(source, encoding="utf-8")
    script = tmp_path / "range.mjs"
    script.write_text(RANGE_SCRIPT, encoding="utf-8")
    cases = tmp_path / "cases.json"
    cases.write_text(
        json.dumps(
            {
                "limits": RANGE_LIMITS,
                "hashes": [*HASHES, *FLAGS],
                "writes": [case for case, _ in WRITES],
                "ranges": [list(pair) for pair in RANGES],
                "years": [2014, 2015, 2017, 2018, 2019],
                "config": CHART,
            }
        ),
        encoding="utf-8",
    )
    done = subprocess.run(
        [node, str(script), module.as_uri(), str(cases)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    answer = json.loads(done.stdout)
    assert dict(zip(HASHES, answer["read"], strict=False)) == HASHES
    read_flags = dict(zip([*HASHES, *FLAGS], answer["flags"], strict=True))
    assert {hash_: read_flags[hash_] for hash_ in FLAGS} == FLAGS
    assert all(read_flags[hash_] == OFF for hash_ in HASHES)  # none of them names a switch
    assert answer["written"] == [expected for _, expected in WRITES]
    assert answer["valid"] == list(RANGES.values())
    assert answer["values"] == [None, 1, None, 4, None]
    assert answer["shown"] == ["a", "c"]
    assert answer["csv"] == (
        '"Jahr","A (Prozent)","C, ""x"" (Prozent)"\n2016,2,\n2017,,\n2018,4,0.1\n2019,,-0.25\n'
    )


def test_every_chart_takes_the_period_of_the_page_and_offers_the_quick_choices() -> None:
    """Start, calculator and scenarios: one control of the period, no fixed end year left."""
    figures = (JS_DIR / "abbildungen.js").read_text(encoding="utf-8")
    calculator = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    scenarios = (JS_DIR / "szenarien.js").read_text(encoding="utf-8")
    assert figures.count("rangeControl(") == 2  # the charts of the three scenarios, the flows
    for source in (figures, calculator, scenarios):
        assert "rangeControl(" in source and "onRange(" in source
        assert "state.to" not in source and "rangeToggle" not in source
    assert "rangeQuery" in calculator  # the calculator writes the period into its address
    # the financial perspectives of the BSV: one switch of the page at every chart, kept in the address
    assert figures.count('overlayToggle("bsv"') == 2
    for source in (figures, calculator, scenarios):
        assert 'overlayToggle("bsv"' in source and "bsvLines(" in source and "bsvNotes(" in source
    control = (JS_DIR / "zeitraum.js").read_text(encoding="utf-8")
    assert "const NEXT_YEARS = [10, 20, 40];" in control
    assert "const flags = { bsv: false, rueck: false };" in control
    for choice in ("rueckblick", "amtlich", "fonds-leer", "alterung"):
        assert f'id: "{choice}"' in figures, choice


# --------------------------------------------------------------------------------------
# The runtime for the browser and the local server
# --------------------------------------------------------------------------------------


def test_the_pin_of_the_runtime_names_an_https_source_and_a_checksum_for_every_core_file() -> None:
    pin = read_json(PIN_FILE)
    assert pin["source"].startswith("https://")
    assert pin["version"] in pin["source"]
    assert "pyodide-lock.json" in pin["core"]
    for name, checksum in pin["core"].items():
        assert re.fullmatch(r"[0-9a-f]{64}", checksum), name
    assert pin["packages"]


def test_the_worker_loads_the_packages_the_pin_fetches() -> None:
    def normal(names: list[str]) -> set[str]:
        return {re.sub(r"[-_.]+", "-", name).lower() for name in names}

    worker = (JS_DIR / "rechen-worker.js").read_text(encoding="utf-8")
    match = re.search(r"const PACKAGES = \[(.*?)\]", worker, re.S)
    assert match is not None
    loaded = re.findall(r"[\"']([^\"']+)[\"']", match.group(1))
    assert normal(loaded) == normal(read_json(PIN_FILE)["packages"])


def test_a_fetched_runtime_matches_the_pin() -> None:
    present = [name for name in read_json(PIN_FILE)["core"] if (VENDOR_DIR / name).is_file()]
    if not present:
        pytest.skip("the runtime is not fetched (web/fetch_pyodide.py)")
    core = read_json(PIN_FILE)["core"]
    wrong = [
        name
        for name in present
        if fetch_pyodide.sha256_of((VENDOR_DIR / name).read_bytes()) != core[name]
    ]
    assert wrong == []


def test_the_packages_of_the_runtime_are_resolved_with_what_they_depend_on() -> None:
    def entry(name: str, depends: list[str]) -> dict[str, Any]:
        return {
            "name": name,
            "file_name": f"{name.lower()}-1.0.whl",
            "sha256": name.lower() * 64,
            "depends": depends,
        }

    lock = {
        "packages": {
            "a": entry("A", ["B"]),
            "b": entry("B", ["c"]),
            "c": entry("C", ["a"]),  # a cycle must end
            "e": entry("E", []),  # nobody asks for it
        }
    }
    for requested in (["a"], ["A"]):
        assert fetch_pyodide.package_files(lock, requested) == {
            "a-1.0.whl": "a" * 64,
            "b-1.0.whl": "b" * 64,
            "c-1.0.whl": "c" * 64,
        }


def test_the_local_server_knows_the_types_of_the_runtime() -> None:
    types = serve.Handler.extensions_map
    assert types[".wasm"] == "application/wasm"
    assert types[".mjs"] == "text/javascript"
    assert types[".js"] == "text/javascript"


def fake_runtime(folder: Path) -> Path:
    """A tiny runtime with its pin, in the shape of ``web/vendor/pyodide/`` and ``pyodide.json``."""
    vendor = folder / "vendor"
    vendor.mkdir()
    package = b"a package"
    lock = json.dumps(
        {
            "packages": {
                "a": {
                    "name": "A",
                    "file_name": "a-1.0.whl",
                    "sha256": fetch_pyodide.sha256_of(package),
                    "depends": [],
                }
            }
        }
    ).encode()
    (vendor / "a-1.0.whl").write_bytes(package)
    (vendor / "pyodide-lock.json").write_bytes(lock)
    (vendor / "core.js").write_bytes(b"core")
    core = {"pyodide-lock.json": lock, "core.js": b"core"}
    pin = {
        "core": {name: fetch_pyodide.sha256_of(content) for name, content in core.items()},
        "packages": ["a"],
    }
    (folder / "pyodide.json").write_text(json.dumps(pin), encoding="utf-8")
    return vendor


@pytest.mark.parametrize("changed", ["core.js", "a-1.0.whl", "pyodide-lock.json"])
def test_the_build_copies_the_runtime_only_with_its_pinned_checksums(
    changed: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    vendor = fake_runtime(tmp_path)
    monkeypatch.setattr(build, "VENDOR_DIR", vendor)
    monkeypatch.setattr(build, "PIN_FILE", tmp_path / "pyodide.json")
    dist = tmp_path / "dist"
    dist.mkdir()
    assert build.copy_runtime(dist) is True
    assert {path.name for path in (dist / "pyodide").iterdir()} == {
        "a-1.0.whl",
        "core.js",
        "pyodide-lock.json",
    }
    content = (vendor / changed).read_bytes()
    (vendor / changed).write_bytes(content + b" ")  # still valid JSON for the lock file
    with pytest.raises(build.BuildError, match=re.escape(changed)):
        build.copy_runtime(dist)


def test_the_bytecode_lies_next_to_the_unchanged_sources(tmp_path: Path) -> None:
    """The translated packages: same code, in the place where Python in the browser looks for it."""
    runtime, model = tmp_path / "pyodide", tmp_path / "modell"
    runtime.mkdir()
    model.mkdir()
    sources = {"a/__init__.py": b"VALUE = 1 + 1\n", "numpy/f2py/x.py": b"1\n", "a/data.txt": b"x"}
    for archive, files in (
        (runtime / "a-1.0-py3-none-any.whl", sources),
        (model / translate_packages.MODEL_FILE, {"src/m.py": b"assert True\n"}),
    ):
        with zipfile.ZipFile(archive, "w") as content:
            for name, source in files.items():
                content.writestr(name, source)
    assert translate_packages.main(runtime, model) == 0
    version = f"{sys.version_info.major}.{sys.version_info.minor}"
    tag = sys.implementation.cache_tag
    with zipfile.ZipFile(model / translate_packages.TARGET_FILE) as content:
        assert content.namelist() == [
            f"lib/python{version}/site-packages/a/__pycache__/__init__.{tag}.pyc",
            f"repo/src/__pycache__/m.{tag}.pyc",
        ]
        code = content.read(content.namelist()[0])
    assert code[:4] == importlib.util.MAGIC_NUMBER
    assert code[4:8] == (1).to_bytes(4, "little"), "marked with the hash of the source, unchecked"
    assert code[8:16] == importlib.util.source_hash(sources["a/__init__.py"])
    space: dict[str, object] = {}
    exec(marshal.loads(code[16:]), space)
    assert space["VALUE"] == 2


def test_without_uv_the_site_is_built_without_the_bytecode(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(build.shutil, "which", lambda name: None)
    assert build.translate_packages(tmp_path) is False


def test_a_number_of_a_year_outside_the_model_stops_the_build(built: Built) -> None:
    """A year before the base year must not read the list of values from its end."""
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    data = {**laeufe, **read_json(folder / "annahmen.json")}
    texts = read_json(folder / "texte.json")
    site = build.Site(data=data, texts=texts, config={}, stand={}, language="de")
    base_year, last_year = laeufe["model"]["base_year"], laeufe["model"]["last_year"]
    assert site.year_index(base_year) == 0
    assert site.year_index(last_year) == len(laeufe["model"]["years"]) - 1
    assert "data-woher" in site.token("q", f"fund_ratio base {last_year}", "")
    for year in (base_year - 1, last_year + 1):
        with pytest.raises(build.BuildError, match=str(year)):
            site.token("q", f"fund_ratio base {year}", "")
        with pytest.raises(build.BuildError, match=str(year)):
            site.token("p", f"total_fertility_rate base {year}", "")


def test_the_local_server_redirects_a_folder_without_the_final_slash(tmp_path: Path) -> None:
    """``/entscheide`` must become ``/entscheide/``, or the links of that page lead nowhere."""
    (tmp_path / "entscheide").mkdir()
    (tmp_path / "entscheide" / "index.html").write_text("<p>Katalog</p>", encoding="utf-8")
    answers = local_answers(tmp_path, "/entscheide", "/entscheide/")
    status, location, _ = answers["/entscheide"]
    assert status == 301 and location is not None and location.endswith("/entscheide/")
    status, _, content = answers["/entscheide/"]
    assert status == 200 and gzip.decompress(content) == b"<p>Katalog</p>"


def test_no_id_stands_twice_in_a_page(pages: dict[str, PageParser]) -> None:
    """A link to ``#name`` and a screen reader need every ``id`` once."""
    problems = []
    for name, page in pages.items():
        ids = [attributes["id"] for _, attributes in page.tags if "id" in attributes]
        twice = sorted({identifier for identifier in ids if ids.count(identifier) > 1})
        if twice:
            problems.append(f"{name}: {', '.join(twice)}")
    assert not problems, "\n".join(problems)


def test_the_headings_of_a_page_skip_no_level(pages: dict[str, PageParser]) -> None:
    problems = []
    for name, page in pages.items():
        levels = [int(tag[1]) for tag, _ in page.tags if re.fullmatch(r"h[1-6]", tag)]
        assert levels and levels[0] == 1, name
        for before, after in itertools.pairwise(levels):
            if after > before + 1:
                problems.append(f"{name}: h{before} is followed by h{after}")
    assert not problems, "\n".join(problems)


def test_a_number_that_ends_with_a_full_stop_closes_its_sentence(
    built: Built, pages: dict[str, PageParser]
) -> None:
    """«… beträgt der Fonds 60,4 Mrd. Fr.» needs no second full stop."""
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    data = {**laeufe, **read_json(folder / "annahmen.json"), "sliders_without_effect": []}
    site = build.Site(
        data=data, texts=read_json(folder / "texte.json"), config={}, stand={}, language="de"
    )
    year = laeufe["model"]["base_year"]
    sentence = site.fill(f"Der Fonds beträgt [[q fund base {year}]]. Danach", "")
    assert "Fr.</button> Danach" in sentence
    assert site.fill(f"[[q fund_ratio base {year}]].", "").endswith("%</button>.")
    assert not [name for name, page in pages.items() if ".</button>." in page.text]
