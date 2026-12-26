"""The charts of facts of the platform: official figures, descriptions, pages (``web/fakten/``).

* Every value of the tables in ``web/fakten/werte/`` stands in the original of the office. The test
  reads the first, the last and three random values of every quantity again, at the place the table
  names. Originals of the BSV lie only on this computer, their tests are skipped elsewhere.
* A description that says something its numbers do not say stops the build.
* The pages, pictures and files hold everything a reader needs, also without the page around them.
"""

from __future__ import annotations

import csv
import html
import importlib.util
import io
import json
import random
import re
import shutil
import sys
from collections import Counter
from collections.abc import Callable
from dataclasses import replace
from functools import cache
from html import escape
from pathlib import Path
from typing import Any

import pytest
from pypdf import PdfReader

import tests.test_web_plattform as rahmen
from ahv_model import chart_sources, paths
from ahv_model.chart_sources import CHARTS_DIR, folder_of, load_chart_sources, load_charts_only
from ahv_model.excel import open_workbook
from ahv_model.px import PxTable, read_px
from ahv_model.reference import ReferenceValueError, check_reference_dir, load_reference
from ahv_model.sources import check_files, load_sources
from ahv_model.yaml_io import read_yaml
from tests.test_plattform_fragen_suche import run_node, stellen, suchindex

FAKTEN = paths.REPO_ROOT / "web" / "fakten"
TEXTS = paths.REPO_ROOT / "web" / "texts" / "de" / "plattform"


def load(name: str, path: Path) -> Any:
    """A script as a module (``web/`` and ``scripts/`` are folders of scripts, no packages)."""
    spec = importlib.util.spec_from_file_location(name, path)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


bauen = load("fakten_bauen", FAKTEN / "bauen.py")
pruefwert = sys.modules["fakten_pruefwert"]
daten: Any = sys.modules["fakten_daten"]
werte = load("fakten_werte", paths.REPO_ROOT / "scripts" / "fakten_werte.py")
FactError = daten.FactError
FRAME: str = bauen.plattform().FRAME_PAGE
REGISTRY = load_chart_sources()
TABLES = sorted(path.stem for path in (FAKTEN / "werte").glob("*.csv"))
NAMES = sorted({path.stem for path in FAKTEN.glob("*.yaml")} - daten.SHARED)


# --- The tables and the originals -------------------------------------------------------------


def test_the_tables_have_the_format_of_the_reference_values() -> None:
    """Every value names an official source and the place it stands in."""
    problems, files, values = check_reference_dir(FAKTEN / "werte", REGISTRY)
    older = re.compile(
        r"Spalte «year»: «1[89]\d\d»|bevoelkerung_lang.csv: ?… und|… und \d+ weitere"
    )
    assert [one for one in problems if not older.search(one)] == [], "Reihen ab 1860 sind erlaubt"
    assert files == len(TABLES) == len(werte.TABLES)
    assert values > 2000


def test_sources_only_charts_use_are_kept_like_those_of_the_model() -> None:
    """Files, checksums and folders are right, git has no file that must not be passed on."""
    only = load_charts_only()
    problems, _ = check_files(only, CHARTS_DIR)
    assert problems == []
    assert only.sources and set(only.sources) <= set(daten.load_source_texts().texts)
    assert not set(only.sources) & set(load_sources(paths.SOURCES_FILE).sources)


def test_a_missing_original_says_how_to_get_it(monkeypatch: pytest.MonkeyPatch) -> None:
    """Also for a source only charts use, which ``ahv update-data`` does not know."""
    source = "bsv_beitragssaetze_seit_1948"
    monkeypatch.setattr(chart_sources, "CHARTS_DIR", paths.REPO_ROOT / "gibt-es-nicht")
    with pytest.raises(ReferenceValueError, match="öffnen und die Datei unter dem Pfad"):
        chart_sources.raw_file(REGISTRY, source, paths.REPO_ROOT)
    model = "bfs_szenarien_2025_einzelalter"
    assert chart_sources.raw_file(REGISTRY, model, paths.REPO_ROOT).is_file()


@cache
def original(source: str) -> Any:
    """The original file of a source, opened once. Only files of the BSV may be missing (Q-1.6)."""
    file = REGISTRY[source].file
    assert file is not None
    path = folder_of(source) / file
    if not path.is_file():
        assert file.startswith("data/raw-local/"), f"das Original «{source}» gehört ins Repo"
        pytest.skip(f"das Original «{source}» liegt nicht auf diesem Rechner")
    if path.suffix == ".px":
        return read_px(path)
    if path.suffix == ".pdf":
        return " ".join(" ".join(page.extract_text() for page in PdfReader(path).pages).split())
    return open_workbook(path)


AGES = {
    "alle Alter": (0, 130),
    "0 bis 19": (0, 19),
    "20 bis 64": (20, 64),
    "65 Jahre und älter": (65, 130),
    "80 Jahre und älter": (80, 130),
    "20 Jahre": (20, 20),
    "65 Jahre": (65, 65),
}
SAID = {
    "in der Schweiz 1995 eingeführt": 0.0,
    "83 Prozent des Demografieprozents": 0.83,
    "ab 2020 das gesamte Demografieprozent direkt der AHV": 1.0,
}
"""What a sentence of the BSV on the VAT means as a number, where it does not print one."""


