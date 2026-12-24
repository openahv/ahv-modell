"""«Meine Varianten»: what the website saves in the browser, gives on as link or file and takes from
others (Entscheid G-3.6 (Webseite), point 7). The logic runs with node, as in
``tests/test_web_link.py``."""

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths, web_export
from tests.test_web_link import uncertain_of_the_page

JS_DIR = paths.REPO_ROOT / "web" / "static" / "js"
MODULES = ("einstellung.js", "ruhe.js", "speicher.js", "zeitreihen.js")

STUBS = """
import { readFileSync } from "node:fs";
const { annahmen, input } = JSON.parse(readFileSync(process.argv[3], "utf-8"));
const kept = new Map(); // what the browser keeps when the page closes
globalThis.localStorage = {
  getItem: (key) => kept.get(key) ?? null,
  setItem: (key, value) => { if (input.full) throw new Error("full"); kept.set(key, value); },
  removeItem: (key) => kept.delete(key),
};
globalThis.addEventListener = () => {};
const open = (visit) => import(`${process.argv[2]}?visit=${visit}`); // a new visit of the page
const show = (value) => console.log(JSON.stringify(value));
const plain = (list) => list.map(({ name, colour, values }) => ({ name, colour, values }));
"""


def run_script(tmp_path: Path, script: str, **content: Any) -> Any:
    """What the script prints (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    for name in MODULES:
        shutil.copyfile(JS_DIR / name, tmp_path / name)
    (tmp_path / "package.json").write_text('{"type": "module"}', encoding="utf-8")
    data = web_export.inputs().parameter_set
    parameters = {
        key: {"slider": web_export.slider_entry(p, data)} for key, p in data.parameters.items()
    }
    source, given = tmp_path / "test.js", tmp_path / "input.json"
    source.write_text(STUBS + script, encoding="utf-8")
    annahmen = {"parameters": parameters, "uncertain": uncertain_of_the_page()}
    given.write_text(json.dumps({"annahmen": annahmen, "input": content}), encoding="utf-8")
    done = subprocess.run(
        [node, str(source), (tmp_path / "speicher.js").as_uri(), str(given)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


STAGES = {
    "reform": {
        "value": 66,
        "start": 2030,
        "per_year": 0.25,
        "then": [{"value": 67, "start": 2036, "per_year": None}],
    }
}
POINTS = {"support": 1.5, "near": [{"year": 2030, "level": 1.3}, {"year": 2040, "level": 1.4}]}
VALUES = {
    "reference_age_men": STAGES,
    "total_fertility_rate": POINTS,
    "inflation": {"support": 0.01},
}


def test_solutions_are_still_there_after_the_page_was_closed(tmp_path: Path) -> None:
    before, after, draft = run_script(
        tmp_path,
        """
const first = await open(1);
first.writeDraft("low", { inflation: 0.02 });
first.addSolution({ name: "A", scenario: "low", values: input.values, version: "1" });
const gone = first.draft(); // the draft is the solution now
first.writeDraft("base", { inflation: 0.03 });
const later = await open(2);
show([plain(first.solutions()), plain(later.solutions()), [gone, later.draft().values]]);
""",
        values=VALUES,
    )
    assert before == after == [{"name": "A", "colour": 0, "values": VALUES}]
    assert draft == [None, {"inflation": 0.03}]


def test_a_solution_has_a_name_of_its_own_and_undo_brings_everything_back(tmp_path: Path) -> None:
    answer = run_script(
        tmp_path,
        """
