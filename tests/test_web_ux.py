"""Finding one's way on the website: the search over the whole site and its logic in the browser,
the groups of the parameters, the catalog as a book (contents, neighbours, overview), the frame with
its search dialog, the start page and the prepared examples of the calculator."""

# The fixtures of test_web_site.py (the site is built once per module) are imported by name; a test
# names them as an argument, which ruff reads as a redefinition of the import.
# ruff: noqa: F811

import json
import re
import shutil
import subprocess
from collections import Counter
from html import unescape
from html.parser import HTMLParser
from pathlib import Path
from typing import Any
from urllib.parse import parse_qsl

import pytest

from ahv_model import paths, reference_age_effect, web_export
from ahv_model.decisions import PAGE_NAME, PARTS, Decision
from ahv_model.decisions import anchor as fixed_anchor
from ahv_model.yaml_io import read_yaml
from tests.test_web_site import Built, PageParser, build, built, decision_catalog, pages, read_json  # noqa: F401

WEB_DIR = paths.REPO_ROOT / "web"
CATALOG_DIR = paths.REPO_ROOT / "docs" / "entscheidungen"
EVERYDAY_FILE = WEB_DIR / "texts" / "de" / "suchwoerter.yaml"
EXAMPLE_TEXTS_FILE = WEB_DIR / "texts" / "de" / "beispiele.yaml"
EXAMPLE_PAGES = ("index.html", "rechner.html")
TAG = re.compile(r"<[^>]+>")


def classes(attributes: dict[str, str]) -> list[str]:
    return attributes.get("class", "").split()


def position(page: PageParser, tag: str, css_class: str | None = None, **attributes: str) -> int:
    """Place of the first tag of that name in the page, with a class and attribute values.

    An attribute is written with an underscore for the hyphen: ``data_abbildung="fonds"``.
    """
    for place, (name, found) in enumerate(page.tags):
        if (
            name == tag
            and (css_class is None or css_class in classes(found))
            and all(found.get(key.replace("_", "-")) == value for key, value in attributes.items())
        ):
            return place
    raise AssertionError(f"no <{tag}> with class {css_class!r} and {attributes} in the page")


def count_tags(page: PageParser, tag: str, css_class: str | None = None, **attributes: str) -> int:
    """How many tags of that name have the class and the attribute values."""
    return sum(
        1
        for name, found in page.tags
        if name == tag
        and (css_class is None or css_class in classes(found))
        and all(found.get(key.replace("_", "-")) == value for key, value in attributes.items())
    )


class NavLinks(HTMLParser):
    """The links inside every ``<nav class="...">`` of a page, by the class of the nav."""

    def __init__(self, text: str) -> None:
        super().__init__(convert_charrefs=True)
        self.links: dict[str, list[dict[str, str]]] = {}
        self._inside: str | None = None
        self.feed(text)
        self.close()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attributes = {name: value or "" for name, value in attrs}
        if tag == "nav" and "class" in attributes:
            self._inside = attributes["class"]
            self.links.setdefault(self._inside, [])
        elif tag == "a" and self._inside is not None:
            self.links[self._inside].append(attributes)

    def handle_endtag(self, tag: str) -> None:
        if tag == "nav":
            self._inside = None


def difference(expected: list[str], found: list[str]) -> str:
    """What is missing, what is too much and what stands twice, for the message of a test."""
    twice = sorted(key for key, count in Counter(found).items() if count > 1)
    return (
        f"missing: {sorted(set(expected) - set(found))}; "
        f"too much: {sorted(set(found) - set(expected))}; twice: {twice}"
    )


# --------------------------------------------------------------------------------------
# The search index
# --------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def index(built: Built) -> dict[str, Any]:
    return read_json(built.dist / "daten" / "suche.json")


def entries_of(index: dict[str, Any], kind: str) -> list[dict[str, str]]:
    return [entry for entry in index["entries"] if entry["a"] == kind]


def test_the_kinds_of_the_search_are_those_of_the_build_in_their_order(
    index: dict[str, Any],
) -> None:
    assert list(index["kinds"]) == list(build.SEARCH_KINDS)
    assert all(label.strip() for label in index["kinds"].values())
    assert {entry["a"] for entry in index["entries"]} <= set(index["kinds"])


def test_every_page_of_the_texts_is_in_the_search_also_one_the_navigation_does_not_name(
    index: dict[str, Any], built: Built
) -> None:
    pages_folder = build.TEXTS_DIR / "de" / "pages"
    found = {entry["u"].partition("#")[0] for entry in entries_of(index, "seite")}
    # Nobody looks for the page a missing address shows (404.html).
    assert {f"{source.stem}.html" for source in pages_folder.glob("*.md")} - found == {
        f"{build.NOT_FOUND}.html"
    }


def test_every_decision_of_the_catalog_has_one_entry_with_its_code_and_its_address(
    index: dict[str, Any], decision_catalog: dict[str, Decision]
) -> None:
    found: dict[str, list[dict[str, str]]] = {}
    for entry in entries_of(index, "entscheid"):
        found.setdefault(entry["t"].split()[0], []).append(entry)
    problems: list[str] = []
    for code, decision in decision_catalog.items():
        entries = found.pop(code, [])
        address = f"entscheide/{Path(decision.page).stem}.html#{fixed_anchor(code)}"
        if len(entries) != 1:
            problems.append(f"{code}: {len(entries)} entries")
        elif not entries[0]["t"].startswith(code) or entries[0]["u"] != address:
            problems.append(f"{code}: «{entries[0]['t']}» at {entries[0]['u']}, not {address}")
    problems.extend(f"{code}: an entry for a decision that is not in the catalog" for code in found)
    assert len(decision_catalog) > 150
    assert not problems, "\n".join(problems)


def test_every_parameter_table_and_source_has_one_entry(
    index: dict[str, Any], built: Built
) -> None:
    data = read_json(built.dist / "daten" / "annahmen.json")
    cases = {
        "annahme": ("p", data["parameters"]),
        "tabelle": ("t", data["tables"]),
        "quelle": ("q", data["sources"]),
    }
    # the uncertain assumptions stand with the parameters and lead to their card in the calculator
    uncertain = read_json(built.dist / "daten" / "unsicher.json")["assumptions"]
    cards = {"annahme": [f"rechner.html#u-{one['id']}" for one in uncertain]}
    problems = []
    for kind, (prefix, items) in cases.items():
        expected = [f"annahmen.html#{prefix}-{key}" for key in items] + cards.get(kind, [])
        found = [entry["u"] for entry in entries_of(index, kind)]
        assert expected, kind
        if sorted(found) != sorted(expected):
            problems.append(f"{kind}: {difference(expected, found)}")
    assert not problems, "\n".join(problems)


