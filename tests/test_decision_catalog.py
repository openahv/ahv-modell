"""The decision catalog in ``docs/entscheidungen/``: form, index, links and citations.

Every decision answers one question and has ten fields (catalog decision G-4.7). Parameters, scenario
files and tolerances cite decisions by code; every code must stand in the catalog (Q-1.4).
"""

from __future__ import annotations

import re
from pathlib import Path

import pytest

from ahv_model import paths
from ahv_model.decisions import (
    CATALOG_DIR,
    PARTS,
    Decision,
    anchor,
    code_of_source_id,
    codes_in,
    is_page,
    load_catalog,
    source_id,
    unknown_codes,
)
from ahv_model.scenarios import SENSITIVITY_FILE
from ahv_model.sources import SourceError, check_decision_sources, load_sources
from tests.helpers import write_yaml

ROOT = paths.REPO_ROOT
DIRECTORY = ROOT / CATALOG_DIR
PAGES = sorted(path for path in DIRECTORY.glob("*.md") if is_page(path))
INDEX = DIRECTORY / "README.md"
REGISTER = DIRECTORY / "gepruefte-punkte.md"
TEMPLATE = DIRECTORY / "vorlage.md"

FIELDS = (
    "Frage",
    "Entscheid",
    "Begründung",
    "Quellen",
    "Verworfene Alternativen",
    "Wirkung",
    "Im Modell",
    "Regler",
    "Geprüft",
    "Festgelegt von",
)
"""The fields of every decision, in this order."""

SET_BY = ("der KI (Claude).", "dem Projekt OpenAHV.")
"""The two values of the field «Festgelegt von»."""

FORBIDDEN = {
    "alte Entscheidnummer": re.compile(r"Entscheid(?:e|s|en)?\s+00\d\d|\b00\d\d-[a-z]"),
    "alte Fundstelle des Leitstands": re.compile(r"\bLS-[A-Z0-9]"),
    "Nachtrag": re.compile(r"\bNachtr[aä]g"),
    "geändert am": re.compile(r"geändert am", re.IGNORECASE),
    "Rolle der Arbeitsweise": re.compile(r"Leitstand|Auftraggeber|bauende Sitzung|Werkstatt"),
    "Pull Request oder Issue": re.compile(r"\bPR\s*#|#\d{1,3}\b|Pull Request #|Issue #"),
    "Arbeitsschritt": re.compile(r"\bSchritt \d|\bAuftrag \d\d"),
    "Anfrage an Behörden": re.compile(
        r"nachgefragt|Nachfrage beim|angefragt|Anfrage an|Anfrage nach"
    ),
}
"""What no page of the catalog, the index, the register or the template says."""

FORBIDDEN_IN_DECISIONS = {
    "Prüfrunde": re.compile(r"Prüfrunde"),
    "Befund": re.compile(r"Befund"),
    "neu hergeleitet": re.compile(r"neu hergeleitet"),
    "Nachprüfung": re.compile(r"Nachprüfung"),
    "Unterchat": re.compile(r"Unterchat"),
}
"""Words of the way it was built that the decisions, the index and the template never use. The
register may name earlier findings («Befund»): collecting them is its purpose."""

LINK = re.compile(r"\[([^\]]+)\]\(([^)#\s]*)(?:#([^)\s]+))?\)")
DECISION_LINK_TEXT = re.compile(r"^Entscheid ([GQABCDLV]-\d+\.\d+) \((.+)\)$")
INDEX_ROW = re.compile(
    r"(?m)^\| \[([GQABCDLV]-\d+\.\d+)\]\(([^)#]+)#([^)]+)\) \| ([^|]+?) \| (.+?) \| ([^|]+?) \|$"
)
"""A row of the index: code linked to its page and anchor, then the title."""


@pytest.fixture(scope="module")
def catalog() -> dict[str, Decision]:
    decisions, problems = load_catalog(ROOT)
    assert problems == []
    return decisions


def sections(path: Path) -> list[tuple[str, str]]:
    """The decisions of a page as (code, text from the heading to the next heading)."""
    text = path.read_text(encoding="utf-8")
    parts = re.split(r"(?m)^## (\S+) .*$", text)
    return [(parts[i], parts[i + 1]) for i in range(1, len(parts), 2)]


# --- form of the pages ---------------------------------------------------------------------------


def test_every_part_has_pages(catalog: dict[str, Decision]) -> None:
    assert {code[0] for code in catalog} == set(PARTS)
    assert PAGES


