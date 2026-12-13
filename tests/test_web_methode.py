"""The method report on the website: the chapters of the Quarto book in ``docs/`` as pages
«Methode», the subset of Quarto the build renders, and the links of the catalog into them."""

# The fixtures of test_web_site.py (the site is built once per module) are imported by name; a test
# names them as an argument, which ruff reads as a redefinition of the import.
# ruff: noqa: F811

import re
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths
from ahv_model.yaml_io import read_yaml
from tests.test_web_site import (  # noqa: F401
    Built,
    PageParser,
    broken_reference,
    build,
    built,
    pages,
    read_json,
)

DOCS_DIR = paths.REPO_ROOT / "docs"
LABEL = re.compile(r"\{#(eq-[\w-]*\w)\}")
LEFT = ("{{<", "{#", ":::", "@eq-", "@sec-")

needs_report = pytest.mark.skipif(
    not build.VARIABLES_FILE.is_file(),
    reason="docs/_variables.yml fehlt: zuerst «uv run ahv build-docs»",
)


def book_files() -> list[Path]:
    """Every chapter and appendix of ``docs/_quarto.yml``, in its order."""
    book = read_yaml(DOCS_DIR / "_quarto.yml")["book"]
    files = []
    for entry in book["chapters"]:
        files += [entry] if isinstance(entry, str) else list(entry["chapters"])
    return [DOCS_DIR / name for name in [*files, *book.get("appendices", [])]]


def page_name(source: Path) -> str:
    return f"methode/{build.PREFACE_PAGE if source.stem == 'index' else source.stem}.html"


def method_pages(pages: dict[str, PageParser]) -> dict[str, PageParser]:
    return {name: page for name, page in pages.items() if name.startswith("methode/")}


# --------------------------------------------------------------------------------------
# The built pages
# --------------------------------------------------------------------------------------


@needs_report
def test_every_chapter_of_the_book_is_a_page_and_the_index_lists_them_in_order(
    built: Built, pages: dict[str, PageParser]
) -> None:
    expected = [page_name(source) for source in book_files()]
    assert len(expected) > 10
    assert sorted(method_pages(pages)) == sorted([*expected, "methode/index.html"])
    index = pages["methode/index.html"]
    listed = [
        f"methode/{attributes['href']}"
        for tag, attributes in index.tags
        if tag == "a"
        and attributes.get("href", "").endswith(".html")
        and "/" not in attributes["href"]
    ]
    assert [name for name in listed if name in expected] == expected
    assert built.result["method"]["chapters"] == len(expected)


@needs_report
def test_no_quarto_syntax_is_left_in_a_method_page(pages: dict[str, PageParser]) -> None:
    problems = [
        f"{name}: {left!r} in «{page.text[page.text.index(left) - 40 : page.text.index(left) + 40]}»"
        for name, page in method_pages(pages).items()
        for left in LEFT
        if left in page.text
    ]
    assert not problems, "\n".join(problems)


@needs_report
def test_every_equation_label_has_its_id_once_in_its_page(
    built: Built, pages: dict[str, PageParser]
) -> None:
    count = 0
    for source in book_files():
        page = pages[page_name(source)]
        ids = [attributes.get("id") for _, attributes in page.tags]
        for label in LABEL.findall(source.read_text(encoding="utf-8")):
            count += 1
            assert ids.count(label) == 1, f"{page_name(source)}: {label}"
    assert count == built.result["method"]["equations"] > 50


@needs_report
def test_the_headings_of_the_report_keep_their_own_ids(pages: dict[str, PageParser]) -> None:
    for source in book_files():
        labels = re.findall(r"(?m)^#{1,6} .*\{#(sec-[\w-]+)", source.read_text(encoding="utf-8"))
        assert set(labels) <= pages[page_name(source)].ids, page_name(source)


@needs_report
def test_the_catalog_names_no_equation_without_a_link_and_every_link_into_the_report_resolves(
    built: Built, pages: dict[str, PageParser]
) -> None:
    catalog = {name: page for name, page in pages.items() if name.startswith("entscheide/")}
    assert not [name for name, page in catalog.items() if "@eq-" in page.text]
    links = [
        (name, value)
        for name, page in pages.items()
        for tag, value in page.references()
        if tag == "a"
        and (name.startswith("methode/") or "methode/" in value)
        and not value.startswith(("http:", "https:"))
    ]
    problems = [
        f"{name}: {value}: {reason}"
        for name, value in links
        if (reason := broken_reference(built.dist, built.dist / name, value, pages))
    ]
    assert not problems, "\n".join(problems)
    linked = built.result["method"]["catalog_links"]
    assert linked["gleichung"] > 80 and linked["kapitel"] > 200 and linked["abschnitt"] > 40
    from_catalog = sum(1 for name, value in links if name.startswith("entscheide/"))
    assert from_catalog >= sum(linked.values())