def test_every_additional_run_has_one_entry(index: dict[str, Any], built: Built) -> None:
    runs = read_json(built.dist / "daten" / "szenariodateien.json")["runs"]
    expected = [f"szenarien.html#lauf-{key}" for key in runs]
    found = [entry["u"] for entry in entries_of(index, "lauf")]
    assert len(expected) > 10
    assert sorted(found) == sorted(expected), difference(expected, found)


def test_the_glossary_of_the_catalog_is_in_the_search(index: dict[str, Any]) -> None:
    titles = {entry["t"] for entry in entries_of(index, "begriff")}
    assert len(titles) >= 20
    assert {"AHV", "BSV"} <= titles


def test_every_address_of_a_page_a_decision_and_a_term_leads_to_an_existing_place(
    index: dict[str, Any], built: Built, pages: dict[str, PageParser]
) -> None:
    problems = []
    checked = 0
    for entry in index["entries"]:
        if entry["a"] not in {"seite", "entscheid", "begriff"}:
            continue  # the ids of the other kinds are made by the script of the page
        checked += 1
        name, _, fragment = entry["u"].partition("#")
        if not (built.dist / name).is_file() or name not in pages:
            problems.append(f"{entry['u']}: no such page")
        elif fragment and fragment not in pages[name].ids:
            problems.append(f"{entry['u']}: no id «{fragment}» in the page")
    assert checked > 200
    assert not problems, "\n".join(sorted(set(problems)))


def test_the_words_of_every_entry_are_folded_and_hold_its_title(index: dict[str, Any]) -> None:
    problems = [
        f"{entry['u']}: «{entry['t']}»"
        for entry in index["entries"]
        if entry["k"] != build.fold(entry["k"]) or build.fold(entry["t"]) not in entry["k"]
    ]
    assert not problems, "\n".join(problems[:20])


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("Äpfel Übergröße é", "apfel ubergroße e"),  # «ß» is no letter with a mark: it stays
        ("D-2.5 Hinterlassenenrente", "d-2.5 hinterlassenenrente"),
        ("Crème brûlée à la Zürcher Art", "creme brulee a la zurcher art"),
        ("é ä Ñ", "e a n"),  # letters with a separate combining mark
        ("", ""),
    ],
)
def test_fold_writes_lower_case_without_marks(text: str, expected: str) -> None:
    assert build.fold(text) == expected


# --------------------------------------------------------------------------------------
# Everyday words
# --------------------------------------------------------------------------------------


def everyday_words() -> dict[str, list[str]]:
    return {
        str(word): [str(term) for term in terms]
        for word, terms in read_yaml(EVERYDAY_FILE)["words"].items()
    }


def test_every_technical_word_of_the_everyday_words_occurs_in_an_entry(
    index: dict[str, Any],
) -> None:
    words = [entry["k"] for entry in index["entries"]]
    dead = sorted(
        f"{word} → {term}"
        for word, terms in everyday_words().items()
        for term in terms
        if not any(build.fold(term) in folded for folded in words)
    )
    assert len(everyday_words()) > 20
    assert not dead, "\n".join(dead)


@pytest.mark.parametrize(
    ("word", "title_word"),
    [("Rentenalter", "Referenzalter"), ("Zuwanderung", "Einwanderung"), ("MwSt", "Mehrwertsteuer")],
)
def test_an_everyday_word_finds_what_the_site_calls_the_matter(
    index: dict[str, Any], word: str, title_word: str
) -> None:
    found = [
        entry["t"]
        for entry in index["entries"]
        if build.fold(word) in entry["k"] and build.fold(title_word) in build.fold(entry["t"])
    ]
    assert found, f"«{word}» finds no entry with «{title_word}» in its title"


def test_the_index_and_the_groups_carry_the_same_everyday_words(
    index: dict[str, Any], built: Built
) -> None:
    groups = read_json(built.dist / "daten" / "gruppen.json")
    assert index["words"] == groups["everyday_words"] == build.everyday_words("de")


# --------------------------------------------------------------------------------------
# The search logic of the browser, run with node
# --------------------------------------------------------------------------------------

BROWSER_SCRIPT = """\
import { readFileSync } from "node:fs";

const [logic, indexFile, casesFile] = process.argv.slice(2);
const { fold, search, grouped } = await import(logic);
const index = JSON.parse(readFileSync(indexFile, "utf8"));
const cases = JSON.parse(readFileSync(casesFile, "utf8"));
const searches = {};
for (const query of cases.queries) {
  const hits = search(index, query);
  searches[query] = {
    hits: hits.map(({ a, t, u }) => ({ a, t, u })),
    groups: grouped(index, hits, cases.limit).map(({ kind, label, entries, more }) => (
      { kind, label, shown: entries.length, more })),
  };
}
process.stdout.write(JSON.stringify({ searches, folds: cases.strings.map(fold) }));
"""

BROWSER_QUERIES = ["D-2.5", "rentenalter", "mehrwertsteuer", "alter", "xyzq", "  ", "", "\t \n"]
BROWSER_LIMIT = 3
FOLD_STRINGS = [
    "",
    "D-2.5",
    "Äpfel Übergröße é",
    "Crème brûlée",
    "Zürich",
    "ÀÉÎÕÜ",
    "Çà et là",
    "naïve Café",
    "Ångström",
    "ÑANDÚ",
    "Straße ß",
    "13. Altersrente",
    "  Leerraum  ",
    "é ä",
    "Hinterlassenenrente (Witwen)",
    "MwSt Mehrwertsteuer",
    "Œuvre Łódź",
]


