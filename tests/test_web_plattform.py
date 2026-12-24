"""The platform for experts in the build of the website (``web/plattform.py``).

The most important promise: with ``plattform: aus`` nothing of it is in the website. The tests use
the real frame of the website with placeholder values, so they need neither the model nor a build.
"""

from __future__ import annotations

import importlib.util
import json
import re
import sys
from pathlib import Path
from typing import Any

import pytest
import yaml

from ahv_model import paths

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
SCRIPTS = WEB_DIR / "static" / "js" / "plattform"
SERVER = paths.REPO_ROOT / "server"
MODES = ("vorschau", "an")
MODEL = {"version": "1.2.3", "commit": "a" * 40}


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
    """A small finished website: two pages at the top, one in a folder, one script."""
    folder = tmp_path / "dist"
    for name, root in {
        "index.html": "",
        "grenzen.html": "",
        "entscheide/index.html": "../",
    }.items():
        path = folder / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(frame_page(root, path.stem), encoding="utf-8", newline="\n")
    (folder / "js").mkdir()
    (folder / "js" / "seite.js").write_text("// alt\n", encoding="utf-8")
    (folder / "daten").mkdir()
    for name, content in {"stand": MODEL, "laeufe": {"model": {"base_year": 2025}}}.items():
        (folder / "daten" / f"{name}.json").write_text(json.dumps(content), encoding="utf-8")
    return folder


def contents(folder: Path) -> dict[str, bytes]:
    """Every file with its bytes."""
    return {
        p.relative_to(folder).as_posix(): p.read_bytes() for p in folder.rglob("*") if p.is_file()
    }


# --- The switch -----------------------------------------------------------------------------


def test_the_switch_is_off_in_the_repository() -> None:
    """No branch turns the platform on by accident: that is a decision of its own."""
    config = yaml.safe_load((WEB_DIR / "site.yaml").read_text(encoding="utf-8"))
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


def test_off_leaves_no_trace(dist: Path) -> None:
    """Off is the website as before, also after it was on: same files, same bytes."""
    before = contents(dist)
    assert plattform.build(dist, State("aus", 3)) == []
    assert contents(dist) == before
    for mode in MODES:
        assert plattform.build(dist, State(mode, 3))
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
    expected = {"_redirects", "js/plattform/attrappe.js", "js/plattform/vorschau.js"}
    for page in samples:
        expected |= {f"{page.name}.html", f"daten/plattform/texte-{page.name}.json"}
        expected |= {f"js/plattform/{name}.js" for name in page.scripts}
    only = {name for name in preview - real if not name.startswith("js/plattform/attrappe/")}
    assert only == expected
    assert real <= preview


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


def test_stage_and_preview_decide_which_pages_exist(
    dist: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """A page of a later stage is not built, a page for the preview never reaches the real site."""
    folder = tmp_path / "texts" / "de" / "plattform" / "seiten"
    folder.mkdir(parents=True)
    head = "---\ntitle: {0}\ndescription: Beispiel\nstufe: {1}\n{2}---\n\n# {0}\n"
    for name, stage, more in (("eins", 1, ""), ("drei", 3, ""), ("nur", 1, "nur: vorschau\n")):
        (folder / f"{name}.md").write_text(head.format(name, stage, more), encoding="utf-8")
    monkeypatch.setattr(plattform, "TEXTS_DIR", tmp_path / "texts")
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
    ],
)
def test_a_wrong_head_stops_the_build(
    dist: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch, head: str, problem: str
) -> None:
    """The message names what is wrong."""
    folder = tmp_path / "texts" / "de" / "plattform" / "seiten"
    folder.mkdir(parents=True)
    (folder / "seite.md").write_text(f"---\n{head}\n---\n\n# A\n", encoding="utf-8")
    monkeypatch.setattr(plattform, "TEXTS_DIR", tmp_path / "texts")
    with pytest.raises(PlatformError, match=problem):
        plattform.build(dist, State("an", 1))