const s = await open(1);
const add = (name, inflation) => s.addSolution({ name, scenario: "base", values: { inflation }, version: "1" });
const all = [1, 2, 3, 4, 5, 6].map((number) => add("Gleich", number / 1000));
const names = s.solutions().map((one) => one.name);
const before = JSON.stringify(s.solutions());
const back = s.removeSolution(all[1].id);
const count = s.solutions().length;
back();
const same = JSON.stringify(s.solutions()) === before;
s.moveSolution(all[0].id, 1);
s.moveSolution(all[5].id, 1); // already the last one
const copy = s.copySolution(all[2].id, "Kopie");
s.changeSolution(copy.id, { values: { inflation: 0.02 } });
show({ names, count, same, order: s.solutions().map((one) => one.name), original: s.solution(all[2].id).values });
""",
    )
    names = ["Gleich", *(f"Gleich ({number})" for number in range(2, 7))]
    assert answer["names"] == names
    assert (answer["count"], answer["same"]) == (5, True)
    assert answer["order"] == [names[1], names[0], *names[2:], "Kopie"]
    assert answer["original"] == {"inflation": 0.003}  # a copy is a solution of its own


def test_the_colours_belong_to_the_solutions_in_the_figure(tmp_path: Path) -> None:
    """Five colours: a visible solution keeps its own, a grey one takes one that is not in view."""
    answer = run_script(
        tmp_path,
        """
const s = await open(1);
const add = (inflation) => s.addSolution({ name: "A", scenario: "base", values: { inflation }, version: "1" });
const all = [1, 2, 3, 4, 5, 6].map((number) => add(number / 1000));
const colours = () => s.solutions().map((one) => one.colour);
const steps = { six: colours() };
s.showSolution(all[0].id, false); // hidden: its colour goes to the grey one
steps.hidden = colours();
s.showSolution(all[0].id, true); // every colour is in view now
steps.shown = colours();
const back = s.removeSolution(all[2].id); // free again: the grey one takes it
steps.removed = colours();
add(0.02); // something else has happened before the undo
back();
steps.undone = colours();
show(steps);
""",
    )
    assert answer["six"] == [0, 1, 2, 3, 4, None]
    assert answer["hidden"] == [None, 1, 2, 3, 4, 0]
    assert answer["shown"] == [None, 1, 2, 3, 4, 0]
    assert answer["removed"] == [2, 1, 3, 4, 0]
    assert answer["undone"] == [2, 1, None, 3, 4, 0, None]


def test_without_storage_the_solutions_last_until_the_page_closes(tmp_path: Path) -> None:
    works, count, later = run_script(
        tmp_path,
        """
const s = await open(1);
s.addSolution({ name: "A", scenario: "base", values: { inflation: 0.01 }, version: "1" });
s.addSolution({ name: "B", scenario: "base", values: { inflation: 0.02 }, version: "1" });
show([s.storageWorks(), s.solutions().length, (await open(2)).solutions().length]);
""",
        full=True,
    )
    assert (works, count, later) == (False, 2, 0)


def test_a_link_and_a_file_hold_the_same_solutions(tmp_path: Path) -> None:
    link, file, length, taken = run_script(
        tmp_path,
        """
const s = await open(1);
s.addSolution({ name: "Länger arbeiten «66»", scenario: "low", values: input.values, version: "1.1", note: "Grund: ä ö ü" });
s.addSolution({ name: "B", scenario: "base", values: { inflation: { support: 0.02 } }, version: "1.1" });
const hash = await s.shareHash(s.solutions(), { title: "Zwei Wege" });
const link = await s.readShare(`#${hash}`, annahmen);
const file = s.readFile(s.fileOf(s.solutions(), { title: "Zwei Wege" }), annahmen);
show([link, file, hash.length, s.takeSolutions(link.varianten)]);
""",
        values=VALUES,
    )
    assert link == file
    assert link["dropped"] == 0 and link["title"] == "Zwei Wege"
    first = link["varianten"][0]
    assert (first["name"], first["note"]) == ("Länger arbeiten «66»", "Grund: ä ö ü")
    assert (first["scenario"], first["values"]) == ("low", VALUES)
    assert length < 700  # short enough for a mail or a chat
    assert taken == 0  # the same solutions are there already


def test_foreign_content_brings_only_what_the_sliders_allow(tmp_path: Path) -> None:
    """A link or a file may come from anybody: other values fall away and are counted."""
    foreign = {
        "openahv": "varianten",
        "title": ["kein Text"],
        "varianten": [
            {
                "name": "x" * 500,
                "scenario": "kein Szenario",
                "colour": 77,
                "values": {
                    "inflation": 0.01,
                    "reference_age_men": 90,
                    "kein_parameter": 1,
                    "constructor": 1,
                    "total_fertility_rate": {"near": [None]},
                    "reference_age_women": {"reform": {"value": 66, "start": 2030, "then": [None]}},
                    "immigration": {"near": [{"year": 2030, "level": "viele"}]},
                    "emigration": "viele",
                },
            },
            None,
        ],
    }
    answer, *nothing = run_script(
        tmp_path,
        """