def said_there(row: dict[str, Any], book: str) -> float:
    """A value the original writes in a sentence or in a line of a printed table."""
    if "Tabelle GRSV 11" in row["at"]:
        page = book[book.index("GRSV Ausgabenstruktur In Millionen Franken") :]
        head = re.search(r"In Millionen Franken ((?:\d{4} )+)", page)
        line = re.search(r"Zeile «(\w+)»", row["at"])
        assert head is not None and line is not None
        years = head[1].split()
        cells = re.compile(rf"\b{line[1]}((?: \d{{1,2}} \d{{3}}){{{len(years)}}})").search(
            page, head.end()
        )
        assert cells is not None
        assert cells.end() < page.index("Sozial leistungen"), "vor dem Total der Leistungen"
        values = re.findall(r"\d{1,2} \d{3}", cells[1])
        return float(values[years.index(str(row["year"]))].replace(" ", ""))
    if row["source_id"] == "bsv_hintergrund_mwst_2026":
        quote = re.search(r"«(.+)»", row["at"])
        assert quote is not None and quote[1] in book, row["at"]
        numbers = [float(n.replace(",", ".")) for n in re.findall(r"\d+(?:,\d+)?", quote[1])]
        return SAID.get(quote[1], min(numbers, key=lambda number: abs(number - row["value"])))
    if row["quantity"] == "men":
        assert "seit Einführung der AHV 1948 unverändert bei 65 Jahren" in book
        return 65.0
    if found := re.search(
        rf"{row['year']}(?: auf|:) (\d\d)\b", book.split("Wie hoch ist das Ref")[0]
    ):
        return float(found[1])
    head = re.search(r"in der AHV\? Referenzalter ((?:\d{4} )+)Ordentliches", book)
    line = re.search(
        r"Ordentliches Referenzalter Männer [\d ,]+ Frauen ([\d ,]+) Vorgezogener", book
    )
    assert head is not None and line is not None
    ages = dict(zip(head[1].split(), line[1].split(), strict=True))
    return float(ages[str(row["year"])].replace(",", "."))


def value_there(row: dict[str, Any]) -> float:
    """What the original says at the place a line of a table names, read without the script."""
    place, book = row["at"], original(row["source_id"])
    if between := re.search(r"Rentenalter \d+[.,](\d+): .*Zelle (\w+) und .*Zelle (\w+)", place):
        sheet = book[re.findall(r"Blatt «(.+?)»", place)[0]]
        low, high = float(sheet[between[2]].value), float(sheet[between[3]].value)
        return low + (high - low) * float(f"0.{between[1]}")
    if parts := re.fullmatch(r"(Blatt .+, Zelle \w+) minus (Blatt .+, Zelle \w+)", place):
        return value_there({**row, "at": parts[1]}) - value_there({**row, "at": parts[2]})
    if cell := re.search(r"Blatt «(.+?)», Zelle ([A-Z]+\d+)", place):
        there = book[cell[1]][cell[2]]
        found, whole = there.value, row["unit"] == "Prozent" and "%" in there.number_format
        return 0.0 if str(found).strip() in ("–", "-") else float(found) * (100 if whole else 1)
    if row["source_id"] in ("bsv_hintergrund_mwst_2026", "bsv_svs_2026"):
        return said_there(row, book)
    if isinstance(book, PxTable):
        choice = dict(re.findall(r"(?:: |, )([A-Z][\w-]+(?: \([\w ]+\))?) «([^»]+)»", place))
        written_out = "Beobachtungseinheit" in choice
        if row["source_id"] == "bfs_ahv_renten_wohnsitz_staatsangehoerigkeit" and not written_out:
            what, home, nation, year = re.findall(r"«([^»]+)»", place)
            choice = {
                "Beobachtungseinheit": what,
                "Rententyp": "Altersrente",
                "Wohnsitzstaat (Kategorie)": home,
                "Staatsangehörigkeit (Kategorie)": nation,
                "Geschlecht": "Geschlecht - Total",
                "Jahr": year,
            }
        if place.endswith("«Lebenserwartung (ex)»"):
            choice["Beobachtungseinheit"] = "Lebenserwartung (ex)"
        if re.fullmatch(r"bfs_szenarien_20\d\d_einzelalter", row["source_id"]):
            choice |= {
                "Staatsangehörigkeit (Kategorie)": "Staatsangehörigkeit - Total",
                "Geschlecht": "Geschlecht - Total",
                list(book.dimensions)[-1]: "Bevölkerungsstand am 31. Dezember",
            }
        if written_out or "Alter" in choice or "Rententyp" in choice:
            return float(book.select(choice))
        ages = place[:-1].split("(")[-1]
        first, last = AGES[re.sub(r" Jahre$", "", ages) if " bis " in ages else ages]
        names = [n for n in book.dimensions["Alter"] if (m := re.match(r"\d+", n)) and m]
        return sum(
            float(book.select({**choice, "Alter": name}))
            for name in names
            if first <= int(name.split()[0]) <= last
        )
    if row["source_id"] == "rentenanpassung_2027":
        assert "Art. 3 Ordentliche Renten 1 Der Mindestbetrag der vollen Altersrente" in book
        assert "wird auf 1280 Franken festgesetzt" in book
        return 1280.0 * (2 if "verdoppelt" in place else 1)
    line = re.search(r"Zeile «(.+?)»", place)
    assert line is not None, place
    rate = re.search(re.escape(line[1]) + r" (\d,\d) \d,\d ", book)
    assert rate is not None, place
    return float(rate[1].replace(",", "."))


def test_the_four_rates_add_up_to_the_printed_total() -> None:
    """The survey of the BSV leaves a cell empty if nothing changed, but it prints every total."""
    book = original("bsv_beitragssaetze_seit_1948")
    rows: Any = load_reference(FAKTEN / "werte" / "lohnbeitraege.csv").to_dict("records")
    total: Counter[int] = Counter()
    for row in rows:
        total[row["year"]] += row["value"]
    for year, printed in {
        **{1960: "4,8 4,8 14,4", 1968: "4,9 4,9 15", 1969: "6,2 5,6 48", 1973: "9,0 8,0 90"},
        **{1975: "10,0 8,9 100", 1977: "0,8 10,8", 1980: "0,5 10,5", 1982: "0,3 10,3"},
        **{1984: "0,6 10,6", 1988: "10,1 9,5 303 – 10 100 10,7", 1990: "0,4 10,5"},
        **{1993: "2,0 12,1", 1995: "3,0 13,1", 2003: "2,5 12,6 bzw.", 2004: "2,0 12,1"},
    }.items():
        assert printed in book, printed
        whole = printed.replace(" bzw.", "").split()
        said = whole[0] if year < 1977 else whole[-1]
        assert total[year] == pytest.approx(float(said.replace(",", "."))), year


