"""The calculator shows an answer of the model only for the setting on the screen.

A run that has started cannot be stopped. Whoever changes something meanwhile must not see its answer
as the finished result of the new setting (``web/static/js/lauf.js``). The queue is the real one of
``rechenkern.js``; a stand-in for the worker answers when the test says so. It runs with node, as in
``tests/test_web_link.py``.
"""

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths

JS_DIR = paths.REPO_ROOT / "web" / "static" / "js"

STAGE = """
import { Rechenkern } from "./rechenkern.js";
import { createRuns } from "./lauf.js";

// The worker of the model: it takes one request after the other and answers on command.
const asked = [];
globalThis.Worker = class {
  constructor() { this.onmessage = null; Worker.last = this; }
  postMessage(message) { if (message.type === "rechnen") asked.push(message); }
};
const core = new Rechenkern(() => {});
core.start();
// The answer to the request that is running: its own setting, so a mix-up shows.
function finish(ok = true) {
  const { id, request } = asked.shift();
  const answer = ok
    ? { ok, result: { of: request.values, based_on: request.based_on, financing_need: request.need || null } }
    : { ok, message: "stops" };
  Worker.last.onmessage({ data: { type: "ergebnis", id, ms: 1, answer } });
  return new Promise((resolve) => setTimeout(resolve)); // everyone who waited has read it
}
const now = { scenario: "base", values: {}, need: { start: 2030, year: 2050 } };
const runs = createRuns({
  core: () => core,
  now: () => now,
  idOf: (scenario, values) => JSON.stringify([scenario, Object.entries(values).sort()]),
});
// What reaches the screen, in order: the setting of the answer, or null for an answer that is dropped.
const screen = [];
const put = (answer) => screen.push(answer && (answer.ok ? answer.result.of : answer.message));
const full = () => { runs.full().then(put); };
const live = () => { runs.live().then(put); };
const valid = () => { const { scenario, values, result, need } = runs.lastValid(); return { scenario, values, of: result && result.of, need }; };
const show = (value) => console.log(JSON.stringify(value));
"""


def play(tmp_path: Path, script: str) -> Any:
    """What the script prints (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    for name in ("lauf.js", "rechenkern.js"):
        shutil.copyfile(JS_DIR / name, tmp_path / name)
    (tmp_path / "package.json").write_text('{"type": "module"}', encoding="utf-8")
    source = tmp_path / "test.js"
    source.write_text(STAGE + script, encoding="utf-8")
    done = subprocess.run(
        [node, str(source)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def test_the_answer_of_a_run_that_was_under_way_is_not_the_result_of_the_new_setting(
    tmp_path: Path,
) -> None:
    """Two quick changes: the first run has started, so its answer still comes. It is no result."""
    answer = play(
        tmp_path,
        """
now.values = { age: 66 };
full();
now.values = { age: 66, vat: 2.4 }; // changed while the model computes the first one
const between = [];
full();
await finish();
between.push([...screen]); // still «computing»
await finish();
show({ between, screen });
""",
    )
    assert answer["between"] == [[None]]
    assert answer["screen"] == [None, {"age": 66, "vat": 2.4}]


def test_of_many_changes_only_the_last_one_reaches_the_screen(tmp_path: Path) -> None:
    """The one that runs and those that wait are all overtaken; going back counts as the last."""
    many, back = play(
        tmp_path,
        """
for (const age of [66, 67, 68, 69]) { now.values = { age }; full(); }
while (asked.length) await finish();
const many = [...screen];
screen.length = 0;
now.values = { age: 66 }; full();
now.values = { age: 67 }; full();
now.values = { age: 66 }; full(); // back again: the first run fits
await finish();
const back = [...screen];
while (asked.length) await finish();
show([many, back]);
""",
    )
    assert [one for one in many if one] == [{"age": 69}]
    assert many.count(None) == 3
    assert {"age": 66} in back


@pytest.mark.parametrize(
    ("change", "last"),
    [
        ('now.scenario = "low"', {"age": 66}),
        ("now.need = { start: 2030, year: 2060 }", {"age": 66}),
        ("now.values = { stored: 1 }", {"stored": 1}),
    ],
    ids=["scenario", "financing need", "stored solution or link"],
)
def test_another_scenario_target_year_or_solution_overtakes_a_run(
    tmp_path: Path, change: str, last: dict[str, Any]
) -> None:
    """The same slider values with another scenario or target year are another setting."""
    answer = play(
        tmp_path,
        f"""
