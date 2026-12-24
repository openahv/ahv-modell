"""Where every number of the website comes from: the four origins of the years of a chart (observed,
model with official assumptions, model with official population only, model continued), the names
of the lines of the model, the infobox «Womit das Modell weiterrechnet» and the box «Woher die Zahlen
stammen». Years and values come from the export, never from the scripts (decisions L-1.5, Q-2.6)."""

# The fixtures of test_web_site.py (the site is built once per module) are imported by name; a test
# names them as an argument, which ruff reads as a redefinition of the import.
# ruff: noqa: F811

import json
import re
import shutil
import subprocess
from html import unescape
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from ahv_model import web_export
from ahv_model.yaml_io import read_yaml
from tests.test_web_site import (  # noqa: F401
    CONTINUATION_FILE,
    JS_DIR,
    ZONES,
    Built,
    PageParser,
    build,
    built,
    pages,
    read_json,
)

PAGES_WITH_BOX = ["index.html", "rechner.html", "szenarien.html", "annahmen.html", "grenzen.html"]
"""Pages that explain the four origins in the box «Woher die Zahlen stammen»."""
CHART_SCRIPTS = ["abbildungen.js", "rechner.js", "szenarien.js"]
TAG = re.compile(r"<[^>]+>")


@pytest.fixture(scope="module")
def laeufe(built: Built) -> dict[str, Any]:
    return read_json(built.dist / "daten" / "laeufe.json")


@pytest.fixture(scope="module")
def annahmen(built: Built) -> dict[str, Any]:
    return read_json(built.dist / "daten" / "annahmen.json")


@pytest.fixture(scope="module")
def texts(built: Built) -> dict[str, str]:
    return read_json(built.dist / "daten" / "texte.json")


@pytest.fixture(scope="module")
def horizons() -> dict[str, int]:
    """The official horizons of the parameter file: economy (BSV) and population (BFS)."""
    parameters = web_export.inputs().parameter_set.parameters
    economy = parameters["inflation"].horizon
    population = parameters["total_fertility_rate"].horizon
    assert economy is not None and population is not None
    return {"economy": economy, "population": population}


# --------------------------------------------------------------------------------------
# The zones of the years, run with node
# --------------------------------------------------------------------------------------

ZONE_SCRIPT = """
import { readFileSync } from "node:fs";
const [moduleUrl, casesFile] = process.argv.slice(2);
const h = await import(moduleUrl);
const cases = JSON.parse(readFileSync(casesFile, "utf8"));
const model = cases.model;
const all = h.yearZones(model, cases.first, model.last_year);
process.stdout.write(JSON.stringify({
  kinds: h.KINDS,
  zones: cases.ranges.map(([from, to]) => h.yearZones(model, from, to)),
  origins: cases.years.map((year) => h.originOf(model, year)),
  zoneOf: cases.years.map((year) => h.zoneOf(all, year)?.kind ?? null),
  zoneYears: h.KINDS.map((kind) => h.zoneYears(model, kind)),
  groups: cases.ends.map((to) => h.continuationGroups(model, to).map((group) => group.id)),
  values: cases.values.map((values) => h.scenarioValues(values, model.official)),
}));
"""


