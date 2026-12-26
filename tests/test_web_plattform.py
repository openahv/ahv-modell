"""The platform for experts in the build of the website (``web/plattform.py``).

The most important promise: with ``plattform: aus`` nothing of it is in the website. The tests use
the real frame of the website with placeholder values, so they need neither the model nor a build.
"""

from __future__ import annotations

import hashlib
import importlib.util
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

import tests.test_web_site as today
from ahv_model import paths
from ahv_model.yaml_io import read_yaml

WEB_DIR = paths.REPO_ROOT / "web"


def load_script() -> Any:
    """``web/plattform.py`` as a module (``web/`` is a folder of scripts, no package)."""
    spec = importlib.util.spec_from_file_location("plattform", WEB_DIR / "plattform.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["plattform"] = module
    spec.loader.exec_module(module)
    return module


plattform = load_script()
PlatformError = plattform.PlatformError
State = plattform.State

TEXTS = WEB_DIR / "texts" / "de" / "plattform"
TEMPLATES = WEB_DIR / "templates" / "plattform"
SCRIPTS = WEB_DIR / "static" / "js" / "plattform"
SERVER = paths.REPO_ROOT / "server"
FOREIGN = {
    "grafiken/fremd/pptxgen.bundle.js": (
        "4fb9eac5cfefb213e2d8743c2b7151025f31bfb3f834c73c12062916daa0f3f8"
    ),
}
"""Libraries from others under ``SCRIPTS`` with their checksum (sha256). The tests for our own
scripts skip them. PptxGenJS 4.0.1 (MIT) writes the PowerPoint file in the browser. It knows ``new
Function`` and ``XMLHttpRequest``, but the policy of the page forbids the first and every address
but our own. Checked on 24.12.2026 against the package on npm."""
MODES = ("vorschau", "an")
MODEL = {"version": "1.2.3", "commit": "a" * 40}
STAND = {
    **MODEL,
    "commit_short": "a" * 10,
    "commit_date": "24.12.2026",
    "changed_note": "",
    "sources_until": "23.12.2026",
}
TODAY = ("index", "rechner", "fragen", "grenzen", "ueber", "entscheide/index")
"""Pages of the small website of the tests: some with their own entry in the menu, some without."""


def frame_page(root: str, page: str) -> str:
    """The frame of the website as a finished page, with placeholder values."""
    values = {
        "root": root,
        "page": page,
        "script": "seite",
        "content": "<h1>Alt</h1>",
        "lang": "de",
    }
    source = (WEB_DIR / "templates" / "frame.html").read_text(encoding="utf-8")
    source = re.sub(r"(?m)^@offen ", "", source)
    source = re.sub(r"\{\{([a-z_.]+)\}\}", lambda m: values.get(m[1], m[1]), source)
    return re.sub(r"\[\[u [a-z_]+\]\]", "https://example.org/", source)


@pytest.fixture
def dist(tmp_path: Path) -> Path:
    """A small finished website: some pages at the top, one in a folder, one script."""
    folder = tmp_path / "dist"
    for name in TODAY:
        path = folder / f"{name}.html"
        path.parent.mkdir(parents=True, exist_ok=True)
        page = frame_page("../" * name.count("/"), name.split("/")[0])
        path.write_text(page, encoding="utf-8", newline="\n")
    (folder / "js").mkdir()
    (folder / "js" / "seite.js").write_text("// alt\n", encoding="utf-8")
    (folder / "daten").mkdir()
    texts = read_yaml(WEB_DIR / "texts" / "de" / "ui.yaml")
    for name, content in {
        "stand": STAND,
        "laeufe": {"model": {"base_year": 2025}},
        "texte": texts,
        "seite": {"quellcode_oeffentlich": True},
    }.items():
        (folder / "daten" / f"{name}.json").write_text(json.dumps(content), encoding="utf-8")
    write_bundle(folder, MODEL_PARTS)
    return folder


MODEL_PARTS = {"parameters/base.yaml": "vat: 1.4\n", "src/ahv_model/model.py": "def run(): ...\n"}
"""A model small enough for a test, name of the file -> content."""


def write_bundle(folder: Path, parts: dict[str, str], packed: int = zipfile.ZIP_STORED) -> None:
    """The model for the browser, where the build of the website puts it."""
    (folder / "modell").mkdir(exist_ok=True)
    with zipfile.ZipFile(folder / "modell" / "ahv-modell.zip", "w", packed) as archive:
        for name, content in parts.items():
            archive.writestr(name, content)


@pytest.fixture
def own_pages(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """An empty folder for pages of the platform instead of the real ones."""
    folder = tmp_path / "texts" / "de" / "plattform" / "seiten"
    folder.mkdir(parents=True)
    shutil.copy2(TEXTS / "rahmen.yaml", folder.parent)
    monkeypatch.setattr(plattform, "TEXTS_DIR", tmp_path / "texts")
    return folder


def write_page(folder: Path, name: str, head: str = "", body: str = "") -> None:
    """A page file with the least a head needs, unless ``head`` says otherwise."""
    fields = dict(line.split(": ", 1) for line in head.splitlines())
    fields = {"title": name, "description": "Beispiel", "stufe": "1", **fields}
    lines = "\n".join(f"{key}: {value}" for key, value in fields.items())
    source = f"---\n{lines}\n---\n\n{body or f'# {name}'}\n"
    (folder / f"{name}.md").write_text(source, encoding="utf-8", newline="\n")


def read(dist: Path, name: str) -> str:
    """One built page."""
    return (dist / f"{name}.html").read_text(encoding="utf-8")


def menu(page: str) -> list[tuple[str, str]]:
    """The entries of the main navigation: address and text, with ``*`` at the marked one."""
    block = page.split('id="nav-liste">', 1)[1].split("</ul>", 1)[0]
    entries = re.findall(r'<a href="([^"]*)"( aria-current="[a-z]+")?>([^<]*)</a>', block)
    return [(address, text + ("*" if here else "")) for address, here, text in entries]


def contents(folder: Path) -> dict[str, bytes]:
    """Every file with its bytes."""
    return {
        p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.rglob("*") if p.is_file()
    }


# --- The switch -----------------------------------------------------------------------------


def test_the_switch_is_off_in_the_repository() -> None:
    """No branch turns the platform on by accident: that is a decision of its own."""
    config = read_yaml(WEB_DIR / "site.yaml")
    assert plattform.read_state(config, {}).mode == "aus"


def test_a_local_build_can_set_switch_and_stage() -> None:
    """The environment wins over ``site.yaml``."""
    config = {"plattform": "aus", "plattform_stufe": 1}
    given = {"OPENAHV_PLATTFORM": "vorschau", "OPENAHV_STUFE": "2"}
    assert plattform.read_state(config, given) == State("vorschau", 2)
    assert plattform.read_state({}, {}) == State("aus", 1)


@pytest.mark.parametrize(
    "config",
    [
        {"plattform": "ein"},
        {"plattform": True},
        {"plattform": "an", "plattform_stufe": 4},
        {"plattform": "an", "plattform_stufe": "zwei"},
    ],
)
def test_an_unknown_word_stops_the_build(config: dict[str, object]) -> None:
    """A typing error never opens anything."""
    with pytest.raises(PlatformError):
        plattform.read_state(config, {})


def write_parts(dist: Path) -> None:
    """What ``web/build.py`` lets the other parts write before the pages of the platform."""
    pages = {f"{name}.html": frame_page("/", name) for name in ("grafiken", "grafiken/eine")}
    files = ("grafiken/eine.svg", *(f"daten/{name}/eine.json" for name in plattform.PARTS))
    value = {"daten/fakten/pruefwert.json": json.dumps({"fingerprint": "f" * 64})}
    written = {**pages, **dict.fromkeys(files, "{}"), **value}
    for entry in (entry for entries in plattform.PARTS.values() for entry in entries):
        assert any(name == entry or name.startswith(f"{entry}/") for name in written), entry
    for name, content in written.items():
        (dist / name).parent.mkdir(parents=True, exist_ok=True)
        (dist / name).write_text(content, encoding="utf-8", newline="\n")


def test_off_leaves_no_trace(dist: Path) -> None:
    """Off is the website as before, also after it was on: same files, same bytes."""
    before = contents(dist)
    assert plattform.build(dist, State("aus", 3)) == []
    assert contents(dist) == before
    for mode in MODES:
        write_parts(dist)
        assert plattform.build(dist, State(mode, 3))
        assert 'data-plattform="' in read(dist, "grafiken/eine")
        assert contents(dist) != before
        plattform.build(dist, State("aus", 1))
        assert contents(dist) == before


def test_a_second_run_changes_nothing(dist: Path) -> None:
    """Building twice adds nothing twice, and changing the state leaves nothing of the old one."""
    plattform.build(dist, State("an", 2))
    once = contents(dist)
    plattform.build(dist, State("an", 2))
    assert contents(dist) == once
    plattform.build(dist, State("vorschau", 3))
    plattform.build(dist, State("an", 2))
    assert contents(dist) == once


# --- What is in each state ------------------------------------------------------------------


def test_the_server_inside_the_browser_is_only_in_the_preview(dist: Path) -> None:
    """The real site never carries the emulated server or the sample page."""
    plattform.build(dist, State("vorschau", 3))
    preview = set(contents(dist))
    plattform.build(dist, State("an", 3))
    real = set(contents(dist))
    samples = [page for page in plattform.all_pages("de") if page.preview_only]
    assert {page.name for page in samples} >= {"muster", "muster-notizen"}
    expected = {"_redirects"}
    expected |= {f"js/plattform/{name}.js" for name in ("attrappe", "vorschau", "beispiele")}
    for page in samples:
        expected |= {f"{page.name}.html", f"daten/plattform/texte-{page.name}.json"}
        expected |= {f"js/plattform/{name}.js" for name in page.scripts}
    only = {name for name in preview - real if not name.startswith("js/plattform/attrappe/")}
    assert only == expected
    assert real <= preview


def test_no_script_of_the_site_loads_a_file_that_is_not_there(dist: Path) -> None:
    """One missing file stops a script before its first line, also one that is imported by it."""
    for mode in MODES:
        plattform.build(dist, State(mode, 3))
        missing = []
        for path in (dist / "js" / "plattform").rglob("*.js"):
            source = path.read_text(encoding="utf-8")
            for name in re.findall(r"^(?:import|export|\}) .*?from \"(\.[^\"]+)\";$", source, re.M):
                target = (path.parent / name).resolve()
                own = target.is_relative_to((dist / "js" / "plattform").resolve())
                shared = WEB_DIR / "static" / "js" / target.name  # a script of today's pages
                if not (target if own else shared).is_file():
                    missing.append(f"{mode}: {path.name} braucht {name}")
        assert not missing


@pytest.mark.parametrize("mode", MODES)
def test_every_page_knows_switch_and_stage(dist: Path, mode: str) -> None:
    """The scripts read both from the page (``fromStage`` and ``isPreview``)."""
    plattform.build(dist, State(mode, 2))
    for path in dist.rglob("*.html"):
        page = path.read_text(encoding="utf-8")
        assert page.count(f' data-plattform="{mode}" data-stufe="2"') == 1, path.name
        assert page.count("css/plattform/plattform.css") == 1, path.name
        assert page.count("js/plattform/vorschau.js") == (1 if mode == "vorschau" else 0), path.name


def test_a_page_of_the_platform_works_under_every_address(dist: Path) -> None:
    """``/vorschlag/K7M2QX`` shows the same file, so no link may depend on the folder."""
    plattform.build(dist, State("vorschau", 3))
    page = (dist / "muster.html").read_text(encoding="utf-8")
    links = re.findall(r'\b(?:href|src)="([^"]*)"', page)
    assert links
    assert [link for link in links if not re.match(r"/|#|https://", link)] == []
    assert "<title>Muster · OpenAHV</title>" in page
    assert 'data-page="muster" data-root="/"' in page
    assert "<h1>Alt</h1>" not in page and "js/seite.js" not in page
    assert page.count("<main") == 1 and page.count("aria-current") == 0


def test_what_a_page_of_today_says_at_its_start_stays(dist: Path) -> None:
    """``js/wache.js`` reads its words there, if a page does not finish loading."""
    says = re.compile(r'<body [^>]*data-laedt-lange="([^"]+)" data-neu-laden="([^"]+)"[^>]*>')
    before = says.search(read(dist, "ueber"))
    assert before is not None
    plattform.build(dist, plattform.State("vorschau", 3))
    for name in ("ueber", "muster"):
        page = read(dist, name)
        after = says.search(page)
        assert after is not None and after.groups() == before.groups()
        assert page.count("data-stufe=") == page.count("js/wache.js") == 1


def test_stage_and_preview_decide_which_pages_exist(dist: Path, own_pages: Path) -> None:
    """A page of a later stage is not built, a page for the preview never reaches the real site."""
    write_page(own_pages, "eins")
    write_page(own_pages, "drei", "stufe: 3")
    write_page(own_pages, "nur", "nur: vorschau")
    assert plattform.build(dist, State("an", 1)) == ["eins.html"]
    assert plattform.build(dist, State("an", 3)) == ["drei.html", "eins.html"]
    assert plattform.build(dist, State("vorschau", 1)) == ["eins.html", "nur.html"]


@pytest.mark.parametrize(
    ("head", "problem"),
    [
        ("title: A\ndescription: B\nstufe: 1\nstuffe: 2", "unbekannte Angabe stuffe"),
        ("title: A\nstufe: 1", "es fehlt description"),
        ("title: A\ndescription: B\nstufe: 1\nscript: gibt/es/nicht", "gibt es nicht"),
        ("title: A\ndescription: B\nstufe: 1\nstyle: fehlt", "gibt es nicht"),
        ("title: A\ndescription: B\nstufe: 1\nscript:", "«script:» ist keine Zeile"),
        ("title: A\ndescription: B\nstufe: zwei", "stufe und menue_ab"),
        ("title: A\ndescription: B\nstufe: 1\nscript: muster", "data-platz"),
        ("title: A\ndescription: B\nstufe: 1\nmenue_ab: 1", "das Menü hat nur"),
        ("title: A\ndescription: B\nstufe: 1\nsuche: ja", "«suche» kennt nur «nein»"),
        ("title: A\ndescription: B\nstufe: 1\nnur: vorschua", "«nur» kennt nur «vorschau»"),
        ("title: A\ndescription: B\nstufe: 1\nbereich: grafikn", "das Menü hat nur"),
    ],
)
def test_a_wrong_head_stops_the_build(dist: Path, own_pages: Path, head: str, problem: str) -> None:
    """The message names what is wrong."""
    (own_pages / "seite.md").write_text(f"---\n{head}\n---\n\n# A\n", encoding="utf-8")
    with pytest.raises(PlatformError, match=problem):
        plattform.build(dist, State("an", 1))


def test_no_search_leads_to_a_page_that_says_so(dist: Path, own_pages: Path) -> None:
    """A page one only reaches by a link of ours, and every page for the preview."""
    write_page(own_pages, "eins")
    write_page(own_pages, "passwort", "suche: nein")
    write_page(own_pages, "nur", "nur: vorschau")
    plattform.build(dist, State("vorschau", 1))
    marked = [
        name for name in ("eins", "passwort", "nur", "index") if "noindex" in read(dist, name)
    ]
    assert marked == ["passwort", "nur"]
    assert read(dist, "nur").count('<meta name="robots" content="noindex">') == 1


def test_a_page_replaces_an_old_one_only_if_it_says_so(dist: Path, own_pages: Path) -> None:
    """Every old address keeps its page, and off brings the old page back."""
    before = contents(dist)
    write_page(own_pages, "index", "stufe: 2", "# Neu")
    with pytest.raises(PlatformError, match="hat schon eine Seite"):
        plattform.build(dist, State("an", 2))
    plattform.build(dist, State("aus", 1))
    assert contents(dist) == before
    write_page(own_pages, "index", "stufe: 2\nersetzt: ja", "# Neu")
    for _ in range(2):
        plattform.build(dist, State("an", 2))
        assert "<h1>Neu</h1>" in read(dist, "index")
    plattform.build(dist, State("an", 1))  # before its stage the old page stands there
    assert "<h1>Alt</h1>" in read(dist, "index")
    plattform.build(dist, State("aus", 1))
    assert contents(dist) == before
    assert not (plattform.store(dist) / "heute").exists()
    (own_pages / "index.md").rename(own_pages / "neu.md")
    with pytest.raises(PlatformError, match="gibt es noch nicht"):
        plattform.build(dist, State("an", 2))


def test_a_page_of_the_website_gets_its_own_style_and_script(
    dist: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """With the platform, and only then. A name without a file stops the build."""
    before = read(dist, "fragen")
    plattform.build(dist, State("an", 1))
    page = read(dist, "fragen")
    assert page.index("css/plattform/plattform.css") < page.index("css/plattform/fragen.css")
    assert page.index("js/plattform/rahmen.js") < page.index("js/plattform/fragen/seite.js")
    assert "plattform/fragen" not in read(dist, "rechner")
    plattform.build(dist, State("aus", 1))
    assert read(dist, "fragen") == before
    for styles, scripts in ((("fehlt",), ()), ((), ("gibt/es/nicht",))):
        monkeypatch.setattr(plattform, "ATTACHED", {"rechner": (styles, scripts)})
        with pytest.raises(PlatformError, match=r"rechner: (css|js)/plattform/.* gibt es nicht"):
            plattform.build(dist, State("an", 1))


def test_a_page_another_step_has_written_since_stays(dist: Path) -> None:
    """Charts are pages of their own build. Taking the platform out never brings an old one back."""
    plattform.build(dist, State("an", 1))
    fresh = frame_page("", "fragen").replace("Alt", "Frisch")
    (dist / "fragen.html").write_text(fresh, encoding="utf-8", newline="\n")
    (dist / "rechner.html").unlink()
    plattform.build(dist, State("an", 1))
    assert "<h1>Frisch</h1>" in read(dist, "fragen")
    plattform.build(dist, State("aus", 1))
    assert read(dist, "fragen") == fresh
    assert not (dist / "rechner.html").exists()


def test_a_build_that_stops_half_way_leaves_nothing_behind(dist: Path, own_pages: Path) -> None:
    """An error in the last page: the next run starts from the website as it was."""
    before = contents(dist)
    write_page(own_pages, "anfang")
    write_page(own_pages, "ende", body="# Ende\n\n<p style='color:red'>rot</p>")
    with pytest.raises(PlatformError, match="style"):
        plattform.build(dist, State("an", 1))
    assert (dist / "anfang.html").exists()
    plattform.build(dist, State("aus", 1))
    assert contents(dist) == before


def test_without_the_untouched_pages_the_build_says_what_to_do(dist: Path) -> None:
    """Whoever copies ``web/dist`` alone gets a sentence and no half finished website."""
    plattform.build(dist, State("an", 1))
    shutil.rmtree(plattform.store(dist))
    with pytest.raises(PlatformError, match="ganze Seite neu bauen"):
        plattform.build(dist, State("vorschau", 1))


# --- Menu, account, foot --------------------------------------------------------------------


def test_the_menu_shows_what_is_open_in_a_fixed_order(dist: Path, own_pages: Path) -> None:
    """Seven entries at the end, «Vorschläge» only from the third stage on (decision W-33)."""
    write_page(own_pages, "quellen", "menue_ab: 1")
    write_page(own_pages, "grafiken", "menue_ab: 1")
    write_page(own_pages, "vorschlaege", "stufe: 2\nmenue_ab: 3")
    plattform.build(dist, State("an", 2))
    names = ["Start", "Selbst rechnen", "Grafiken", "Fragen", "Quellen und Methode", "Über uns"]
    assert [text.strip("*") for _, text in menu(read(dist, "index"))] == names
    plattform.build(dist, State("an", 3))
    assert menu(read(dist, "index")) == [
        ("/", "Start*"),
        ("/rechner", "Selbst rechnen"),
        ("/vorschlaege", "Vorschläge"),
        ("/grafiken", "Grafiken"),
        ("/fragen", "Fragen"),
        ("/quellen", "Quellen und Methode"),
        ("/ueber", "Über uns"),
    ]


def test_every_page_marks_the_entry_it_belongs_to(dist: Path, own_pages: Path) -> None:
    """Also a page without its own entry: whoever reads a decision is under «Quellen»."""
    write_page(own_pages, "quellen", "menue_ab: 1")
    write_page(own_pages, "vorschlaege", "menue_ab: 1")
    write_page(own_pages, "vergleich", "bereich: vorschlaege")
    write_page(own_pages, "anmelden")
    write_parts(dist)  # the charts are pages in a folder
    plattform.build(dist, State("an", 1))
    marked = {
        name: [text for _, text in menu(read(dist, name)) if text.endswith("*")]
        for name in (
            *("rechner", "grenzen", "entscheide/index", "quellen", "vergleich", "anmelden"),
            *("grafiken", "grafiken/eine"),
        )
    }
    assert marked == {
        "rechner": ["Selbst rechnen*"],
        "grenzen": ["Quellen und Methode*"],
        "entscheide/index": ["Quellen und Methode*"],
        "quellen": ["Quellen und Methode*"],
        "vergleich": ["Vorschläge*"],
        "anmelden": [],
        "grafiken": ["Grafiken*"],
        "grafiken/eine": ["Grafiken*"],
    }
    for name in ("quellen", "grafiken"):  # the page itself
        assert 'aria-current="page"' in read(dist, name)
    for name in ("vergleich", "grafiken/eine"):  # a page below the entry
        assert 'aria-current="true"' in read(dist, name)


def test_the_frame_only_leads_to_pages_that_exist(dist: Path, own_pages: Path) -> None:
    """No entry before its page is there: sign-in, rules, data protection come with their part."""
    plattform.build(dist, State("an", 1))
    page = read(dist, "index")
    assert "p-sign-in" not in page and "/regeln" not in page and "/datenschutz" not in page
    assert "/ueber#datenschutz" in page
    for name in ("anmelden", "regeln", "datenschutz", "konto"):
        write_page(own_pages, name)
    plattform.build(dist, State("an", 1))
    page = read(dist, "index")
    for address in ("/anmelden", "/regeln", "/datenschutz", "/konto"):
        assert page.count(f'href="{address}"') == 1, address
    assert "/ueber#datenschutz" not in page and "/arbeitsplatz" not in page
    assert "<!--" not in page


def test_github_moves_from_the_menu_into_the_foot(dist: Path) -> None:
    """The source stays one click away on every page, as the licence of the code asks."""
    plattform.build(dist, State("an", 1))
    head, foot = read(dist, "grenzen").split('<footer class="fuss">')
    assert "github.com" not in head.split("<main")[0]
    assert "https://github.com/openahv/ahv-modell" in foot
    assert STAND["version"] in foot and STAND["commit_short"] in foot


@pytest.mark.parametrize("mode", MODES)
def test_while_the_source_is_not_public_nothing_leads_to_github(dist: Path, mode: str) -> None:
    """The same promise as without the platform (``quellcode_oeffentlich: false``)."""
    (dist / "daten" / "seite.json").write_text('{"quellcode_oeffentlich": false}', encoding="utf-8")
    plattform.build(dist, State(mode, 3))
    for path in plattform.finished_pages(dist):
        body, foot = path.read_text(encoding="utf-8").split('<footer class="fuss">')
        assert "github.com" not in body + foot and "GitHub" not in foot
        assert foot.count('href="/ueber#lizenz"') == 1


# --- Lines that depend on the build ---------------------------------------------------------


def test_a_line_says_itself_when_it_is_there(dist: Path, own_pages: Path) -> None:
    """The marks ``ab``, ``wenn`` and ``ohne`` in pages, templates and texts."""
    lines = [
        "- immer",
        "- ab zwei <!--ab 2-->",
        "- mit Regeln <!--wenn regeln-->",
        "- ohne Regeln <!--ohne regeln-->",
        "- beides <!--ab 2--> <!--wenn regeln-->",
    ]
    write_page(own_pages, "seite", body="# Seite\n\n" + "\n".join(lines))

    def shown() -> list[str]:
        return re.findall(r"<li>([^<]*)</li>", read(dist, "seite").split("<main")[1])

    plattform.build(dist, State("an", 1))
    assert shown() == ["immer", "ohne Regeln"]
    write_page(own_pages, "regeln")
    plattform.build(dist, State("an", 1))
    assert shown() == ["immer", "mit Regeln"]
    plattform.build(dist, State("an", 2))
    assert shown() == ["immer", "ab zwei", "mit Regeln", "beides"]


@pytest.mark.parametrize("mark", ["ab 4", "wenn vorschlage", "ohne anmeldung"])
def test_a_mark_with_a_typing_error_stops_the_build(dist: Path, own_pages: Path, mark: str) -> None:
    """Otherwise the line would be missing for good and nobody would notice."""
    write_page(own_pages, "seite", body=f"# Seite\n\n- Zeile <!--{mark}-->")
    with pytest.raises(PlatformError):
        plattform.build(dist, State("an", 1))


def test_a_page_can_read_differently_with_the_platform(dist: Path) -> None:
    """``web/build.py`` puts the second wording aside, and off shows the first one again."""
    before = contents(dist)
    other = plattform.store(dist) / "mit" / "index.html"
    other.parent.mkdir(parents=True)
    other.write_text(frame_page("", "index").replace("Alt", "Mit"), encoding="utf-8", newline="\n")
    for mode in MODES:
        plattform.build(dist, State(mode, 1))
        assert "<h1>Mit</h1>" in read(dist, "index")
        assert "<h1>Alt</h1>" in read(dist, "ueber")
    plattform.build(dist, State("aus", 1))
    assert contents(dist) == before
    assert other.is_file()


# --- What the other parts build -------------------------------------------------------------


def test_the_parts_build_in_their_order_and_only_with_the_platform(
    dist: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Charts before the menu is put on, the knowledge base last, because it reads every page."""
    build = today.build
    parts = tmp_path / "web"
    step = """
from pathlib import Path

def build(dist, export, asked=None):
    dressed = "data-plattform" in (dist / "index.html").read_text(encoding="utf-8")
    name = Path(__file__).parent.name
    with (dist / "folge.txt").open("a", encoding="utf-8") as file:
        file.write(f"{name} {export} {asked} {dressed}\\n")
    (dist / "daten" / name).mkdir(exist_ok=True)
    (dist / "daten" / name / "pruefwert.json").write_text('{"fingerprint": "f"}', encoding="utf-8")
    return f"Fragen aus {name}"
"""
    for name in ("fakten", "wissen"):  # without the third part, «recht»
        (parts / name).mkdir(parents=True)
        (parts / name / "bauen.py").write_text(step, encoding="utf-8")
        monkeypatch.delitem(sys.modules, f"web_{name}_bauen", raising=False)
    monkeypatch.setattr(build, "WEB_DIR", parts)
    before = contents(dist)
    site = SimpleNamespace(data="export", language="de", fill=lambda text, _root: text)
    assert build.add_platform(site, dist, build.plattform.State("aus", 1)) == []
    assert not (dist / "folge.txt").exists()
    assert "quellen.html" in build.add_platform(site, dist, build.plattform.State("an", 1))
    written = (dist / "folge.txt").read_text(encoding="utf-8")
    assert written.splitlines() == [
        "fakten export None False",
        "wissen export Fragen aus fakten True",  # so the search finds the charts, too
    ]
    data = [dist / "daten" / name for name in ("fakten", "wissen")]
    assert all((folder / "pruefwert.json").is_file() for folder in data)
    (data[0] / "alt.json").write_text("von einem früheren Bau", encoding="utf-8")
    build.add_platform(site, dist, build.plattform.State("an", 1))
    assert [path.name for folder in data for path in folder.iterdir()] == ["pruefwert.json"] * 2
    # Switched off again in the same folder: Nothing of the platform stays behind.
    (dist / "folge.txt").unlink()
    assert build.add_platform(site, dist, build.plattform.State("aus", 1)) == []
    assert contents(dist) == before
    for name in ("fakten", "wissen"):
        del sys.modules[f"web_{name}_bauen"]  # monkeypatch would put the invented parts back


@pytest.mark.parametrize(
    ("raised", "said"),
    [
        ("class FactError(ValueError): pass", "web/fakten/bauen.py: die Quelle fehlt"),
        ("from web_build import BuildError as FactError", "die Quelle fehlt"),
    ],
)
def test_a_mistake_in_a_part_stops_the_build(
    dist: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, raised: str, said: str
) -> None:
    """Whatever error a part has of its own, the build says what is wrong and where."""
    build = today.build
    part = tmp_path / "web" / "fakten" / "bauen.py"
    part.parent.mkdir(parents=True)
    step = f"{raised}\n\ndef build(dist, export):\n    raise FactError('die Quelle fehlt')\n"
    part.write_text(step, encoding="utf-8")
    monkeypatch.setattr(build, "WEB_DIR", tmp_path / "web")
    monkeypatch.setitem(sys.modules, "web_build", build)
    monkeypatch.delitem(sys.modules, "web_fakten_bauen", raising=False)
    site = SimpleNamespace(data="export", language="de", fill=lambda text, _root: text)
    with pytest.raises(build.BuildError) as caught:
        build.add_platform(site, dist, build.plattform.State("an", 1))
    assert str(caught.value) == said
    del sys.modules["web_fakten_bauen"]


# --- Who is responsible ---------------------------------------------------------------------


def test_nobody_opens_the_platform_without_a_responsible_body() -> None:
    """Art. 19 of the data protection act: people must know who holds their data."""
    named = dict.fromkeys(plattform.RESPONSIBLE, "Beispiel-Verein")
    assert plattform.read_state({"plattform": "an", **named}, {}) == State("an", 1)
    for key in plattform.RESPONSIBLE:
        for config in (
            {**named, key: plattform.OPEN},
            {k: v for k, v in named.items() if k != key},
        ):
            with pytest.raises(PlatformError, match=key):
                plattform.read_state({"plattform": "an", **config}, {})
    # A build on this computer shows the pages before that is decided.
    assert plattform.read_state({}, {"OPENAHV_PLATTFORM": "an"}).mode == "an"
    config = read_yaml(WEB_DIR / "site.yaml")
    assert set(plattform.RESPONSIBLE) <= set(config)


def test_static_files_carry_the_headers_of_the_server(dist: Path) -> None:
    """The headers are the same whether a file or the server answers."""
    plattform.build(dist, State("an", 1))
    source = (SERVER / "src" / "rahmen" / "kopfzeilen.js").read_text(encoding="utf-8")
    common = source.split("const COMMON = {", 1)[1].split("};", 1)[0]
    given = dict(re.findall(r'"([A-Za-z-]+)": "([^"]*)"', common))
    assert given and given.items() <= plattform.HEADERS.items()
    [policy] = re.findall(r'PAGE_POLICY =\s+"([^"]*)"', source)
    assert "script-src 'self'" in policy
    assert plattform.HEADERS["Content-Security-Policy"] == f"{policy}; frame-ancestors 'none'"
    written = (dist / "_headers").read_text(encoding="utf-8")
    assert written.startswith("/*\n")
    assert all(f"  {name}: {value}\n" in written for name, value in plattform.HEADERS.items())


def test_no_column_is_wider_than_a_small_screen() -> None:
    """``minmax(19rem, 1fr)`` makes a page too wide at 320 pixels or with large letters."""
    columns = re.compile(r"repeat\(auto-fi[tl]l?, minmax\((min\(100%, )?([\d.]+)rem\)?, 1fr\)\)")
    folder = SCRIPTS.parents[1] / "css"
    today = (folder / "site.css").read_text(encoding="utf-8")
    fixed = {size for bounded, size in columns.findall(today) if not bounded}
    files = sorted((folder / "plattform").glob("*.css"))
    styles = "\n".join(path.read_text(encoding="utf-8") for path in files)
    found = columns.findall(styles)
    assert fixed
    assert fixed <= {size for bounded, size in found if bounded}, "auch in plattform.css begrenzen"
    assert [size for bounded, size in found if not bounded and float(size) > 8] == []


# --- Texts ----------------------------------------------------------------------------------


def catalogue() -> dict[str, dict[str, str]]:
    """Every text file of the platform: name -> key -> sentence."""
    return {path.stem: read_yaml(path) for path in sorted(TEXTS.glob("*.yaml"))}


def test_a_page_names_the_scripts_it_always_needs(tmp_path: Path) -> None:
    """Then the browser fetches them at once, and what loads later on purpose stays out."""
    files = {
        "plattform/a/seite.js": 'import { x } from "./b.js";\nimport "../../kern.js";\n'
        'const late = () => import("./spaeter.js");\n',
        "plattform/a/b.js": 'import {\n  one,\n  two,\n} from "../c.js";\nexport const x = 1;\n',
        "plattform/c.js": 'export { one } from "./a/b.js"; // a ring does no harm\n',
        "kern.js": 'const text = "import { no } from nowhere";\n',
        "plattform/a/spaeter.js": "",
    }
    for name, source in files.items():
        path = tmp_path / "js" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(source, encoding="utf-8")
    page = plattform.with_preloads("<head>\n</head>\n", tmp_path, ("a/seite",))
    assert re.findall(r'modulepreload" href="([^"]+)"', page) == [
        "/js/plattform/a/b.js",
        "/js/kern.js",
        "/js/plattform/c.js",
    ]


def own_scripts() -> list[Path]:
    """Every script of the platform that we wrote."""
    return [
        path
        for path in sorted(SCRIPTS.rglob("*.js"))
        if path.relative_to(SCRIPTS).as_posix() not in FOREIGN
    ]


def test_a_library_from_others_is_named_and_unchanged() -> None:
    """Nobody can hide code of their own behind the exception for libraries."""
    for path in SCRIPTS.rglob("fremd/**/*.js"):
        name = path.relative_to(SCRIPTS).as_posix()
        assert hashlib.sha256(path.read_bytes()).hexdigest() == FOREIGN.get(name), name


def test_every_text_is_used_and_every_used_text_exists() -> None:
    """A missing sentence would break a page, an unused one would grow old unseen."""
    texts = {key for entries in catalogue().values() for key in entries}
    source = "\n".join(path.read_text(encoding="utf-8") for path in own_scripts())
    source = re.sub(r"(?m)^\s*(?://|/\*\*|\*).*$", "", source)  # examples in comments
    frame = "\n".join(path.read_text(encoding="utf-8") for path in TEMPLATES.glob("*.html"))
    named = set(re.findall(r'\b(?:t|say)\(\s*"([^"]+)"', source))
    choices = re.findall(r'\b(?:t|say)\([^()]*\?\s*"([^"]+)"\s*:\s*"([^"]+)"', source)
    named |= {key for pair in choices for key in pair}
    assert named - texts == set(), "Text fehlt"
    prefixes = tuple(re.findall(r"\b(?:t|say)\(`([a-z_]+\.)\$\{", source))
    literals = set(re.findall(r'"([a-z_]+\.[a-z0-9_]+)"', source))
    literals |= set(re.findall(r"\{\{([a-z_.]+)\}\}", frame))
    literals |= {f"nav.{name}" for name in plattform.MENU}
    unused = {key for key in texts if key not in literals and not key.startswith(prefixes)}
    assert unused == set(), "Text ohne Verwendung"


def test_there_is_a_sentence_for_every_error() -> None:
    """The browser shows a sentence for every word the server can answer with."""
    interface = read_yaml(SERVER / "schnittstelle.yaml")
    words = set(interface["components"]["schemas"]["Error"]["x-status"])
    keys = {
        key.removeprefix("fehler.") for key in catalogue()["gemeinsam"] if key.startswith("fehler.")
    }
    assert keys == words | {"offline"}


def test_a_key_stands_in_one_file_only() -> None:
    """A part may not silently change a sentence that all parts share."""
    seen: dict[str, str] = {}
    for name, entries in catalogue().items():
        for key in entries:
            assert key not in seen, f"«{key}» steht in {seen[key]}.yaml und {name}.yaml"
            seen[key] = name


def test_the_texts_keep_the_rules_of_the_language() -> None:
    """Swiss spelling, no dashes between words and no semicolons, on every page and in every text."""
    sentences = [text for entries in catalogue().values() for text in entries.values()]
    today = "\n".join(
        path.read_text(encoding="utf-8") for path in (TEXTS.parent / "pages").glob("*.md")
    )
    sentences += [
        re.sub(r"<[^>]*>|\]\([^)]*\)", "", line) for line in re.findall(r"(?m)^@mit (.*)$", today)
    ]
    for path in sorted((TEXTS / "seiten").glob("*.md")):
        body = path.read_text(encoding="utf-8")
        sentences += [
            re.sub(r"<[^>]*>|\]\([^)]*\)|&[a-z]+;", "", line)
            for line in body.splitlines()
            if line != "---"
        ]
    for sentence in sentences:
        assert not re.search(r"[–—ß;]", sentence), sentence


def test_the_interface_never_promises_a_checked_expert() -> None:
    """«Person bestätigt über …» is what the project can say, «geprüfter Experte» is not."""
    for entries in catalogue().values():
        for sentence in entries.values():
            assert not re.search(r"(?i)geprüfte\w* (?:person|expert|fach)|expert", sentence), (
                sentence
            )


# --- Scripts --------------------------------------------------------------------------------


def test_no_script_writes_html_or_styles_into_the_page() -> None:
    """Foreign text only enters the page as text, and the page forbids the attribute ``style``."""
    for path in own_scripts():
        source = path.read_text(encoding="utf-8")
        for word in (
            "innerHTML",
            "outerHTML",
            "insertAdjacentHTML",
            "document.write",
            "eval(",
            "new Function",
        ):
            assert word not in source, f"{path.name}: {word}"
        assert not re.search(r"\bstyle: [{\"]|setAttribute\(\"style\"", source), path.name


def test_only_one_file_talks_to_the_server() -> None:
    """Every request goes through ``api.js``, and ``daten.js`` reads the files of the site."""
    allowed = {SCRIPTS / "api.js", SCRIPTS / "daten.js"}
    for path in own_scripts():
        if path not in allowed:
            assert not re.search(
                r"\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource",
                path.read_text(encoding="utf-8"),
            ), path.name


def test_what_a_person_without_an_account_does_stays_on_the_device() -> None:
    """The same promise as ``test_nothing_the_person_saves_leaves_the_browser``, with the platform.

    The scripts of today's pages know nothing of the platform, so they cannot ask its server. The
    one script that runs on all of them asks only on a device where somebody has signed in
    (``server/tests/browser/rahmen.test.js`` counts the requests). One file sets one cookie, and
    only after signing in.
    """
    for path in SCRIPTS.parent.glob("*.js"):
        source = path.read_text(encoding="utf-8")
        assert "plattform/" not in source and "/api/" not in source, path.name
    everywhere = (SCRIPTS / "rahmen.js").read_text(encoding="utf-8")
    assert everywhere.count("session()") == 1
    assert re.search(r"if \(isRemembered\(\)\) \{[^}]*session\(\)", everywhere)
    for path in SCRIPTS.rglob("*.js"):
        written = path.read_text(encoding="utf-8").count("document.cookie =")
        assert written == (path.name == "sitzung.js"), path.name
    session = (SCRIPTS / "sitzung.js").read_text(encoding="utf-8")
    callers = re.findall(
        r"^(?:export )?(?:async )?function (\w+)[^\n]*\{\n(.*?)^\}", session, re.M | re.S
    )
    writing = {name for name, body in callers if "writeMark(" in body or "markOwn()" in body}
    assert writing == {"rememberSignIn", "forgetSignIn", "ask"}


def test_the_platform_knows_which_model_the_site_shows(dist: Path) -> None:
    """``modell.js`` and the server read ``daten/plattform/modell.json`` (form ``Model``)."""
    plattform.build(dist, State("an", 1))
    written = json.loads((dist / "daten/plattform/modell.json").read_text(encoding="utf-8"))
    found = written.pop("fingerprint")
    assert re.fullmatch("[0-9a-f]{64}", found)
    assert written == {**MODEL, "data_as_of": "2025-12-31"}


def fingerprint_now(dist: Path) -> str:
    """Write the file again and return the fingerprint of the model."""
    plattform.write_model(dist)
    written = json.loads((dist / "daten/plattform/modell.json").read_text(encoding="utf-8"))
    return written["fingerprint"]


@pytest.fixture
def small_rules(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> SimpleNamespace:
    """The other two files behind the fingerprint, to change in a test."""
    code, law = tmp_path / "web_result.py", tmp_path / "huerden.yaml"
    code.write_text("def card(): ...\n", encoding="utf-8")
    law.write_text("stufen: [law]\nregler: {vat: {wege: [{weg: law}]}}\n", encoding="utf-8")
    monkeypatch.setattr(plattform, "RESULT_FILE", code)
    monkeypatch.setattr(plattform, "LAW_FILE", law)
    return SimpleNamespace(code=code, law=law)


def test_the_fingerprint_ignores_everything_but_the_model(
    dist: Path, small_rules: SimpleNamespace
) -> None:
    """A new commit, another packing, another order or a comment is still the same model."""
    before = fingerprint_now(dist)
    stand = json.dumps({**STAND, "commit": "f" * 40})
    (dist / "daten" / "stand.json").write_text(stand, encoding="utf-8")
    assert fingerprint_now(dist) == before
    write_bundle(dist, dict(reversed(MODEL_PARTS.items())), zipfile.ZIP_DEFLATED)
    assert fingerprint_now(dist) == before
    small_rules.law.write_text(
        "# geprüft\nregler: {vat: {wege: [{weg: law}]}}\nstufen: [law]\n", encoding="utf-8"
    )
    assert fingerprint_now(dist) == before


@pytest.mark.parametrize(
    "parts",
    [
        {"parameters/base.yaml": "vat: 1.5\n"},
        {"src/ahv_model/model.py": "def run(): return 1\n"},
        {"parameters/new.yaml": ""},
        {
            "parameters/base.yaml": MODEL_PARTS["src/ahv_model/model.py"],
            "src/ahv_model/model.py": "",
        },
    ],
    ids=["Parameter", "Rechnung", "neue Datei", "Inhalt in einer anderen Datei"],
)
def test_the_fingerprint_changes_with_the_model(dist: Path, parts: dict[str, str]) -> None:
    """Then every proposal is computed again."""
    before = fingerprint_now(dist)
    write_bundle(dist, {**MODEL_PARTS, **parts})
    assert fingerprint_now(dist) != before


def test_the_fingerprint_changes_with_the_result_and_the_way_into_law(
    dist: Path, small_rules: SimpleNamespace
) -> None:
    """Both are part of every stored result, but not of the model for the calculator."""
    before = fingerprint_now(dist)
    small_rules.code.write_text("def card(): return 1\n", encoding="utf-8")
    second = fingerprint_now(dist)
    small_rules.law.write_text(
        "stufen: [law]\nregler: {vat: {wege: [{weg: constitution}]}}\n", encoding="utf-8"
    )
    assert len({before, second, fingerprint_now(dist)}) == 3


def test_without_the_model_the_build_stops_and_says_so(dist: Path) -> None:
    """Otherwise every result would hang on the fingerprint of an empty model."""
    (dist / "modell" / "ahv-modell.zip").unlink()
    with pytest.raises(PlatformError, match=r"ahv-modell\.zip fehlt"):
        plattform.build(dist, State("an", 1))


def test_the_build_writes_texts_as_the_scripts_expect_them(dist: Path) -> None:
    """``texte.js`` loads ``daten/plattform/texte-<name>.json``."""
    plattform.build(dist, State("vorschau", 1))
    for name, entries in catalogue().items():
        written = json.loads(
            (dist / "daten" / "plattform" / f"texte-{name}.json").read_text(encoding="utf-8")
        )
        assert written == entries


# --- Examples -------------------------------------------------------------------------------


def test_the_examples_show_numbers_of_the_model_as_it_is() -> None:
    """After a change of the model the examples are computed again.

    One proposal stands for all, a run per scenario is enough to notice it.
    """
    spec = importlib.util.spec_from_file_location("examples", WEB_DIR / "plattform_beispiele.py")
    assert spec is not None and spec.loader is not None
    examples = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(examples)
    source = (SCRIPTS / "beispiele.js").read_text(encoding="utf-8")
    text = source.split("export const PROPOSALS = ", 1)[1].rsplit(";", 1)[0]
    proposal = json.loads(text)[0]
    values = proposal["content"]["settings"]["values"]
    shown = {**proposal["card"]["fund_months"], "law": reference(source)["2050"]}
    computed = {year: examples.months("base", values, int(year)) for year in ("2050", "2070")}
    computed["law"] = examples.months("base", {}, 2050)
    assert shown == pytest.approx(computed, abs=1e-3), "uv run python web/plattform_beispiele.py"


def reference(source: str) -> dict[str, float]:
    """The months of the fund under current law, as ``beispiele.js`` shows them."""
    text = source.split("export const REFERENCE = ", 1)[1].split(";\n", 1)[0]
    return json.loads(text)["card"]["fund_months"]