@pytest.mark.parametrize("table", [t for t in TABLES if t != "lohnbeitraege"])
def test_first_last_and_random_values_equal_the_original(table: str) -> None:
    """No deviation at all, not even in the last digit."""
    rows: Any = load_reference(FAKTEN / "werte" / f"{table}.csv").to_dict("records")
    dice = random.Random(table)
    groups: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for row in rows:
        groups.setdefault((row["quantity"], row["scenario"]), []).append(row)
    for group in groups.values():
        chosen = [group[0], group[-1], *dice.sample(group, min(3, len(group)))]
        for row in chosen:
            assert value_there(row) == pytest.approx(row["value"], rel=1e-12), row


@pytest.mark.parametrize("table", [t for t in TABLES if t != "bevoelkerung_szenarien"])
def test_the_script_still_writes_the_same_table(table: str) -> None:
    """The tables come from the script and from nowhere else."""
    path = FAKTEN / "werte" / f"{table}.csv"
    for source in sorted(set(load_reference(path)["source_id"])):
        original(source)  # skips the test if the file lies on another computer only
    try:
        text = werte.table_text(table, REGISTRY, paths.REPO_ROOT)
    except ReferenceValueError as error:
        # The script may read more than the lines of the table name
        if "data/raw-local/" not in str(error):
            raise
        pytest.skip(str(error))
    assert path.read_bytes().decode("utf-8") == text


def test_the_special_entries_of_the_fund_are_as_the_text_says() -> None:
    """7 billion francs from the gold of the national bank in 2007, 5 billion to the IV in 2011."""
    rows = load_reference(FAKTEN / "werte" / "ahv_finanzen.csv")
    table = rows.pivot(index="year", columns="quantity", values="value")
    result = table["revenue_total"] - table["expenditure"]
    special = table["fund"].diff() - result
    assert special[2007] == pytest.approx(7038, abs=2)
    assert special[2011] == pytest.approx(-5000, abs=2)


def test_the_new_counts_add_up_to_the_printed_totals() -> None:
    """Degrees of helplessness, pensions by amount, children's pensions: no class is left out."""

    def table(name: str) -> dict[tuple[str, int], float]:
        rows: Any = load_reference(FAKTEN / "werte" / f"{name}.csv").to_dict("records")
        return {(row["quantity"], row["year"]): row["value"] for row in rows}

    helpless = table("hilflosenentschaedigung")
    for year in range(2009, 2026):
        degrees = sum(helpless[degree, year] for degree in ("light", "medium", "severe"))
        assert degrees == helpless["all", year], year
    extra = table("zusatzrenten")
    kinds = [
        f"{kind}_{home}" for kind in ("father", "mother", "spouse") for home in ("home", "abroad")
    ]
    # Printed in the statistics of the social insurances 2026, table AHV 3.3
    assert sum(extra[kind, 2025] for kind in kinds) == 46098
    amounts, limits = table("rentenhoehe_verteilung"), table("rentenhoehe")
    for year in range(2009, 2026):
        for people in ("men", "women", "couples"):
            top = amounts[f"{people}_maximum", year] + amounts[f"{people}_above", year]
            assert 0 < top < amounts[f"{people}_total", year], (people, year)
        # The limits in the statistics are those of the law, and there are none before its first year
        assert amounts["limit", year] == limits["maximum", year], year
        assert amounts["limit_couples", year] == 1.5 * limits["maximum", year], year
    assert ("limit_couples", 2008) not in amounts


def test_the_pension_index_begins_with_the_wages_and_prices_of_1979() -> None:
    """The chart explains with it why the pension rose more than the middle of wages and prices."""
    found = re.search(
        r"a\. ([\d,]+) Punkten für die Preisentwicklung.+? von ([\d,]+) Punkten \(September 1977"
        r".+?b\. ([\d,]+) Punkten für die Lohnentwicklung.+? von (\d+) Punkten \(Juni 1939",
        original("rentenanpassung_2027"),
    )
    assert found is not None
    prices, price_level, wages, wage_level = (float(n.replace(",", ".")) for n in found.groups())
    rows = load_reference(FAKTEN / "werte" / "loehne.csv").set_index("year")["value"]
    assert wage_level / wages * 100 == pytest.approx(rows[1979], rel=1e-3)
    sheet = original("bfs_lik_indexierungstabellen")["Index_y"]
    line = next(row for row in sheet.iter_rows(values_only=True) if row[0] == 1979)
    assert price_level / prices * 100 == pytest.approx(line[4], rel=5e-3)


# --- The descriptions -------------------------------------------------------------------------


@pytest.fixture(scope="module")
def charts() -> dict[str, Any]:
    """Every chart with its numbers; reading them checks second sources and claims."""
    return daten.load_facts()


def test_there_are_forty_facts_four_scenarios_and_four_calculations(charts: dict[str, Any]) -> None:
    """The twelve of the first part come first, then every theme has its share."""
    calculated = {name for name, chart in charts.items() if kind_of(chart) == "computed"}
    federal = {
        *("erwerbsalter-bis-2055", "bevoelkerung-bis-2055", "ahv-fonds-nach-bsv"),
        "dreizehnte-rente",
    }
    assert {kind_of(charts[name]) for name in federal} == {"federal"} and len(calculated) == 4
    assert len(set(charts) - calculated - federal) >= 40
    assert min(Counter(chart.fact.group for chart in charts.values()).values()) >= 3
    assert list(charts)[:12] == [
        *("zahlende-je-rente", "erwerbsalter-je-person-ab-65", "lebenserwartung-mit-65"),
        *("kinder-je-frau", "babyboomer", "beitragssatz", "wer-bezahlt-die-ahv"),
        *("mindest-und-hoechstrente", "renten-loehne-preise", "ausgaben-und-wirtschaft"),
        *("umlageergebnis", "fonds-in-monaten"),
    ]