const s = await open(1);
const shared = async (text) => s.readShare(`#varianten=${text}`, annahmen);
show([
  s.checked(input.foreign, annahmen),
  s.readFile("kein JSON", annahmen),
  s.readFile("{}", annahmen),
  s.readFile("null", annahmen),
  await shared("keinPaket"),
  await shared(""),
]);
""",
        foreign=foreign,
    )
    first, second = answer["varianten"]
    assert first["values"] == {"inflation": {"support": 0.01}}
    assert answer["dropped"] == 7
    assert (first["name"], first["scenario"], first["colour"]) == ("x" * 120, "base", None)
    assert (second["name"], second["values"], answer["title"]) == ("2", {}, "")
    assert nothing == [None] * 5


def test_an_uncertain_assumption_travels_like_a_slider(tmp_path: Path) -> None:
    """In the address, in a file and only with the scenario it was measured at (L-3.6)."""
    answer = run_script(
        tmp_path,
        """
const s = await open(1);
const e = await import("./einstellung.js");
const read = (hash) => e.readSettings(annahmen, ["base", "low", "high"], hash);
const values = { "assumption.neue_renten": "lang", "assumption.pflege": "ganz", inflation: 0.012 };
const address = e.writeSettings(annahmen, "base", values, "1");
const file = (scenario, content) => JSON.stringify({ openahv: "varianten", varianten: [{ name: "A", scenario, values: content }] });
const taken = (scenario, content) => { const { varianten, dropped } = s.readFile(file(scenario, content), annahmen); return { values: varianten[0].values, dropped }; };
show({
  address,
  again: read(address).values,
  unknown: read("#assumption.gibt_es_nicht=x&assumption.pflege=nie").dropped,
  low: read("#s=low&assumption.pflege=ganz&assumption.bevoelkerung=eurostat"),
  file: taken("base", { ...values, "assumption.pflege": "nie" }),
  file_low: taken("low", { "assumption.bevoelkerung": "eurostat", "assumption.pflege": "halb" }),
});
""",
    )
    assert "assumption.neue_renten=lang&assumption.pflege=ganz" in answer["address"]
    both = {"assumption.neue_renten": "lang", "assumption.pflege": "ganz"}
    assert answer["again"] == {**both, "inflation": {"support": 0.012}}
    assert answer["unknown"] == ["assumption.gibt_es_nicht", "assumption.pflege"]
    assert answer["low"]["values"] == {"assumption.pflege": "ganz"}
    assert answer["low"]["dropped"] == ["assumption.bevoelkerung"]
    assert answer["file"]["dropped"] == 1 and "assumption.pflege" not in answer["file"]["values"]
    assert answer["file_low"] == {"values": {"assumption.pflege": "halb"}, "dropped": 1}


def test_the_result_of_a_run_belongs_to_one_state_of_the_model(tmp_path: Path) -> None:
    """A new version finds no old result; the order of the settings does not matter."""
    one, same, newer, other = run_script(
        tmp_path,
        """
const { resultKey } = await open(1);
const now = { version: "1", commit_short: "abc" };
show([
  resultKey(now, "base", { a_b: 1, c_d: 2 }),
  resultKey(now, "base", { c_d: 2, a_b: 1 }),
  resultKey({ ...now, commit_short: "abd" }, "base", { a_b: 1, c_d: 2 }),
  resultKey(now, "low", { a_b: 1, c_d: 2 }),
]);
""",
    )
    assert one == same
    assert len({one, newer, other}) == 3


SETTINGS_SCRIPT = """
const e = await import(new URL("einstellung.js", process.argv[2]));
const show_ = input.points.map((points) => e.settingOfPoints(points, input.year));
show({
  points: show_,
  back: show_.map((setting) => e.pointsOf(setting, input.year)),
  stages: input.stages.map((stages) => e.settingOfStages(stages, 2026)),
  numbers: show_.map((setting) => e.settingNumber(setting)),
});
"""


def test_the_money_lasts_only_while_it_is_invested(tmp_path: Path) -> None:
    """Two years (decision D-2.1): used up, and before that nothing invested any more."""
    answer = run_script(
        tmp_path,
        """