def test_a_page_replaces_an_old_one_only_if_it_says_so(
    dist: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Every old address keeps its page, and off brings the old page back."""
    folder = tmp_path / "texts" / "de" / "plattform" / "seiten"
    folder.mkdir(parents=True)
    head = "title: Neu\ndescription: B\nstufe: 2\n"
    monkeypatch.setattr(plattform, "TEXTS_DIR", tmp_path / "texts")
    before = contents(dist)
    page = folder / "index.md"
    page.write_text(f"---\n{head}---\n\n# Neu\n", encoding="utf-8")
    with pytest.raises(PlatformError, match="hat schon eine Seite"):
        plattform.build(dist, State("an", 2))
    plattform.build(dist, State("aus", 1))
    assert contents(dist) == before
    page.write_text(f"---\n{head}ersetzt: ja\n---\n\n# Neu\n", encoding="utf-8")
    for _ in range(2):
        plattform.build(dist, State("an", 2))
        assert "<h1>Neu</h1>" in (dist / "index.html").read_text(encoding="utf-8")
    plattform.build(dist, State("an", 1))  # before its stage the old page stands there
    assert "<h1>Alt</h1>" in (dist / "index.html").read_text(encoding="utf-8")
    plattform.build(dist, State("aus", 1))
    assert contents(dist) == before
    assert not plattform.originals(dist).exists()
    (folder / "index.md").rename(folder / "neu.md")
    with pytest.raises(PlatformError, match="gibt es noch nicht"):
        plattform.build(dist, State("an", 2))


def test_static_files_carry_the_headers_of_the_server(dist: Path) -> None:
    """The headers are the same whether a file or the server answers."""
    plattform.build(dist, State("an", 1))
    source = (SERVER / "src" / "rahmen" / "kopfzeilen.js").read_text(encoding="utf-8")
    common = source.split("const COMMON = {", 1)[1].split("};", 1)[0]
    given = dict(re.findall(r'"([A-Za-z-]+)": "([^"]*)"', common))
    assert given and given.items() <= plattform.HEADERS.items()
    written = (dist / "_headers").read_text(encoding="utf-8")
    assert written.startswith("/*\n")
    assert all(f"  {name}: {value}\n" in written for name, value in plattform.HEADERS.items())


# --- Texts ----------------------------------------------------------------------------------


def catalogue() -> dict[str, dict[str, str]]:
    """Every text file of the platform: name -> key -> sentence."""
    return {
        path.stem: yaml.safe_load(path.read_text(encoding="utf-8"))
        for path in sorted(TEXTS.glob("*.yaml"))
    }


def test_every_text_is_used_and_every_used_text_exists() -> None:
    """A missing sentence would break a page, an unused one would grow old unseen."""
    texts = {key for entries in catalogue().values() for key in entries}
    source = "\n".join(path.read_text(encoding="utf-8") for path in SCRIPTS.rglob("*.js"))
    source = re.sub(r"(?m)^\s*(?://|/\*\*|\*).*$", "", source)  # examples in comments
    named = set(re.findall(r'\b(?:t|say)\(\s*"([^"]+)"', source))
    choices = re.findall(r'\b(?:t|say)\([^()]*\?\s*"([^"]+)"\s*:\s*"([^"]+)"', source)
    named |= {key for pair in choices for key in pair}
    assert named - texts == set(), "Text fehlt"
    prefixes = tuple(re.findall(r"\b(?:t|say)\(`([a-z_]+\.)\$\{", source))
    literals = set(re.findall(r'"([a-z_]+\.[a-z0-9_]+)"', source))
    unused = {key for key in texts if key not in literals and not key.startswith(prefixes)}
    assert unused == set(), "Text ohne Verwendung"


def test_there_is_a_sentence_for_every_error() -> None:
    """The browser shows a sentence for every word the server can answer with."""
    interface = yaml.safe_load((SERVER / "schnittstelle.yaml").read_text(encoding="utf-8"))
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
    for path in SCRIPTS.rglob("*.js"):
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
    """Every request goes through ``api.js``. Two files read texts and model state of the site."""
    allowed = {"api.js", "texte.js", "modell.js"}
    for path in SCRIPTS.rglob("*.js"):
        if path.name not in allowed:
            assert not re.search(
                r"\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource",
                path.read_text(encoding="utf-8"),
            ), path.name


def test_the_platform_knows_which_model_the_site_shows(dist: Path) -> None:
    """``modell.js`` and the server read ``daten/plattform/modell.json`` (form ``Model``)."""
    plattform.build(dist, State("an", 1))
    written = json.loads((dist / "daten/plattform/modell.json").read_text(encoding="utf-8"))
    assert written == {**MODEL, "data_as_of": "2025-12-31"}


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