def kind_of(chart: Any) -> str:
    """What a chart shows beyond the last observed year; ``fact`` if there is nothing."""
    if bauen.calculated_on(chart):
        return "computed"
    beyond = any((s.measured_to or 0) < max(s.values) for s in chart.series.values())
    return "federal" if beyond else "fact"


def test_a_chart_must_point_to_charts_that_exist(charts: dict[str, Any]) -> None:
    assert list(bauen.link_problems(charts)) == []
    lost = {name: chart for name, chart in charts.items() if name != "babyboomer"}
    problems = list(bauen.link_problems(lost))
    assert problems and all("«babyboomer» gibt es nicht" in problem for problem in problems)


def test_every_day_a_source_was_read_is_named() -> None:
    """The newest day alone would make the older source look newer than it is."""
    sources = daten.load_source_texts()
    days = {key: sources.registry[key].retrieved for key, t in sources.texts.items() if not t.own}
    first, last = min(days, key=days.__getitem__), max(days, key=days.__getitem__)
    assert days[first] < days[last]
    seite = bauen.fakten_seiten
    assert bauen.as_of([first], sources) == seite.day(days[first])
    both = f"{seite.day(days[first])} und {seite.day(days[last])}"
    assert bauen.as_of([last, first], sources) == both


def test_no_two_charts_answer_the_same_question(charts: dict[str, Any]) -> None:
    asked = [
        question.lower()
        for chart in charts.values()
        for question in (chart.fact.content.title, *chart.fact.about.questions)
    ]
    assert len(asked) == len(set(asked))


def test_every_chart_has_everyday_words_that_tell_it_apart(charts: dict[str, Any]) -> None:
    """The search knows words, no meaning: what nobody wrote down, it does not find."""
    found = daten.load_everyday_words(charts)
    assert set(found) == set(charts)
    assert all(len(words) >= 100 for words in found.values())


@pytest.mark.parametrize(
    ("text", "said"),
    [
        ("a: Wort, Sache\nb: Ding", "c: hat keine Wörter"),
        ("a: Wort\nb: Ding\nc: Sache\nd: Rest", "d: diese Grafik gibt es nicht"),
        ("a: Wort, Sache, wort\nb: Ding\nc: Rest", "a: «wort» steht 2-mal da"),
        ("a: Wort, , Sache\nb: Ding\nc: Rest", "a: ein Komma zu viel"),
    ],
)
def test_a_slip_in_the_everyday_words_stops_the_build(text: str, said: str, tmp_path: Path) -> None:
    (tmp_path / daten.EVERYDAY_FILE).write_text(text, encoding="utf-8")
    with pytest.raises(daten.FactError, match=re.escape(said)):
        daten.load_everyday_words(["a", "b", "c"], tmp_path)


def test_a_word_of_every_chart_says_nothing(tmp_path: Path) -> None:
    names = [f"grafik-{number}" for number in range(daten.MOST_CHARTS + 1)]
    lines = [f"{name}: Eigenes{number}, Heute" for number, name in enumerate(names)]
    (tmp_path / daten.EVERYDAY_FILE).write_text("\n".join(lines), encoding="utf-8")
    with pytest.raises(daten.FactError, match="«heute» steht bei 4 Grafiken"):
        daten.load_everyday_words(names, tmp_path)
    (tmp_path / daten.EVERYDAY_FILE).write_text("\n".join(lines[:-1]), encoding="utf-8")
    assert daten.load_everyday_words(names[:-1], tmp_path)[names[0]] == ["Eigenes0", "Heute"]


def test_the_sentences_keep_the_rules_of_the_language(charts: dict[str, Any]) -> None:
    """Swiss spelling, no dashes, no semicolons, and no promise about the future."""
    sentences = [text for c in charts.values() for text in daten.sentences_of(c.fact) if text]
    sentences += [
        text for c in charts.values() for text in (*c.fact.about.questions, *c.fact.about.words)
    ]
    sentences += [word for words in daten.load_everyday_words(charts).values() for word in words]
    sentences += list(read_yaml(TEXTS / "bau" / "grafiken.yaml").values())
    assert len(sentences) > 200
    for sentence in sentences:
        assert not re.search(r"[–—ß;]", sentence), sentence
        assert not re.search(r"(?i)\bexpert|\bprognostizier|\bwird sein\b", sentence), sentence


def test_every_sentence_of_the_build_is_used() -> None:
    texts = read_yaml(TEXTS / "bau" / "grafiken.yaml")
    source = "".join(path.read_text(encoding="utf-8") for path in FAKTEN.glob("*.py"))
    for key in texts:
        stem = key.rsplit("_", 1)[0] + "_"
        assert key in source or f"{stem}{{" in source or key.startswith("thema."), key
    shared = read_yaml(TEXTS / "grafiken.yaml") | read_yaml(TEXTS / "gemeinsam.yaml")
    assert set(texts) & set(shared) == set()


Change = Callable[[dict[str, Any]], object]