const { fundYears } = await import("./zeitreihen.js");
const cases = [[2045, 2043], [2045, 2045], [2045, 2046], [null, 2060], [null, null]];
show(cases.map(([used, borrowing]) => fundYears({ landmarks: { fund_used_up_first: used, fund_debt_interest_first: borrowing } })));
""",
    )
    assert answer == [
        {"empty": 2045, "idle": 2043, "gone": 2043},
        {"empty": 2045, "idle": None, "gone": 2045},  # not earlier: nothing to add
        {"empty": 2045, "idle": None, "gone": 2045},
        {"empty": None, "idle": 2060, "gone": 2060},  # never used up, but not «never»
        {"empty": None, "idle": None, "gone": None},
    ]


def test_the_model_takes_the_points_and_stages_the_card_writes(tmp_path: Path) -> None:
    """The setting of the card is valid, and the path goes through the points and stages."""
    level = [{"year": 2032, "level": 1.2}, {"year": 2045, "level": 1.6}, {"year": 2055, "level": 1}]
    points = [level, level[:2], level[2:], [level[0], level[2]]]
    stage = {"value": 66, "start": 2030, "per_year": 0.25}
    stages = [
        [stage],
        [stage, {"value": 67, "start": 2036, "per_year": None}],
        [{"value": 66, "start": 2026, "per_year": None}],
    ]
    answer = run_script(tmp_path, SETTINGS_SCRIPT, points=points, stages=stages, year=2055)
    assert answer["back"] == points
    assert answer["numbers"] == [one[-1]["level"] for one in points]
    assert answer["stages"][2] == 66  # as links wrote it before there were stages
    data = web_export.inputs().parameter_set
    for setting, wanted in zip(answer["points"], points, strict=True):
        values = {"total_fertility_rate": setting}
        assert web_export.slider_problems(data, "base", values) == []
        resolved = web_export.resolved_settings("base", values)
        path = dict(zip(resolved.years.tolist(), resolved["total_fertility_rate"], strict=True))
        for point in wanted:
            assert path[point["year"]] == pytest.approx(point["level"], abs=1e-12)
    for setting, wanted in zip(answer["stages"], stages, strict=True):
        values = {"reference_age_men": setting}
        assert web_export.slider_problems(data, "base", values) == []
        path = web_export.calculate("base", values, need=False)["laws"]["reference_age_men"]
        assert path[-1] == wanted[-1]["value"]


def test_the_page_draws_again_only_after_the_click_has_arrived(tmp_path: Path) -> None:
    """A button replaced between press and release loses the click (``ruhe.js``)."""
    counts = run_script(
        tmp_path,
        """
const heard = {};
globalThis.addEventListener = (name, act) => { heard[name] = act; };
const { calm } = await import(new URL("ruhe.js", process.argv[2]));
let count = 0;
const draw = calm(() => { count += 1; });
const counts = [];
draw();
counts.push(count); // nobody presses: at once
heard.pointerdown();
draw();
draw();
counts.push(count); // pressed: the page stands still
heard.pointerup();
counts.push(count); // the click comes first
await new Promise((done) => setTimeout(done, 100));
counts.push(count); // then everything at once
show(counts);
""",
    )
    assert counts == [1, 1, 1, 2]


def test_nothing_the_person_saves_leaves_the_browser() -> None:
    """No script sends anything: the only requests load files of the site itself."""
    scripts = {path.name: path.read_text(encoding="utf-8") for path in JS_DIR.glob("*.js")}
    sending = re.compile(r"sendBeacon|XMLHttpRequest|WebSocket|EventSource|method: *[\"'](?!GET)")
    assert [name for name, text in scripts.items() if sending.search(text)] == []
    assert "document.cookie" not in "".join(scripts.values())
    # Solutions, draft and results lie in the storage of the browser, written in one file only.
    store = re.compile(r"localStorage\.setItem|indexedDB\.open")
    assert [name for name, text in scripts.items() if store.search(text)] == ["speicher.js"]


def test_a_foreign_link_is_never_a_changed_solution_of_ones_own(tmp_path: Path) -> None:
    """Whoever has a solution open and follows a link would overwrite it with «Speichern». Only the
    own change survives a reload of the page as «geändert»."""
    told = run_script(
        tmp_path,
        """
