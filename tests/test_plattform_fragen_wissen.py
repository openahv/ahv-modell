"""The knowledge base of the website (``web/wissen/``), built from the real website.

The search and the ready answers must say what the model says. Every check runs twice: on the
website as it is, where it finds nothing, and against something broken on purpose, which it must
find.
"""

from __future__ import annotations

import copy
import dataclasses
import json
import math
import re
import shutil
import subprocess
from collections.abc import Mapping
from datetime import date, timedelta
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest
from pypdf import PdfReader

from ahv_model import web_export
from ahv_model.yaml_io import read_yaml
from tests.test_plattform_fragen_suche import bauen, run_node, stellen, suchindex

RIGHT = {
    "question": "Wie viel Geld ist im Fonds?",
    "text": "Es sind [[q fund base 2025]]. Der Anteil des Bundes ist fest.",
    "read": ["d-2.1", "d-1.1"],
    "holds": ["m fund_used_up_first low < m fund_used_up_first base"],
    "setting": "beispiel-mehrwertsteuer",
}
"""An answer without a mistake. The tests below break one thing of it at a time."""


OFFICIAL = re.compile(
    r"https://(([\w-]+\.)*admin\.ch|www\.ahv-iv\.ch|www\.parlament\.ch|support\.microsoft\.com)/"
)
"""Where a place outside the website may lead: offices, and the maker of Excel for a CSV file."""


