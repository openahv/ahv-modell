"""The search with whole questions (``web/static/js/plattform/fragen/suchlogik.js``).

The build cuts the words of the website in Python, the browser cuts the words of a question in
JavaScript. Both must do it in the same way, or a word is on the website and nobody finds it. The
other tests ask a small website of eight places, so they need neither the model nor a build.
"""

from __future__ import annotations

import copy
import importlib.util
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths
from ahv_model.yaml_io import read_yaml

WISSEN_DIR = paths.REPO_ROOT / "web" / "wissen"
LOGIC = paths.REPO_ROOT / "web" / "static" / "js" / "plattform" / "fragen" / "suchlogik.js"
FILES = ("antworten", "alltag", "begriffe", "faelle", "zahlen")


def load_script() -> Any:
    """``web/wissen/bauen.py`` as a module (``web/`` is a folder of scripts, no package)."""
    spec = importlib.util.spec_from_file_location("web_wissen_bauen", WISSEN_DIR / "bauen.py")
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    sys.modules["web_wissen_bauen"] = module
    spec.loader.exec_module(module)
    return module


bauen = load_script()
stellen, suchindex = bauen.stellen, bauen.suchindex


def run_node(folder: Path, script: str, data: Any) -> Any:
    """Run a script in node: ``data`` holds the input, ``logic`` the functions of the search."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    (folder / "data.json").write_text(json.dumps(data), encoding="utf-8")
    head = (
        'import { readFileSync } from "node:fs";\n'
        f"const logic = await import({json.dumps(LOGIC.as_uri())});\n"
        'const data = JSON.parse(readFileSync(process.argv[2], "utf8"));\n'
        "const answer = (value) => process.stdout.write(JSON.stringify(value));\n"
    )
    (folder / "script.mjs").write_text(head + script, encoding="utf-8")
    done = subprocess.run(
        [node, str(folder / "script.mjs"), str(folder / "data.json")],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


# --------------------------------------------------------------------------------------
# Python and JavaScript cut words in the same way
# --------------------------------------------------------------------------------------

STRANGE = [
    "Rentnerinnen und Rentner, Lehrerin, Lehrer",
    "1’260 Franken, 120 000 Personen, 60'359 Mio., 4,35 %, 13. AHV-Rente",
    "Strasse Straße STRASSE ß",
    "ÄÖÜ äöü éèà çñ Œuvre Łódź",
    "Wie viel AHV bekomme ich?",
    "a b c 1 2 3 x9 9x",
    "",
    "   \n\t ",
    "Teuerung teuer teurer teuerungsbereinigt",
    "Rentenalter-Erhöhung/Finanzierung «Woher?»",
    "Mehrwertsteuererhöhung Lebenserwartungsszenarien Altersvorsorgefinanzierung",
]


def everyday_texts() -> list[str]:
    """Every question and word of the files with words, so the test covers what people type."""
    places = read_yaml(WISSEN_DIR / "alltag.yaml")["places"].values()
    return [text for place in places for text in (*place["questions"], *place.get("words", ()))]


def test_the_browser_cuts_words_as_the_build_does(tmp_path: Path) -> None:
    texts = [*STRANGE, *everyday_texts()]
    assert len(texts) > 5000
    stems = {suchindex.stem(word) for text in texts for word in suchindex.words(text)}
    answer = run_node(
        tmp_path,
        """
        const known = new Set(data.known);
        const same = (word) => known.has(word);
        answer({
          words: data.texts.map((text) => logic.wordsOf(text, data.rules)),
          asking: data.texts.map((text) => logic.askingWordsOf(text, data.rules)),
          stems: data.all.map((word) => logic.stem(word, data.rules)),
          parts: data.known.map((word) => logic.partsOf(word, data.rules, same)),
        });
        """,
        {
            "texts": texts,
            "rules": suchindex.rules(2015, 2130),
            "known": sorted(stems),
            "all": sorted({word for text in texts for word in suchindex.all_words(text)}),
        },
    )
    assert answer["words"] == [list(suchindex.words(text)) for text in texts]
    assert answer["asking"] == [list(suchindex.asking_words(text)) for text in texts]
    everything = sorted({word for text in texts for word in suchindex.all_words(text)})
    assert answer["stems"] == [suchindex.stem(word) for word in everything]
    known = dict.fromkeys(stems, True)
    parts = [suchindex.parts(word, known) for word in sorted(stems)]
    assert answer["parts"] == [list(found) if found else None for found in parts]
    assert sum(found is not None for found in parts) > 100, "no compound was cut"


def test_the_comparison_would_notice_a_difference(tmp_path: Path) -> None:
    """The same test with another rule in the browser finds the words that are cut differently."""
    rules = suchindex.rules(2015, 2130)
    broken = {**rules, "endings": [[], rules["endings"][1]]}
    word = "rentnerinnen"
    answer = run_node(
        tmp_path, "answer(logic.stem(data.word, data.rules));", {"word": word, "rules": broken}
    )
    assert answer != suchindex.stem(word)


@pytest.mark.parametrize(
    ("typed", "meant"),
    [
        ("Rentnerinnen", "Rentner"),
        ("Rentnerin", "Rentner"),
        ("Pensionierung", "pensionieren"),
        ("Validierungen", "validiert"),
        ("Beiträge", "Beitrags"),
        ("Löhnen", "Lohn"),
        ("Zuwanderung", "Zuwanderer"),
    ],
)
def test_forms_of_a_word_are_searched_alike(typed: str, meant: str) -> None:
    assert suchindex.stem(stellen.fold(typed)) == suchindex.stem(stellen.fold(meant))


def test_the_greatest_is_no_subject() -> None:
    assert suchindex.words("Was sind die grössten Risiken?") == ("risiken",)


def test_different_words_stay_different() -> None:
    """«Teuerung» is not «teuer», and a short word keeps its ending."""
    assert suchindex.stem("teuerung") != suchindex.stem("teuer")
    assert suchindex.stem("bund") == "bund"
    assert suchindex.stem("2045") == "2045"


def test_a_typing_error_is_forgiven_but_not_two_in_a_short_word(tmp_path: Path) -> None:
    pairs = {
        ("geld", "gelt"): True,
        ("rentnalt", "rentenalt"): True,
        ("abcd", "abdc"): True,
        ("lebenserwartng", "lebenserwart"): True,
        ("mehrwertsteur", "mehrwertsteuer"): True,
        ("bund", "bundes"): False,
        ("erwart", "erhalt"): False,
        ("einnahm", "ausgab"): False,
    }
    script = "answer(data.map(([a, b]) => [logic.nearlySame(a, b), logic.nearlySame(b, a)]));"
    answer = run_node(tmp_path, script, [list(pair) for pair in pairs])
    assert answer == [[same, same] for same in pairs.values()]


# --------------------------------------------------------------------------------------
# What a question finds
# --------------------------------------------------------------------------------------


def place(name: str, kind: str, link: str, title: str, text: str, **more: Any) -> Any:
    return stellen.Place(name, kind, link, title, [stellen.Piece(text)], "Seite", **more)


PLACES = [
    place(
        "antwort.leer", "answer", "fragen.html#leer", "Wann ist der Fonds leer?", "Im Jahr 2045."
    ),
    place("antwort.rente", "answer", "ueber.html", "Wie hoch wird meine Rente?", "Unbekannt."),
    place("antwort.bund", "answer", "ueber.html", "Wer zahlt an die Rente?", "Auch der Bund."),
    place("fragen.leer", "page", "fragen.html#leer", "Leerer Fonds", "Der Fonds ist 2045 leer."),
    place("grafiken.fonds", "chart", "grafiken/fonds.html", "Der Fonds", "Verlauf des Fonds."),
    place("p.reference_age", "parameter", "annahmen.html#p-x", "Referenzalter", "65 Jahre."),
    place("begriff.lik", "term", "begriffe.html", "LIK", "Landesindex der Konsumentenpreise."),
    place("antwort.wann", "answer", "ueber.html", "Wann kommt die Erhöhung?", "Im Januar."),
    place(
        "antwort.warum", "answer", "ueber.html", "Warum kommt die Erhöhung?", "Alles wird teurer."
    ),
    place("alt", "page", "aenderungen.html", "Sterblichkeit", "Früher 3.", earlier=True),
    place("neu", "page", "grenzen.html", "Sterblichkeit", "Heute 4."),
    place("antwort.kosten", "answer", "ueber.html", "Steigen die Ausgaben?", "Bis 2050 schon."),
    place("zahl.ausgaben", "number", "index.html#x", "Ausgaben der AHV", "Alle Renten."),
    place("zahl.quote", "number", "index.html#y", "Loch, gemessen an den Ausgaben", "Prozent."),
    place(
        "ueber.impressum", "page", "ueber.html#impressum", "Impressum", "Wer verantwortlich ist."
    ),
]
ASKED = {
    "antwort.leer": {"questions": ["Wann ist die AHV pleite?"], "words": ["Konkurs"]},
    "antwort.rente": {"questions": ["Wie viel AHV bekomme ich?"], "words": ["Impressum"]},
    "antwort.kosten": {"questions": ["Wie sind die Ausgaben?", "Und 2061?"], "words": []},
    "antwort.warum": {"questions": ["Weshalb?"], "words": ["LIK"]},
}


@pytest.fixture(scope="module")
def index() -> dict[str, Any]:
    """The index of a small website."""
    return {
        "commit": "abc1234",
        "rules": suchindex.rules(2015, 2130),
        "words": {"rentenalter": ["referenzalter"], "el": ["referenzalter"]},
        "samples": {"default": []},
        "cases": {},
        "places": [
            {
                "id": p.id,
                "kind": p.kind,
                "link": p.link,
                "title": p.title,
                "page": p.page,
                "text": bauen.snippet(p),
            }
            for p in PLACES
        ],
        "terms": suchindex.SearchIndex.of(PLACES, ASKED).written(),
        "asking": suchindex.SearchIndex.of_asking(PLACES, ASKED).written(),
    }


def ask(folder: Path, index: dict[str, Any], *asked: Any) -> list[list[str]]:
    """The ids of the hits for each question, or for ``[question, page, options]``."""
    questions = [list(q) if isinstance(q, tuple) else [q, "", {}] for q in asked]
    script = "answer(data.asked.map((q) => logic.hitsFor(data.index, ...q).map((hit) => hit.id)));"
    return run_node(folder, script, {"index": index, "asked": questions})


def test_a_question_finds_its_place(tmp_path: Path, index: dict[str, Any]) -> None:
    empty, broke, typo, age, compound = ask(
        tmp_path,
        index,
        "Wann ist der Fonds leer?",
        "Geht die AHV Konkurs",
        "Konkus",
        "Rentenalter",
        "Fondsverlauf",
    )
    assert empty[0] == broke[0] == typo[0] == "antwort.leer"
    assert age == ["p.reference_age"]
    assert "grafiken.fonds" in compound


def test_an_answer_out_of_date_is_not_found(tmp_path: Path, index: dict[str, Any]) -> None:
    """The website may stand unchanged for months: the browser knows what day it is."""
    dated = copy.deepcopy(index)
    next(p for p in dated["places"] if p["id"] == "antwort.leer")["until"] = "2027-02-27"
    question = "Wann ist der Fonds leer?"
    days = ["2027-02-26", "2027-02-27", "2027-02-28"]
    before, last, after = ask(tmp_path, dated, *((question, "", {"today": day}) for day in days))
    assert before[0] == last[0] == "antwort.leer"
    assert after and "antwort.leer" not in after


def test_the_small_words_say_what_kind_of_question_it_is(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """Both answers speak of the same subject; only «wann» and «warum» tell them apart.

    «Weshalb» stands in no title, only in an everyday question.
    """
    when, why, other = ask(
        tmp_path,
        index,
        "Wann ist die Erhöhung?",
        "Die Erhöhung, warum?",
        "Weshalb kommt die Erhöhung?",
    )
    assert when == ["antwort.wann", "antwort.warum"]
    assert why == other == ["antwort.warum", "antwort.wann"]


def test_a_question_that_is_a_title_finds_its_place(tmp_path: Path, index: dict[str, Any]) -> None:
    """Every answer speaks of the AHV: only its title tells which one «Was ist die AHV?» means."""
    title, mention, term = ask(
        tmp_path, index, "Impressum", "Impressum zur Erhöhung", "Was heisst LIK?"
    )
    assert title == ["ueber.impressum", "antwort.rente"]
    assert mention[0] != "ueber.impressum"
    assert term == ["begriff.lik", "antwort.warum"]
    named = copy.deepcopy(index)
    next(p for p in named["places"] if p["id"] == "antwort.rente")["also"] = ["Was ist die Rente?"]
    before, after = (ask(tmp_path, one, "Was ist die Rente?")[0] for one in (index, named))
    assert before[0] == "antwort.bund" and after[0] == "antwort.rente"


def test_nonsense_finds_nothing(tmp_path: Path, index: dict[str, Any]) -> None:
    """Better no hit than a random one, even if one word of many is known."""
    assert ask(
        tmp_path, index, "", "   ", "Pizza bestellen", "Wie backe ich einen Kuchen für den Fonds?"
    ) == [[], [], [], []]


def test_a_distant_hit_comes_only_if_somebody_asks_for_it(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """The help shows it with a sentence of warning, a report being written never does."""
    weak = {"weak": True}
    questions = ["Kuchen für den Fonds", "Wann und warum?", "Pizza bestellen"]
    near = ask(tmp_path, index, *questions)
    distant = ask(tmp_path, index, *((question, "", weak) for question in questions))
    assert near == [[], [], []]
    assert "antwort.leer" in distant[0]
    assert distant[1] == []
    assert distant[2] == []


def test_a_question_about_a_year_finds_the_number(tmp_path: Path, index: dict[str, Any]) -> None:
    """A card knows every year, so it comes first, and first the one the question names."""
    dated, unknown, general = ask(tmp_path, index, "Ausgaben 2061", "Ausgaben 2199", "Ausgaben")
    assert dated[:2] == ["zahl.ausgaben", "zahl.quote"]
    assert general[0] == "antwort.kosten"
    assert unknown == []
    texts = ["AHV-Defizit 2035, 2199 und 1'260 Franken", "2040 bis 2040", "2014 oder 2015"]
    script = "answer(data.texts.map((text) => logic.yearsOf(text, data.rules)));"
    years = run_node(tmp_path, script, {"texts": texts, "rules": index["rules"]})
    assert years == [[2035], [2040], [2015]]


def test_a_year_in_an_everyday_question_is_only_an_example(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """«Bekomme ich 2061 noch etwas?» is no answer to «Ausgaben 2061», unless its title says so."""
    news = place("antwort.neu", "answer", "ueber.html", "Was ändert sich 2027?", "Die Rente.")
    asked = suchindex.field_texts(news, {"questions": ["Rente 2027 oder 2028"]})["asked"]
    assert suchindex.words(asked) == ("rente", "2027")
    assert ask(tmp_path, index, "Ausgaben 2061")[0][0] == "zahl.ausgaben"


def test_a_card_fits_better_if_the_question_names_a_year(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """Else a long question skips the card and names places that do not know the number."""
    question = "Fonds, Rente und Ausgaben"
    with_year, without = ask(tmp_path, index, f"{question} 2061", question)
    assert with_year[0] == "zahl.ausgaben"
    assert "zahl.ausgaben" not in without


def test_an_address_stands_once_and_an_answer_always(tmp_path: Path, index: dict[str, Any]) -> None:
    """The answer and the section of the page behind it lead to the same place.

    It is the answer that stands there, even if the section fits better, as with «Leerer Fonds».
    """
    hits = ask(
        tmp_path, index, "Wann ist der Fonds leer?", "Leerer Fonds", ("Rente", "", {"count": 5})
    )
    for found in hits[:2]:
        assert found[0] == "antwort.leer" and "fragen.leer" not in found
    assert {"antwort.rente", "antwort.bund"} <= set(hits[2])
    twins = copy.deepcopy(index)
    for one in twins["places"]:
        one["link"] = "index.html#x" if one["kind"] == "number" else one["link"]
    assert ask(tmp_path, twins, "Ausgaben 2061")[0][:2] == ["zahl.ausgaben", "zahl.quote"]


def test_the_library_of_charts_asks_only_for_charts(tmp_path: Path, index: dict[str, Any]) -> None:
    charts, all_kinds, first = ask(
        tmp_path,
        index,
        ("Fonds", "", {"kinds": ["chart"]}),
        "Fonds",
        ("Fonds", "", {"count": 1}),
    )
    assert charts == ["grafiken.fonds"]
    assert len(all_kinds) > 1
    assert first == all_kinds[:1]


def test_a_chart_asked_for_nearly_word_for_word_is_among_the_first_three(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """Many ready answers name the same words; by points alone the chart would come after them."""
    question = "Wie viel Geld hat die AHV heute?"
    answers = [
        place(f"antwort.geld_{n}", "answer", "ueber.html", f"Wie viel Geld hat {n}?", "Geld, AHV.")
        for n in ("der Bund", "die Kasse", "die Post", "der Kanton")
    ]
    places = [*PLACES, *answers]
    crowded = {
        **index,
        "places": [
            {
                **{"id": p.id, "kind": p.kind, "link": p.link, "title": p.title},
                **{"page": p.page, "text": bauen.snippet(p)},
                **({"also": [question]} if p.kind == "chart" else {}),
            }
            for p in places
        ],
        "terms": suchindex.SearchIndex.of(places, ASKED).written(),
    }
    exact, near, other, only_answers, two = ask(
        tmp_path,
        crowded,
        (question, "", {"count": 5}),
        ("Wie viel Geld hat die AHV denn heute?", "", {"count": 5}),
        ("Wie viel Geld hat die Post?", "", {"count": 5}),
        (question, "", {"count": 5, "kinds": ["answer"]}),
        (question, "", {"count": 2}),
    )
    assert exact[2] == near[2] == "grafiken.fonds"
    assert exact.count("grafiken.fonds") == 1
    assert len(exact) == 5
    assert "grafiken.fonds" not in [*other, *only_answers, *two]


def chart(name: str, title: str) -> Any:
    return place(f"grafiken.{name}", "chart", f"grafiken/{name}.html", title, "Von 1948 bis heute.")


CHARTS = [
    chart("wanderung", "Wie viele Menschen wandern ein und aus?"),
    chart("bestand", "Wie viele Menschen leben hier?"),
    chart("kasse", "Wie teuer ist die Krankenkasse?"),
    chart("fonds", "Wie gross ist der Fonds?"),
    chart("wirtschaft", "Wie stark wächst die Wirtschaft?"),
    place(
        *("antwort.reserve", "answer", "ueber.html", "Was liegt auf der hohen Kante?"),
        "Der Fonds enthält das Ersparte.",
    ),
]
CHARTS_ASKED = {
    "grafiken.wanderung": {"questions": ["Wie viele kommen und wie viele gehen?"], "words": []},
    "grafiken.bestand": {"questions": [], "words": ["Köpfe", "Zuzug"], "core": ["Köpfe"]},
    "grafiken.fonds": {"questions": [], "words": ["Zuzug", "Köpfe"], "core": ["Zuzug"]},
}


@pytest.fixture(scope="module")
def chart_index() -> dict[str, Any]:
    terms = suchindex.SearchIndex.of(CHARTS, CHARTS_ASKED).written()
    return {
        "rules": suchindex.rules(2015, 2130),
        "words": {"polster": ["fonds"]},
        "places": [
            {"id": p.id, "kind": p.kind, "link": p.link, "title": p.title, "text": bauen.snippet(p)}
            for p in CHARTS
        ],
        "terms": terms,
        "asking": suchindex.SearchIndex.of_asking(CHARTS, CHARTS_ASKED).written(),
        "charts": suchindex.chart_index(CHARTS, CHARTS_ASKED, terms),
    }


def ranked_charts(folder: Path, index: dict[str, Any], *asked: str) -> list[list[str]]:
    script = (
        "const names = (text) => logic.rankedCharts(data.index, text)"
        ".filter(({ score }) => score > 0).map(({ place }) => place.id);"
        "answer(data.asked.map(names));"
    )
    found: list[list[str]] = run_node(folder, script, {"index": index, "asked": list(asked)})
    return [[name.removeprefix("grafiken.") for name in names] for names in found]


def test_small_words_and_pieces_of_words_lead_to_a_chart(
    tmp_path: Path, chart_index: dict[str, Any]
) -> None:
    """Among 1500 places «kommen» says nothing, among the charts it tells one from the others."""
    small, plain, piece, everyday, bridge = ranked_charts(
        tmp_path,
        chart_index,
        "Und wer kommt oder geht?",
        "Menschen",
        "Lebewesen Menschen",
        "Polster",
        "Hohe Kante der Menschen und der Wirtschaft, Fonds",
    )
    assert small[0] == "wanderung"
    assert plain[:2] == ["wanderung", "bestand"], "both name them, the order is that of the page"
    assert piece[:2] == ["bestand", "wanderung"], "«Lebewesen» and «leben» share a piece"
    assert everyday == ["fonds"]
    assert bridge[0] == "fonds", "the ready answer about it says «Fonds»"


def test_a_chart_that_shares_only_pieces_of_a_word_does_not_appear(
    tmp_path: Path, chart_index: dict[str, Any]
) -> None:
    """Otherwise a question the charts cannot answer would show three of them as the nearest."""
    script = "answer(data.asked.map((text) => logic.rankedCharts(data.index, text).length));"
    asked = ["Fussballmeisterschaft", "Wer gewinnt die Fussballmeisterschaft?", "???", "Wirtschaft"]
    found = run_node(tmp_path, script, {"index": chart_index, "asked": asked})
    assert found == [0, 0, 0, 1]


def test_the_core_words_of_a_chart_count_more_than_its_many_everyday_words(
    tmp_path: Path, chart_index: dict[str, Any]
) -> None:
    heads, coming = ranked_charts(tmp_path, chart_index, "Köpfe", "Zuzug")
    assert heads[:2] == ["bestand", "fonds"]
    assert coming[:2] == ["fonds", "bestand"]


def test_the_index_of_the_charts_holds_only_charts(chart_index: dict[str, Any]) -> None:
    charts = chart_index["charts"]
    assert charts["at"] == [0, 1, 2, 3, 4]
    pairs = dict(zip(charts["terms"]["fond"][::2], charts["terms"]["fond"][1::2], strict=True))
    assert pairs == {3: suchindex.CHART_FIELDS["title"]}
    assert "kommen" in charts["terms"] or "komm" in charts["terms"], "small words count here"


def test_what_was_before_comes_after_what_is_now(tmp_path: Path, index: dict[str, Any]) -> None:
    assert ask(tmp_path, index, "Sterblichkeit") == [["neu", "alt"]]


def test_a_short_everyday_word_must_stand_alone(tmp_path: Path, index: dict[str, Any]) -> None:
    """«EL» is searched, but not in «Eltern»."""
    asked = ask(tmp_path, index, "EL", "Eltern", "Bekommen Eltern EL?")
    assert asked == [["p.reference_age"], [], ["p.reference_age"]]


def test_only_the_start_of_an_endless_question_counts(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """The browser compares every unknown word with the whole website: 10 000 letters froze it."""
    asked = ask(tmp_path, index, "Referenzalter".ljust(500) + "Unsinn", " " * 500 + "Referenzalter")
    assert asked == [["p.reference_age"], []]


# --------------------------------------------------------------------------------------
# Reading a page
# --------------------------------------------------------------------------------------


def test_only_what_somebody_would_search_for_is_read() -> None:
    """Neither what nobody sees nor a table of nothing but numbers, whose words are all years."""
    numbers = "<table><tr><td>1948</td><td>127</td></tr></table>"
    page = stellen.PageReader(
        f"<main><h1>Titel</h1><p>Vorher</p><details data-ohne-suche>{numbers}</details>"
        f"<p hidden>Verborgen</p><svg><text>Bild</text></svg><p>Nachher</p>"
        "</main>"
    )
    assert stellen.tidy(page.sections[-1].text) == "Vorher\nNachher"


@pytest.mark.parametrize(("content", "unlisted"), [("noindex", True), ("index", False)])
def test_a_page_can_say_that_no_search_leads_there(content: str, unlisted: bool) -> None:
    head = f'<head><meta name="robots" content="{content}"></head>'
    assert stellen.PageReader(f"{head}<main><p>Text</p></main>").unlisted == unlisted
    assert not stellen.PageReader("<main><p>Text</p></main>").unlisted


# --------------------------------------------------------------------------------------
# Loading
# --------------------------------------------------------------------------------------

LOADING = """
const asked = [];
let broken = false;
globalThis.document = { body: { dataset: { root: "../" } } };
globalThis.fetch = async (path) => {
  asked.push(path);
  if (broken) throw new TypeError("offline");
  const files = {
    "../daten/stand.json": { commit_short: "abc1234" },
    "../daten/wissen/index-abc1234.json": data.index,
    "../daten/wissen/abc1234/antwort.leer.json": { id: "antwort.leer" },
  };
  return { ok: path in files, status: path in files ? 200 : 404, json: async () => files[path] };
};
const before = asked.length;
broken = true;
const offline = await logic.searchSite("Fonds leer");
broken = false;
const first = await logic.searchSite("Fonds leer", "fragen");
const count = asked.length;
await Promise.all([logic.searchSite("Rente"), logic.searchSite("Fonds")]);
answer({ before, offline, first, again: asked.length - count, asked, place: await logic.placeOf("antwort.leer") });
"""


def test_the_index_loads_with_the_first_question_and_only_once(
    tmp_path: Path, index: dict[str, Any]
) -> None:
    """No page pays for the search until somebody asks (acceptance: loads when «Hilfe» opens)."""
    answer = run_node(tmp_path, LOADING, {"index": index})
    assert answer["before"] == 0, "loading the script alone fetched something"
    assert answer["offline"] == [], "without a net the search says nothing instead of failing"
    assert answer["again"] == 0, "the index was loaded twice"
    assert answer["asked"][1:3] == ["../daten/stand.json", "../daten/wissen/index-abc1234.json"]
    first = answer["first"][0]
    assert set(first) == {*("id", "kind", "page", "title", "sentence", "link", "earlier", "unread")}
    assert first["link"] == "../fragen.html#leer", "the link does not work from a folder"
    assert answer["place"] == {"id": "antwort.leer"}


def test_the_search_stands_alone() -> None:
    """The help, the library and the reports all load it, so it may pull nothing else along."""
    loaded = re.findall(r'^import .* from "([^"]+)";$', LOGIC.read_text(encoding="utf-8"), re.M)
    assert loaded == ["../../suchlogik.js", "../daten.js", "./gueltig.js"], (
        "how to fold a word, to load a file and to tell whether something still holds"
    )
    assert "import " not in (LOGIC.parent / "gueltig.js").read_text(encoding="utf-8")


# --------------------------------------------------------------------------------------
# The words a reader sees
# --------------------------------------------------------------------------------------


def visible_texts() -> dict[str, str]:
    """Every sentence of the files that the website shows, by where it stands."""
    content = {name: read_yaml(WISSEN_DIR / f"{name}.yaml") for name in FILES}
    shown = {f"antworten {k}": e["text"] for k, e in content["antworten"]["answers"].items()}
    shown |= {f"Frage {k}": e["question"] for k, e in content["antworten"]["answers"].items()}
    shown |= {f"begriffe {k}": e["text"] for k, e in content["begriffe"]["terms"].items()}
    shown |= {f"zahlen {k}": e["text"] for k, e in content["zahlen"]["cards"].items()}
    # The laws stand as they are written. The pages of the offices are told in our own words.
    offices = read_yaml(WISSEN_DIR / "aussen.yaml")["offices"]
    shown |= {f"aussen {k}": e["text"] for k, e in offices.items()}
    return shown | {f"faelle {k}": e["text"] for k, e in content["faelle"]["cases"].items()}


def language_problems(texts: dict[str, str]) -> list[str]:
    """Dashes, semicolons, «ß» and sentences nobody reads to their end."""
    problems = []
    for where, text in texts.items():
        plain = re.sub(r"\[\[[^\]]*\]\]", "Zahl", text)
        problems += [f"{where}: {sign}" for sign in "–—;ß" if sign in plain]
        sentences = re.split(r"(?<=[A-Za-zÄÖÜäöü»)0-9]{2}[.!?]) (?=[A-ZÄÖÜ«])", plain)
        problems += [f"{where}: {len(s.split())} Wörter" for s in sentences if len(s.split()) > 30]
    return problems


def test_the_answers_are_easy_to_read() -> None:
    texts = visible_texts()
    assert len(texts) > 200
    assert language_problems(texts) == []


def test_the_check_of_the_language_finds_what_it_looks_for() -> None:
    long = "Wort " * 31 + "Ende."
    wrong = {
        "a": "So – nicht.",
        "b": "So; nicht.",
        "c": "Straße",
        "d": long,
        "e": "[[q a b 1]] gut.",
    }
    assert [problem.split(":")[0] for problem in language_problems(wrong)] == ["a", "b", "c", "d"]


def test_no_question_is_answered_twice_and_no_answer_recommends() -> None:
    answers = read_yaml(WISSEN_DIR / "antworten.yaml")["answers"]
    questions = [entry["question"] for entry in answers.values()]
    assert len(questions) == len(set(questions))
    judging = re.compile(
        r"(?i)\b(wir empfehlen|am besten wäre|sollte man|ist richtig|ist falsch)\b"
    )
    assert [key for key, entry in answers.items() if judging.search(entry["text"])] == []


def test_the_questions_name_no_party_and_no_person_and_look_down_on_nobody() -> None:
    """The files are public, even if the website shows the everyday questions nowhere."""
    source = "\n".join((WISSEN_DIR / f"{name}.yaml").read_text(encoding="utf-8") for name in FILES)
    names = r"\b(SVP|SP|FDP|GLP|EVP|EDU|Mitte-Partei|Berset|Baume-Schneider)\b"
    assert re.findall(names, source) == []
    assert re.findall(r"(?i)schmarotz|greise|durchfütter|sozialtourist|abzocker", source) == []
