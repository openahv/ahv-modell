"""Pulling a point in the chart of a card, with the mouse or a finger.

There is no browser in the tests; the rules of ``ziehen.js`` run with node. What a browser does with
a finger was measured once (Chromium 149): it tells the end of a movement only to the point it
touched, and it moves the page although the point forbids it. Two lines of ``prognose.js`` answer to
that; the last test keeps them.
"""

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths

JS_DIR = paths.REPO_ROOT / "web" / "static" / "js"

FOLLOW = """
import { dragFrom } from "./ziehen.js";
const page = new EventTarget();
const seen = [];
const send = (type, pointerId, x) => page.dispatchEvent(Object.assign(new Event(type), { pointerId, x }));
const pull = (pointerId) => dragFrom({ pointerId }, (event) => seen.push(event.x), () => seen.push("end"), page);
"""


def run(script: str, tmp_path: Path) -> Any:
    """What a script prints as JSON (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    shutil.copyfile(JS_DIR / "ziehen.js", tmp_path / "ziehen.js")
    (tmp_path / "package.json").write_text('{"type": "module"}', encoding="utf-8")
    file = tmp_path / "test.js"
    file.write_text(script, encoding="utf-8")
    done = subprocess.run(
        [node, str(file)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


@pytest.mark.parametrize("ending", ["pointerup", "pointercancel"])
def test_a_pull_follows_one_pointer_and_ends_once(ending: str, tmp_path: Path) -> None:
    """Also when the browser breaks it off; a second finger neither moves nor ends it."""
    script = f"""{FOLLOW}
pull(1);
send("pointermove", 1, 10); send("pointermove", 2, 99); send("pointerup", 2); send("pointermove", 1, 11);
send("{ending}", 1); send("{ending}", 1); send("pointermove", 1, 12);
console.log(JSON.stringify(seen));
"""
    assert run(script, tmp_path) == [10, 11, "end"]


def test_the_next_pull_starts_anew(tmp_path: Path) -> None:
    script = f"""{FOLLOW}
pull(1); send("pointermove", 1, 1); send("pointerup", 1);
pull(1); send("pointermove", 1, 2); send("pointercancel", 1);
console.log(JSON.stringify(seen));
"""
    assert run(script, tmp_path) == [1, "end", 2, "end"]


def test_a_finger_reaches_farther_than_the_mouse_and_takes_the_nearest_point(
    tmp_path: Path,
) -> None:
    script = """
import { nearest, reachOf } from "./ziehen.js";
const handles = [{ name: "a", at: [100, 100] }, { name: "b", at: [130, 100] }];
const take = (x, y, type) => nearest(handles, [x, y], reachOf(type))?.name ?? null;
console.log(JSON.stringify([
  take(105, 104, "mouse"), take(110, 110, "mouse"), take(110, 110, "touch"), take(118, 104, "touch"),
  take(100, 125, "touch"), nearest([], [100, 100], 24) ?? null,
]));
"""
    assert run(script, tmp_path) == ["a", None, "a", "b", None, None]


def test_the_chart_keeps_what_a_finger_needs() -> None:
    """The touched drawing stays in the page until the finger lets go, and the browser may not
    move the page meanwhile. Without either, a pull on a phone ends after its second step."""
    script = (JS_DIR / "prognose.js").read_text(encoding="utf-8")
    assert "if (old !== held) old.remove();" in script
    assert "box.replaceChildren" not in script
    touch = next(line for line in script.splitlines() if '"touchstart"' in line)
    assert "event.preventDefault()" in touch and "{ passive: false }" in touch