def test_pages_have_title_and_part(catalog: dict[str, Decision]) -> None:
    for path in PAGES:
        lines = path.read_text(encoding="utf-8").splitlines()
        topic = path.name.split("-", 2)[:2]
        assert lines[0].startswith(f"# {topic[0]}-{topic[1]} "), path.name
        assert any(line.startswith("Teil von [") for line in lines[:4]), path.name


@pytest.mark.parametrize("path", PAGES, ids=lambda p: p.name)
def test_every_decision_has_all_fields_in_order(path: Path) -> None:
    for code, text in sections(path):
        positions = []
        for field in FIELDS:
            marker = f"**{field}:**"
            assert text.count(marker) == 1, f"{code}: Feld «{field}» fehlt oder steht doppelt"
            positions.append(text.index(marker))
        assert positions == sorted(positions), f"{code}: Felder nicht in der Reihenfolge"
        for field, start, end in zip(FIELDS, positions, [*positions[1:], len(text)], strict=True):
            content = text[start + len(f"**{field}:**") : end].strip()
            assert content, f"{code}: Feld «{field}» ist leer"


@pytest.mark.parametrize("path", PAGES, ids=lambda p: p.name)
def test_set_by_has_one_of_two_values(path: Path) -> None:
    for code, text in sections(path):
        value = text.split("**Festgelegt von:**", 1)[1].strip()
        assert value.startswith(SET_BY), f"{code}: «Festgelegt von: {value[:40]}…»"


@pytest.mark.parametrize("path", PAGES, ids=lambda p: p.name)
def test_lead_sentence_is_short(path: Path) -> None:
    """The field «Entscheid» starts with one lead sentence of at most about 250 characters (270)."""
    for code, text in sections(path):
        lead = text.split("**Entscheid:**", 1)[1].strip().split("\n\n", 1)[0]
        assert len(" ".join(lead.split())) <= 270, f"{code}: Leitsatz zu lang"


def test_parts_q_to_v_are_set_by_the_ai(catalog: dict[str, Decision]) -> None:
    """Groups Q to V are set by the AI; only part G has decisions of the project."""
    for path in PAGES:
        for code, text in sections(path):
            if code[0] != "G":
                value = text.split("**Festgelegt von:**", 1)[1].strip()
                assert value.startswith("der KI (Claude)."), code


# --- nothing from the way it was built -----------------------------------------------------------


@pytest.mark.parametrize("path", [*PAGES, INDEX, REGISTER, TEMPLATE], ids=lambda p: p.name)
@pytest.mark.parametrize("what", sorted(FORBIDDEN))
def test_no_traces_of_the_way_it_was_built(path: Path, what: str) -> None:
    text = path.read_text(encoding="utf-8")
    found = FORBIDDEN[what].findall(text)
    assert not found, f"{path.name}: {what}: {found[:3]}"


@pytest.mark.parametrize("path", [*PAGES, INDEX, TEMPLATE], ids=lambda p: p.name)
@pytest.mark.parametrize("what", sorted(FORBIDDEN_IN_DECISIONS))
def test_no_words_of_the_way_it_was_built_in_decisions(path: Path, what: str) -> None:
    found = FORBIDDEN_IN_DECISIONS[what].findall(path.read_text(encoding="utf-8"))
    assert not found, f"{path.name}: {what}"


# --- links and codes -----------------------------------------------------------------------------


@pytest.mark.parametrize("path", [*PAGES, INDEX, REGISTER], ids=lambda p: p.name)
def test_links_to_decisions_resolve(path: Path, catalog: dict[str, Decision]) -> None:
    """A link to a decision names its code and title and points to its page and anchor."""
    text = path.read_text(encoding="utf-8")
    pages = {Path(d.page).name for d in catalog.values()}
    for label, target, fragment in LINK.findall(text):
        if target not in pages and not (target == "" and fragment):
            continue
        name = target or path.name
        match = DECISION_LINK_TEXT.match(label)
        if match is None:
            if fragment and re.fullmatch(r"[a-z]-\d+-\d+", fragment):
                code = next((c for c in catalog if anchor(c) == fragment), None)
                assert code is not None, f"{path.name}: Anker «{fragment}» unbekannt"
                assert Path(catalog[code].page).name == name, f"{path.name}: {label}"
            continue
        code, title = match.groups()
        assert code in catalog, f"{path.name}: {code} steht nicht im Katalog"
        assert title == catalog[code].title, f"{path.name}: Titel von {code}: «{title}»"
        assert name == Path(catalog[code].page).name, f"{path.name}: Seite von {code}"
        assert fragment == anchor(code), f"{path.name}: Anker von {code}"