const { addSolution, openedBy, removeSolution } = await open(1);
const own = { inflation: 0.012 };
const one = addSolution({ name: "Eigene", scenario: "base", values: own, version: "1" });
const name = (id) => (id === null ? null : id === one.id ? "Eigene" : "?");
const changed = { inflation: 0.013 }, link = { birth_capital_amount: 30000 };
const text = (values) => JSON.stringify(values);
const left = { id: one.id, setting: text(changed) }; // the tab stood at the own change
const told = {
  same: name(openedBy("base", own, text(own))),
  other_scenario: name(openedBy("low", own, text(own))),
  reloaded: name(openedBy("base", changed, text(changed), left)),
  link_into_the_tab: name(openedBy("base", link, text(link), left)),
  link_while_open: name(openedBy("base", link, text(link))),
  changed_by_a_link: name(openedBy("base", changed, text(changed))),
  nothing_set: name(openedBy("base", {}, text({}), { id: one.id, setting: text({}) })),
};
removeSolution(one.id);
told.deleted_meanwhile = openedBy("base", changed, text(changed), left);
show(told);
""",
    )
    assert told == {
        "same": "Eigene",
        "other_scenario": None,
        "reloaded": "Eigene",
        "link_into_the_tab": None,
        "link_while_open": None,
        "changed_by_a_link": None,
        "nothing_set": None,
        "deleted_meanwhile": None,
    }
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    assert script.count("saved.recognise(true);") == 1  # the page loads
    assert (
        script.count("saved.recognise();\n    saved.draw();") == 1
    )  # another link in the same tab
    solutions = (JS_DIR / "varianten.js").read_text(encoding="utf-8")
    assert "hasSettings() && !borrowed && !sameAs" in solutions  # nor is it the own last state


def test_a_copy_stays_open_beside_its_original(tmp_path: Path) -> None:
    """A copy starts with the setting of its original. The page took the first solution with that
    setting for the open one: The copy stood there as «geändert», after a reload the original was
    open, and the next change went into the original."""
    told = run_script(
        tmp_path,
        """
const { addSolution, copySolution, hasSetting, openedBy } = await open(1);
const values = { inflation: 0.012 };
const one = addSolution({ name: "Original", scenario: "base", values, version: "1" });
const copy = copySolution(one.id, "Kopie");
const name = (id) => ({ [one.id]: "Original", [copy.id]: "Kopie" })[id] ?? id;
const text = JSON.stringify(values);
show({
  both: [hasSetting(one, "base", values), hasSetting(copy, "base", values)],
  reloaded: name(openedBy("base", values, text, { id: copy.id, setting: text })),
  link_like_the_open_copy: name(openedBy("base", values, text, { id: copy.id, setting: null })),
  nothing_open: name(openedBy("base", values, text)),
  another_was_open: name(openedBy("base", values, text, { id: "gone", setting: text })),
});
""",
    )
    assert told == {
        "both": [True, True],
        "reloaded": "Kopie",
        "link_like_the_open_copy": "Kopie",
        "nothing_open": "Original",
        "another_was_open": "Original",
    }
    script = (JS_DIR / "varianten.js").read_text(encoding="utf-8")
    assert "const isSame = (one) => one && hasSetting(one, state.scenario, state.values);" in script
    assert "loading ? left : { id: active, setting: null }" in script