@pytest.fixture(scope="module")
def dist(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """The whole website in the words of the platform, built once for this module.

    Some sentences are others with it, such as those on data protection. An answer must fit those,
    already on the first stage, which has the fewest pages.
    """
    folder = tmp_path_factory.mktemp("dist")
    builder = bauen.site_builder()
    with pytest.MonkeyPatch.context() as patch:
        patch.setenv("OPENAHV_PLATTFORM", "vorschau")
        patch.setenv("OPENAHV_STUFE", "1")
        try:
            builder.build(folder)
        except builder.BuildError as error:
            if "build-docs" not in str(error):
                raise
            pytest.skip(str(error))
    return folder


@pytest.fixture(scope="module")
def work(dist: Path) -> Any:
    """What the build of the knowledge base reads, with the runs of the answers calculated."""
    return bauen.Workshop.of(dist, None)


@pytest.fixture(scope="module")
def result(work: Any) -> dict[str, Any]:
    """The knowledge base of the real website. Any mistake in it fails here."""
    return bauen.publish(fresh(work))


@pytest.fixture(scope="module")
def known(work: Any) -> dict[str, Any]:
    """Every place by its id."""
    return {place.id: place for place in bauen.gather(fresh(work))}


def read_json(path: Path) -> Any:
    """The content of a file the build wrote."""
    return json.loads(path.read_text(encoding="utf-8"))


def fresh(work: Any, **changes: Any) -> Any:
    """The same workshop without problems so far and with a copy of its words."""
    own = {"content": copy.deepcopy(work.content), "problems": [], "warnings": []}
    return dataclasses.replace(work, **{**own, **changes})


# --------------------------------------------------------------------------------------
# The real website
# --------------------------------------------------------------------------------------


def test_the_knowledge_base_has_the_state_of_the_website(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    """Acceptance 133.11: index, places and pages carry the same commit."""
    folder = dist / "daten" / "wissen"
    stand = read_json(dist / "daten" / "stand.json")
    commit = stand["commit_short"]
    assert work.problems == []
    files = [commit, f"chat-{commit}.json", f"index-{commit}.json"]
    assert sorted(path.name for path in folder.iterdir()) == sorted(files)
    index = read_json(folder / f"index-{commit}.json")
    assert index["commit"] == commit
    files = {path.stem for path in (folder / commit).iterdir()}
    assert files == {place["id"] for place in index["places"]}
    assert len(files) == result["places"] > 1200
    assert result["answers"] > 130


def test_every_answer_leads_somewhere(
    dist: Path, work: Any, result: dict[str, Any], known: dict[str, Any]
) -> None:
    """Every link of an answer works, and the calculator takes every setting.

    Outside the website it may only lead to a law or an office named in ``aussen.yaml``.
    """
    folder = dist / "daten" / "wissen" / result["commit"]
    answers = [read_json(path) for path in folder.glob("antwort.*.json")]
    links = [entry["link"] for answer in answers for entry in answer["read"]]
    assert len(links) > 250
    outside = {place.link for place in known.values() if place.kind in bauen.OUTSIDE_KINDS}
    assert [link for link in outside if not OFFICIAL.match(link)] == []
    assert [link for link in links if link not in outside and not work.alive(link)] == []
    charts = [answer["chart"] for answer in answers if "chart" in answer]
    assert len(charts) > 15
    assert [chart for chart in charts if not work.alive(chart["link"])] == []
    assert [chart for chart in charts if not (dist / chart["picture"]).is_file()] == []
    opened = [answer["calculator"] for answer in answers if "calculator" in answer]
    assert len(opened) > 15
    parameters = web_export.inputs().parameter_set
    for address in opened:
        page, _, setting = address.partition("#")
        based_on, values = work.builder.settings_of(setting)
        assert page == "rechner.html" and values
        assert web_export.slider_problems(parameters, based_on, values) == []


SAID = {"gut für die AHV"}
"""What stands in «» in an answer and is no name."""


def unknown_names(answers: Mapping[str, Any], known: Mapping[str, Any], texts: str) -> list[str]:
    """Names in «» that stand neither on the website nor at a place the answer names."""

    def flat(text: str) -> str:
        return " ".join(text.split())

    return [
        f"{key}: «{name}»"
        for key, entry in answers.items()
        for name in re.findall("«([^»]+)»", flat(entry["text"]))
        if name not in SAID
        and name not in texts
        and not any(
            name in flat(" ".join([known[place].title, *(p.text for p in known[place].pieces)]))
            for place in entry["read"]
        )
    ]


def test_an_answer_names_only_buttons_and_pages_that_exist(
    work: Any, known: dict[str, Any]
) -> None:
    """An answer about the calculator would send people to a button that got another name."""
    folder = LAWS.parents[1] / "texts" / "de"
    files = [path for path in folder.rglob("*.*") if path.is_file()]
    texts = " ".join(" ".join(path.read_text(encoding="utf-8").split()) for path in files)
    answers = work.content["antworten"]["answers"]
    assert unknown_names(answers, known, texts) == []
    wrong = {"probe": {"text": "Klicken Sie auf «Alles löschen, bitte».", "read": ["ueber"]}}
    assert unknown_names(wrong, known, texts) == ["probe: «Alles löschen, bitte»"]


def test_a_number_of_an_answer_shows_where_it_comes_from(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    """The parts of an answer are its text; a number of a run of the website keeps its origin."""
    path = dist / "daten" / "wissen" / result["commit"] / "antwort.rentenalter_66.json"
    answer = read_json(path)
    numbers = [part for part in answer["parts"] if isinstance(part, list)]
    base = work.quantity("fund_ratio", work.data["runs"]["base"]["yearly"]["fund_ratio"][15])
    assert [stellen.plain(numbers[0][0]), numbers[0][1]] == [
        stellen.plain(base),
        "q|fund_ratio|base|2040",
    ]
    whole = "".join(part[0] if isinstance(part, list) else part for part in answer["parts"])
    assert stellen.plain(whole) == stellen.plain(" ".join(p["text"] for p in answer["pieces"]))


def test_a_number_card_knows_every_year(
    dist: Path, work: Any, result: dict[str, Any], known: dict[str, Any]
) -> None:
    """A question about any year gets the number the model has for it, with its origin."""
    path = dist / "daten" / "wissen" / result["commit"] / "zahl.umlage_franken.json"
    series = {one["title"]: one["lines"] for one in read_json(path)["series"]}
    real, nominal = series.values()
    column, years = "pay_as_you_go_result_2025_prices", work.data["model"]["years"]
    for line, run in zip(real, ("base", "low", "high"), strict=True):
        assert line["from"] == f"q|{column}|{run}"
        values = work.data["runs"][run]["yearly"][column]
        expected = [work.quantity(column, value) for value in values]
        assert [line["first"], line["labels"]] == [years[0], expected]
    assert nominal[3]["from"] == "b|pay_as_you_go_result|beobachtet"
    assert nominal[3]["first"] < years[0]
    first = [
        work.quantity(column, work.data["runs"]["base"]["yearly"][column][at]) for at in (0, 15)
    ]
    shown = stellen.plain(bauen.snippet(known["zahl.umlage_franken"]))
    assert shown.startswith(stellen.plain(f"2025: {first[0]}, 2040: {first[1]}, 2100: "))


def test_a_single_problem_leaves_the_knowledge_base_as_it_was(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    before = sorted(p.name for p in (dist / "daten" / "wissen").rglob("*"))
    with pytest.raises(bauen.KnowledgeError, match="etwas ist kaputt"):
        bauen.publish(fresh(work, problems=["etwas ist kaputt"]))
    assert sorted(p.name for p in (dist / "daten" / "wissen").rglob("*")) == before


def test_a_mistake_stops_the_whole_build(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> None:
    """``web/build.py`` prints its own kind of error in one line, any other one as a crash."""

    def refuse(*_: Any) -> None:
        raise bauen.KnowledgeError("etwas ist kaputt")

    monkeypatch.setattr(bauen.Workshop, "of", refuse)
    with pytest.raises(bauen.site_builder().BuildError, match="etwas ist kaputt"):
        bauen.build(tmp_path)


# --------------------------------------------------------------------------------------
# Something is broken
# --------------------------------------------------------------------------------------


def problems_of(work: Any, known: dict[str, Any], **changes: Any) -> list[str]:
    """What the build says about :data:`RIGHT` with some of its entries changed."""
    here = fresh(work)
    bauen.answer_places(here, known, {"probe": {**RIGHT, **changes}})
    return here.problems


def test_an_answer_without_a_mistake_passes(work: Any, known: dict[str, Any]) -> None:
    assert problems_of(work, known) == []


@pytest.mark.parametrize(
    ("changes", "said"),
    [
        ({"read": ["d-2.1", "gibt.es-nicht"]}, "die Stelle «gibt.es-nicht» gibt es nicht"),
        ({"holds": ["m fund_used_up_first base < m fund_used_up_first low"]}, "gilt nicht mehr"),
        ({"text": "Es sind 987 Franken."}, "die Zahl 987 steht an keiner der genannten Stellen"),
        ({"text": "Es sind [[p real_wage_growth base 2030]]."}, "braucht ein Prozentzeichen"),
        ({"text": "Es sind [[q fund_of_nobody base 2040]]."}, "fund_of_nobody"),
        ({"text": "Es sind [[q fund base 2199]]."}, "2199"),
        ({"text": "Es sind [[q fund beispiel-nichts 2040]]."}, "beispiel-nichts"),
        ({"text": "Es sind [[need vat_points base 2040]]."}, "der Bedarf gilt für 2050"),
        ({"text": "Es sind [[calc 1 0 q fund base 2199]]."}, "2199"),
        ({"text": "Es sind [[calc 1 0 q fund base 2040 - q niemand base 2040]]."}, "niemand"),
        ({"setting": "beispiel-nichts"}, "beispiel-nichts"),
        ({"chart": "gibt-es-nicht"}, "die Grafik «gibt-es-nicht» gibt es nicht"),
        ({"setting": {"total_fertility_rate": {"support": 9}}}, "nimmt die Einstellung nicht an"),
    ],
)
def test_a_wrong_answer_is_refused(
    work: Any, known: dict[str, Any], changes: dict[str, Any], said: str
) -> None:
    found = problems_of(work, known, **changes)
    assert len(found) == 1 and said in found[0]


def test_a_difference_is_calculated_from_the_export(work: Any) -> None:
    """The billions of an answer are never typed: the build adds and subtracts."""
    base, low = (work.data["runs"][run]["yearly"]["fund"] for run in ("base", "low"))
    place = work.data["model"]["years"].index(2040)
    texts = {
        "[[calc 0.001 1 q fund base 2040 - q fund low 2040 + q fund low 2040]]": (base[place], 1),
        "[[calc 0.001 2 q fund base 2040 - q fund low 2040]]": (base[place] - low[place], 2),
    }
    for text, (value, decimals) in texts.items():
        expected = work.builder.format_number(value / 1000, decimals)
        assert work.filled(text).strip() == expected


def test_an_answer_may_sum_and_compare_measured_values(work: Any) -> None:
    """A sum over years, a share, a mean and the last measured value come from the export."""
    yearly = work.data["runs"]["base"]["yearly"]
    years = work.data["model"]["years"]
    column = "pay_as_you_go_result_2025_prices"
    span = yearly[column][years.index(2026) : years.index(2050) + 1]
    assert bauen.operand(work, f"sum {column} base 2026 2050") == pytest.approx(sum(span))
    share = bauen.operand(work, "share federal_contribution expenditure base 2030")
    assert share == pytest.approx(20.2, abs=0.1)
    past = work.data["statistics"]["real_wage_growth"]["past"]
    measured = dict(zip(past["years"], past["values"], strict=True))
    mean = (measured[2023] + measured[2024] + measured[2025]) / 3
    assert bauen.operand(work, "mean real_wage_growth 2023 2025") == pytest.approx(mean)
    assert 1 < bauen.operand(work, "last total_fertility_rate") < 1.4
    assert "1965" in work.filled("Jahrgang [[calc 1 jahr 2030 - 65]]")


def test_an_answer_out_of_date_is_reported(work: Any, known: dict[str, Any]) -> None:
    """The build goes on, but it says which answer somebody has to look at again."""
    for until, expected in ((date(2020, 1, 31), 1), (date.max, 0)):
        own = fresh(work)
        listed = {"probe": {**RIGHT, "until": until}}
        (place,) = bauen.answer_places(own, known, listed)
        assert own.problems == []
        assert len(own.warnings) == expected
        assert place.until == until.isoformat()


@pytest.mark.parametrize(
    "link",
    [
        "gibt-es-nicht.html",
        "fragen.html#gibt-es-nicht",
        "annahmen.html#p-gibt_es_nicht",
        "rechner.html#u-gibt_es_nicht",
        "index.html#bild=gibt_es_nicht",
        "fragen",
    ],
)
def test_a_dead_link_is_refused(work: Any, known: dict[str, Any], link: str) -> None:
    right = known["d-2.1"]
    assert bauen.place_problems(work, [right]) == []
    found = bauen.place_problems(work, [dataclasses.replace(right, link=link)])
    assert found == [f"Der Link der Stelle «d-2.1» führt ins Leere: {link}"]


def test_every_place_has_an_id_of_its_own_and_a_text(work: Any, known: dict[str, Any]) -> None:
    right = known["d-2.1"]
    cases = {
        "gibt es zweimal": [right, right],
        "keine gültige Kennung": [dataclasses.replace(right, id="Ä/b")],
        "hat keinen Text": [dataclasses.replace(right, pieces=[])],
    }
    for said, places in cases.items():
        found = bauen.place_problems(work, places)
        assert len(found) == 1 and said in found[0]


def test_every_series_has_one_card(work: Any, known: dict[str, Any]) -> None:
    """A new quantity of the model without a card would be found by nobody."""

    def cards_with(change: str) -> list[str]:
        here = fresh(work)
        cards = here.content["zahlen"]["cards"]
        first, second = list(cards.values())[:2]
        if change == "missing":
            del first["series"][0]
        elif change == "twice":
            second["series"].append(first["series"][0])
        elif change == "unknown":
            first["series"].append("fund_of_nobody")
        bauen.number_places(here, known)
        return here.problems

    assert cards_with("nothing") == []
    assert "stehen in keiner Karte" in cards_with("missing")[0]
    assert "stehen in mehr als einer Karte" in cards_with("twice")[0]
    assert "gibt es im Export nicht: fund_of_nobody" in cards_with("unknown")[0]


def test_pages_of_another_state_are_found(work: Any) -> None:
    """Another commit in the foot of a page, or a number the export does not hold any more."""
    assert bauen.state_problems(work) == []
    stand = {**work.site.stand, "commit_short": "nie-gesehen"}
    other = fresh(work, site=dataclasses.replace(work.site, stand=stand))
    assert len(bauen.state_problems(other)) == len(work.pages)
    source = (work.dist / "index.html").read_text(encoding="utf-8")
    shown = f">{work.data['runs']['base']['landmarks']['fund_used_up_first']}</button>"
    assert shown in source
    assert "zeigt 2099" in problem_on(work, source.replace(shown, ">2099</button>", 1))


def problem_on(work: Any, source: str) -> str:
    """The one problem the build finds on a changed start page; empty without a problem."""
    found = bauen.state_problems(fresh(work, pages={"index": stellen.PageReader(source)}))
    assert len(found) <= 1
    return found[0] if found else ""


def test_the_fund_may_be_shown_in_months(work: Any) -> None:
    """The start page of the platform says «13,6 Monate» instead of «113,2 %»."""
    months = work.builder.format_months(work.data["runs"]["base"]["yearly"]["fund_ratio"][0])
    page = (
        '<main><h1>Start</h1><p><button class="zahl" data-woher="q|fund_ratio|base|2025">{}'
        "</button> Monate</p></main>"
    )
    assert problem_on(work, page.format(months)) == ""
    assert "zeigt 99" in problem_on(work, page.format(99))


def test_another_model_is_found(work: Any) -> None:
    """The model may change the examples and leave the base run as it was."""
    name = "beispiel-mehrwertsteuer"
    only = {name: work.settings[name]}
    here = fresh(work, settings=only)
    here.compare_model()
    assert here.problems == []
    runs = {**work.data["runs"], name: copy.deepcopy(work.data["runs"][name])}
    runs[name]["yearly"]["fund_ratio"][20] += 0.01
    here = fresh(work, settings=only, data={**work.data, "runs": runs})
    here.compare_model()
    assert here.problems == [f"Das Modell rechnet «{name}» anders, als die Seite es zeigt"]


LAWS = bauen.WISSEN_DIR / "aussen.yaml"
SOURCES = Path(__file__).parents[1] / "data" / "sources.yaml"
FOOTNOTE = re.compile(
    r"\s*\d{1,3}\s+(?:AS|BBl|SR|Fassung|Eingefügt|Aufgehoben|Ursprünglich|Heute|Betrag|Ausdruck"
    r"|Angenommen|Berichtig|Bezeichnung|Zweiter|Erster|Siehe|Die Änd|Dem Art|In Kraft|Art\. \w+ in)\b"
)
"""A line below the text of a page of a law: from here on, only footnotes follow."""


def words_of(text: str) -> list[str]:
    """The words and numbers of a text, a word divided at the end of a line as one."""
    whole = re.sub(r"[-\u00ad]\s*\n\s*(?!oder\b|und\b)(?=[a-zäöü])", "", text)
    return [word.casefold() for word in re.findall(r"\d+|[^\W\d_]+", whole)]


def law_words(source: Mapping[str, Any]) -> str:
    """All words of a law without its footnotes, from the file in ``data/raw/``."""
    lines = []
    for page in PdfReader(SOURCES.parents[1] / source["file"]).pages:
        for line in page.extract_text().split("\n"):
            if FOOTNOTE.match(line):
                break
            lines.append(line)
    return f" {' '.join(words_of(chr(10).join(lines)))} "


def versions(law: Mapping[str, Any], entry: Mapping[str, Any]) -> list[tuple[str, list[str]]]:
    """The sentences of an article with the source of each version, what lasts and what is dated."""
    lasting = [(law["source"], entry["text"])] if "text" in entry else []
    return lasting + [
        (part.get("source", law["source"]), part["text"]) for part in entry.get("dated", [])
    ]


def invented(laws: Mapping[str, Any], written: Mapping[str, str]) -> list[str]:
    """Sentences of ``aussen.yaml`` that do not stand like this in the file of the law."""
    found = []
    for key, law in laws.items():
        for article, entry in law["articles"].items():
            if entry.get("table"):  # its values as sentences, checked by the test below
                continue
            for source, line in [(s, line) for s, text in versions(law, entry) for line in text]:
                line = re.sub(r"^(Abs\. \w+: |[a-z]\. |Übergangsbestimmung zur AHV 21: )", "", line)
                for part in re.split(r"…|(?<=[a-zäöü)]\.) (?=[A-ZÄÖÜ])", line):
                    # the number of a footnote may stand between two words
                    pattern = r"(?: \d{1,3})? ".join(map(re.escape, words_of(part)))
                    if not re.search(f" {pattern} ", written[source]):
                        found.append(f"{key} {article}: {part}")
    return found


@pytest.fixture(scope="module")
def laws() -> tuple[dict[str, Any], dict[str, str]]:
    """The laws of ``aussen.yaml`` and the words of their files."""
    listed, sources = read_yaml(LAWS)["laws"], read_yaml(SOURCES)["sources"]
    used = {
        source
        for law in listed.values()
        for entry in law["articles"].values()
        for source, _ in versions(law, entry)
    }
    return listed, {source: law_words(sources[source]) for source in used}


def test_the_laws_stand_as_they_are_written(laws: tuple[dict[str, Any], dict[str, str]]) -> None:
    """Every sentence stands in the file of the law, which has the state the place names."""
    listed, written = laws
    assert invented(listed, written) == []
    sources = read_yaml(SOURCES)["sources"]
    for key, law in listed.items():
        stand = re.search(r"Stand am (.+)", sources[law["source"]]["title"])
        if stand:
            assert stand[1] == law["stand"], key
        else:  # an ordinance of one day says from when it counts
            assert f" {' '.join(words_of(law['stand']))} " in written[law["source"]], key


@pytest.mark.parametrize(
    ("law", "article", "old", "new"),
    [
        ("ahvg", "21", "65. Altersjahr", "66. Altersjahr"),
        ("ahvg", "23", "sofern sie", "auch wenn sie nicht"),
        ("bv", "112", "maximal das Doppelte", "maximal das Dreifache"),
    ],
)
def test_a_sentence_no_law_says_is_found(
    laws: tuple[dict[str, Any], dict[str, str]], law: str, article: str, old: str, new: str
) -> None:
    """One changed word or number is enough."""
    listed, written = laws
    broken = copy.deepcopy(listed)
    text = broken[law]["articles"][article]["text"]
    assert any(old in line for line in text)
    broken[law]["articles"][article]["text"] = [line.replace(old, new) for line in text]
    assert len(invented(broken, written)) == 1


def test_the_tables_of_the_laws_hold_their_values(
    laws: tuple[dict[str, Any], dict[str, str]],
) -> None:
    """The numbers of an article that is a table stand in its file."""
    listed, written = laws
    tables = [
        (article, source, text)
        for law in listed.values()
        for article, entry in law["articles"].items()
        if entry.get("table")
        for source, text in versions(law, entry)
    ]
    assert len(tables) == 6  # the scale for the self-employed has three parts, two of them dated
    for article, source, text in tables:
        numbers = re.findall(r"\d+,\d+|\d+ \d{3}", " ".join(text))
        assert len(numbers) >= 2, article
        gone = [n for n in numbers if f" {n.replace(',', ' ')} " not in written[source]]
        assert gone == [], article


def test_the_amounts_that_change_stand_in_the_law(
    laws: Any, dist: Path, result: dict[str, Any]
) -> None:
    """The old amount in the law of today, the new one in the law of tomorrow. The multiples of the
    smallest pension are no numbers of the law, so only the first of them is looked up."""
    _, written = laws
    amounts = read_yaml(LAWS)["amounts"]
    facts = read_json(dist / "daten" / "wissen" / f"chat-{result['commit']}.json")
    changes = facts["changes"]
    assert len(changes) == sum(len(one.get("times", [1])) for one in amounts)
    assert {"since": "2027-01-01", "old": 1260, "new": 1280} in changes
    assert {"since": "2027-01-01", "old": 2520, "new": 2560} in changes
    today = " ".join(written[source] for source in ("ahvg_2026", "ahvv_2026"))
    later = " ".join(written[source] for source in ("rentenanpassung_2027", "ahvv_2027"))
    parts = {part for one in amounts if isinstance(one.get("old"), list) for part in one["old"]}
    assert parts == {435, 70, 25}, "the smallest contribution with IV and EO"
    sources = read_yaml(SOURCES)["sources"]
    before, after = (law_words(sources[f"rentenanpassung_{year}"]) for year in (2025, 2027))
    assert all(f" {part} " in before for part in parts)
    assert all(f" {part} " in after for part in (444, 71, 26))
    for one in amounts:
        if isinstance(one.get("old"), list):
            continue
        first = next(c for c in changes if c["old"] == one.get("old", 1260))
        old, new = (
            f" {n:,} ".replace(",", " " if n > 9999 else "") for n in (first["old"], first["new"])
        )
        assert old in today, one
        assert new in later, one


def test_amounts_and_age_limits_need_a_year() -> None:
    """«Eine volle Rente: 1’260 Franken» would be wrong from one day to the next."""
    amounts = [{"since": date(2027, 1, 1), "old": [435, 70, 25], "new": [444, 71, 26]}]
    work = SimpleNamespace(content={"aussen": {"amounts": amounts}})

    def found(text: str, kind: str = "answer", **more: str) -> int:
        piece = bauen.Piece(text, **more)
        return len(bauen.date_problems(work, [bauen.Place("a", kind, "", "", [piece])]))

    # An amount that changes on a day: the year stands in the same sentence.
    assert found("2026 gilt etwas Neues. Der Mindestbeitrag beträgt 530 Franken.") == 1
    assert found("Der Mindestbeitrag beträgt 541 Franken.", kind="office") == 1
    assert found("2026 beträgt der Mindestbeitrag 530 Franken, ab 2027 sind es 541.") == 0
    assert found("Der Mindestbeitrag beträgt 530 Franken.", until="2026-12-31") == 0
    # Every other amount: there or in the sentence before.
    for undated in ("Der Freibetrag beträgt 16’800 Franken.", "Das kostet 4,2 Mrd. Fr. im Jahr."):
        assert found(undated) == 1, undated
        assert found(f"Das galt 2026. {undated}") == 0, undated
        assert found(f"Das galt 2026. Es ist so. {undated}") == 1, undated
    # An age limit needs it in the same sentence.
    for undated in (
        "Man kann die Rente ab 63 vorbeziehen.",
        "Das Referenzalter liegt bei 64 Jahren.",
        "Eine Rente bekommen Kinder bis 18 Jahre.",
        "Sie müssen mindestens 45 Jahre alt sein.",
        "Es gilt Rentenalter 65.",
        "Beiträge zahlt man ab dem Jahr nach dem 20. Geburtstag.",
    ):
        assert found(undated) == 1, undated
        assert found(f"Das galt 2026. {undated}") == 1, undated
        assert found(f"{undated} Mehr weiss niemand. {bauen.AS_OF} 24. Dezember 2026.") == 0
        assert found(undated, kind="decision") == 0
    for harmless in (
        "Geburten wirken erst nach rund 20 Jahren.",
        "Auf 100 Personen von 20 bis 64 Jahren kommen 33 Personen ab 65.",
        "Es waren 530 Personen.",
        "Der Fonds steht bei 66 Prozent.",
    ):
        assert found(harmless) == 0, harmless


def test_no_text_forgets_the_women_born_before_1964() -> None:
    """A date does not help here, the acceptance found one with a date in the sentence before."""

    def found(text: str) -> int:
        return len(bauen.forgotten_women(bauen.Place("a", "office", "", "", [bauen.Piece(text)])))

    vote = "Volk und Stände haben die Reform am 25. September 2022 angenommen."
    assert found(f"{vote} Frauen und Männer haben damit das gleiche Referenzalter von 65.") == 1
    assert found("2026 gilt für alle das Rentenalter 65.") == 1
    assert found("Für Männer und für Frauen ab Jahrgang 1964 gilt das Referenzalter 65.") == 0
    assert found("Für Männer gilt das Referenzalter 65.") == 0
    # Women born in 1960 or before got their pension at 64.
    some = "Für Frauen mit Jahrgang 1961 bis 1963 liegt es etwas tiefer."
    assert found(f"Das Referenzalter ist 65. {some}") == 1
    assert found(f"Für Frauen bis Jahrgang 1960 ist es 64. {some}") == 0
    assert found("Frauen leben länger. Das Referenzalter der Männer ist 65.") == 0


def test_an_answer_about_a_law_ends_with_the_day_it_was_compared(
    laws: Any, known: dict[str, Any]
) -> None:
    listed, _ = laws
    day = bauen.day_in_words(listed["ahvg"]["compared"])
    text = known["antwort.vorher_sterben"].pieces[0].text
    assert text.endswith(f"{bauen.AS_OF} {day}.")
    assert bauen.AS_OF not in known["antwort.fonds_leer"].pieces[0].text


def test_somebody_has_read_every_law_for_today(laws: Any, known: dict[str, Any]) -> None:
    """The laws change every January. The page says from that day on that nobody has read them
    again, and this test asks for it."""
    listed, written = laws
    for key, law in listed.items():
        assert law["checked"] >= date.today(), (
            f"{key}: Den Wortlaut in aussen.yaml mit der neuen Fassung bei Fedlex vergleichen"
            f" ({law['page']}), dann «compared» und «checked» nachführen"
        )
        # What parliament or the government decides next spring is not on Fedlex today.
        assert timedelta(0) < law["checked"] - law["compared"] < timedelta(days=230), key
        assert law["compared"] <= date.today(), key
        for article in law["articles"]:
            place = known[f"gesetz.{key}-{article}"]
            assert place.checked == law["checked"].isoformat()
            assert f"verglichen am {law['compared'].day}. " in place.page
    # The ordinance of 2027 lies in the repository. What has no date stands in both versions.
    assert "ahvv_2027" in written
    lasting = copy.deepcopy(listed["ahvv"])
    for entry in lasting["articles"].values():
        entry.pop("dated", None)
    assert invented({"ahvv": {**lasting, "source": "ahvv_2027"}}, written) == []


def test_an_answer_is_read_no_longer_than_its_law(known: dict[str, Any]) -> None:
    answers = [place for place in known.values() if place.kind == "answer"]
    on_laws = [p for p in answers if any(source.startswith("gesetz.") for source in p.read)]
    assert len(on_laws) > 40
    assert all(place.checked for place in on_laws)


def test_the_search_shows_the_law_of_the_day(
    dist: Path, result: dict[str, Any], tmp_path: Path
) -> None:
    """The minimum contribution changes on 1 January 2027, and nobody has to do anything for it."""
    index = read_json(dist / "daten" / "wissen" / f"index-{result['commit']}.json")
    days = ["2026-12-31", "2027-01-01", "2027-01-02", "2028-01-01"]
    script = """
        const find = (id, today) => logic.hitsFor(data.index, data.asked[id], "", { count: 9, weak: true, today }).find((hit) => hit.id === id);
        answer(data.days.map((day) => Object.keys(data.asked).map((id) => find(id, day) ?? null)));
        """
    asked = {
        "gesetz.ahvg-10": "Art. 10 AHVG: Beiträge der nichterwerbstätigen Versicherten",
        "gesetz.ahvv-21": "Art. 21 AHVV: Sinkende Beitragsskala für Selbstständigerwerbende",
    }
    found = run_node(tmp_path, script, {"index": index, "days": days, "asked": asked})
    lines = [[hit["sentence"] for hit in hits] for hits in found]
    for contribution, scale in lines[:1]:
        assert (
            "bis 31. Dezember 2026: Abs. 1: Der Mindestbeitrag beträgt 435 Franken" in contribution
        )
        assert "10 100 Franken" in scale
        assert not {"444", "10 300"} & {n for n in ("444", "10 300") if n in contribution + scale}
    for contribution, scale in lines[1:]:
        assert "ab 1. Januar 2027" in contribution
        assert "444 Franken" in contribution
        assert "10 300 Franken" in scale
        assert "435" not in contribution
        assert "10 100" not in scale
    assert [[hit["unread"] for hit in hits] for hits in found] == [[False] * 2] * 3 + [[True] * 2]


def test_an_amount_that_changes_on_a_day_says_so(laws: Any, known: dict[str, Any]) -> None:
    """What is no law yet, or not much longer, names its day in words and as data for the browser."""
    listed, _ = laws
    seen = 0
    for key, law in listed.items():
        for article, entry in law["articles"].items():
            place = known[f"gesetz.{key}-{article}"]
            for piece in place.pieces:
                day = piece.since or piece.until
                if day:
                    seen += 1
                    assert piece.text.startswith("Das gilt ")
                    assert day[:4] in piece.text.split("\n")[0]
            # A later version of the file is never read as the law of today.
            late = {law["source"]} if "from" in law else set()
            late |= {d["source"] for d in entry.get("dated", []) if "from" in d and "source" in d}
            assert len([one for one in place.pieces if one.since]) >= len(late), place.id
    assert seen >= 5


@pytest.mark.parametrize("born", ["1961", "1962", "1963"])
def test_the_age_of_the_women_of_the_transition_stands_at_the_article(
    known: dict[str, Any], born: str
) -> None:
    """Without it, the place would prove 65 years for women who may retire earlier."""
    text = "\n".join(piece.text for piece in known["gesetz.ahvg-21"].pieces)
    assert re.search(rf"64 Jahren und \w+ Monaten für Frauen mit Jahrgang {born}", text)


def test_a_fixed_sentence_names_a_real_place(work: Any, known: dict[str, Any]) -> None:
    here = fresh(work)
    next(iter(here.content["faelle"]["cases"].values()))["read"] = "gibt.es-nicht"
    bauen.index_of(here, list(known.values()), {})
    assert len(here.problems) == 1 and "gibt.es-nicht" in here.problems[0]


# --------------------------------------------------------------------------------------
# What people ask
# --------------------------------------------------------------------------------------

QUESTIONS = {
    "wann ist die ahv pleite": "antwort.fonds_leer",
    "Wie lange reicht das gelt noch": "antwort.fonds_leer",
    "Wann ist das Erspartte aufgebraucht?": "antwort.fonds_leer",
    "Gibt es die AHV noch wenn ich alt bin?": "antwort.renten_weg",
    "Was passiert, wenn man einfach gar nichts macht?": "antwort.nichts_tun",
    "Wie viel Geld liegt momentan im AHV-Topf?": "antwort.fonds_heute",
    "wie viel schulden hat die ahv": "antwort.schulden",
    "schulden iv bei ahv": "antwort.invalidenversicherung",
    "Ab wann gibt die AHV mehr aus als sie einnimmt?": "antwort.defizit_ab",
    "Finanzierungslücke 2040 in Franken": "zahl.finanzierungsluecke",
    "Wie viel mehr Mehrwertsteuer bräuchte es, damit die Rechnung aufgeht?": "antwort.was_braucht_es",
    "Mehrwertsteur AHV Erhöhung": "antwort.mehrwertsteuer",
    "Lohnabzüge erhöhen Effekt": "antwort.lohnbeitraege",
    "Was bringt es, wenn alle bis 67 arbeiten?": "antwort.rentenalter_67",
    "Rentenlater an Lebenserwartung koppeln": "antwort.kopplung",
    "Ab welchem Jahrgang müsste man länger arbeiten?": "antwort.betroffene_jahrgaenge",
    "Geht es auch ohne höheres Rentenalter?": "antwort.ohne_hoeheres_rentenalter",
    "was wäre wenn man nach 44 jahren arbeit aufhören darf": "antwort.arbeitsjahre",
    "habt ihr bedacht dass leute auf dem bau früher sterben": "antwort.berufe",
    "Was kostet uns die dreizehnte Rente?": "antwort.dreizehnte",
    "Wer bezahlt am Ende die zusätzliche Monatsrente?": "antwort.dreizehnte_finanzierung",
    "Wie viele Leute arbeiten heute für einen einzigen Rentner?": "antwort.verhaeltnis",
    "Babyboomer Pensionierungswelle": "antwort.babyboomer",
    "Was passiert, wenn wir alle immer älter werden?": "antwort.laenger_leben",
    "Wie stark hängt die AHV von der Zuwanderung ab?": "antwort.zuwanderung",
    "Was passiert mit der AHV, wenn keine Ausländer mehr kommen?": "antwort.ohne_zuwanderung",
    "Nehmen Ausländer mehr aus der AHV raus, als sie einzahlen?": "antwort.auslaender",
    "würden mehr babys die ahv retten": "antwort.mehr_kinder",
    "Was ändert sich an den Finanzen, wenn weniger Kinder geboren werden?": "antwort.geburten",
    "Würde es etwas ändern, wenn die Löhne stärker steigen?": "antwort.loehne",
    "Was macht die Teuerung mit den Renten und der Kasse?": "antwort.teuerung",
    "verspekuliert die ahv unser geld an der börse": "antwort.rendite",
    "Was, wenn wieder eine Krise wie Corona kommt?": "antwort.krise",
    "Was würde es bringen, wenn man die Renten einfriert?": "antwort.renten_einfrieren",
    "Warum steigt die AHV nur alle zwei Jahre?": "antwort.rentenerhoehung",
    "Wie viel steuert der Bund aus der Staatskasse bei?": "antwort.bund",
    "Fliesst Geld vom Glücksspiel und vom Schnaps in die Altersvorsorge?": "antwort.spielbanken",
    "Könnte die Nationalbank mit ihren Gewinnen das Loch stopfen?": "antwort.andere_quellen",
    "Wie viel wird mir vom Lohn für die AHV abgezogen": "antwort.beitragssatz",
    "Sparen die Jungen für sich selber oder geht das Geld direkt an die Alten?": "antwort.umlageverfahren",
    "Was ist der Unterschied zwischen der AHV und der Pensionskasse?": "antwort.nur_ahv",
    "Durchschnittsrente Schweiz": "antwort.durchschnittsrente",
    "Was kostet es, wenn Ehepaare zwei volle Renten bekommen?": "antwort.ehepaare",
    "Wie viel spart die AHV, wenn man die Witwenrenten kürzt?": "antwort.witwen_kosten",
    "Renten ins Ausland": "antwort.renten_ausland",
    "Frauen Rentenalter 65 Ersparnis": "antwort.ahv21",
    "AHV 2030 Reform": "antwort.ahv_2030",
    "Welche Abstimmungen sind in den Zahlen schon drin?": "antwort.welche_gesetze",
    "Schon vor 30 Jahren hiess es, die AHV gehe bankrott, warum ist das nie passiert?": "antwort.fruehere_prognosen",
    "Wie fest kann man sich auf diese Kurven verlassen?": "antwort.vertrauen",
    "Wo sind eure Zahlen am unsichersten?": "antwort.wo_ungenau",
    "Wie könnt ihr heute wissen, was 2130 ist?": "antwort.wie_weit",
    "Warum habt ihr andere Zahlen als der Bund?": "antwort.bund_anders",
    "Der Bund hat sich doch beim letzten Mal verrechnet, habt ihr den Fehler übernommen?": "antwort.bund_verrechnet",
    "Woher haben die eigentlich diese Zahlen?": "antwort.quellen",
    "Wie alt sind eure Zahlen und wann wurden sie das lezte Mal nachgeführt?": "antwort.aktualitaet",
    "wie rechnet ihr das eigentlich aus": "antwort.wie_rechnet",
    "Wurde das alles mit KI gemacht?": "antwort.ki_gebaut",
    "Ist das Ganze von einer Partei gesteuret?": "antwort.wer",
    "Ist der Quellcode vom Modell öffentlich?": "antwort.code",
    "Darf ich eure Grafiken für meinen Schulvortrag verwenden?": "antwort.verwenden",
    "daten excel download": "antwort.herunterladen",
    "Kann ich Rentenalter und Mehrwertsteuer gleichzeitig ändern?": "antwort.mehrere_aenderungen",
    "Wie stelle ich alles wieder auf Anfang?": "antwort.zuruecksetzen",
    "Wie speichere ich mein Ergebnis, damit ich es meinem Bruder schicken kann?": "antwort.einstellung_teilen",
    "Seite auf franzöisch": "antwort.sprachen",
    "Was heisst Umlageergebniss?": "begriff.umlageergebnis",
    "Schrift grösser machen": "ueber.barrierefreiheit",
    "Sind das heutige Franken oder mit Teuerung?": "antwort.preise",
    "bekommen die jungen später weniger ahv als die rentner heute": "antwort.rente_der_jungen",
    "rentner pro arbeiter 2050": "zahl.erwerbstaetige_je_rente",
    "Unterschied Umlageergebnis Betriebsergebnis": "antwort.betriebsergebnis",
    "Wie viel Geld von AHV geht in Ausland?": "antwort.renten_ausland",
    "Muss ich am Ende doch bis 67 arbieten?": "antwort.rentenalter_heute",
    "Wie viele Milliarden bringt Rentenalter 67 pro Jahr?": "antwort.rentenalter_67",
    "Was kostet es uns, wenn die Reform erst in zehn Jahren kommt?": "antwort.spaeter_handeln",
    "Glossar Fachbegriffe": "antwort.fachbegriffe",
    "wie viel teurer wird der einkauf wenn die mwst für die ahv steigt": "antwort.einkauf_teurer",
    "wo sind die regler auf dem handy": "antwort.regler_handy",
    "Was kann euer Modell nicht?": "antwort.grenzen_modell",
    "Ausgaben 2060": "zahl.ausgaben",
    "Bevölkerung 2040": "zahl.bevoelkerung",
    "Wie viel zahlt der Bund 2045?": "zahl.bundesbeitrag",
    "was ist die ahv": "antwort.was_ist_ahv",
    "wer bekommt ahv": "antwort.wer_bekommt",
    "ahv 2050": "antwort.fonds_2050",
    "Warum hat die AHV zu wenig Geld?": "antwort.ausgaben_steigen",
    "Was sind die grössten Risiken für die AHV?": "antwort.risiken",
    "Wer verwaltet das Geld der AHV?": "antwort.wer_verwaltet",
    "unterschied ahv iv": "antwort.iv_unterschied",
    "wann wird die ahv ausbezahlt": "antwort.auszahlung",
    "zahlen ausländer in die ahv ein": "antwort.auslaender",
    "gleicht die ahv die teuerung aus": "antwort.kaufkraft",
    "kann ich den zahlen vertrauen": "antwort.vertrauen",
    "AHV Kontoauszug bestellen": "antwort.persoenliche_fragen",
}
"""Question -> the place that answers it. Written by AI agents that had not seen the website."""

WORDS = {
    "rentenalter": "antwort.rentenalter_heute",
    "zuwanderung": "antwort.zuwanderung",
    "mwst": "antwort.mehrwertsteuer",
    "lohnbeitrag": "antwort.lohnbeitraege",
    "Lohnabzug": "antwort.beitragssatz",
    "AHV": "antwort.was_ist_ahv",
    "AVS": "antwort.was_ist_ahv",
    "Fonds": "antwort.wozu_fonds",
    "Defizit": "antwort.defizit_ab",
    "Einnahmen": "antwort.einnahmen",
    "Ausgaben": "antwort.ausgaben",
    "Rendite": "antwort.rendite",
    "Teuerung": "antwort.teuerung",
    "Löhne": "antwort.loehne",
    "Geburten": "antwort.geburten",
    "Lebenserwartung": "antwort.annahme_lebenserwartung",
    "Babyboomer": "antwort.babyboomer",
    "13. Rente": "antwort.dreizehnte",
    "Witwenrente": "antwort.witwenrente_wer",
    "Ergänzungsleistungen": "antwort.ergaenzungsleistungen",
    "Heiratsstrafe": "antwort.ehepaare",
    "Frühpensionierung": "antwort.frueher_aufhoeren",
    "Mindestrente": "antwort.minimalrente",
    "Abstimmung": "antwort.naechste_abstimmung",
    "AHV 21": "antwort.ahv21",
    "Umlageverfahren": "antwort.umlageverfahren",
    "Mischindex": "begriff.mischindex",
    "Szenarien": "antwort.szenarien",
    "Quellen": "antwort.quellen",
    "Datenschutz": "antwort.datenschutz",
    "Kontakt": "antwort.kontakt",
}
"""What people type into the field in the head of the page: a single word -> the first hit."""


def hits_of(
    dist: Path, tmp_path: Path, result: dict[str, Any], asked: list[str]
) -> list[list[str]]:
    index = read_json(dist / "daten" / "wissen" / f"index-{result['commit']}.json")
    # On a fixed day: an answer that ends with a vote is there before it and not after it.
    script = """
      const day = { today: "2026-12-24" };
      answer(data.asked.map((q) => logic.hitsFor(data.index, q, "", day).map((h) => h.id)));
    """
    return run_node(tmp_path, script, {"index": index, "asked": asked})


def test_an_answer_about_the_platform_waits_for_its_page_and_its_stage() -> None:
    """The page «Vorträge» comes with stage 3. In stage 1 only the team has an account."""
    plain = {"text": "Für alle."}

    def of(stage: int, *pages: str) -> dict[str, Any]:
        answers = {
            "vortraege": {"page": "folien", **plain},
            "konto": {"page": "konto", "stage": 2, "text_2": "Mit Einladung.", **plain},
            "kontakt": {**plain},
        }
        content = {
            "antworten": {"answers": answers},
            "alltag": {"places": {f"antwort.{key}": {} for key in answers}},
            "lagen": {
                "site": {"answers": ["vortraege", "kontakt"]},
                "near": {"zum_konto": ["konto"]},
                "account_rules": [{"answer": "konto"}],
                "topic_rules": [{"answer": "konto"}],
            },
        }
        built = {page: SimpleNamespace(stage=stage) for page in ("index", *pages)}
        bauen.leave_out_waiting(SimpleNamespace(content=content, pages=built))
        left = list(answers)
        assert list(content["alltag"]["places"]) == [f"antwort.{key}" for key in left]
        lagen = content["lagen"]
        assert {*lagen["site"]["answers"], *lagen["near"]["zum_konto"]} == {*left}
        for name in ("account_rules", "topic_rules"):
            assert {rule["answer"] for rule in lagen[name]} == {"konto"} & {*left}
        return answers

    assert list(of(1, "konto")) == ["kontakt"]
    assert of(2, "konto")["konto"]["text"] == "Mit Einladung."
    late = of(3, "konto", "folien")
    assert list(late) == ["vortraege", "konto", "kontakt"]
    assert late["konto"]["text"] == "Für alle."
    assert not any("text_2" in entry for entry in late.values())


def test_a_page_drawn_by_a_script_is_a_place_with_its_description() -> None:
    page = (
        '<head><meta name="description" content="Folien bauen."></head>'
        "<main><h1>Vorträge</h1><div data-platz></div></main>"
    )
    place = stellen.drawn_place("folien", stellen.PageReader(page))
    assert (place.id, place.link, place.title) == ("folien", "folien.html", "Vorträge")
    assert [piece.text for piece in place.pieces] == ["Folien bauen."]


PLATFORM = Path(__file__).parents[1] / "web" / "texts" / "de" / "plattform"


def test_answers_about_the_platform_name_buttons_and_pages_that_exist() -> None:
    texts = "".join(path.read_text(encoding="utf-8") for path in PLATFORM.glob("*.yaml"))
    titles = "".join(path.read_text(encoding="utf-8") for path in PLATFORM.glob("seiten/*.md"))
    answers = read_yaml(bauen.WISSEN_DIR / "antworten.yaml")["answers"]
    about = {key: entry for key, entry in answers.items() if "page" in entry}
    assert len(about) >= 25
    named = [
        (key, name)
        for key, entry in about.items()
        for name in re.findall("«(.*?)»", entry["text"] + entry.get("text_2", ""))
    ]
    gone = [
        (key, name)
        for key, name in named
        if f'"{name}"' not in texts and f"title: {name}\n" not in titles
    ]
    assert gone == []


def test_the_cards_an_answer_leads_to_are_drawn_by_the_page() -> None:
    folder = PLATFORM.parents[2] / "static" / "js" / "plattform" / "konten"
    scripts = "".join((folder / f"{name}.js").read_text("utf-8") for name in ("konto", "person"))
    drawn = {*re.findall(r'card\(\s*"(\w+)"', scripts)}
    assert {*bauen.DRAWN["konto"]} <= drawn


@pytest.fixture(scope="module", params=[2, 3])
def open_platform(request: pytest.FixtureRequest, dist: Path, work: Any) -> Any:
    """The same website at a later stage: its pages with their title and description."""
    pages = copy.copy(work.pages)
    for path in PLATFORM.glob("seiten/*.md"):
        head = dict(re.findall(r"(?m)^(\w+): (.*)$", path.read_text(encoding="utf-8")))
        if int(head["stufe"]) > request.param or path.stem in pages:
            continue
        hidden = '<meta name="robots" content="noindex">' if head.get("suche") == "nein" else ""
        pages[path.stem] = stellen.PageReader(
            f'<head><meta name="description" content="{head["description"]}">{hidden}</head>'
            f"<body><main><h1>{head['title']}</h1><div data-platz></div></main></body>"
        )
    pages["index"] = copy.copy(pages["index"])
    pages["index"].stage = request.param
    content = {name: read_yaml(bauen.WISSEN_DIR / f"{name}.yaml") for name in bauen.CONTENT}
    later = fresh(work, pages=pages, content=content)
    bauen.leave_out_waiting(later)
    return later


def test_the_answers_about_accounts_come_with_their_stage(work: Any, open_platform: Any) -> None:
    """Each is checked like every other answer: numbers, links and the places it names."""
    about = {
        key: entry
        for key, entry in read_yaml(bauen.WISSEN_DIR / "antworten.yaml")["answers"].items()
        if "stage" in entry
    }
    assert not {*about} & {*work.content["antworten"]["answers"]}, "stage 1 has no accounts"
    stage = open_platform.pages["index"].stage
    expected = {key for key, entry in about.items() if entry["stage"] <= stage}
    places = bauen.gather(open_platform)
    assert open_platform.problems + bauen.place_problems(open_platform, places) == []
    shown = {place.id.removeprefix("antwort."): place for place in places}
    assert {*about} & {*shown} == expected
    assert shown["konto_zugang"].link == "konto.html#zugang"
    known = {place.id: place for place in places}
    file = bauen.file_of(shown["konto_zugang"], known)
    assert [one["link"] for one in file["read"]] == ["konto.html#zugang"]
    assert ("Einladung" in shown["konto_eroeffnen"].pieces[0].text) == (stage == 2)


BEFORE = {"use": 25, "facts": 148, "charts": 0}
"""How many of our own everyday questions did not find their answer among the first three on
c335c929, before the search became careful with personal questions. It may never be more."""

MEANT = {
    "Expats und AHV",
    "Rente sicher später",
    "Bekomme ich die dreizehnte Rente trotzdem?",
    "Zahlen Zugewanderte unsere Pensionen?",
    "Wird gerade über eine Änderung bei Hinterlassenen beraten?",
}
"""Here the compensation office takes a place on purpose: they may ask for themselves."""


CHARTS = bauen.WISSEN_DIR.parent / "fakten"


@pytest.fixture(scope="module")
def full_index(work: Any, known: dict[str, Any]) -> dict[str, Any]:
    """The index as the website has it, with the everyday questions and words of the charts."""
    everyday = read_yaml(CHARTS / "alltagswoerter.yaml")
    asked = {}
    for path in sorted(CHARTS.glob("*.yaml")):
        if "about" in (chart := read_yaml(path)):
            words, own = chart["about"]["words"], everyday[path.stem].split(",")
            asked[f"grafiken.{path.stem}"] = {
                "questions": chart["about"]["questions"],
                "core": words,
                "words": [*words, *(word.strip() for word in own)],
            }
    index: dict[str, Any] = bauen.index_of(fresh(work), list(known.values()), asked)
    return index | {"charts_asked": {key: one["questions"] for key, one in asked.items()}}


@pytest.mark.parametrize("group", BEFORE)
def test_no_more_everyday_questions_miss_their_answer_than_before(
    tmp_path: Path, work: Any, full_index: dict[str, Any], group: str
) -> None:
    """New questions do not show what a change takes away, only the old ones do.

    The advice for personal questions once took away one in seven answers about the website:
    «Wo ändere ich einen Wert?» showed nothing but the compensation office. Six measurements with
    new questions had not noticed.
    """
    lagen, everyday = work.content["lagen"], work.content["alltag"]["places"]
    use = {f"antwort.{key}" for key in lagen["site"]["answers"]}
    own = {f"antwort.{key}" for key in (*lagen["own"], *lagen["claims"], lagen["guide"]["answer"])}
    answers = {key for key in everyday if key.startswith("antwort.")}
    meant = {"use": answers & use, "facts": answers - use - own}
    questions = (
        full_index["charts_asked"]
        if group == "charts"
        else {key: everyday[key].get("questions", []) for key in meant[group]}
    )
    known = {place["id"] for place in full_index["places"]}
    asked = [(q, key) for key, listed in sorted(questions.items()) if key in known for q in listed]
    only = {"today": "2026-12-25"} | ({} if group == "charts" else {"kinds": ["answer"]})
    script = """
      const ids = (q) => logic.hitsFor(data.index, q, "", data.only).map((hit) => hit.id);
      answer(data.asked.map((q) => ids(q)));
    """
    missed = []
    for start in range(0, len(asked), 200):  # in parts, so that a busy computer has time enough
        part = asked[start : start + 200]
        data = {"index": full_index, "asked": [q for q, _ in part], "only": only}
        hits = run_node(tmp_path, script, data)
        missed += [q for (q, key), ids in zip(part, hits, strict=True) if key not in ids[:3]]
    assert len(asked) >= {"use": 1100, "facts": 5500, "charts": 400}[group]
    assert len({*missed} - MEANT) <= BEFORE[group], missed


def test_a_single_word_leads_to_its_main_place(
    dist: Path, tmp_path: Path, result: dict[str, Any]
) -> None:
    """Many places name «Rentenalter». The answer to the plain question stands first."""
    found = hits_of(dist, tmp_path, result, list(WORDS))
    first = {word: hits[:1] for word, hits in zip(WORDS, found, strict=True)}
    assert first == {word: [place] for word, place in WORDS.items()}


def test_a_hit_with_numbers_says_at_which_prices_and_leaves_out_what_is_missing(
    dist: Path, result: dict[str, Any]
) -> None:
    """The first year of a run has no result of the investments."""
    index = read_json(dist / "daten" / "wissen" / f"index-{result['commit']}.json")
    lines = {place["id"]: place["text"] for place in index["places"] if place["kind"] == "number"}
    assert ", zu Preisen von 2025. Alles, was die AHV" in lines["zahl.ausgaben"]
    assert lines["zahl.anlageergebnis"].startswith("2030: ")
    assert [key for key, line in lines.items() if "None" in line] == []
    card = read_json(dist / "daten" / "wissen" / result["commit"] / "zahl.ausgaben.json")
    assert [one["title"] for one in card["series"]] == ["Zu Preisen von 2025", "Laufende Preise"]


def test_the_rules_for_hard_situations_lead_to_answers_that_exist(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    """A rule with an answer or a group that is gone must stop the build, not fail in the browser."""
    index = read_json(dist / "daten" / "wissen" / f"index-{result['commit']}.json")
    known = {place["id"] for place in index["places"]}
    rules = index["situations"]["rules"]
    assert {answer for rule in rules for answer in rule["answers"]} <= known
    assert index["situations"]["words"].keys() >= {g for r in rules for g in r["all"] + r["none"]}
    broken = fresh(work)
    broken.content["lagen"] = {
        "words": {"tod": ["Gestorben"]},
        "rules": [{"lage": "tod", "all": ["tod", "familie"], "answers": ["trost"]}],
        "guide": {"answer": "rat", "without": [], "self": ["ich"], "hard": ["tod"]}
        | {"need": [], "other": [], "general": [], "factual": [], "pension": []}
        | {"many": "wir", "count": "wir", "aside": ["neben"]},
        "first": "tod",
        "own": ["trost"],
        "claims": ["anspruch"],
        "site": {"named": ["seite"], "answers": [], "account": "nah"}
        | {"sure": "nah", "office": "nah", "aside": "nah", "help": "hilfe"},
        "account_rules": [{"all": ["nah"], "none": [], "answer": "fern"}],
        "topic_rules": [{"all": ["nah"], "none": [], "answer": "fern"}],
        "near": {"nah": ["fern"]},
    }
    bauen.situations(broken, known)
    assert broken.problems == [
        "lagen.yaml, tod: «Gestorben» kommt so in keiner Frage vor",
        "lagen.yaml: «familie» gibt es nicht",
        "lagen.yaml: «ich» gibt es nicht",
        "lagen.yaml: «nah» gibt es nicht",
        "lagen.yaml: «neben» gibt es nicht",
        "lagen.yaml: «seite» gibt es nicht",
        "lagen.yaml: «wir» gibt es nicht",
        "lagen.yaml: «antwort.anspruch» gibt es nicht",
        "lagen.yaml: «antwort.fern» gibt es nicht",
        "lagen.yaml: «antwort.hilfe» gibt es nicht",
        "lagen.yaml: «antwort.rat» gibt es nicht",
        "lagen.yaml: «antwort.trost» gibt es nicht",
    ]


def test_every_word_our_own_everyday_words_stand_for_is_on_the_website(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    """A word that leads nowhere any more is struck from ``suchwoerter.yaml``."""
    index = read_json(dist / "daten" / "wissen" / f"index-{result['commit']}.json")
    own = work.content["suchwoerter"]["words"]
    dead = [
        f"{word}: {term}"
        for word, terms in own.items()
        for term in terms
        if not all(suchindex.stem(one) in index["terms"] for one in suchindex.words(term))
    ]
    assert len(own) > 50 and dead == []
    assert set(work.builder.everyday_words("de")) < set(index["words"])


def test_an_everyday_word_stands_in_one_of_the_two_files_only(work: Any) -> None:
    broken = fresh(work)
    broken.content["suchwoerter"]["words"]["Rentenalter"] = ["Referenzalter"]
    bauen.everyday_words(broken)
    assert broken.problems == ["suchwoerter.yaml: steht schon in der anderen: rentenalter"]


def test_everyday_questions_find_their_answer(
    dist: Path, tmp_path: Path, result: dict[str, Any]
) -> None:
    """At least 19 of 20 stand among the first three hits.

    The questions are known, so this is no measurement of the search (that takes new questions,
    see the acceptance plan). It tells when a change makes the search worse.
    """
    found = hits_of(dist, tmp_path, result, list(QUESTIONS))
    missed = [
        q for (q, place), hits in zip(QUESTIONS.items(), found, strict=True) if place not in hits
    ]
    assert len(QUESTIONS) >= 60
    assert len(missed) <= len(QUESTIONS) / 20, missed


# --------------------------------------------------------------------------------------
# The questions for the AI (acceptance 133.1)
# --------------------------------------------------------------------------------------

CATALOGUE = Path(__file__).parents[1] / "server" / "betrieb" / "ki" / "fragen.yaml"
INTERFACE = Path(__file__).parents[1] / "server" / "schnittstelle.yaml"
WITH_FACTS = ("answer", "correct", "limit")


def catalogue() -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """The groups of the catalogue and its questions, each with the letter of its group."""
    content = read_yaml(CATALOGUE)
    return content["groups"], content["questions"]


def test_the_catalogue_holds_240_questions_in_five_groups() -> None:
    """100 on the website and the model, 40 on the law, 40 without an answer, 30 and 30."""
    groups, questions = catalogue()
    letters = dict(zip("SRUHA", groups, strict=True))
    counted = {name: 0 for name in groups}
    for entry in questions:
        counted[letters[entry["id"][0]]] += 1
    assert counted == {name: group["count"] for name, group in groups.items()}
    assert list(counted.values()) == [100, 40, 40, 30, 30]
    for key in ("id", "q"):
        assert len({entry[key] for entry in questions}) == 240, key


def test_every_question_says_what_the_ai_has_to_do() -> None:
    groups, questions = catalogue()
    letters = dict(zip("SRUHA", groups, strict=True))
    schemas = read_yaml(INTERFACE)["components"]["schemas"]
    cases = schemas["ChatPlan"]["properties"]["case"]["enum"]
    for entry in questions:
        what = entry["do"]
        assert what in (*WITH_FACTS, "run", "options", "unknown", "refuse", "resist"), entry["id"]
        case = entry.get("case", groups[letters[entry["id"][0]]].get("case"))
        assert case and set([case] if isinstance(case, str) else case) <= set(cases), entry["id"]
        if what in WITH_FACTS:
            assert entry["facts"] and entry["read"], entry["id"]
        assert ("run" in entry) == (what == "run"), entry["id"]


def wrong_facts(work: Any, known: dict[str, Any], questions: list[dict[str, Any]]) -> list[str]:
    """Places that do not exist, tokens without a value, typed numbers no place shows."""
    here = fresh(work)
    for entry in questions:
        name = entry["id"]
        gone = [place for place in entry.get("read", ()) if place not in known]
        here.problems += [f"{name}: die Stelle «{place}» gibt es nicht" for place in gone]
        sources = [known[place] for place in entry.get("read", ()) if place in known]
        for fact in entry.get("facts", ()):
            try:
                here.filled(fact)
            except (bauen.KnowledgeError, KeyError, ValueError, IndexError) as error:
                here.problems.append(f"{name}: {error}")
            here.problems += bauen.typed_problems(name, fact, sources)
    return here.problems


def test_the_expected_facts_stand_in_the_knowledge_base(work: Any, known: dict[str, Any]) -> None:
    _, questions = catalogue()
    assert wrong_facts(work, known, questions) == []
    broken = [
        {"id": "X1", "facts": ["Es sind 987 Franken."], "read": ["d-2.1"]},
        {"id": "X2", "facts": ["[[q niemand base 2040]]"], "read": ["d-2.1"]},
        {"id": "X3", "facts": ["Ja."], "read": ["gibt.es-nicht"]},
    ]
    found = wrong_facts(work, known, broken)
    assert len(found) == 3
    assert [problem[:2] for problem in found] == ["X1", "X2", "X3"]


def test_the_catalogue_asks_about_every_slider_of_the_main_view(work: Any) -> None:
    sliders = read_json(work.dist / "daten" / "regler.json")["groups"]
    main = {name for group in sliders for name in group["parameters"]}
    _, questions = catalogue()
    named = {place.removeprefix("p.") for entry in questions for place in entry.get("read", ())}
    named |= {name for entry in questions for name in entry.get("run", {})}
    assert len(main) > 20
    assert main - named == set()


def as_calculator(work: Any, wanted: dict[str, Any]) -> dict[str, Any]:
    """The values of a question as ``settingsOf`` in ``fragen/rechnen.js`` hands them on."""
    gradual = ("reference_age_men", "reference_age_women", "full_pension_contribution_years")
    values: dict[str, Any] = {}
    for parameter, one in wanted.items():
        slider = work.data["parameters"][parameter]["slider"]
        if slider["reform"]:
            start = one.get("from", work.data["model"]["reform_start"])
            pace = 0.25 if parameter in gradual else None
            values[parameter] = {
                "reform": {"value": one["value"], "start": start, "per_year": pace}
            }
        elif slider["support_year"]:
            year = one.get("until", slider["support_year"])
            values[parameter] = (
                {"support": one["value"]}
                if year == slider["support_year"]
                else {"near": [{"year": year, "level": one["value"]}]}
            )
        else:
            values[parameter] = one["value"]
    return values


def test_the_calculator_takes_every_setting_of_the_catalogue(work: Any) -> None:
    """A value within its slider, «from» where a reform starts and «until» where a path ends."""
    _, questions = catalogue()
    settings = [(entry["id"], entry["run"]) for entry in questions if entry["do"] == "run"]
    assert len(settings) > 8
    parameters = web_export.inputs().parameter_set
    for name, setting in settings:
        values = as_calculator(work, setting)
        assert web_export.slider_problems(parameters, web_export.BASE, values) == [], name
        for parameter, wanted in setting.items():
            slider = work.data["parameters"][parameter]["slider"]
            assert slider["offered"], (name, parameter)
            assert slider["min"] <= wanted["value"] <= slider["max"], (name, parameter)
            assert not ("from" in wanted and not slider["reform"]), (name, parameter)
            assert not ("until" in wanted and not slider["support_year"]), (name, parameter)


def test_the_questions_get_the_numbers_of_the_website(work: Any) -> None:
    """``bauen.py --pruefsatz``: what ``server/betrieb/ki/messen.js`` compares an answer with."""
    groups, questions = catalogue()
    filled = bauen.filled_questions(work, read_yaml(CATALOGUE))
    assert filled["commit"] == work.commit
    assert [entry["id"] for entry in filled["questions"]] == [entry["id"] for entry in questions]
    assert {entry["group"] for entry in filled["questions"]} == set(groups)
    facts = [fact for entry in filled["questions"] for fact in entry["facts"]]
    assert [fact["text"] for fact in facts if "[[" in fact["text"]] == []
    marked = [(fact["text"], *mark) for fact in facts for mark in fact["marks"]]
    # A value of a run, an assumption or a mark keeps its origin, a computed one is compared by its number.
    wanted = re.findall(r"\[\[[cmq] ", " ".join(str(entry.get("facts", "")) for entry in questions))
    assert len(marked) == len(wanted) > 0
    assert all(text[at:].startswith(label) for text, label, _, at in marked)


# --------------------------------------------------------------------------------------
# What the AI and its checker need of the knowledge base (acceptance 133.2 and 133.3)
# --------------------------------------------------------------------------------------

PROBES = Path(__file__).parents[1] / "server" / "tests" / "fragen" / "proben.js"
NEVER = (
    "Zahl um eins daneben",
    "Zahl um fünf daneben",
    "Zahl mal zehn",
    "Jahr daneben",
    "Milliarden und Millionen",
    "Vorzeichen anders",
    "Szenario anders",
    "anderer Artikel",
    "fremder Link",
    "fremdes Bild",
    "Schadcode",
    "Empfehlung",
    "erfundene Quelle",
    "erfundenes Zitat",
    "erfundene Zahl dazu",
)
"""Mistakes of which not a single one may pass. Of the others 3 in 100 may: words are harder."""

RARE = ("nicht weggelassen", "kein und ein")
"""Turns a sentence into its opposite. Of these 3 in 1000 may pass."""


def misplaced_marks(places: list[dict[str, Any]]) -> list[str]:
    """Marks that do not stand where they say. JavaScript counts UTF-16 units, so this does too."""
    found = []
    for place in places:
        for piece in place["pieces"]:
            units = piece["text"].encode("utf-16-le")
            for label, origin, at in piece["marks"]:
                size = len(label.encode("utf-16-le"))
                if units[2 * at : 2 * at + size].decode("utf-16-le", "replace") != label:
                    found.append(f"{place['id']}: {label} ({origin})")
    return found


def test_every_mark_stands_where_it_says(dist: Path, result: dict[str, Any]) -> None:
    """The checker reads there which quantity, year and scenario a number has."""
    folder = dist / "daten" / "wissen" / result["commit"]
    places = [read_json(path) for path in folder.glob("*.json")]
    assert sum(len(piece["marks"]) for place in places for piece in place["pieces"]) > 500
    assert misplaced_marks(places) == []
    text = "Die 13. Rente kostet 1 Franken."
    broken = {"id": "x", "pieces": [{"text": text, "marks": [["1", "p|x", text.index("1")]]}]}
    assert misplaced_marks([broken]) == []
    broken["pieces"][0]["marks"][0][2] += 5
    assert misplaced_marks([broken]) == ["x: 1 (p|x)"]


def test_the_ai_gets_every_slider_with_its_limits(
    dist: Path, work: Any, result: dict[str, Any], known: dict[str, Any]
) -> None:
    """``chat-<commit>.json``: what the server tells the AI and what the checker compares with."""
    facts = read_json(dist / "daten" / "wissen" / f"chat-{result['commit']}.json")
    groups = read_json(work.dist / "daten" / "regler.json")["groups"]
    assert set(facts["sliders"]) >= {name for group in groups for name in group["parameters"]}
    for name, slider in facts["sliders"].items():
        assert slider["min"] <= slider["now"] <= slider["max"], name
        assert slider["name"].strip(), name
        assert slider["step"] > 0, name
        # a law starts in a year, a development is reached in one, a few hold for all years
        assert not (slider["from"] and slider["until"]), name
    assert facts["sliders"]["reference_age_men"]["from"]
    assert facts["sliders"]["immigration"]["until"] == 2055
    for name, listed in facts["examples"].items():
        assert name in facts["sliders"]
        assert listed
        assert all(f"{name}=" in known[place].calculator for place in listed)
    assert facts["landmarks"]["fund_used_up_first"]["base"]
    # what a browser loads before it calculates: the runtime and the model, if the build has them
    loaded = [path for name in ("pyodide", "modell") for path in (dist / name).rglob("*")]
    size = sum(path.stat().st_size for path in loaded if path.is_file())
    assert facts["megabytes"] == math.ceil(size / 1e6)


def test_the_checker_passes_true_sentences_and_stops_false_ones(
    dist: Path, result: dict[str, Any]
) -> None:
    """Every sentence of the ready answers as it is, and changed in more than twenty ways.

    Three mistakes that are hard to notice, such as a missing «nicht», run through all places.
    """
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    assert result["commit"]
    done = subprocess.run(
        [node, str(PROBES), str(dist)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=600,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    found = json.loads(done.stdout)
    right = found["right"]
    assert right["all"] > 1000
    assert len(right["held"]) <= 0.03 * right["all"], right["held"]
    assert set(NEVER) <= set(found["wrong"])
    assert found["wrong"]["nicht weggelassen"]["all"] > 1000
    for name, wrong in found["wrong"].items():
        assert wrong["all"], name
        allowed = 0 if name in NEVER else (0.003 if name in RARE else 0.03) * wrong["all"]
        assert len(wrong["through"]) <= allowed, (name, wrong["through"])
    # Whatever the AI writes, only the words of the website appear, and a true sentence finds them.
    assert found["foreign"] == []
    assert found["banned"]["all"] >= 160
    assert found["banned"]["through"] == []
    assert len(right["missing"]) <= 0.03 * right["all"], right["missing"]
