"""Results the build computes before anyone opens a link (Entscheid G-3.6, point 8).

The browser needs a while to load the model. For the examples, the uncertain assumptions and the
links of ``web/links.yaml`` the result is there at once. Each must be exactly what the calculator
computes for the same link, so the scripts of the page read the address here as well (with node, as
in ``tests/test_web_link.py``).
"""

# The fixtures come from ``test_web_site``; a test names them as its argument.
# ruff: noqa: F811

import json
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths, web_export
from ahv_model.yaml_io import read_yaml
from tests.test_web_link import read as read_links
from tests.test_web_site import Built, build, built, read_json  # noqa: F401

JS_DIR = paths.REPO_ROOT / "web" / "static" / "js"

SCRIPT = """
import { readFileSync } from "node:fs";
import { readSettings, settingId } from "./einstellung.js";
import { createPrepared } from "./vorab.js";
const { annahmen, listed, links, settings } = JSON.parse(readFileSync(process.argv[2], "utf-8"));
const scenarios = ["base", "low", "high"];
const loaded = [];
const find = createPrepared({
  annahmen, scenarios, listed, idOf: settingId,
  load: async (file) => { loaded.push(file); if (file === "broken") throw new Error("404"); return { file, values: "of the file" }; },
});
const read = (address) => readSettings(annahmen, scenarios, `#${address}`);
const wanted = [...links.map(read), ...settings.map((values) => ({ scenario: "base", values }))];
const found = [];
for (const { scenario, values } of wanted) found.push({ asked: values, answer: await find(scenario, values) });
console.log(JSON.stringify({
  read: listed.map(({ address }) => read(address)),
  found,
  other: await find("low", wanted[0].values),
  unknown: await find("base", { inflation: { support: 0.0123 } }),
  none: await find("base", {}),
}));
"""


def ask(tmp_path: Path, **content: Any) -> dict[str, Any]:
    """What the page finds (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    for name in ("einstellung.js", "vorab.js"):
        shutil.copyfile(JS_DIR / name, tmp_path / name)
    (tmp_path / "package.json").write_text('{"type": "module"}', encoding="utf-8")
    source, given = tmp_path / "test.js", tmp_path / "input.json"
    source.write_text(SCRIPT, encoding="utf-8")
    given.write_text(json.dumps(content), encoding="utf-8")
    done = subprocess.run(
        [node, str(source), str(given)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=60,
        check=False,
    )
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


def page_data(folder: Path) -> dict[str, Any]:
    """What the page loads before it reads an address."""
    uncertain = read_json(folder / "unsicher.json")
    return {
        "annahmen": {**read_json(folder / "annahmen.json"), "uncertain": uncertain},
        "listed": read_json(folder / "regler.json")["prepared"],
    }


def links_of_the_list() -> list[str]:
    return read_yaml(build.LINKS_FILE)["links"]


def settings_of_the_assumptions() -> list[dict[str, str]]:
    """Every uncertain assumption with each of its values, and the runs with several together."""
    listed = web_export.inputs().assumptions
    single = [
        {f"assumption.{name}": other}
        for name, one in listed.assumptions.items()
        for other in one.alternatives
    ]
    return single + [dict(listed.settings(name)) for name in listed.together]


def test_every_prepared_result_is_what_the_calculator_computes_for_the_link(
    built: Built, tmp_path: Path
) -> None:
    """The scripts read the address, the model computes what they read, as in the browser."""
    folder = built.dist / "daten"
    data = page_data(folder)
    read = ask(tmp_path, **data, links=[data["listed"][0]["address"]], settings=[])["read"]
    assert len(read) == len(data["listed"]) > 40
    problems = []
    for entry, setting in zip(data["listed"], read, strict=True):
        if setting["dropped"]:
            problems.append(f"{entry['address']}: the page leaves out {setting['dropped']}")
            continue
        request = json.dumps({"based_on": setting["scenario"], "values": setting["values"]})
        answer = json.loads(web_export.calculate_json(request))
        kept = read_json(folder / f"{entry['file']}.json")
        if not answer["ok"]:
            problems.append(f"{entry['address']}: {answer}")
            continue
        differ = [
            key
            for key in answer["result"].keys() | kept.keys()
            if key != "values" and answer["result"].get(key) != kept.get(key)
        ]
        if differ:  # «values» may write the same setting in another way
            problems.append(f"{entry['address']}: {differ}")
    assert not problems, "\n".join(problems)
    files = {path.stem for path in folder.glob("vorab-*.json")}
    assert files == {e["file"] for e in data["listed"] if e["file"].startswith("vorab-")}


def test_every_assumption_and_every_listed_link_has_its_result_at_once(
    built: Built, tmp_path: Path
) -> None:
    """Also with the version, the open card and the period, as «Link kopieren» writes them, and for
    an assumption switched on by a click before the model has loaded."""
    links = links_of_the_list()
    written = [build.address_of(*build.settings_of(link)) for link in links]
    dressed = [f"{link}&regler=immigration&v=1.0.0&von=2025&bis=2130&bsv=1" for link in written]
    settings = settings_of_the_assumptions()
    answer = ask(
        tmp_path,
        **page_data(built.dist / "daten"),
        links=[*links, *written, *dressed],
        settings=settings,
    )
    found = answer["found"]
    assert len(found) == 3 * len(links) + len(settings)
    assert [one["asked"] for one in found if one["answer"] is None] == []
    # the result carries the setting as it was asked for, so a solution saved now keeps it
    assert all(one["answer"]["values"] == one["asked"] for one in found)
    first, second, third = (found[k * len(links) : (k + 1) * len(links)] for k in range(3))
    files = [[one["answer"]["file"] for one in part] for part in (first, second, third)]
    assert files[0] == files[1] == files[2]
    assert answer["other"] is answer["unknown"] is answer["none"] is None


def test_the_page_reads_the_links_of_the_list_as_the_build_does(tmp_path: Path) -> None:
    """The address is read twice, in the build and in the page."""
    links = links_of_the_list()
    page = read_links(tmp_path, [f"#{link}" for link in links])
    assert [one["dropped"] for one in page] == [[]] * len(links)
    assert [(one["scenario"], one["values"]) for one in page] == [
        build.settings_of(link) for link in links
    ]


def test_a_missing_file_is_no_result_and_no_error(tmp_path: Path) -> None:
    annahmen = {"parameters": {}, "uncertain": {"assumptions": []}}
    listed = [{"address": "s=low", "file": "broken"}]
    answer = ask(tmp_path, annahmen=annahmen, listed=listed, links=["s=low"], settings=[])
    assert answer["found"] == [{"asked": {}, "answer": None}]


@pytest.mark.parametrize(
    "link",
    [
        "gibt_es_nicht=1",
        "assumption.pflege=gibt_es_nicht",
        "vat_ahv_standard_rate_points=99",
        "s=mittel&inflation=0.01",
    ],
)
def test_a_link_the_model_does_not_take_stops_the_build(link: str) -> None:
    with pytest.raises(build.BuildError, match=r"links\.yaml"):
        build.prepared_links([build.settings_of(link)])


def test_the_same_setting_is_computed_once(monkeypatch: pytest.MonkeyPatch) -> None:
    """Written in another order or with another version it is the same file."""
    runs: list[str] = []
    monkeypatch.setattr(web_export, "calculate", lambda based_on, values: runs.append(based_on))
    links = ["birth_capital_amount=1&inflation=0.01", "inflation=0.01&birth_capital_amount=1&v=1.0"]
    entries = build.prepared_links([build.settings_of(link) for link in [*links, "s=low"]])
    assert (len(entries), runs) == (2, ["base", "low"])