@pytest.fixture(scope="module")
def node_answer(
    laeufe: dict[str, Any], horizons: dict[str, int], tmp_path_factory: pytest.TempPathFactory
) -> dict[str, Any]:
    """What ``herkunft.js`` answers in node for the model of the built site (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    source = (JS_DIR / "herkunft.js").read_text(encoding="utf-8")
    assert not re.search(r"^import\b", source, re.M), "herkunft.js must stand alone for this test"
    folder = tmp_path_factory.mktemp("herkunft")
    module = folder / "herkunft.mjs"
    module.write_text(source, encoding="utf-8")
    script = folder / "zones.mjs"
    script.write_text(ZONE_SCRIPT, encoding="utf-8")
    model = laeufe["model"]
    economy, population = horizons["economy"], horizons["population"]
    cases = {
        "model": model,
        "first": model["first_observed_year"],
        "ranges": [
            [model["first_observed_year"], model["last_year"]],
            [model["base_year"], population + 15],
            [model["base_year"], economy],
            [economy + 3, population - 2],
        ],
        "years": [model["base_year"], economy, economy + 1, population, population + 1],
        "ends": [economy, economy + 1, population, population + 1],
        "values": [{"base": 1.42, "low": 1.26, "high": 1.57}, {"base": 1.05}],
    }
    path = folder / "cases.json"
    path.write_text(json.dumps(cases), encoding="utf-8")
    done = subprocess.run(
        [node, str(script), module.as_uri(), str(path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def zone(kind: str, start: int, end: int) -> dict[str, Any]:
    return {"kind": kind, "from": start, "to": end}


def test_the_horizons_of_the_export_are_those_of_the_parameter_file(
    laeufe: dict[str, Any], horizons: dict[str, int]
) -> None:
    assert laeufe["model"]["horizons"] == [horizons["economy"], horizons["population"]]


def test_the_four_origins_are_those_the_tests_and_texts_know(node_answer: dict[str, Any]) -> None:
    assert node_answer["kinds"] == ZONES


def test_the_zones_of_a_period_follow_the_horizons(
    node_answer: dict[str, Any], laeufe: dict[str, Any], horizons: dict[str, int]
) -> None:
    model = laeufe["model"]
    base, last = model["base_year"], model["last_year"]
    economy, population = horizons["economy"], horizons["population"]
    assert node_answer["zones"] == [
        [
            zone("beobachtet", model["first_observed_year"], base),
            zone("amtlich", base + 1, economy),
            zone("gemischt", economy + 1, population),
            zone("fortgeschrieben", population + 1, last),
        ],
        # a period that starts in the base year: the lines of the model start there
        [
            zone("amtlich", base, economy),
            zone("gemischt", economy + 1, population),
            zone("fortgeschrieben", population + 1, population + 15),
        ],
        [zone("amtlich", base, economy)],
        [zone("gemischt", economy + 3, population - 2)],
    ]


def test_every_year_has_the_origin_of_its_zone(
    node_answer: dict[str, Any], horizons: dict[str, int]
) -> None:
    expected = ["beobachtet", "amtlich", "gemischt", "gemischt", "fortgeschrieben"]
    assert node_answer["origins"] == expected
    assert node_answer["zoneOf"] == expected
    economy, population = horizons["economy"], horizons["population"]
    years = [(entry["von"], entry["bis"]) for entry in node_answer["zoneYears"]]
    assert years[1:] == [
        (years[0][1] + 1, economy),
        (economy + 1, population),
        (population + 1, years[3][1]),
    ]


def test_the_infobox_appears_once_a_period_ends_after_a_horizon(
    node_answer: dict[str, Any],
) -> None:
    assert node_answer["groups"] == [
        [],
        ["wirtschaft"],
        ["wirtschaft"],
        ["wirtschaft", "bevoelkerung"],
    ]


def test_a_value_per_scenario_only_where_the_scenarios_differ(node_answer: dict[str, Any]) -> None:
    assert node_answer["values"] == [
        [["base", 1.42], ["low", 1.26], ["high", 1.57]],
        [[None, 1.05]],
    ]


# --------------------------------------------------------------------------------------
# The infobox «Womit das Modell weiterrechnet»
# --------------------------------------------------------------------------------------


def test_the_infobox_holds_the_values_of_the_parameter_file(
    laeufe: dict[str, Any], annahmen: dict[str, Any], horizons: dict[str, int]
) -> None:
    box = laeufe["model"]["continuation"]
    parameters = annahmen["parameters"]
    by_group = {group["id"]: group for group in box["groups"]}
    assert by_group["bevoelkerung"]["horizon"] == horizons["population"]
    assert by_group["wirtschaft"]["horizon"] == horizons["economy"]
    for group in box["groups"]:
        assert group["from"] == group["horizon"] + 1
        for item in group["items"]:
            entry = parameters[item["id"]]
            assert entry["kind"] != "official" and entry["slider"] is not None, item["id"]
            expected = {key: entry[key] for key in ("label", "unit", "values", "decisions")}
            assert {key: item[key] for key in expected} == expected, item["id"]


def test_the_infobox_holds_what_continues_each_official_series_the_task_names(
    laeufe: dict[str, Any], annahmen: dict[str, Any]
) -> None:
    """Births, migration, sex ratio, wages, prices, structural factor, return: their continuation."""
    parameters = annahmen["parameters"]
    shown = {
        item["id"] for group in laeufe["model"]["continuation"]["groups"] for item in group["items"]
    }
    official = [
        "total_fertility_rate",
        "immigration",
        "emigration",
        "sex_ratio_at_birth",
        "real_wage_growth",
        "inflation",
        "structural_factor_men",
        "structural_factor_women",
        "fund_real_return",
    ]
    for parameter_id in official:
        assert parameters[parameter_id]["continued_by"] in shown, parameter_id
    # mortality after its window, and the rules for VAT and other revenue after the BSV horizon
    rules = {"A-3.6", "D-1.5", "D-1.6"}
    named = {
        code
        for group in laeufe["model"]["continuation"]["groups"]
        for item in group["items"]
        for code in item["decisions"]
    }
    assert rules <= named


def test_every_decision_of_the_infobox_leads_to_its_anchor_in_the_catalog(
    laeufe: dict[str, Any], built: Built
) -> None:
    box = laeufe["model"]["continuation"]
    codes = set(box["decisions"]) | {
        code for group in box["groups"] for item in group["items"] for code in item["decisions"]
    }
    codes |= {code for group in box["groups"] for code in group["decisions"]}
    assert (
        "A-3.3" in codes
    )  # life expectancy 2056 to 2075 from a table of the BFS, as an assumption
    assert set(box["links"]) == codes
    for code, link in box["links"].items():
        file, _, anchor = link.partition("#")
        page = PageParser((built.dist / file).read_text(encoding="utf-8"))
        assert anchor in page.ids, code


def test_the_build_refuses_an_infobox_entry_that_is_no_assumption_with_one_value(
    annahmen: dict[str, Any], tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data = {"parameters": annahmen["parameters"], "decisions": annahmen["decisions"]}
    config = read_yaml(CONTINUATION_FILE)
    for wrong in ("total_fertility_rate", "life_expectancy_at_birth_men_after_2055"):
        changed = {**config, "groups": [{**config["groups"][0], "parameter": [wrong]}]}
        path = tmp_path / f"{wrong}.yaml"
        path.write_text(json.dumps(changed), encoding="utf-8")  # JSON is YAML
        monkeypatch.setattr(build, "CONTINUATION_FILE", path)
        with pytest.raises(build.BuildError, match=wrong):
            build.continuation(data)


# --------------------------------------------------------------------------------------
# Names of the lines, the zones and the pointer
# --------------------------------------------------------------------------------------


def test_the_lines_of_the_model_are_named_as_computed_by_the_model(texts: dict[str, str]) -> None:
    """No line of the model carries only the name of a BFS scenario (the BFS publishes until 2055).

    The name of the scenario stays in every name of its line, as decision L-1.1 wants it.
    """
    for run_id in ("base", "low", "high"):
        scenario = texts[f"lauf.{run_id}"]
        assert texts[f"linie.{run_id}"] == f"Rechnung OpenAHV, Szenario «{scenario}»", run_id
        assert texts[f"linie.{run_id}.kurz"] == f"OpenAHV: {scenario}", run_id
    for key in ("linie.eigen", "linie.parametersatz", "grafik.reihe_modell"):
        assert "Rechnung OpenAHV" in texts[key], key
    assert "veröffentlicht" in texts["lauf.bsv"] and "veröffentlicht" in texts["grafik.tipp_bsv"]
    for name in CHART_SCRIPTS:
        source = (JS_DIR / name).read_text(encoding="utf-8")
        # the line of a scenario in a chart is built by modelLine(), its key figures say «linie»
        assert "modelLine(" in source, name
        assert not re.search(r"cls: \"referenz\"[^}]*\blabel: t\(`lauf\.", source), name
        assert not re.search(r"\{ label: t\(`lauf\.\$\{[^}]*\}`\), column:", source), name


def test_the_zones_say_where_the_years_come_from_and_that_continued_is_no_forecast(
    texts: dict[str, str],
) -> None:
    assert "{bis}" in texts["zone.beobachtet"]
    for kind in ("amtlich", "gemischt"):
        assert "{von}" in texts[f"zone.{kind}"] and "{bis}" in texts[f"zone.{kind}"]
        assert "BFS" in texts[f"zone.{kind}"] and "BFS" in texts[f"zone.{kind}.kurz"]
    assert "direkt" in texts["zone.amtlich"]  # taken over from the offices, not computed by them
    assert "{von}" in texts["zone.fortgeschrieben"]
    assert "keine Prognose" in texts["zone.fortgeschrieben"]
    for kind in ("gemischt", "fortgeschrieben"):
        assert "eigene Annahmen" in texts[f"zone.{kind}"] and "eigene" in texts[f"zone.{kind}.kurz"]
    for kind in ZONES[1:]:
        # the pointer says who computed the number of the year: OpenAHV, not an office
        assert texts[f"zone.{kind}.tipp"].startswith("Rechnung OpenAHV"), kind
        assert "{jahr}" in texts[f"woher.zone.{kind}"]
    # No year stands in a text of a zone: it comes from the horizons of the export.
    for key, value in texts.items():
        if key.startswith(("zone.", "woher.zone.", "weiterrechnen.")):
            assert not re.search(r"\b(19|20|21)\d\d\b", value), key


def test_the_charts_mark_the_zones_and_the_pointer_names_them() -> None:
    chart = (JS_DIR / "grafik.js").read_text(encoding="utf-8")
    assert "g-band-${zone.kind}" in chart and "g-zone-${zone.kind}" in chart
    assert "zoneOf(zones, year)" in chart  # the pointer
    assert "legende-herkunft" in chart  # the legend of the years
    assert "config.reading" in chart  # the reading line under the title
    for name in CHART_SCRIPTS:
        source = (JS_DIR / name).read_text(encoding="utf-8")
        assert "zones(von, bis)" in source and "continuationBox(" in source, name
        assert "reading: readingText(bis)" in source, name
        assert "zones(von)" not in source, name


def test_the_reading_line_says_who_computes_the_lines_and_until_when_offices_assume(
    texts: dict[str, str],
) -> None:
    line = texts["grafik.lesehilfe"]
    assert "OpenAHV" in line and "nicht veröffentlicht" in line and "direkt" in line
    assert "{bsv}" in line and "{bsv_folge}" in line and "{bfs_folge}" in line
    assert "eigene Annahmen" in line
    # the colours of the band, so the line can be read with the chart
    assert all(colour in line for colour in ("blau", "gestreift", "orange"))
    assert not re.search(r"\b(19|20|21)\d\d\b", line)


# --------------------------------------------------------------------------------------
# The box «Woher die Zahlen stammen»
# --------------------------------------------------------------------------------------


def box_text(page: PageParser) -> str:
    start = page.text.index('<aside class="herkunft"')
    return unescape(TAG.sub("", page.text[start : page.text.index("</aside>", start)]))


def test_the_box_stands_once_on_every_page_that_explains_the_origins(
    pages: dict[str, PageParser], laeufe: dict[str, Any], horizons: dict[str, int]
) -> None:
    model = laeufe["model"]
    for name in PAGES_WITH_BOX:
        page = pages[name]
        assert page.text.count('id="herkunft"') == 1, name
        text = box_text(page)
        titles = (
            "Beobachtet",
            "Von Ämtern veröffentlicht",
            "Rechnung OpenAHV mit Annahmen der Ämter",
            "Rechnung OpenAHV nur mit eigenen Annahmen",
        )
        for title in titles:
            assert title in text, (name, title)
        assert "nicht veröffentlicht" in text, name
        for year in (
            model["first_observed_year"],
            model["base_year"],
            model["first_projection_year"],
            model["last_year_of_bsv_comparison"],
            horizons["economy"],
            horizons["economy"] + 1,
            horizons["population"],
            horizons["population"] + 1,
        ):
            assert str(year) in text, (name, year)
        assert "keine Prognose" in text and "[[" not in text
    # every page links to the box from its band (the link check finds the anchor)
    assert all('index.html#herkunft"' in page.text for page in pages.values())


def test_the_box_is_the_same_whether_the_source_code_is_public_or_not() -> None:
    texts = {
        public: build.origins_block(
            SimpleNamespace(language="de", config={"quellcode_oeffentlich": public})
        )
        for public in (True, False)
    }
    assert texts[True] == texts[False]
    assert "github.com" not in texts[False]
    assert texts[False].startswith('<aside class="herkunft"') and "\n\n" not in texts[False]


def test_the_built_site_has_the_switch_of_the_source_code_on(built: Built) -> None:
    """The tests of this module run on the site as it goes online: the repo is public."""
    seite = read_json(built.dist / "daten" / "seite.json")
    assert seite.pop("quellcode_oeffentlich") is True
    # What only the platform needs stays out, so that nothing changes while it is off.
    assert all(address.startswith(seite["repo_url"]) for address in seite.values()), seite
