"""The knowledge base of the website (``web/wissen/``), built from the real website.

The search and the ready answers must say what the model says. Every check runs twice: on the
website as it is, where it finds nothing, and against something broken on purpose, which it must
find.
"""

from __future__ import annotations

import copy
import dataclasses
import json
from pathlib import Path
from typing import Any

import pytest

from ahv_model import web_export
from tests.test_plattform_fragen_suche import bauen, run_node, stellen

RIGHT = {
    "question": "Wie viel Geld ist im Fonds?",
    "text": "Es sind [[q fund base 2025]]. Der Anteil des Bundes ist fest.",
    "read": ["d-2.1", "d-1.1"],
    "holds": ["m fund_used_up_first low < m fund_used_up_first base"],
    "setting": "beispiel-mehrwertsteuer",
}
"""An answer without a mistake. The tests below break one thing of it at a time."""


@pytest.fixture(scope="module")
def dist(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """The whole website, built once for this module (takes up to a minute)."""
    folder = tmp_path_factory.mktemp("dist")
    bauen.site_builder().build(folder)
    if not (folder / bauen.METHOD_PAGE).is_file():
        with pytest.raises(bauen.KnowledgeError, match="build-docs"):
            bauen.Workshop.of(folder, None)
        pytest.skip("die Seiten «Methode» fehlen, zuerst «uv run ahv build-docs»")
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
    stand = json.loads((dist / "daten" / "stand.json").read_text(encoding="utf-8"))
    commit = stand["commit_short"]
    assert work.problems == []
    assert sorted(p.name for p in folder.iterdir()) == sorted([commit, f"index-{commit}.json"])
    index = json.loads((folder / f"index-{commit}.json").read_text(encoding="utf-8"))
    assert index["commit"] == commit
    files = {path.stem for path in (folder / commit).iterdir()}
    assert files == {place["id"] for place in index["places"]}
    assert len(files) == result["places"] > 1200
    assert result["answers"] > 130


def test_every_answer_leads_somewhere(dist: Path, work: Any, result: dict[str, Any]) -> None:
    """Every link of an answer works, and the calculator takes every setting."""
    folder = dist / "daten" / "wissen" / result["commit"]
    answers = [json.loads(p.read_text(encoding="utf-8")) for p in folder.glob("antwort.*.json")]
    links = [entry["link"] for answer in answers for entry in answer["read"]]
    assert len(links) > 250
    assert [link for link in links if not work.alive(link)] == []
    opened = [answer["calculator"] for answer in answers if "calculator" in answer]
    assert len(opened) > 15
    parameters = web_export.inputs().parameter_set
    for address in opened:
        page, _, setting = address.partition("#")
        based_on, values = work.builder.settings_of(setting)
        assert page == "rechner.html" and values
        assert web_export.slider_problems(parameters, based_on, values) == []


def test_a_number_of_an_answer_shows_where_it_comes_from(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    """The parts of an answer are its text; a number of a run of the website keeps its origin."""
    path = dist / "daten" / "wissen" / result["commit"] / "antwort.rentenalter_66.json"
    answer = json.loads(path.read_text(encoding="utf-8"))
    numbers = [part for part in answer["parts"] if isinstance(part, list)]
    base = work.quantity("fund_ratio", work.data["runs"]["base"]["yearly"]["fund_ratio"][15])
    assert [stellen.plain(numbers[0][0]), numbers[0][1]] == [
        stellen.plain(base),
        "q|fund_ratio|base|2040",
    ]
    whole = "".join(part[0] if isinstance(part, list) else part for part in answer["parts"])
    assert stellen.plain(whole) == stellen.plain(" ".join(p["text"] for p in answer["pieces"]))


def test_a_single_problem_leaves_the_knowledge_base_as_it_was(
    dist: Path, work: Any, result: dict[str, Any]
) -> None:
    before = sorted(p.name for p in (dist / "daten" / "wissen").rglob("*"))
    with pytest.raises(bauen.KnowledgeError, match="etwas ist kaputt"):
        bauen.publish(fresh(work, problems=["etwas ist kaputt"]))
    assert sorted(p.name for p in (dist / "daten" / "wissen").rglob("*")) == before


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
        ({"setting": "beispiel-nichts"}, "beispiel-nichts"),
        ({"setting": {"total_fertility_rate": {"support": 9}}}, "nimmt die Einstellung nicht an"),
    ],
)
def test_a_wrong_answer_is_refused(
    work: Any, known: dict[str, Any], changes: dict[str, Any], said: str
) -> None:
    found = problems_of(work, known, **changes)
    assert len(found) == 1 and said in found[0]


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
    stand = {**work.site.stand, "commit_short": "0000000000"}
    other = fresh(work, site=dataclasses.replace(work.site, stand=stand))
    assert len(bauen.state_problems(other)) == len(work.pages)
    source = (work.dist / "index.html").read_text(encoding="utf-8")
    shown = f">{work.data['runs']['base']['landmarks']['fund_used_up_first']}</button>"
    assert shown in source
    page = stellen.PageReader(source.replace(shown, ">2099</button>", 1))
    found = bauen.state_problems(fresh(work, pages={"index": page}))
    assert len(found) == 1 and "zeigt 2099" in found[0]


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
    "Nehmen Ausländer mehr aus der AHV raus, als sie einzahlen?": "antwort.gruppen",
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
}
"""Question -> the place that answers it. Written by people who did not know the website."""


def test_everyday_questions_find_their_answer(
    dist: Path, tmp_path: Path, result: dict[str, Any]
) -> None:
    """At least 19 of 20 stand among the first three hits.

    The questions are known, so this is no measurement of the search (that takes new questions,
    see the acceptance plan). It tells when a change makes the search worse.
    """
    path = dist / "daten" / "wissen" / f"index-{result['commit']}.json"
    index = json.loads(path.read_text(encoding="utf-8"))
    script = 'answer(data.asked.map((q) => logic.hitsFor(data.index, q, "").map((h) => h.id)));'
    found = run_node(tmp_path, script, {"index": index, "asked": list(QUESTIONS)})
    missed = [
        q for (q, place), hits in zip(QUESTIONS.items(), found, strict=True) if place not in hits
    ]
    assert len(QUESTIONS) >= 60
    assert len(missed) <= len(QUESTIONS) / 20, missed
