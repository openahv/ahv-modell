"""The whole website with the platform for experts switched on.

``tests/test_web_site.py`` checks the website as it is with ``plattform: aus``. The same promises
hold with the platform: every link leads somewhere, nothing comes from foreign servers, both fixed
sentences stand on every page. The website is built once, ``web/plattform.py`` then brings it into
every state.
"""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any
from urllib.parse import unquote

import pytest

import tests.test_web_site as today
from ahv_model.chart_sources import load_charts_only
from ahv_model.yaml_io import read_yaml
from tests.test_web_site import PageParser

build = today.build
plattform = build.plattform

STATES = [("vorschau", 3), ("vorschau", 1), ("an", 1), ("an", 2), ("an", 3)]
OLD_PAGES = (
    *("index", "rechner", "fragen", "szenarien", "annahmen", "aenderungen", "methode/index"),
    *("entscheide/index", "grenzen", "ueber", "daten", "vorstellen"),
)
"""Every page a reader could open from the menu or a page before the menu got shorter."""


@pytest.fixture(scope="module")
def dist(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """The whole site, built once with everything the platform has (takes up to a minute)."""
    folder = tmp_path_factory.mktemp("ganz") / "dist"
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("OPENAHV_PLATTFORM", "vorschau")
        patch.setenv("OPENAHV_STUFE", "3")
        try:
            result = build.build(folder)
        except build.BuildError as error:
            if "build-docs" not in str(error):
                raise
            pytest.skip(str(error))  # the ready answers lead to the pages «Methode»
    assert "muster.html" in result["platform"]
    return folder


@pytest.fixture(scope="module", params=STATES, ids=lambda state: f"{state[0]}-{state[1]}")
def pages(dist: Path, request: pytest.FixtureRequest) -> dict[str, PageParser]:
    """Every page of one state, parsed."""
    plattform.build(dist, plattform.State(*request.param))
    return {
        path.relative_to(dist).with_suffix("").as_posix(): PageParser(
            path.read_text(encoding="utf-8")
        )
        for path in today.site_files(dist, "*.html")
    }


def test_a_new_number_in_our_charts_changes_the_fingerprint_for_charts(dist: Path) -> None:
    """The build makes the charts first. In the other order their value would be missing here."""
    data = dist / "daten"
    names = ("plattform/modell.json", "fakten/pruefwert.json", "plattform/modell-grafiken.json")
    model, series, both = (
        json.loads((data / name).read_text(encoding="utf-8"))["fingerprint"] for name in names
    )
    assert both == hashlib.sha256(f"{model}\n{series}\n".encode()).hexdigest()


def address(link: str, source: str) -> tuple[str, str]:
    """The page a link of ``source`` leads to and the anchor in it, like the web server does it."""
    path, _, anchor = link.partition("#")
    path = path.partition("?")[0]
    if not path:
        return source, anchor
    parts = [] if path.startswith("/") else source.split("/")[:-1]
    for part in path.strip("/").split("/"):
        if part == "..":
            parts.pop()
        elif part not in ("", "."):
            parts.append(part)
    name = "/".join(parts)
    if path.endswith("/"):
        name = f"{name}/index" if name else "index"
    return name.removesuffix(".html") or "index", anchor


def test_a_link_leads_where_the_web_server_leads() -> None:
    """The rules of :func:`address`, which the next tests rely on."""
    assert address("/", "methode/a") == ("index", "")
    assert address("/quellen", "methode/a") == ("quellen", "")
    assert address("/methode/", "ueber") == ("methode/index", "")
    assert address("../grenzen.html#bsv", "methode/a") == ("grenzen", "bsv")
    assert address("b.html", "methode/a") == ("methode/b", "")
    assert address("#stelle", "methode/a") == ("methode/a", "stelle")


def test_every_link_leads_to_a_page_and_an_anchor(dist: Path, pages: dict[str, PageParser]) -> None:
    """Also from the new menu and foot, which stand on every page."""
    problems = set()
    for name, page in pages.items():
        for tag, link in page.references():
            if re.match(r"(?i)https?:|mailto:|data:", link):
                continue
            target, anchor = address(link, name)
            if target not in pages:
                if not (dist / target).is_file():
                    problems.add(f"{name}: <{tag}> {link}: gibt es nicht")
            elif (
                anchor
                and not today.SETTING.fullmatch(anchor)
                and unquote(anchor) not in pages[target].ids
            ):
                problems.add(f"{name}: {link}: die Stelle gibt es nicht")
    assert not problems, "\n".join(sorted(problems))


def test_every_page_keeps_the_promises_of_the_website(pages: dict[str, PageParser]) -> None:
    """The checks of the website without the platform, on every page with it."""
    named = {f"{name}.html": page for name, page in pages.items()}
    today.test_every_page_has_both_fixed_sentences_the_security_policy_and_its_language(named)
    today.test_no_page_has_a_style_attribute_the_content_security_policy_would_block(named)
    today.test_no_id_stands_twice_in_a_page(named)
    today.test_the_headings_of_a_page_skip_no_level(named)
    assert not [load for page in pages.values() for load in today.foreign_loads(page)]


def test_no_mark_of_the_build_is_left(pages: dict[str, PageParser]) -> None:
    """Nobody reads ``@mit``, ``<!--ab 2-->`` or ``[[q …]]``."""
    for name, page in pages.items():
        text = re.sub(r"(?s)<(?:code|pre)\b.*?</(?:code|pre)>", "", page.text)
        for mark in (r"<!--(?:ab|wenn|ohne|/?plattform)\b", r"(?m)^\s*@(?:mit|ohne)\b", r"\{\{"):
            assert not re.search(mark, text), f"{name}: {mark}"


def test_one_sentence_says_who_pays(pages: dict[str, PageParser]) -> None:
    """People ask for it. It stands in ``site.yaml`` only, so both pages change together."""
    sentence = read_yaml(build.SITE_FILE)["finanzierung"]
    for name in ("ueber", "impressum"):
        assert sentence in re.sub(r"\s+", " ", pages[name].text), name
    assert "wer-bezahlt-das" in pages["ueber"].ids  # the ready answer leads there


def clicks(pages: dict[str, PageParser]) -> dict[str, int]:
    """How many clicks each page is away from the start."""
    found, waiting = {"index": 0}, ["index"]
    for name in waiting:
        for tag, link in pages[name].references():
            target = address(link, name)[0]
            if tag == "a" and target in pages and target not in found:
                found[target] = found[name] + 1
                waiting.append(target)
    return found


def test_no_page_of_today_is_harder_to_find(dist: Path, pages: dict[str, PageParser]) -> None:
    """The menu lost four entries. Two clicks lead everywhere, as without the platform."""
    folder = plattform.store(dist) / "heute"
    before = {
        path.relative_to(folder).with_suffix("").as_posix(): PageParser(
            path.read_text(encoding="utf-8")
        )
        for path in folder.rglob("*.html")
    }
    now = clicks(pages)
    far = {name for name, steps in clicks(before).items() if now.get(name, 99) > max(2, steps)}
    assert set(OLD_PAGES) <= set(before) and not far


def test_the_start_page_says_the_same_in_months_and_in_percent(
    dist: Path, pages: dict[str, PageParser]
) -> None:
    """Both wordings show the number of the same run, rounded as everywhere on the platform."""
    runs = today.read_json(dist / "daten" / "laeufe.json")
    years = runs["model"]["years"]
    ratio = runs["runs"]["base"]["yearly"]["fund_ratio"]
    shown = [label for where, label in pages["index"].numbers if where == "q|fund_ratio|base|2040"]
    assert build.format_months(ratio[years.index(2040)]) in shown
    assert build.format_quantity(
        ratio[years.index(2040)], "percent_of_expenditure", build.load_texts("de")
    ).replace(" ", build.NARROW_SPACE) in [
        label.replace(" ", build.NARROW_SPACE) for label in shown
    ]


def test_months_read_the_same_in_the_build_and_in_the_browser() -> None:
    """``format_months`` and ``formatMonths`` in ``zahlen.js`` write one number in one way."""
    assert build.format_months(29.8) == "3,6" and build.format_months(-108) == "−13"
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    ratios = [step / 7 for step in range(-2000, 3000)] + [81.25, -81.25, 2.08, 2.09]
    module = (build.STATIC_DIR / "js" / "plattform" / "zahlen.js").as_uri()
    script = (
        f"const {{ formatMonths, monthsOf }} = await import({json.dumps(module)});"
        "let text = ''; for await (const piece of process.stdin) text += piece;"
        "console.log(JSON.stringify(JSON.parse(text).map((r) => formatMonths(monthsOf(r)))));"
    )
    done = subprocess.run(
        [node, "--input-type=module", "-e", script],
        input=json.dumps(ratios),
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    assert [build.format_months(ratio) for ratio in ratios] == json.loads(done.stdout)


def test_a_page_written_again_is_the_page_of_the_whole_build(dist: Path) -> None:
    """``--seiten`` spares the run of the model and changes nothing, in both wordings."""
    plattform.build(dist, plattform.State("aus", 1))
    other = plattform.store(dist) / "mit" / "ueber.html"
    before = [(dist / "ueber.html").read_bytes(), other.read_bytes()]
    (dist / "ueber.html").write_text("alt", encoding="utf-8")
    (dist / "js" / "kern.js").write_text("alt", encoding="utf-8")
    other.unlink()
    outdated = other.with_name("grenzen.html")  # this page has one wording for both settings
    assert not outdated.exists()
    outdated.write_text("von einem früheren Bau", encoding="utf-8")
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("OPENAHV_PLATTFORM", "aus")
        assert build.rebuild_pages(["ueber"], dist) == []
        assert [(dist / "ueber.html").read_bytes(), other.read_bytes()] == before
        assert (dist / "js" / "kern.js").read_bytes() != b"alt"
        assert not (dist / "js" / "plattform").exists()
        assert build.rebuild_pages(["grenzen"], dist) == []
        assert not outdated.exists()
        patch.setenv("OPENAHV_PLATTFORM", "an")
        assert "impressum.html" in build.rebuild_pages(["ueber"], dist)
        patch.setenv("OPENAHV_PLATTFORM", "aus")
        assert build.rebuild_pages(["grenzen"], dist) == []
        assert not plattform.is_dressed(dist / "ueber.html")
        patch.setenv("OPENAHV_PLATTFORM", "an")
        build.rebuild_pages([], dist)
    assert plattform.is_dressed(dist / "ueber.html")
    with pytest.raises(build.BuildError, match="gibtesnicht"):
        build.rebuild_pages(["gibtesnicht"], dist)


def test_off_carries_nothing_of_the_platform(dist: Path) -> None:
    """After all states: the website of today, byte for byte, with no file more."""
    plattform.build(dist, plattform.State("vorschau", 3))
    waiting = plattform.store(dist) / "heute"
    before = {p.relative_to(waiting): p.read_bytes() for p in waiting.rglob("*.html")}
    # A part writes its pages in the frame of today, they wait there too: the charts
    of_parts = {Path(name) for names in plattform.PARTS.values() for name in names}
    before = {name: page for name, page in before.items() if not of_parts & {name, *name.parents}}
    plattform.build(dist, plattform.State("aus", 1))
    names = {path.relative_to(dist) for path in today.site_files(dist, "*")}
    assert {name for name in names if name.suffix == ".html"} == set(before)
    assert all((dist / name).read_bytes() == content for name, content in before.items())
    assert not [name for name in names if "plattform" in name.as_posix() or name.name[0] == "_"]
    assert not of_parts & {parent for name in names for parent in (name, *name.parents)}
    listed = json.loads((dist / "daten" / "annahmen.json").read_text(encoding="utf-8"))["sources"]
    assert listed and not set(load_charts_only().sources) & set(listed)
    menu = [f"nav.{page}" for page in read_yaml(build.SITE_FILE)["navigation"]]
    texts: dict[str, Any] = build.load_texts("de")
    start = (dist / "index.html").read_text(encoding="utf-8")
    assert re.findall(r'<li><a href="[^"]*"(?: aria-current="page")?>([^<]*)</a></li>', start)[
        : len(menu)
    ] == [texts[key] for key in menu if key != "nav.methode" or (dist / "methode").is_dir()]