BROKEN: dict[str, tuple[Change, str]] = {
    "second source": (lambda d: d["checks"][0].update(value=1), "Abweichung"),
    "too few second sources": (lambda d: d.update(checks=d["checks"][:2]), "drei Prüfwerte"),
    "no second source": (lambda d: d.pop("checks"), "drei Prüfwerte"),
    "first year": (
        lambda d: d.update(holds=[{"first": "ziffer", "below": 2, "in": 1948}]),
        "stimmt nicht mehr",
    ),
    "never": (
        lambda d: d.update(holds=[{"first": "ziffer", "below": 0, "in": 1948}]),
        "stimmt nicht mehr",
    ),
    "unexplained difference": (lambda d: d["checks"][0].update(within=5), "Grund der Abweichung"),
    "claim": (lambda d: d.update(holds=[{"lowest": "ziffer", "in": 2024}]), "stimmt nicht mehr"),
    "incomplete claim": (
        lambda d: d.update(holds=[{"lowest": "ziffer"}]),
        "unter «holds» oder «numbers» fehlt etwas: 'in'",
    ),
    "second name": (lambda d: d.update(name="andere"), "der Name steht schon im Dateinamen"),
    "typed number": (
        lambda d: d["about"].update(misreading="Es waren 2,68 Kinder."),
        "getippte Zahlen ohne Angabe unter «typed»: 2,68",
    ),
    "unused explanation": (
        lambda d: d.update(typed={**d.get("typed", {}), "17": "?"}),
        "in keinem Satz",
    ),
    "field": (lambda d: d["about"].update(misreding="x"), "misreding"),
    "table": (
        lambda d: d["series"]["ziffer"]["from"]["kinder"].update(table="gibt_es_nicht"),
        "gibt es nicht",
    ),
    "quantity": (
        lambda d: d["series"]["ziffer"]["from"]["kinder"].update(quantity="gibt_es_nicht"),
        "fehlt in",
    ),
    "series": (lambda d: d["content"].update(series=["andere"]), "unbekannte Reihen"),
    "form": (lambda d: d["content"].update(form="pie"), "content.form"),
    "long sentence": (lambda d: d["about"].update(reading="x " * 200), "about.reading"),
    "itself": (
        lambda d: d["about"].update(see_also=["probe", "babyboomer"]),
        "verweist auf sich selbst",
    ),
}


@pytest.mark.parametrize("case", BROKEN)
def test_a_wrong_description_stops_the_build(case: str, tmp_path: Path) -> None:
    """The message names the file and the problem in one line."""
    description = read_yaml(FAKTEN / "kinder-je-frau.yaml")
    change, message = BROKEN[case]
    (tmp_path / "probe.yaml").write_text(json.dumps(description), encoding="utf-8")
    assert list(daten.load_facts(tmp_path)) == ["probe"], "unverändert ist die Beschreibung gut"
    change(description)
    (tmp_path / "probe.yaml").write_text(json.dumps(description), encoding="utf-8")
    with pytest.raises(FactError, match=re.escape(message)) as error:
        daten.load_facts(tmp_path)
    assert "probe.yaml" in str(error.value)


def test_a_source_must_be_named_and_used(charts: dict[str, Any]) -> None:
    sources = daten.load_source_texts()
    chart = charts["ausgaben-und-wirtschaft"]
    assert list(daten.source_problems(chart, sources)) == []
    about = chart.fact.about
    less = about.model_copy(update={"sources": about.sources[:1]})
    more = about.model_copy(update={"sources": [*about.sources, "bfs_lohnindex_t39"]})
    for changed, message in ((less, "nicht genannt"), (more, "ohne Zahl")):
        fact = chart.fact.model_copy(update={"about": changed})
        broken = daten.Chart(fact, chart.series, chart.numbers)
        assert message in " ".join(daten.source_problems(broken, sources))


def test_a_number_from_another_chart_brings_its_source_along(charts: dict[str, Any]) -> None:
    """«2,3 Beitragszahlende» comes from the BSV, also in a chart with numbers of the BFS."""
    sources = daten.load_source_texts()
    chart = charts["erwerbsalter-je-person-ab-65"]
    assert [(series.text.label, year) for series, year in chart.borrowed]
    own = chart.fact.about.model_copy(update={"sources": chart.fact.about.sources[:1]})
    broken = replace(chart, fact=chart.fact.model_copy(update={"about": own}))
    assert "nicht genannt: bsv_svs" in " ".join(daten.source_problems(broken, sources))
    with pytest.raises(FactError, match="diese Reihe gibt es nicht: «zahlende-je-rente/"):
        daten.with_borrowed(chart, {})


def test_a_claim_about_the_last_years_ends_with_the_data(charts: dict[str, Any]) -> None:
    """A new year with other numbers must stop the build, not leave an old sentence standing."""
    for name, series, value in (
        ("umlageergebnis", "ergebnis", -1.0),
        ("fonds-in-monaten", "schuld", 8000.0),
        ("beitragssatz", "satz", 9.1),
    ):
        chart = charts[name]
        old = chart.series[series]
        new = {**chart.series, series: replace(old, values={**old.values, 2031: value})}
        assert not [p for p in daten.check_problems(chart) if "stimmt nicht mehr" in p]
        found = list(daten.check_problems(replace(chart, series=new)))
        assert [p for p in found if "stimmt nicht mehr" in p], name


def test_every_permission_stands_in_the_words_of_the_office() -> None:
    """The wording was compared with the original on 24 December 2026; a change must be seen."""
    sources = daten.load_source_texts()
    permissions = sources.permissions
    assert "Autor, Titel und Link zum Datensatz" in permissions["bfs"].wording
    assert "uneingeschränkt weiterverwendet" in permissions["bund"].wording
    assert permissions["svs"].wording == permissions["bund"].wording
    assert sources.texts["openahv_modell"].permission == "openahv"
    for key, text in sources.texts.items():
        if text.own:
            continue
        limited = "nicht für kommerzielle Nutzung" in sources.registry[key].license
        against = permissions[text.permission].against
        assert (against is not None) == limited, f"{key}: what the publisher forbids stands there"
        assert against is None or "ausser für kommerzielle Nutzung" in against.wording
    law = original("ausgleichsfondsgesetz_2019")  # any law shows how Fedlex writes
    assert law
    for permission in permissions.values():
        assert permission.link.startswith("https://")