@pytest.fixture(scope="module")
def browser(built: Built, tmp_path_factory: pytest.TempPathFactory) -> dict[str, Any]:
    """What ``suchlogik.js`` answers in node for the built index (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    folder = tmp_path_factory.mktemp("browser")
    source = (built.dist / "js" / "suchlogik.js").read_text(encoding="utf-8")
    assert not re.search(r"^import\b", source, re.M), "suchlogik.js must stand alone"
    (folder / "package.json").write_text('{"type": "module"}', encoding="utf-8")
    logic = folder / "suchlogik.js"
    logic.write_text(source, encoding="utf-8")
    script = folder / "ask.mjs"
    script.write_text(BROWSER_SCRIPT, encoding="utf-8")
    cases = folder / "cases.json"
    cases.write_text(
        json.dumps({"queries": BROWSER_QUERIES, "limit": BROWSER_LIMIT, "strings": FOLD_STRINGS}),
        encoding="utf-8",
    )
    done = subprocess.run(
        [node, str(script), logic.as_uri(), str(built.dist / "daten" / "suche.json"), str(cases)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_the_first_hit_of_a_decision_code_is_that_decision(browser: dict[str, Any]) -> None:
    hits = browser["searches"]["D-2.5"]["hits"]
    assert hits and hits[0]["t"].startswith("D-2.5"), hits[:3]
    assert hits[0]["a"] == "entscheid"


def test_an_everyday_word_finds_the_assumption_with_the_technical_word(
    browser: dict[str, Any],
) -> None:
    hits = browser["searches"]["rentenalter"]["hits"]
    assumptions = [hit for hit in hits if hit["a"] == "annahme"]
    assert len(hits) > 5
    assert assumptions and "Referenzalter" in assumptions[0]["t"], [h["t"] for h in assumptions[:3]]


def test_a_word_without_a_match_and_a_blank_query_find_nothing(browser: dict[str, Any]) -> None:
    for query in ("xyzq", "  ", "", "\t \n"):
        assert browser["searches"][query] == {"hits": [], "groups": []}, repr(query)
    assert browser["searches"]["mehrwertsteuer"]["hits"]


@pytest.mark.parametrize("query", ["rentenalter", "alter", "mehrwertsteuer"])
def test_the_groups_of_the_hits_show_a_few_of_each_kind_and_count_the_rest(
    browser: dict[str, Any], index: dict[str, Any], query: str
) -> None:
    hits = browser["searches"][query]["hits"]
    groups = browser["searches"][query]["groups"]
    total = Counter(hit["a"] for hit in hits)
    assert [group["kind"] for group in groups] == list(dict.fromkeys(hit["a"] for hit in hits))
    assert any(count > BROWSER_LIMIT for count in total.values()), "no kind has more than the limit"
    for group in groups:
        assert group["label"] == index["kinds"][group["kind"]]
        assert group["shown"] == min(BROWSER_LIMIT, total[group["kind"]])
        assert group["more"] == total[group["kind"]] - group["shown"]
    assert sum(group["shown"] + group["more"] for group in groups) == len(hits)


def test_the_folding_of_the_browser_and_of_the_build_are_the_same(browser: dict[str, Any]) -> None:
    different = [
        (text, build.fold(text), folded)
        for text, folded in zip(FOLD_STRINGS, browser["folds"], strict=True)
        if build.fold(text) != folded
    ]
    assert len(FOLD_STRINGS) >= 15
    assert not different, different


# --------------------------------------------------------------------------------------
# The groups of the parameters
# --------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def sections(built: Built) -> list[dict[str, Any]]:
    return read_json(built.dist / "daten" / "gruppen.json")["parameter_sections"]


def test_every_parameter_of_the_model_stands_in_exactly_one_section_in_file_order(
    sections: list[dict[str, Any]],
) -> None:
    model = list(web_export.inputs().parameter_set.parameters)
    grouped = [key for section in sections for key in section["parameters"]]
    assert len(model) > 50
    assert sorted(grouped) == sorted(model), difference(model, grouped)
    in_file = list(read_yaml(paths.BASE_PARAMETERS_FILE)["parameters"])
    assert grouped == in_file


def test_the_parameters_are_in_at_least_ten_sections_that_are_not_empty(
    sections: list[dict[str, Any]],
) -> None:
    assert len(sections) >= 10
    assert all(section["parameters"] for section in sections)


def test_the_title_of_a_section_names_its_subject_and_no_module_or_decision(
    sections: list[dict[str, Any]],
) -> None:
    problems = [
        f"«{section['title']}»"
        for section in sections
        if not section["title"].strip()
        or section["title"].startswith("Modul ")
        or "Entscheid" in section["title"]
    ]
    assert not problems, "\n".join(problems)


# --------------------------------------------------------------------------------------
# The catalog as a book
# --------------------------------------------------------------------------------------


def topic_key(path: Path) -> tuple[int, int]:
    match = PAGE_NAME.match(path.name)
    assert match is not None, path.name
    return list(PARTS).index(match.group(1)), int(match.group(2))


def test_the_topic_pages_come_once_in_the_order_of_the_parts_and_their_numbers() -> None:
    topics = build.catalog_topics()
    files = sorted(path for path in CATALOG_DIR.glob("*.md") if PAGE_NAME.match(path.name))
    assert len(topics) > 20
    assert sorted(topics) == files
    keys = [topic_key(path) for path in topics]
    assert keys == sorted(keys) and len(set(keys)) == len(keys)


def test_the_contents_of_a_topic_page_link_to_its_decisions_in_the_order_of_the_catalog(
    pages: dict[str, PageParser], decision_catalog: dict[str, Decision]
) -> None:
    problems = []
    for topic in build.catalog_topics():
        page = pages[f"entscheide/{topic.stem}.html"]
        expected = [
            f"#{fixed_anchor(code)}"
            for code, decision in decision_catalog.items()
            if Path(decision.page).name == topic.name
        ]
        found = NavLinks(page.text).links.get("katalog-inhalt")
        if not expected:
            if found is not None:
                problems.append(f"{topic.name}: contents for a page without decisions")
            continue
        if found is None or [link.get("href") for link in found] != expected:
            problems.append(f"{topic.name}: {found} instead of {expected}")
        if count_tags(page, "nav", "pfad") != 1:
            problems.append(f"{topic.name}: not exactly one path")
        missing = [anchor for anchor in expected if anchor[1:] not in page.ids]
        if missing:
            problems.append(f"{topic.name}: no id for {missing}")
    assert not problems, "\n".join(problems)


def test_a_topic_page_links_to_its_two_neighbours_but_the_first_and_last_have_one(
    pages: dict[str, PageParser],
) -> None:
    topics = build.catalog_topics()
    problems = []
    for place, topic in enumerate(topics):
        links = NavLinks(pages[f"entscheide/{topic.stem}.html"].text).links.get("katalog-nachbarn")
        expected = []
        if place > 0:
            expected.append(("zurueck", f"{topics[place - 1].stem}.html"))
        if place < len(topics) - 1:
            expected.append(("weiter", f"{topics[place + 1].stem}.html"))
        found = [(link.get("class"), link.get("href")) for link in links or []]
        if found != expected:
            problems.append(f"{topic.name}: {found} instead of {expected}")
    assert len(topics) > 20
    assert not problems, "\n".join(problems)


def test_the_index_of_the_catalog_has_a_part_for_every_part_and_links_every_topic(
    pages: dict[str, PageParser],
) -> None:
    page = pages["entscheide/index.html"]
    links = {value for tag, value in page.references() if tag == "a"}
    assert count_tags(page, "section", "katalog-uebersicht") == 1
    assert count_tags(page, "section", "katalog-teil") == len(PARTS)
    assert {f"teil-{part.lower()}" for part in PARTS} <= page.ids
    missing = [topic.stem for topic in build.catalog_topics() if f"{topic.stem}.html" not in links]
    assert not missing, missing


# --------------------------------------------------------------------------------------
# The frame: the search dialog on every page
# --------------------------------------------------------------------------------------


def test_every_page_has_the_search_button_and_dialog_the_bar_and_the_script_of_the_head(
    pages: dict[str, PageParser],
) -> None:
    problems = []
    for name, page in pages.items():
        identifiers = Counter(found["id"] for _, found in page.tags if "id" in found)
        for identifier in ("suche", "suche-auf", "suche-feld", "suche-stand", "suche-treffer"):
            if identifiers[identifier] != 1:
                problems.append(f"{name}: id «{identifier}» {identifiers[identifier]} times")
        for css_class in ("leiste", "nav"):
            if not any(css_class in classes(found) for _, found in page.tags):
                problems.append(f"{name}: no element of class «{css_class}»")
        script = build.root_of(name) + "js/kopf.js"
        sources = [found["src"] for tag, found in page.tags if tag == "script" and "src" in found]
        if sources.count(script) != 1:
            problems.append(f"{name}: «{script}» not exactly once in {sources}")
    assert len(pages) > 30
    assert not problems, "\n".join(problems)


# --------------------------------------------------------------------------------------
# The start page
# --------------------------------------------------------------------------------------


def test_the_start_page_opens_with_text_figure_and_note_in_one_block(
    pages: dict[str, PageParser],
) -> None:
    page = pages["index.html"]
    block = position(page, "div", "auftakt")
    text = position(page, "div", "auftakt-text")
    heading = position(page, "h1")
    figure_box = position(page, "div", "auftakt-grafik")
    figure_title = position(page, "h2", "nur-vorlesen")
    figure = position(page, "div", data_abbildung="fonds")
    note = position(page, "div", "auftakt-hinweis")
    assert block < text < heading < figure_box < figure_title < figure < note
    assert figure_title == position(page, "h2"), "the hidden heading is the first h2 of the page"
    assert count_tags(page, "h1") == 1


def test_the_figure_of_the_fund_stands_in_the_opening_block_before_the_key_figures(
    pages: dict[str, PageParser],
) -> None:
    raw = pages["index.html"].text
    figure = raw.index('data-abbildung="fonds"')
    assert raw.index('class="auftakt"') < figure < raw.index("Die wichtigsten Zahlen</h2>")
    assert raw.index("<h1") < raw.index("<h2")


# --------------------------------------------------------------------------------------
# The prepared examples of the calculator
# --------------------------------------------------------------------------------------


@pytest.fixture(scope="module")
def listed() -> list[dict[str, Any]]:
    return read_yaml(build.EXAMPLES_FILE)["examples"]


def card(page: PageParser, example_id: str) -> str:
    """The HTML of the card of an example."""
    found = re.search(
        rf'<li class="kachel beispiel" id="beispiel-{example_id}">(.*?)</li>', page.text, re.S
    )
    assert found is not None, f"no card «{example_id}»"
    return found.group(1)


def test_the_examples_and_their_texts_name_the_same_ones_in_the_same_order(
    listed: list[dict[str, Any]],
) -> None:
    texts = read_yaml(EXAMPLE_TEXTS_FILE)["examples"]
    assert [example["id"] for example in listed] == list(texts)
    assert len(listed) >= 6
    assert all(texts[key]["title"].strip() and texts[key]["text"].strip() for key in texts)


def test_every_value_of_an_example_is_a_slider_the_model_accepts(
    listed: list[dict[str, Any]],
) -> None:
    parameter_set = web_export.inputs().parameter_set
    problems = {
        example["id"]: found
        for example in listed
        if (
            found := web_export.slider_problems(
                parameter_set, example["based_on"], web_export.site_settings(example["values"])
            )
        )
    }
    assert not problems, problems


def test_the_example_with_fewer_immigrants_never_helps_the_fund_until_2040(
    listed: list[dict[str, Any]],
) -> None:
    """The path begins at the BFS path: from the measured value of 2025 more people would come until
    2030 than in the reference, and the fund of 2040 would be higher with «weniger Zuwanderung»."""
    example = next(entry for entry in listed if entry["id"] == "weniger_zuwanderung")
    settings = web_export.site_settings(example["values"])
    assert settings["immigration"] == example["values"]["immigration"]
    fewer = web_export.calculate(example["based_on"], settings)["yearly"]["fund_ratio"]
    base = web_export.calculate(example["based_on"], {})["yearly"]["fund_ratio"]
    until_2040 = 2040 - 2025 + 1
    assert all(
        own <= official for own, official in zip(fewer[:until_2040], base[:until_2040], strict=True)
    )
    assert fewer[until_2040 - 1] < base[until_2040 - 1] - 5


def test_every_example_has_a_card_with_its_title_on_the_start_page_and_the_calculator(
    pages: dict[str, PageParser], listed: list[dict[str, Any]]
) -> None:
    titles = read_yaml(EXAMPLE_TEXTS_FILE)["examples"]
    problems = []
    for name in EXAMPLE_PAGES:
        for example in listed:
            text = unescape(TAG.sub("", card(pages[name], example["id"])))
            if titles[example["id"]]["title"] not in text:
                problems.append(f"{name}: the card «{example['id']}» lacks its title")
        if count_tags(pages[name], "ul", "beispiele") != 1:
            problems.append(f"{name}: not exactly one list of examples")
        if count_tags(pages[name], "li", "beispiel") != len(listed):
            problems.append(f"{name}: not one card per example")
    assert not problems, "\n".join(problems)


def test_the_numbers_on_a_card_are_those_the_model_computes(
    built: Built, pages: dict[str, PageParser], listed: list[dict[str, Any]]
) -> None:
    folder = built.dist / "daten"
    laeufe = read_json(folder / "laeufe.json")
    texts = read_json(folder / "texte.json")
    model = laeufe["model"]
    years = (model["last_year_of_bsv_comparison"], build.EXAMPLE_LATE_YEAR)

    def ratio(value: float) -> str:
        shown = build.format_quantity(value, "percent_of_expenditure", texts)
        return shown.replace(" ", build.NARROW_SPACE)

    def first_year(value: int | None) -> str:
        if value is None:
            return texts["zahl.nie"].replace("{jahr}", str(model["last_year"]))
        return str(value)

    problems = []
    for example in listed:
        run = web_export.calculate(example["based_on"], web_export.site_settings(example["values"]))
        official = laeufe["runs"][example["based_on"]]
        words: dict[str, Any] = {}
        for name, year in zip(("", "_spaet"), years, strict=True):  # every card: the same years
            place = model["years"].index(year)
            words[f"jahr{name}"] = year
            words[f"wert{name}"] = ratio(run["yearly"]["fund_ratio"][place])
            words[f"basis{name}"] = ratio(official["yearly"]["fund_ratio"][place])
        assert "year" not in example, f"{example['id']}: no card chooses a year of its own"
        assert words["wert_spaet"] != words["basis_spaet"], f"{example['id']} changes nothing"
        for shown in (run["landmarks"], official["landmarks"]):
            # «nie» only where money stays invested (decision D-2.1)
            assert shown["fund_used_up_first"] or shown["fund_debt_interest_first"] is None
        used_up = first_year(run["landmarks"]["fund_used_up_first"])
        used_up_official = first_year(official["landmarks"]["fund_used_up_first"])
        # Never «2047 statt 2047»: where nothing changes, the card says so.
        same = used_up == used_up_official
        key = "beispiel.aufgebraucht_gleich" if same else "beispiel.aufgebraucht"
        sentences = [
            texts["beispiel.fonds"].format(**words),
            texts[key].format(wert=used_up, basis=used_up_official),
        ]
        for name in EXAMPLE_PAGES:
            text = unescape(TAG.sub("", card(pages[name], example["id"])))
            problems.extend(
                f"{name}: {example['id']} lacks «{sentence}»"
                for sentence in sentences
                if sentence not in text
            )
    assert not problems, "\n".join(problems)


@pytest.mark.parametrize(
    ("effects", "turn"),
    [
        ([0.0, 5.0, 9.0, 20.0], None),  # the same sign to the end
        ([0.0, -30.0, -2.0, 0.5, 60.0], 2027),  # costs first, pays off later
        ([0.0, 40.0, -3.0, -50.0], 2026),
        ([0.0, -0.9, 30.0], None),  # less than a point has no sign
        ([0.0, -30.0, 0.4], None),  # and an end below a point none either
    ],
)
def test_the_last_year_with_the_opposite_sign_of_the_end(
    effects: list[float], turn: int | None
) -> None:
    official = [50.0] * len(effects)
    own = [level + effect for level, effect in zip(official, effects, strict=True)]
    years = list(range(2025, 2025 + len(effects)))
    assert build.turning_year(own, official, years) == turn


def test_a_card_says_so_when_its_effect_turns_after_the_years_it_shows(
    built: Built, pages: dict[str, PageParser], listed: list[dict[str, Any]]
) -> None:
    """The pots cost the fund for a century of the model and help it in its last years only: a card
    with 2040 and 2070 alone would hide the end, one with 2130 alone the way there."""
    laeufe = read_json(built.dist / "daten" / "laeufe.json")
    years, turning = laeufe["model"]["years"], []
    for example in listed:
        own = read_json(built.dist / "daten" / f"beispiel-{example['id']}.json")
        official = laeufe["runs"][example["based_on"]]["yearly"]["fund_ratio"]
        turn = build.turning_year(own["yearly"]["fund_ratio"], official, years)
        for name in EXAMPLE_PAGES:
            text = unescape(TAG.sub("", card(pages[name], example["id"])))
            assert ("Am Ende der Rechnung" in text) == (turn is not None), example["id"]
            if turn is not None:
                assert f"Bis {turn} steht der Fonds tiefer" in text, text
                assert f"ab {turn + 1} höher" in text, text
        turning += [example["id"]] if turn is not None else []
    assert turning == ["kapital_pro_geburt"]


def test_the_card_of_the_pots_names_who_pays_and_what_the_result_hangs_on(
    pages: dict[str, PageParser],
) -> None:
    for name in EXAMPLE_PAGES:
        text = unescape(TAG.sub("", card(pages[name], "kapital_pro_geburt")))
        assert f"der Bund trägt davon 20,2{build.NARROW_SPACE}%" in text, text
        assert "hängt an der Rendite der Töpfe" in text, text
        assert re.search(r"Unter rund \d,\d\s%", text), text


def test_the_card_of_the_reference_age_shows_the_upper_limit_and_what_the_saving_is_made_of(
    pages: dict[str, PageParser], listed: list[dict[str, Any]], built: Built
) -> None:
    """Die Karte «Rentenalter 66»: ab wann, die obere Grenze (alle gehen später) und die Zahlen der Ersparnis."""
    example = next(entry for entry in listed if entry["id"] == "referenzalter_66")
    texts = read_json(built.dist / "daten" / "texte.json")
    settings = web_export.site_settings(example["values"])
    upper = web_export.calculate(
        example["based_on"], web_export.site_settings({**example["values"], **example["upper"]})
    )
    model = read_json(built.dist / "daten" / "laeufe.json")["model"]
    shown = [
        build.format_quantity(
            upper["yearly"]["fund_ratio"][model["years"].index(year)],
            "percent_of_expenditure",
            texts,
        ).replace(" ", build.NARROW_SPACE)
        for year in (model["last_year_of_bsv_comparison"], build.EXAMPLE_LATE_YEAR)
    ]
    for name in EXAMPLE_PAGES:
        text = unescape(TAG.sub("", card(pages[name], "referenzalter_66")))
        assert "ab 2030" in text and "3 Monate" in text and "ab 2033" in text, text
        assert all(value in text for value in shown), (name, shown)
        assert "gegen ein Defizit des Basisfalls von" in text, text
        assert "Der Bundesbeitrag sinkt um" in text, text
        assert ".." not in text, text  # no unit ends a sentence twice («Fr..»)
        assert "Reicht das?" in text and "Art. 107 Abs. 3 AHVG" in text, text
        for rate in (None, float(example["enough"]["neutral_rate"]), 0.0):
            run = reference_age_effect.run_settings(settings, example["based_on"], rate)
            value = build.format_quantity(
                float(run.yearly["fund_ratio"][example["enough"]["year"]]),
                "percent_of_expenditure",
                texts,
            )
            assert value.replace(" ", build.NARROW_SPACE) in text, (name, rate, value)
    assert settings["reference_age_men"] == example["values"]["reference_age_men"]


def setting_of(value: Any) -> Any:
    """A slider setting from the address (a number or JSON, decision Q-2.13) or from the examples file."""
    if isinstance(value, str):
        try:
            return float(value)
        except ValueError:
            return json.loads(value)
    return float(value) if isinstance(value, int | float) else value


def test_the_link_of_a_card_sets_the_sliders_of_its_example_and_nothing_else(
    pages: dict[str, PageParser], listed: list[dict[str, Any]]
) -> None:
    problems = []
    for name in EXAMPLE_PAGES:
        for example in listed:
            hrefs = re.findall(r'href="([^"]+)"', card(pages[name], example["id"]))
            if len(hrefs) != 1:
                problems.append(f"{name}: {example['id']} has {len(hrefs)} links")
                continue
            target, _, fragment = unescape(hrefs[0]).partition("#")
            pairs = parse_qsl(fragment, keep_blank_values=True)
            values = dict(pairs)
            scenario = values.pop("s", "base")
            if target != "rechner.html" or len(pairs) != len(set(key for key, _ in pairs)):
                problems.append(f"{name}: {example['id']}: {hrefs[0]}")
            elif scenario != example["based_on"]:
                problems.append(f"{name}: {example['id']}: scenario {scenario}")
            elif {key: setting_of(value) for key, value in values.items()} != {
                key: setting_of(value) for key, value in example["values"].items()
            }:
                problems.append(f"{name}: {example['id']}: {values} instead of {example['values']}")
    assert not problems, "\n".join(problems)


def test_no_placeholder_of_an_example_is_left_in_a_page(pages: dict[str, PageParser]) -> None:
    """A placeholder is ``{kind:parameter}`` with no space (the text of a decision may name ``{start: 2025}``)."""
    placeholder = re.compile(r"\{(wert|basis|start|schritt|erreicht):[a-z0-9_]+\}")
    problems = [
        f"{name}: «{found.group(0) if found else build.EXAMPLES_MARK}»"
        for name, page in pages.items()
        for found in [placeholder.search(page.text)]
        if found or build.EXAMPLES_MARK in page.text
    ]
    assert not problems, "\n".join(problems)


@pytest.mark.parametrize(
    ("unit", "value", "expected"),
    [
        ("Anteil der Lohnsumme", 0.0435, f"4,35{build.NARROW_SPACE}%"),
        ("Anteil der Lohnsumme", 0.046, f"4,6{build.NARROW_SPACE}%"),
        ("Jahre", 66.0, "66"),
        ("Personen pro Jahr", 120000.0, "120’000"),
        ("Kinder je Frau", 1.2, "1,2"),
    ],
)
def test_format_parameter_writes_shares_in_percent_and_other_values_with_their_decimals(
    unit: str, value: float, expected: str
) -> None:
    assert build.format_parameter({"unit": unit}, value) == expected


# --------------------------------------------------------------------------------------
# The list of additional runs by subject, the links of «Grenzen und Prüfung», the result strip
# --------------------------------------------------------------------------------------

CSS_FILE = WEB_DIR / "static" / "css" / "site.css"
SCRIPT_DIR = WEB_DIR / "static" / "js"
VIEW_KEYS = {"von", "bis", "bsv", "rueck", "bild"}
"""What the address of a page with figures understands (``zeitraum.js``, ``abbildungen.js``)."""
FIGURE_COLUMNS = {
    "umlage": ["pay_as_you_go_share"],
    "fonds": ["fund_ratio"],
}
"""The quantities a figure of the start page draws (``BUILDERS`` in ``abbildungen.js``)."""


def test_every_additional_run_falls_into_a_section_of_the_parameter_file(
    built: Built, sections: list[dict[str, Any]]
) -> None:
    """The page lists a run under the section of the first parameter it overrides."""
    runs = read_json(built.dist / "daten" / "szenariodateien.json")["runs"]
    section_of = {key: section["title"] for section in sections for key in section["parameters"]}
    problems = []
    for run_id, run in runs.items():
        if not run["overrides"]:
            problems.append(f"{run_id}: overrides nothing")
        elif next(iter(run["overrides"])) not in section_of:
            problems.append(f"{run_id}: «{next(iter(run['overrides']))}» is in no section")
    used = {section_of[next(iter(run["overrides"]))] for run in runs.values()}
    assert len(runs) > 10
    assert len(used) >= 3, "the runs should fall into several sections"
    assert not problems, "\n".join(problems)


def test_the_run_list_is_ordered_by_subject_or_by_effect_and_opens_the_run_of_the_address() -> None:
    """What the script of the page promises (the browser shows the rest, see the review)."""
    script = (SCRIPT_DIR / "szenarien.js").read_text(encoding="utf-8")
    assert "parameter_sections" in script and "nach_wirkung" in script and "nach_thema" in script
    assert re.search(r'addEventListener\("hashchange",\s*openTarget\)', script)
    assert "target.open = true" in script and "scrollIntoView" in script
    # The distance that orders the runs is only a key to sort by: no text of the page is made from it.
    assert set(re.findall(r"\bdistances\.(\w+)", script)) == {"get", "set"}


@pytest.mark.parametrize("name", ["kopf", "annahmen", "szenarien"])
def test_a_link_with_an_umlaut_opens_its_folded_place(name: str) -> None:
    """The browser writes «ü» in the address as «%C3%BC». The question «Wie gut waren frühere
    Prognosen?» stayed folded when a link or the search led to it."""
    script = (SCRIPT_DIR / f"{name}.js").read_text(encoding="utf-8")
    assert "decodeURIComponent(location.hash.slice(1))" in script


def view_links(page: PageParser) -> list[tuple[str, dict[str, str]]]:
    """The links of a page that set a view of the figures: (target page, settings)."""
    links = []
    for name, found in page.tags:
        href = unescape(found.get("href", ""))
        target, _, fragment = href.partition("#")
        if name == "a" and "=" in fragment and not target.startswith(("http:", "https:")):
            pairs = parse_qsl(fragment, keep_blank_values=True)
            assert len(pairs) == len({key for key, _ in pairs}), f"{href}: a setting twice"
            links.append((target, dict(pairs)))
    return links


def test_the_two_views_of_the_limits_page_are_settings_the_pages_understand(
    built: Built, pages: dict[str, PageParser]
) -> None:
    laeufe = read_json(built.dist / "daten" / "laeufe.json")
    model = laeufe["model"]
    first, last = laeufe["observed"]["years"][0], model["last_year"]
    links = view_links(pages["grenzen.html"])
    assert len(links) == 2, links
    problems = []
    for target, settings in links:
        figure = settings.get("bild", "")
        if target != "index.html" or not set(settings) <= VIEW_KEYS:
            problems.append(f"{target}: {settings}")
        elif figure not in FIGURE_COLUMNS or not any(
            tag == "div" and found.get("data-abbildung") == figure
            for tag, found in pages["index.html"].tags
        ):
            problems.append(f"{target}: no figure «{figure}» on the page")
        elif not (first <= int(settings["von"]) < int(settings["bis"]) <= last):
            problems.append(f"{target}: the period {settings['von']} to {settings['bis']}")
        elif any(settings.get(flag, "1") != "1" for flag in ("bsv", "rueck")):
            problems.append(f"{target}: a switch other than 1")
    assert not problems, "\n".join(problems)

    by_switch = {"bsv" if "bsv" in settings else "rueck": settings for _, settings in links}
    assert set(by_switch) == {"bsv", "rueck"}
    # The comparison with the BSV: the years the model and the financial perspectives have in common.
    bsv = by_switch["bsv"]
    bsv_years = laeufe["bsv"]["years"]
    assert (int(bsv["von"]), int(bsv["bis"])) == (
        model["base_year"],
        model["last_year_of_bsv_comparison"],
    )
    assert bsv_years[0] <= int(bsv["von"]) and int(bsv["bis"]) <= bsv_years[-1]
    assert all(
        column in laeufe["bsv"]["scenarios"]["base"] for column in FIGURE_COLUMNS[bsv["bild"]]
    )
    # The back-calculation: from the first observed year to the base year, with a back-calculated series.
    back = by_switch["rueck"]
    assert (int(back["von"]), int(back["bis"])) == (first, model["base_year"])
    assert all(
        column in laeufe["back_calculation"]["yearly"] for column in FIGURE_COLUMNS[back["bild"]]
    )
    assert all(
        column in laeufe["observed"]["quantities"] for column in FIGURE_COLUMNS[back["bild"]]
    )


def test_no_year_of_the_two_views_is_typed_into_the_text_of_the_page() -> None:
    text = (WEB_DIR / "texts" / "de" / "pages" / "grenzen.md").read_text(encoding="utf-8")
    hrefs = re.findall(r'href="(index\.html#[^"]+)"', text)
    assert len(hrefs) == 2
    assert not [href for href in hrefs if re.search(r"=\d{4}", href)], hrefs


def test_the_texts_of_the_settings_the_link_and_the_order_exist() -> None:
    texts = read_yaml(WEB_DIR / "texts" / "de" / "ui.yaml")
    wanted = {
        "rechner.link_kopieren": set(),
        "rechner.link_version": {"alt", "neu"},
        "rechner.chip_stuetz": {"name", "jahr", "wert", "basis"},
        "szenario.ordnung": set(),
        "szenario.nach_thema": set(),
        "szenario.nach_wirkung": set(),
        "szenario.themen": set(),
        "szenario.weitere": set(),
        "szenario.wirkung_hinweis": set(),
    }
    problems = []
    for key, placeholders in wanted.items():
        if key not in texts:
            problems.append(f"{key}: missing")
        elif set(re.findall(r"\{(\w+)\}", texts[key])) != placeholders:
            problems.append(f"{key}: placeholders {re.findall(r'{(\\w+)}', texts[key])}")
    assert not problems, "\n".join(problems)


def test_the_chart_stays_in_view_on_the_computer_and_scrolls_on_the_phone_and_in_print() -> None:
    script = (SCRIPT_DIR / "rechner.js").read_text(encoding="utf-8")
    css = CSS_FILE.read_text(encoding="utf-8")
    # The result column (chart, key figures, settings) is fixed; only the cards scroll (Auftrag 98, Punkt 1).
    assert re.search(r"\.rechner-ergebnis \{ position: sticky; top: [\d.]+rem;", css)
    assert re.search(
        r"@media \(min-width: 64rem\) \{[^@]*\.rechner-ergebnis \{[^}]*max-height: calc\(100vh", css
    )
    # On the phone the column is higher than the screen (945 of 812 pixels with one setting); if it stuck to
    # the top, it would lie over the cards and hide them (Auftrag 112). Only the chart stays, and only while
    # its details are folded.
    assert re.search(
        r"@media \(max-width: 63.99rem\) \{[^@]*\.rechner-ergebnis \{ display: contents; \}", css
    )
    assert ".rechner-grafik:not(:has(.abbildung-mehr[open])) { position: sticky;" in css
    assert re.search(r"@media print \{[^}]*\.rechner-ergebnis \{ position: static;", css)
    assert "rechner-streifen" not in script + css  # the strip is gone: the chart is always in view
    assert "showModal" not in script and "trapFocus" not in script
    assert "quantityPoints" in script  # the tiles read the values of the run


def test_a_box_in_the_narrow_column_of_the_calculator_uses_its_width() -> None:
    """The tiles of the start page and the numbers under a figure share a class. The grid of the
    tiles squeezed the chances under the fan into a third of the column, and the table «Wer zahlt
    was?» was wider than the column beside the cards, on a wide screen too."""
    css = CSS_FILE.read_text(encoding="utf-8")
    assert re.search(r"^ul\.kennzahlen \{ display: grid;", css, re.M)
    assert not re.search(r"^\.kennzahlen \{[^}]*grid", css, re.M)
    assert ".toepfe { container-type: inline-size; }" in css
    assert re.search(r"@container \(max-width: 36rem\) \{\s*\.wer-zahlt thead", css)


def test_the_calculator_loads_when_the_page_opens_and_keeps_the_values_set_before_the_start() -> (
    None
):
    script = (SCRIPT_DIR / "rechner.js").read_text(encoding="utf-8")
    assert "if (stand.runtime_available) startCalculator();" in script
    assert "if (starting || state.ready) return;" in script  # a second start does nothing
    assert "startOnFirstInput" not in script and "Rechner starten" not in script
    # The values set before the start are the state the first run reads; nothing resets them on start.
    start = script.split("async function startCalculator()")[1].split("\n}\n")[0]
    assert "state.values" not in start.replace("await calculate();", "")
    assert "resetAll" not in start
    assert 'nodes.progress = el("progress"' in script  # a bar shows the state until it is ready


def test_before_the_model_has_loaded_the_calculator_shows_no_number_as_the_result_of_a_setting() -> (
    None
):
    """A link with settings: until their result is there, «…» stands in the tiles, not the base case."""
    script = (SCRIPT_DIR / "rechner.js").read_text(encoding="utf-8")
    tile = script.split("function tile(")[1].split("\n}\n")[0]
    assert "own === null && hasSettings()" in tile and "rechner.kachel_wartet" in tile
    # Who pays into the pots is a setting: the sentence must not wait for a run (it once named the
    # Confederation while the model was loading and the AHV afterwards).
    hint = script.split("function lateHint()")[1].split("\n}\n")[0]
    assert "state.result" not in hint and "_financed_by_ahv" in hint


def test_the_result_of_every_example_is_ready_before_the_model_has_loaded(
    built: Built, listed: list[dict[str, Any]]
) -> None:
    """The file of an example holds what the model in the browser would return for its settings."""
    folder = built.dist / "daten"
    offered = read_json(folder / "regler.json")["examples"]
    assert [entry["id"] for entry in offered] == [example["id"] for example in listed]
    for entry, example in zip(offered, listed, strict=True):
        settings = web_export.site_settings(example["values"])
        request = json.dumps({"based_on": example["based_on"], "values": settings})
        answer = json.loads(web_export.calculate_json(request))
        assert answer["ok"] and answer["result"] == read_json(
            folder / f"beispiel-{example['id']}.json"
        )
        named = {key for key, _ in parse_qsl(entry["address"]) if key != "s"}
        assert named == set(example["values"])


# --------------------------------------------------------------------------------------
# The switch «quellcode_oeffentlich»: while the repo is private, no link to it and other wording
# --------------------------------------------------------------------------------------

SOURCE_SENTENCE = "Der Quellcode wird mit der Veröffentlichung des Repos offengelegt"
CONTACT_CLOSED = "Kontakt, Fragen und Fehlermeldungen über GitHub, sobald das Repo öffentlich ist"
CONTACT_OPEN = "Kontakt, Fragen und Fehlermeldungen über GitHub"
OPEN_SENTENCES = ("Der Code des Modells ist offen", "der ganze Code ist öffentlich")
CLOSED_WORDING = "sobald das Repo öffentlich ist"


def build_with_switch(tmp_path_factory: pytest.TempPathFactory, public: bool) -> Built:
    """The whole site, built with the switch set here and not as ``site.yaml`` has it."""
    dist = tmp_path_factory.mktemp("dist-public" if public else "dist-private")
    return Built(dist, build.build(dist, source_public=public))


@pytest.fixture(scope="module")
def built_private(tmp_path_factory: pytest.TempPathFactory) -> Built:
    return build_with_switch(tmp_path_factory, public=False)


@pytest.fixture(scope="module")
def built_public(tmp_path_factory: pytest.TempPathFactory) -> Built:
    return build_with_switch(tmp_path_factory, public=True)


def page_texts(built: Built) -> dict[str, str]:
    """The text of every page, without tags and with every run of white space as one space."""
    return {
        path.relative_to(built.dist).as_posix(): " ".join(
            unescape(TAG.sub(" ", path.read_text(encoding="utf-8"))).split()
        )
        for path in sorted(built.dist.glob("**/*.html"))
        if "pyodide" not in path.relative_to(built.dist).parts
    }


def github_links(built: Built) -> dict[str, list[str]]:
    """The addresses on github.com that each built page links to (pages without any left out)."""
    found = {}
    for path in sorted(built.dist.glob("**/*.html")):
        page = PageParser(path.read_text(encoding="utf-8"))
        links = [value for _, value in page.references() if "github.com" in value]
        if links:
            found[path.relative_to(built.dist).as_posix()] = links
    return found


def test_the_switch_is_a_truth_value_and_the_lines_of_a_wording_are_chosen_by_it() -> None:
    assert isinstance(read_yaml(WEB_DIR / "site.yaml")["quellcode_oeffentlich"], bool)
    body = "a\n@offen b\n@zu c\n- d\n  @offen e\n  @zu f\n@zu - g\n"
    assert build.choose_variants(body, public=True) == "a\nb\n- d\n  e\n"
    assert build.choose_variants(body, public=False) == "a\nc\n- d\n  f\n- g\n"
    assert build.choose_variants("a @offen b", public=False) == "a @offen b"


def test_a_link_to_github_loses_its_link_and_keeps_its_text() -> None:
    page = (
        '<p><a href="https://github.com/o/r" rel="noopener">Repo</a> und '
        '<a rel="noopener" href="https://github.com/o/r/blob/main/x.md"><code>x.md</code></a> '
        'und <a href="https://www.bfs.admin.ch/">BFS</a> und <a href="seite.html">Seite</a></p>'
    )
    assert build.without_github_links(page) == (
        '<p>Repo und <code>x.md</code> und <a href="https://www.bfs.admin.ch/">BFS</a> '
        'und <a href="seite.html">Seite</a></p>'
    )


def test_while_the_source_code_is_not_public_no_page_links_to_github(
    built_private: Built,
) -> None:
    assert github_links(built_private) == {}
    texts = page_texts(built_private)
    assert len(texts) > 50
    assert not [path for path, text in texts.items() if "@offen" in text or "@zu " in text]
    # The catalog and the method report name their files, without a link.
    assert "Quelltext dieser Seite im Repo: docs/entscheidungen/" in texts["entscheide/index.html"]
    assert "Quelltext dieser Seite im Repo: docs/methodenbericht/" in texts["methode/grenzen.html"]


def test_while_the_source_code_is_not_public_the_pages_say_so_and_offer_contact_later(
    built_private: Built,
) -> None:
    texts = page_texts(built_private)
    for path, text in texts.items():
        assert CONTACT_CLOSED in text, path  # the foot of every page
    for path in ("index.html", "ueber.html"):
        assert SOURCE_SENTENCE in texts[path], path
    for path, text in texts.items():
        for sentence in OPEN_SENTENCES:
            assert sentence not in text, path
    assert f"Hinweise und Einwände über GitHub, {CLOSED_WORDING}" in texts["grenzen.html"]
    ueber = texts["ueber.html"]
    assert f"Fragen, Fehlermeldungen und Einwände über GitHub entgegen, {CLOSED_WORDING}" in ueber
    assert f"Hinweise auf Hürden über GitHub, {CLOSED_WORDING}" in ueber
    assert "Links zum Code auf GitHub" not in ueber
    # The texts for the scripts hold the wording for this setting only.
    catalogue = read_json(built_private.dist / "daten" / "texte.json")
    assert catalogue["fuss.kontakt"] == CONTACT_CLOSED
    assert catalogue["rechner.selbsttest_schlecht"].endswith(f"über GitHub, {CLOSED_WORDING}.")
    assert not set(build.CLOSED_TEXTS.values()) & set(catalogue)


def test_while_the_source_code_is_not_public_the_data_for_the_scripts_carry_the_switch(
    built_private: Built,
) -> None:
    assert read_json(built_private.dist / "daten" / "seite.json")["quellcode_oeffentlich"] is False


def test_the_scripts_that_build_links_to_the_repo_ask_the_switch_first() -> None:
    scripts = {path.name: path.read_text(encoding="utf-8") for path in SCRIPT_DIR.glob("*.js")}
    builders = [name for name, text in scripts.items() if "repo_url" in text]
    assert builders == ["kern.js"]
    helper = scripts["kern.js"].split("export function repoFile(")[1].split("\n}\n")[0]
    assert helper.index("quellcode_oeffentlich") < helper.index("repo_url")
    for name in ("annahmen.js", "szenarien.js"):  # the pages with files of the repo
        assert "repoFile(config," in scripts[name], name
        assert "href: `${config." not in scripts[name], name


def test_while_the_source_code_is_public_the_links_are_there_as_before(
    built_public: Built,
) -> None:
    config = read_yaml(WEB_DIR / "site.yaml")
    links = github_links(built_public)
    texts = page_texts(built_public)
    for path in texts:  # the foot of every page
        assert config["contact_url"] in links[path], path
        assert CONTACT_OPEN in texts[path] and CLOSED_WORDING not in texts[path], path
    assert config["repo_url"] in links["index.html"]
    assert {config["repo_url"], config["contact_url"], config["license_code_url"]} <= set(
        links["ueber.html"]
    )
    assert config["license_docs_url"] in links["ueber.html"]
    assert {config["limits_url"], config["disputes_url"], config["validation_url"]} <= set(
        links["grenzen.html"]
    )
    source = f"{config['repo_url']}/blob/main/docs/entscheidungen/"
    assert any(link.startswith(source) for link in links["entscheide/index.html"])
    assert any(link.startswith(config["repo_url"]) for link in links["methode/grenzen.html"])
    assert not [path for path, text in texts.items() if "@offen" in text or "@zu " in text]
    for sentence in OPEN_SENTENCES:
        assert sentence in texts["index.html"] + texts["ueber.html"]
    assert SOURCE_SENTENCE not in "".join(texts.values())


def test_while_the_source_code_is_public_the_data_for_the_scripts_carry_the_switch(
    built_public: Built,
) -> None:
    page = read_json(built_public.dist / "daten" / "seite.json")
    assert page["quellcode_oeffentlich"] is True
    assert page["repo_url"].startswith("https://github.com/")
    catalogue = read_json(built_public.dist / "daten" / "texte.json")
    assert catalogue["fuss.kontakt"] == CONTACT_OPEN
    assert catalogue["rechner.selbsttest_schlecht"].endswith("Bitte melden Sie das über GitHub.")
    assert not set(build.CLOSED_TEXTS.values()) & set(catalogue)