now.values = {{ age: 66 }};
full();
{change};
full();
await finish();
const first = [...screen];
const pair = valid();
await finish();
show({{ first, screen, pair, end: valid(), now }});
""",
    )
    assert answer["first"] == [None]
    assert answer["screen"] == [None, last]
    # the setting to fall back on always has its own scenario, result and target year
    assert answer["pair"]["scenario"] == "base"
    assert answer["pair"]["values"] == answer["pair"]["of"] == {"age": 66}
    assert answer["pair"]["need"] == {"start": 2030, "year": 2050}
    assert answer["end"]["scenario"] == answer["now"]["scenario"]
    assert answer["end"]["values"] == answer["end"]["of"] == last
    assert answer["end"]["need"] == answer["now"]["need"]


def test_after_a_reset_no_late_answer_comes_back(tmp_path: Path) -> None:
    """Neither on the screen nor as the setting to fall back on when a later run stops."""
    answer = play(
        tmp_path,
        """
now.values = { age: 66 };
full();
now.values = {};
runs.clear();
await finish();
const reset = [...screen, valid()];
now.values = { impossible: 1 };
full();
await finish(false);
show({ reset, screen, end: valid() });
""",
    )
    empty = {"scenario": "base", "values": {}, "of": None, "need": None}
    assert answer["reset"] == [None, empty]
    assert answer["screen"] == [None, "stops"]
    assert answer["end"] == empty


def test_an_error_of_an_overtaken_setting_is_not_shown(tmp_path: Path) -> None:
    answer = play(
        tmp_path,
        """
now.values = { impossible: 1 };
full();
now.values = { age: 66 };
full();
await finish(false);
await finish();
show({ screen, end: valid().values });
""",
    )
    assert answer == {"screen": [None, {"age": 66}], "end": {"age": 66}}


def test_while_a_slider_moves_the_chart_follows_and_stops_with_it(tmp_path: Path) -> None:
    """During the gesture an answer may lag behind the slider. After it, only the exact one counts."""
    answer = play(
        tmp_path,
        """
runs.move();
now.values = { age: 65.1 }; live();
now.values = { age: 65.5 }; live();
await finish();
const during = [...screen];
now.values = { age: 66 };
runs.rest(); // let go at 66, the run for 65.5 is still under way
await finish();
const after = [...screen];
screen.length = 0;
runs.move();
now.values = { age: 67 }; live();
runs.rest(); // let go exactly there
await finish();
const exact = [...screen];
screen.length = 0;
runs.move();
now.values = { age: 68 }; live();
runs.rest();
runs.move(); // the next slider moves already
now.values = { age: 68, vat: 2 };
await finish();
show({ during, after, exact, next: screen, kept: valid().values });
""",
    )
    assert answer["during"] == [{"age": 65.1}]
    assert answer["after"] == [{"age": 65.1}, None]
    assert answer["exact"] == [{"age": 67}]
    assert answer["next"] == [None]
    assert answer["kept"] == {}  # only a full run makes a setting to fall back on


def test_every_change_of_the_calculator_goes_through_this_rule() -> None:
    """The calculator asks the model for its own setting only here, and one place starts the run, so
    no way (slider, scenario, reset, stored solution, link, target year) can go around it."""
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    assert re.findall(r"kern\.rechnen\((.*?)\)", script) == ['"base", {}']  # the self-test
    assert script.count("setTimeout(calculate") == 1
    assert script.count("runs.full()") == 1 and script.count("runs.live()") == 1


def test_a_movement_ends_when_the_pointer_lets_go() -> None:
    """A slider pulled away and back to where it was sends no «change» (Chromium and Firefox). The
    movement must end anyway, or «rechnet» stays for good."""
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    listener = 'for (const end of ["pointerup", "pointercancel", "touchend"]) addEventListener('
    assert script.count(listener + "end, () => setTimeout(settle));") == 1