@needs_report
def test_the_navigation_names_the_method_before_the_catalog(pages: dict[str, PageParser]) -> None:
    page = pages["index.html"]
    targets = [
        attributes["href"] for tag, attributes in page.tags if tag == "a" and "href" in attributes
    ]
    assert targets.index("methode/index.html") < targets.index("entscheide/index.html")
    current = [
        a for tag, a in pages["methode/c-leistungen.html"].tags if a.get("aria-current") == "page"
    ]
    assert any(a.get("href") == "../methode/index.html" for a in current)


@needs_report
def test_the_search_has_the_chapters_and_their_sections(built: Built) -> None:
    index = read_json(built.dist / "daten" / "suche.json")
    entries = [entry for entry in index["entries"] if entry["a"] == "methode"]
    addresses = {entry["u"].partition("#")[0] for entry in entries}
    assert addresses == {page_name(source) for source in book_files()}
    assert any("#sec-" in entry["u"] for entry in entries)


@needs_report
def test_a_missing_number_stops_the_build_and_only_a_draft_marks_it(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    original = build.read_yaml

    def without_one_number(path: Path) -> Any:
        content = original(path)
        if path == build.VARIABLES_FILE:
            del content["benefits"]["bsv_within"]
        return content

    monkeypatch.setattr(build, "read_yaml", without_one_number)
    repo_url = str(original(build.SITE_FILE)["repo_url"])
    with pytest.raises(build.BuildError, match=r"c-leistungen.*benefits\.bsv_within") as error:
        build.method_report(TEXTS, repo_url)
    assert "uv run ahv build-docs" in str(error.value)
    report = build.method_report(TEXTS, repo_url, draft=True)
    assert report is not None
    assert [entry for entry in report.missing if "benefits.bsv_within" in entry]
    chapter = next(chapter for chapter in report.chapters if chapter.name == "c-leistungen")
    assert TEXTS["methode.zahl_fehlt"] in chapter.html


@needs_report
def test_the_notice_of_a_chart_links_the_figure_of_the_website_that_shows_the_same(
    built: Built, pages: dict[str, PageParser]
) -> None:
    address = "../index.html#bsv=1&bild=fluesse"
    notices = {
        name: page.text.count('class="hinweis methode-grafik"')
        for name, page in method_pages(pages).items()
    }
    assert sum(notices.values()) >= 8
    linked = [
        name
        for name, page in method_pages(pages).items()
        for tag, attributes in page.tags
        if tag == "a" and attributes.get("href") == address
    ]
    assert linked == ["methode/c-leistungen.html"]
    assert 'data-abbildung="fluesse"' in pages["index.html"].text


def test_the_build_without_the_numbers_of_build_docs_skips_the_method_pages(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(build, "VARIABLES_FILE", tmp_path / "fehlt.yml")
    result = build.build(tmp_path / "dist")
    dist = result["dist"]
    assert result["method"] is None
    assert not (dist / "methode").exists()
    texts = [path.read_text(encoding="utf-8") for path in dist.rglob("*.html")]
    assert not [text for text in texts if "methode/" in text]
    catalog = "".join(
        path.read_text(encoding="utf-8") for path in (dist / "entscheide").glob("*.html")
    )
    assert "@eq-" in catalog and "Kapitel «" in catalog
    entries = read_json(dist / "daten" / "suche.json")["entries"]
    assert entries and not [entry for entry in entries if entry["a"] == "methode"]


# --------------------------------------------------------------------------------------
# The subset of Quarto, without a build
# --------------------------------------------------------------------------------------

TEXTS = build.load_texts("de")


def render(tmp_path: Path, text: str, variables: dict | None = None) -> Any:
    """The chapter rendered from a text (a ``build.Chapter``; the module is loaded by path)."""
    source = tmp_path / "kapitel.qmd"
    source.write_text(text, encoding="utf-8")
    return build.render_chapter(source, "", variables or {}, TEXTS, [])


def test_numbers_equations_divs_headings_and_definitions_become_html(tmp_path: Path) -> None:
    chapter = render(
        tmp_path,
        "---\ntitle: Titel\n---\n\nWert {{< var a.b >}}.\n\n"
        '::: {.callout-warning title="Offen"}\nText\n:::\n\n'
        "## Abschnitt {#sec-x .unnumbered}\n\n$$\nx = 1\n$$ {#eq-eins}\n\n$$\ny = 2\n$$\n\n"
        "$$\nz = 3\n$$ {#eq-zwei}\n\nSiehe @eq-zwei.\n\n`term`\n: Bedeutung mit *Betonung*\n\n"
        "Ein <Platzhalter> bleibt Text.\n",
        {"a": {"b": "1’234"}},
    )
    assert chapter.title == "Titel"
    assert "Wert 1’234." in chapter.html
    assert '<div class="hinweis wichtig"><p><strong>Offen</strong></p>' in chapter.html
    assert '<h2 id="sec-x">Abschnitt</h2>' in chapter.html
    assert chapter.equations == {"eq-eins": 1, "eq-zwei": 2}
    assert (
        'id="eq-zwei"' in chapter.html
        and '<span class="gleichung-nummer">(2)</span>' in chapter.html
    )
    assert (
        "<dl><dt><code>term</code></dt><dd>Bedeutung mit <em>Betonung</em></dd></dl>"
        in chapter.html
    )
    assert "&lt;Platzhalter&gt;" in chapter.html


def test_a_missing_number_is_marked_and_counted(tmp_path: Path) -> None:
    missing: list[str] = []
    source = tmp_path / "kapitel.qmd"
    source.write_text("# T\n\nWert {{< var a.fehlt >}}.\n", encoding="utf-8")
    chapter = build.render_chapter(source, "", {"a": {}}, TEXTS, missing)
    assert TEXTS["methode.zahl_fehlt"] in chapter.html
    assert len(missing) == 1 and "a.fehlt" in missing[0]


@pytest.mark.parametrize(
    "text",
    [
        "Fussnote[^1].\n\n[^1]: Text",
        "Inline^[Fussnote].",
        "::: {.column-margin}\nRand\n:::",
        "```{python}\nprint(1)\n```",
        "Ein [Span]{.smallcaps}.",
        "Siehe @tbl-x.",
        "{{< include datei.qmd >}}",
        "| a |\n|---|\n| 1 |\n\n: Tabellentitel",
        "## Titel {.tabset}",
        "```{=latex}\n\\newpage\n```",
    ],
)
def test_quarto_syntax_the_build_does_not_render_stops_it(tmp_path: Path, text: str) -> None:
    with pytest.raises(build.BuildError, match=r"kapitel\.qmd"):
        render(tmp_path, f"# T\n\n{text}\n")


def test_references_of_the_catalog_become_links(tmp_path: Path) -> None:
    chapter = build.Chapter(
        source=tmp_path / "a-demografie.qmd",
        name="a-demografie",
        part="Module",
        title="A Demografie",
        html='<h1>A Demografie</h1><h2 id="sec-nach">Zeit nach 2055</h2>'
        '<span id="eq-a"></span><span id="eq-b"></span>',
        equations={"eq-a": 1, "eq-b": 2},
    )
    report = build.MethodReport([chapter])
    problems: list[str] = []
    text = (
        "<p>Gleichungen @eq-a und <code>@eq-b</code> im Kapitel «Demografie», Abschnitt\n"
        '«Zeit nach 2055»; @eq-b; <a href="x">Kapitel «Demografie»</a>.</p>'
    )
    linked = report.link_references(text, "entscheide/A-1-x.html", TEXTS, problems)
    target = "../methode/a-demografie.html"
    assert linked == (
        f'<p>Gleichungen <a href="{target}#eq-a">(1)</a> und <a href="{target}#eq-b">(2)</a> im '
        f'<a href="{target}">Kapitel «Demografie»</a>, '
        f'<a href="{target}#sec-nach">Abschnitt\n«Zeit nach 2055»</a>; '
        f'Gleichung <a href="{target}#eq-b">(2)</a>; '
        '<a href="x">Kapitel «Demografie»</a>.</p>'
    )
    assert not problems
    report.link_references("Kapitel «Unbekannt» und @eq-c", "entscheide/x.html", TEXTS, problems)
    assert len(problems) == 2