@pytest.mark.parametrize(
    ("expression", "expected"),
    [
        ("100 * a / b", {2000: 50.0, 2001: 100.0}),
        ("a - b", {2000: -2.0, 2001: 0.0}),
        ("a / a[2000]", {2000: 1.0, 2001: 2.0, 2002: 3.0}),
        ("-(a + 1)", {2000: -3.0, 2001: -5.0, 2002: -7.0}),
    ],
)
def test_an_expression_is_calculated_where_every_input_has_a_value(
    expression: str, expected: dict[int, float]
) -> None:
    inputs = {"a": {2000: 2.0, 2001: 4.0, 2002: 6.0}, "b": {2000: 4.0, 2001: 4.0}}
    assert daten.evaluate(expression, inputs) == expected


@pytest.mark.parametrize(
    "expression",
    [
        *("__import__('os')", "a ** 2", "a.real", "a[1999]", "c", "3 + 4", "a if b else a", "a +"),
        *("abs(a)", "a[b]", "[a]", "a, b", "lambda: a"),
    ],
)
def test_anything_but_simple_arithmetic_is_refused(expression: str) -> None:
    with pytest.raises(FactError):
        daten.evaluate(expression, {"a": {2000: 2.0}, "b": {2000: 4.0}})


# --- Pages, pictures and files ----------------------------------------------------------------