@pytest.mark.parametrize("path", [*PAGES, INDEX, REGISTER], ids=lambda p: p.name)
def test_every_code_stands_in_the_catalog(path: Path, catalog: dict[str, Decision]) -> None:
    unknown = sorted(set(codes_in(path.read_text(encoding="utf-8"))) - set(catalog))
    assert unknown == [], f"{path.name}: {unknown}"


def test_index_has_one_row_per_decision(catalog: dict[str, Decision]) -> None:
    rows = INDEX_ROW.findall(INDEX.read_text(encoding="utf-8"))
    codes = [row[0] for row in rows]
    assert sorted(codes) == sorted(catalog), "Index und Seiten nennen verschiedene Entscheide"
    assert len(codes) == len(set(codes))
    fields = {}
    for path in PAGES:
        for code, text in sections(path):
            question = text.split("**Frage:**", 1)[1].split("**Entscheid:**", 1)[0]
            set_by = text.split("**Festgelegt von:**", 1)[1].strip()
            who = "KI (Claude)" if set_by.startswith("der KI") else "Projekt OpenAHV"
            fields[code] = (" ".join(question.split()), who)
    for code, page, fragment, title, question, who in rows:
        assert page == Path(catalog[code].page).name, code
        assert fragment == anchor(code), code
        assert title == catalog[code].title, code
        assert question.replace("\\|", "|") == fields[code][0], f"{code}: Frage im Index"
        assert who == fields[code][1], f"{code}: «Festgelegt von» im Index"


def test_register_rows_name_a_decision(catalog: dict[str, Decision]) -> None:
    """Every row of the register «Geprüft und bewusst so belassen» names its decision."""
    rows = [
        line
        for line in REGISTER.read_text(encoding="utf-8").splitlines()
        if re.match(r"^\| [GQABCDLV]\d+ · ", line)
    ]
    assert rows
    for row in rows:
        cells = row.strip().strip("|").split(" | ")
        assert len(cells) == 3, row[:60]
        assert any(code in catalog for code in codes_in(cells[2])), row[:60]


# --- citations in sources, parameters, scenario files and tolerances -----------------------------


def test_decision_sources_match_the_catalog(catalog: dict[str, Decision]) -> None:
    sources = load_sources(paths.SOURCES_FILE)
    assert check_decision_sources(sources, catalog) == []
    decision_ids = [i for i, s in sources.sources.items() if s.kind == "decision" and not s.example]
    assert decision_ids
    assert all(code_of_source_id(i) for i in decision_ids)


def test_pages_link_the_list_of_terms() -> None:
    """Every topic page, the register and the key results link to «Begriffe und Abkürzungen»."""
    assert '<a id="begriffe"></a>' in INDEX.read_text(encoding="utf-8")
    for path in [*PAGES, REGISTER, DIRECTORY / "kernzahlen.md"]:
        assert "(README.md#begriffe)" in path.read_text(encoding="utf-8"), path.name


def test_links_to_the_key_results_resolve() -> None:
    """Every link to «Kernzahlen der Läufe» points to a section of that page."""
    sections_of_page = set(
        re.findall(r"(?m)^### (\S+)$", (DIRECTORY / "kernzahlen.md").read_text(encoding="utf-8"))
    )
    for path in [*PAGES, INDEX, REGISTER]:
        for fragment in re.findall(
            r"\]\(kernzahlen\.md#([^)\s]+)\)", path.read_text(encoding="utf-8")
        ):
            assert fragment in sections_of_page, f"{path.name}: kernzahlen.md#{fragment}"


def test_codes_in_sources_validation_and_processed_data_stand_in_the_catalog(
    catalog: dict[str, Decision],
) -> None:
    """Texts outside the parameter files that name a decision: sources, test plans, location texts."""
    files = [
        paths.SOURCES_FILE,
        *sorted((ROOT / "validation").glob("*.yaml")),
        *sorted((ROOT / "data" / "processed").rglob("*.csv")),
    ]
    assert unknown_codes(files, catalog, ROOT) == []


def test_a_citation_names_the_code_of_its_source() -> None:
    """``{id: entscheid_b_1_3, at: "Entscheid B-1.3"}``: the location names the same decision."""
    citation = re.compile(r"\{id: (entscheid_\w+), at: \"([^\"]*)\"")
    for path in [
        paths.BASE_PARAMETERS_FILE,
        SENSITIVITY_FILE,
        *sorted(paths.SCENARIOS_DIR.glob("*.yaml")),
    ]:
        for source, at in citation.findall(path.read_text(encoding="utf-8")):
            code = code_of_source_id(source)
            assert code is not None and codes_in(at) == [code], f"{path.name}: {source}, «{at}»"


def test_codes_in_parameter_files_stand_in_the_catalog(catalog: dict[str, Decision]) -> None:
    files = [
        paths.BASE_PARAMETERS_FILE,
        SENSITIVITY_FILE,
        *sorted(paths.SCENARIOS_DIR.glob("*.yaml")),
        paths.TOLERANCES_FILE,
    ]
    assert unknown_codes(files, catalog, ROOT) == []


def test_parameter_files_name_no_old_decision() -> None:
    old = re.compile(r"Entscheid(?:e|s|en)?\s+00\d\d|entscheid_00\d\d|entscheidungen/00\d\d")
    for path in [
        paths.BASE_PARAMETERS_FILE,
        SENSITIVITY_FILE,
        *sorted(paths.SCENARIOS_DIR.glob("*.yaml")),
        paths.TOLERANCES_FILE,
        paths.SOURCES_FILE,
    ]:
        found = old.findall(path.read_text(encoding="utf-8"))
        assert not found, f"{path.name}: {found[:3]}"


# --- the helpers of the catalog ------------------------------------------------------------------


def test_anchor_and_source_id_of_a_code() -> None:
    assert anchor("C-2.1") == "c-2-1"
    assert anchor("Q-2.10") == "q-2-10"
    assert source_id("C-2.1") == "entscheid_c_2_1"
    assert code_of_source_id("entscheid_q_2_10") == "Q-2.10"
    assert code_of_source_id("entscheid_0016_leistungen") is None
    assert codes_in("Entscheide C-2.1 und D-4.6; nicht X-1.1") == ["C-2.1", "D-4.6"]


def test_unknown_codes_are_reported(tmp_path: Path) -> None:
    page = "docs/entscheidungen/C-2-test.md"
    catalog = {"C-2.1": Decision(code="C-2.1", title="Treiber", page=page)}
    cited = tmp_path / "base.yaml"
    cited.write_text("rationale: Entscheid C-2.1 und Entscheid C-2.9\n", encoding="utf-8")
    assert unknown_codes([cited], catalog, tmp_path) == [
        "  - base.yaml: Entscheid C-2.9 steht nicht im Katalog (docs/entscheidungen/)"
    ]


def test_decision_sources_that_do_not_match_the_catalog_are_reported(tmp_path: Path) -> None:
    page = "docs/entscheidungen/C-2-test.md"
    catalog = {"C-2.1": Decision(code="C-2.1", title="Treiber", page=page)}
    entries = {
        "entscheid_c_2_1": {"title": "Entscheid C-2.1: Anders", "file": page},
        "entscheid_c_2_9": {"title": "Entscheid C-2.9: Fehlt", "file": page},
        "entscheid_frei": {"title": "Entscheid", "file": page},
        "entscheid_c_2_2": {
            "title": "Entscheid C-2.2: Treiber",
            "file": "docs/entscheidungen/C-2-x.md",
        },
    }
    content = {
        "schema_version": 1,
        "official_publishers": {"BFS": ["bfs.admin.ch"]},
        "sources": {
            key: {"publisher": "OpenAHV", "kind": "decision", **value}
            for key, value in entries.items()
        },
    }
    registry = load_sources(write_yaml(tmp_path / "sources.yaml", content))
    problems = "\n".join(check_decision_sources(registry, catalog))
    assert "Titel muss «Entscheid C-2.1: Treiber» heissen" in problems
    assert "Entscheid C-2.9 steht nicht im Katalog" in problems
    assert "«entscheid_frei»" in problems
    assert "Entscheid C-2.2 steht nicht im Katalog" in problems


def test_a_decision_source_with_an_old_file_name_is_refused(tmp_path: Path) -> None:
    entry = {
        "title": "Entscheid 0016",
        "publisher": "OpenAHV",
        "kind": "decision",
        "file": "docs/entscheidungen/0016-leistungen.md",
    }
    content = {
        "schema_version": 1,
        "official_publishers": {"BFS": ["bfs.admin.ch"]},
        "sources": {"alt": entry},
    }
    with pytest.raises(SourceError, match="Seite seines Überthemas"):
        load_sources(write_yaml(tmp_path / "sources.yaml", content))


def test_a_page_without_anchor_is_reported(tmp_path: Path) -> None:
    page = tmp_path / CATALOG_DIR / "C-9-test.md"
    page.parent.mkdir(parents=True)
    page.write_text("# C-9 Test\n\n## C-9.1 Ohne Anker\n\n## C-9.3 Lücke\n", encoding="utf-8")
    decisions, problems = load_catalog(tmp_path)
    assert set(decisions) == {"C-9.1", "C-9.3"}
    assert any("fehlt der Anker" in p for p in problems)
    assert any("C-9.2 folgen müsste" in p for p in problems)