@pytest.fixture(scope="module")
def site(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """The charts in a website of one page."""
    folder = tmp_path_factory.mktemp("fakten") / "dist"
    folder.mkdir()
    page = rahmen.frame_page("", FRAME.removesuffix(".html"))
    (folder / FRAME).write_text(page, encoding="utf-8", newline="\n")
    words = bauen.build(folder)
    assert set(words) == {f"grafiken.{name}" for name in NAMES}
    for entry in words.values():
        assert len(entry["questions"]) >= 2 and len(entry["words"]) >= 4
    return folder


def page_of(site: Path, name: str) -> str:
    return (site / "grafiken" / f"{name}.html").read_text(encoding="utf-8")


def data_of(site: Path, name: str) -> dict[str, Any]:
    return json.loads((site / "daten" / "fakten" / f"{name}.json").read_text(encoding="utf-8"))


def test_the_build_writes_two_lists_and_five_files_per_chart(site: Path) -> None:
    written = {p.relative_to(site).as_posix() for p in site.rglob("*") if p.is_file()}
    lists = {f"daten/fakten/{name}.json" for name in ("verzeichnis", "reihen", "pruefwert")}
    previews = {"daten/fakten/teilen-grafik.png", "daten/fakten/teilen-vortrag.png"}
    expected = {FRAME, "grafiken.html", *lists, *previews}
    for name in NAMES:
        expected |= {f"grafiken/{name}{end}" for end in (".html", ".svg", "-quadrat.svg", ".csv")}
        expected.add(f"daten/fakten/{name}.json")
    assert written == expected


def test_the_build_decides_for_every_field_of_a_series_whether_it_is_a_number(site: Path) -> None:
    """A new field that nobody sorted would change a published chart unseen, or never."""
    known = pruefwert.COUNTED | pruefwert.LEFT_OUT | set(pruefwert.PARTLY)
    delivered = {name: data_of(site, name)["values"]["series"] for name in NAMES}
    fields = {key for series in delivered.values() for one in series.values() for key in one}
    assert fields - known == set()
    assert not pruefwert.COUNTED & pruefwert.LEFT_OUT
    model = data_of(site, "reihen")["model"]
    assert {key for entry in model for key in entry} - known <= pruefwert.FROM_THE_MODEL
    assert data_of(site, "pruefwert") == {"fingerprint": pruefwert.fingerprint(delivered, model)}


OFFICES = {
    "BFS": "Bundesamt für Statistik (BFS)",
    "BSV": "Bundesamt für Sozialversicherungen (BSV)",
}


def offices_shortened(text: str, data: dict[str, Any]) -> str:
    """The text with short names; every office of a source must stand there once with its whole."""
    for short, whole in OFFICES.items():
        if re.search(rf"\b{short}\b", " ".join(data["sources"])):
            assert text.count(whole) == 1, f"«{whole}» steht {text.count(whole)}-mal da"
        text = text.replace(whole, short)
    return text


@pytest.mark.parametrize("name", NAMES)
def test_a_page_works_without_its_script(site: Path, charts: dict[str, Any], name: str) -> None:
    """Picture, answer, reading aid, table, places in the originals and permission stand in it."""
    page, data = page_of(site, name), data_of(site, name)
    text = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", page)).replace("\u00a0", " ")
    about = data["about"]
    for sentence in (
        data["content"]["title"],
        data["content"]["statement"],
        *(about[key] for key in ("measure", "reading", "misreading", "note")),
        *(entry["text"] for entry in about["breaks"]),
    ):
        assert sentence.replace("\u00a0", " ") in text.replace("&amp;", "&"), sentence
    offices_shortened(text, data)
    assert f'<body data-page="grafiken/{name}"' in page
    drawing = page.split("data-bild>", 1)[1].split("</figure>", 1)[0]
    assert drawing.count("<svg") == 2, "eine breite und eine schmale Fassung"
    sources = daten.load_source_texts()
    chart = charts[name]
    for key in chart.fact.about.sources:
        permission = sources.permissions[sources.texts[key].permission]
        for said in filter(None, (permission, permission.against)):
            assert f"«{said.wording}»" in text and f'href="{said.link}"' in page
        assert f'href="{sources.texts[key].link}"' in page
    newest: dict[tuple[str, str], tuple[float, str]] = {}
    for series in chart.series.values():
        for key, column in series.inputs.items():
            for year, (source, place) in column.places.items():
                spot = (series.text.inputs[key].quantity, source)
                newest[spot] = max(newest.get(spot, (0, "")), (year, place))
    for series, year in chart.borrowed:  # a number a sentence quotes from another chart
        for key, column in series.inputs.items():
            source, place = column.places[year]
            spot = (series.text.inputs[key].quantity, source)
            newest[spot] = max(newest.get(spot, (0, "")), (year, place))
    assert {source for _, source in newest} == set(chart.fact.about.sources)
    for _, place in newest.values():
        assert place in html.unescape(text), f"diese Fundstelle fehlt: {place}"
    tested = "So ist die Rechnung geprüft" if chart.fact.proof else "Zweite Fundstelle"
    assert "Was man damit darf" in text and tested in text and chart.fact.proof in text
    if chart.fact.checks:
        assert "ein Mensch hat noch nicht gegengelesen" in text
    assert not re.search(r"\sstyle=|\son[a-z]+=|javascript:", page)
    ids = re.findall(r'\bid="([^"]+)"', page)
    assert len(ids) == len(set(ids))
    for link in re.findall(r'href="(/grafiken[^"#]*)"', page):
        target = site / link.lstrip("/")
        assert target.is_file() or target.with_suffix(".html").is_file(), link


@pytest.mark.parametrize("name", NAMES)
def test_every_picture_says_everything_by_itself(site: Path, name: str) -> None:
    """Pictures travel without their page: badge, source, date, permission and address."""
    data = data_of(site, name)
    for ending in (".svg", "-quadrat.svg"):
        picture = (site / "grafiken" / f"{name}{ending}").read_text(encoding="utf-8")
        shown = re.sub(r"<(title|desc|metadata)\b.*?</\1>", " ", picture, flags=re.S)
        words = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", shown).replace("\u00a0", " "))
        words = offices_shortened(words.replace("&amp;", "&").replace("&#39;", "'"), data)
        for sentence in (
            data["content"]["title"],
            data["content"]["statement"],
            data["about"]["reading"],
            data["about"]["misreading"],
            *data["sources"],
        ):
            assert sentence.replace("\u00a0", " ") in words, f"{ending}: {sentence}"
        assert "Rechnung" in words if data["computed"] else "Fakt" in words or "Szenario" in words
        assert data["as_of"] or data["computed"]
        for said, day in (("Daten abgerufen", data["as_of"]), ("Gerechnet", data["computed"])):
            assert (f"{said} am {day}." in words) is bool(day)
        assert "CC BY 4.0" in words and f"openahv.pages.dev/grafiken/{name}" in words
        assert "ein unabhängiges Projekt, keine Stelle des Bundes" in words
        assert not re.search(r"<script|<image|<foreignObject|href=|\sstyle=", picture)


@pytest.mark.parametrize("name", NAMES)
def test_the_table_for_excel_holds_the_numbers_of_the_chart(site: Path, name: str) -> None:
    raw = (site / "grafiken" / f"{name}.csv").read_bytes()
    assert raw.startswith(b"\xef\xbb\xbf"), "ohne dieses Zeichen liest Excel die Umlaute falsch"
    text = raw.decode("utf-8-sig")
    assert "\r\n" in text and "\n" not in text.replace("\r\n", "")
    rows = list(csv.reader(io.StringIO(text), delimiter=";"))
    numbers = rows[1 : rows.index([])]
    data = data_of(site, name)
    for place, series in enumerate(data["values"]["series"].values(), 1):
        written = [float(row[place]) for row in numbers if row[place]]
        assert written == pytest.approx(series["y"], rel=1e-9)
    about = {row[0]: row[1] for row in rows[rows.index([]) + 1 :] if row}
    assert about["Frage"] == data["content"]["title"].replace("\u00a0", " ")
    assert about["Adresse"] == f"https://openahv.pages.dev/grafiken/{name}"
    assert not [cell for row in rows for cell in row if re.match(r"[=+@]", cell)]


def test_the_data_of_a_chart_fits_the_interface(site: Path) -> None:
    """The same form as the charts of the experts (``ChartValues`` in ``schnittstelle.yaml``)."""
    interface = read_yaml(paths.REPO_ROOT / "server" / "schnittstelle.yaml")
    form = interface["components"]["schemas"]["ChartValues"]["properties"]["series"]
    fields = form["additionalProperties"]["properties"]
    # Only in the files of the site: how a series is called in someone's own chart. A stored
    # edition never has these, ``eigene.test.js`` checks that.
    names = {"alone", "alone_short", "axis"}
    for name in NAMES:
        for series in data_of(site, name)["values"]["series"].values():
            unknown = set(series) - set(fields) - {"id"} - names
            assert not unknown, f"{name}: {unknown}"
            assert len(series["x"]) == len(series["y"]) and series["sources"]


def test_the_finished_sentences_are_short(site: Path) -> None:
    """The form of a chart allows 240 characters. A description has more: marks are longer."""
    limits = {"title": 90, "statement": 240, "reading": 260, "misreading": 330}
    for name in NAMES:
        data = data_of(site, name)
        for key, longest in limits.items():
            sentence = (data["content"] | data["about"])[key]
            assert len(sentence) <= longest, f"{name}, {key}: {len(sentence)} Zeichen"


def test_a_quotation_mark_in_a_title_stays_in_its_attribute(charts: dict[str, Any]) -> None:
    title = 'Wie hoch ist "die" Rente?'
    fact = charts["beitragssatz"].fact
    content = fact.content.model_copy(update={"title": title})
    chart = daten.Chart(fact.model_copy(update={"content": content}), {})
    drawn = {"headings": ["Jahr"], "rows": [], "content": {"title": title}}
    texts = bauen.fakten_seiten.Texts(bauen.load_texts("de"))
    table = bauen.fakten_seiten.View(chart, {}, drawn, None, texts).table()
    assert 'aria-label="Tabelle: Wie hoch ist &quot;die&quot; Rente?"' in table


def test_the_library_shows_every_chart_under_its_theme(site: Path, charts: dict[str, Any]) -> None:
    page = (site / "grafiken.html").read_text(encoding="utf-8")
    assert re.findall(r'<li class="gf-card" data-fakt="([^"]+)"', page).__len__() == len(NAMES)
    for name in NAMES:
        assert f'<h3><a href="/grafiken/{name}">' in page
        words = re.search(rf'data-fakt="{name}"[^>]* data-woerter="([^"]+)"', page)
        assert words is not None and charts[name].fact.about.words[0] in words[1]
        card = page.split(f'data-fakt="{name}"')[1].split("</li>")[0]
        answer = data_of(site, name)["content"]["statement"]
        assert f"<p>{escape(answer, quote=False)}</p>" in card, "half an answer can mislead"
    themes = re.findall(r'href="#thema-([^"]+)"', page)
    assert themes == re.findall(r'<section class="gf-theme" id="thema-([^"]+)"', page)


def places_of(site: Path) -> list[Any]:
    """The charts as the search and the AI read them."""
    return [
        place
        for name in NAMES
        for place in stellen.page_places(
            f"grafiken/{name}", stellen.PageReader(page_of(site, name))
        )
    ]


def test_the_search_and_the_ai_read_the_statement_first(site: Path) -> None:
    """The beginning of a page is the line under a hit; what says nothing there is left out."""
    places = places_of(site)
    assert [(place.id, place.kind) for place in places] == [
        (f"grafiken.{n}", "chart") for n in NAMES
    ]
    for place, name in zip(places, NAMES, strict=True):
        content = data_of(site, name)["content"]
        text = "\n".join(piece.text for piece in place.pieces)
        assert place.title == stellen.plain(content["title"])
        assert place.pieces[0].text.startswith(stellen.plain(content["statement"]))
        for unwanted in ("Alle Grafiken", "Mitnehmen", "Weiter schauen", "spezialgesetzliche"):
            assert unwanted not in text, f"{name}: {unwanted}"


def test_the_search_finds_a_chart_with_its_own_questions(site: Path, tmp_path: Path) -> None:
    """Words, ids and pages fit together. How well other people find a chart is measured apart."""
    places, asked = places_of(site), bauen.build(site)
    terms = suchindex.SearchIndex.of(places, asked).written()
    index = {
        "rules": suchindex.rules(1948, 2100),
        "words": {},
        "places": [
            {"id": p.id, "kind": p.kind, "link": p.link, "title": p.title, "page": "", "text": ""}
            for p in places
        ],
        "terms": terms,
        "asking": suchindex.SearchIndex.of_asking(places, asked).written(),
        "charts": suchindex.chart_index(places, asked, terms),
    }
    questions = [[place, text] for place, one in asked.items() for text in one["questions"]]
    script = (
        "const { index, questions } = data;\n"
        "const library = (text) => logic.rankedCharts(index, text).slice(0, 3);\n"
        'const site = (text) => logic.hitsFor(index, text, "", { kinds: ["chart"], weak: true });\n'
        "answer([\n"
        "  questions.map(([, text]) => library(text).map(({ place }) => place.id)),\n"
        "  questions.map(([, text]) => site(text).map((hit) => hit.id)),\n"
        "]);\n"
    )
    # The library puts them in order, the search of the whole site decides whether anything fits.
    for found in run_node(tmp_path, script, {"index": index, "questions": questions}):
        lost = [q for (place, q), ids in zip(questions, found, strict=True) if place not in ids]
        # Among 53 charts a neighbour sometimes answers just as well: one in twenty may go to it.
        assert len(lost) <= len(questions) // 20, lost


def test_the_badge_says_what_a_chart_shows(site: Path, charts: dict[str, Any]) -> None:
    """Nobody may take a scenario of the state or our own calculation for a measurement."""
    index = json.loads((site / "daten/fakten/verzeichnis.json").read_text(encoding="utf-8"))
    for entry in index["facts"]:
        kind = kind_of(charts[entry["name"]])
        assert entry["kinds"] in ([kind], ["fact", kind]), entry["name"]
    assert index["facts"][4]["kinds"] == ["fact", "federal"], "babyboomer"


def test_without_node_the_build_says_what_is_missing(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(shutil, "which", lambda name: None)
    with pytest.raises(FactError, match="Node"):
        bauen.draw([], {})


def test_a_mark_without_room_in_the_picture_stops_the_build(charts: dict[str, Any]) -> None:
    """A marked value belongs to the sentence above; it must not vanish without a word."""
    chart, sources = charts["kinder-je-frau"], daten.load_source_texts()
    task = bauen.drawing_task(chart, sources, "openahv.test")
    task["content"]["marks"] = [{"x": year} for year in range(1960, 2026)]
    with pytest.raises(FactError, match=r"kinder-je-frau.yaml: Bild «wide»: kein Platz für"):
        bauen.draw([task], bauen.load_texts("de"))


def test_a_sentence_with_an_unknown_number_stops_the_build(charts: dict[str, Any]) -> None:
    """The scripts name the chart and the mark."""
    chart, sources = charts["kinder-je-frau"], daten.load_source_texts()
    task = bauen.drawing_task(chart, sources, "openahv.test")
    task["content"]["statement"] = "Es waren {ziffer@1850} Kinder."
    with pytest.raises(FactError, match=r"kinder-je-frau.yaml: Zur Marke \{ziffer@1850\}"):
        bauen.draw([task], bauen.load_texts("de"))
