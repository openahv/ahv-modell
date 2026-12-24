"""The address of the calculator: which settings a link carries and what is no setting.

``web/static/js/einstellung.js`` reads the part of the address after «#». A link may name a slider
the website no longer offers (Entscheid Q-2.10, point 7) or a value outside its range; the page
leaves it out and says so, as with every name it does not know. A jump mark on the page or the card
of a slider is no setting, so following one keeps the settings. Other documents link to the
uncertain assumptions this way (Entscheid L-3.6). The logic runs with node, as in
``tests/test_web_ux.py``.
"""

from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any

import pytest

from ahv_model import paths, web_export

JS_DIR = paths.REPO_ROOT / "web" / "static" / "js"
LOGIC = JS_DIR / "einstellung.js"

SCRIPT = """
import { readFileSync } from "node:fs";
const { isTarget, readSettings, writeSettings } = await import(process.argv[2]);
const { annahmen, hashes } = JSON.parse(readFileSync(process.argv[3], "utf-8"));
const answer = hashes.map((hash) => {
  const read = readSettings(annahmen, ["base", "low", "high"], hash);
  return { target: isTarget(hash), ...read, again: writeSettings(annahmen, read.scenario, read.values, "1") };
});
console.log(JSON.stringify(answer));
"""


def uncertain_of_the_page() -> dict[str, Any]:
    """Of ``daten/unsicher.json`` what the page needs to read a setting."""
    return {
        "assumptions": [
            {
                "id": name,
                "base_only": one.base_only,
                "alternatives": [{"id": other} for other in one.alternatives],
            }
            for name, one in web_export.inputs().assumptions.assumptions.items()
        ]
    }


def read(tmp_path: Path, hashes: list[str]) -> list[dict[str, Any]]:
    """What the page reads from each address (skipped without node)."""
    node = shutil.which("node")
    if node is None:
        pytest.skip("node is not installed")
    data = web_export.inputs().parameter_set
    parameters: dict[str, Any] = {
        key: {"slider": web_export.slider_entry(p, data)} for key, p in data.parameters.items()
    }
    for name in ("solidarity_fund_start_year", "reference_age_pass_through_labour"):
        parameters[name]["values"] = {"base": data[name].value}
    script, content = tmp_path / "read.mjs", tmp_path / "input.json"
    logic = tmp_path / "einstellung.mjs"  # node takes the ending as the sign of a module
    shutil.copyfile(LOGIC, logic)
    script.write_text(SCRIPT, encoding="utf-8")
    annahmen = {"parameters": parameters, "uncertain": uncertain_of_the_page()}
    content.write_text(json.dumps({"annahmen": annahmen, "hashes": hashes}), encoding="utf-8")
    done = subprocess.run(
        [node, str(script), logic.as_uri(), str(content)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(done.stdout)


def test_a_link_names_the_settings_the_calculator_leaves_out(tmp_path: Path) -> None:
    """Outside the range, no longer offered, unknown to the model, unreadable; the period and the
    scenario are no settings."""
    good, dropped = read(
        tmp_path,
        [
            "#s=low&vat_ahv_standard_rate_points=2.4&immigration=120000&von=2025&bis=2130&bsv=1",
            "#vat_ahv_standard_rate_points=9&pension_index=240&birth_capital_return_difference=0.01"
            "&reference_age_men=abc&inflation=0.02",
        ],
    )
    assert good["scenario"] == "low"
    assert good["values"] == {
        "vat_ahv_standard_rate_points": 2.4,
        "immigration": {"support": 120000},
    }
    assert good["dropped"] == []
    assert dropped["values"] == {"inflation": {"support": 0.02}}
    assert dropped["dropped"] == [
        "vat_ahv_standard_rate_points",
        "pension_index",
        "birth_capital_return_difference",
        "reference_age_men",
    ]


def test_an_old_link_with_a_fixed_payout_year_of_the_solidarity_fund_still_holds(
    tmp_path: Path,
) -> None:
    """Links from before the duration name the year of the payout: the same year comes out of the
    first payment, in the link or 2030, plus the years until the payout (Entscheid D-6.4)."""
    old, years = "solidarity_fund_payout_start_year", "solidarity_fund_payout_after_years"
    start = "solidarity_fund_start_year"
    hashes = [f"#{old}=2080", f"#{old}=2095&{start}=2045", f"#{start}=2060&{old}=2050"]
    answers = read(tmp_path, [*hashes, f"#{start}=2026&{old}=2130", f"#{old}=abc", f"#{old}=2200"])
    assert [answer["values"] for answer in answers] == [
        {years: 50},
        {years: 50, start: 2045},
        {years: 0, start: 2060},  # paid from the first payment on, as before
        {years: 104, start: 2026},
        {},
        {},
    ]
    assert [answer["dropped"] for answer in answers] == [[], [], [], [], [old], [old]]


def test_an_old_link_with_one_pass_through_means_the_claim_and_the_work(tmp_path: Path) -> None:
    """Before the split one value held for both. A link that names only the claim keeps its result;
    a new link names both, so moving only the claim leaves the work on its default."""
    claim, work = "reference_age_pass_through", "reference_age_pass_through_labour"
    old, both, default, only_work = read(
        tmp_path,
        [f"#{claim}=0.8", f"#{claim}=0.8&{work}=0.3", f"#{claim}=0.8&{work}=0.5", f"#{work}=0.7"],
    )
    assert old["values"] == {claim: 0.8, work: 0.8}
    assert both["values"] == {claim: 0.8, work: 0.3}
    assert default["values"] == {claim: 0.8}
    assert only_work["values"] == {work: 0.7}
    for answer in (old, both, default, only_work):
        assert read(tmp_path, [f"#{answer['again']}"])[0]["values"] == answer["values"]


def test_a_link_gives_back_the_settings_it_was_written_from(tmp_path: Path) -> None:
    reform = '{"reform":{"value":67,"start":2030,"per_year":0.25}}'
    near = '{"support":1.6,"near":{"year":2032,"level":1.3},"from_measured":false}'
    first = read(tmp_path, [f"#s=high&reference_age_men={reform}&total_fertility_rate={near}"])[0]
    assert first["values"]["reference_age_men"] == json.loads(reform)
    assert first["values"]["total_fertility_rate"] == json.loads(near)
    again = read(tmp_path, [f"#{first['again']}"])[0]
    assert (again["scenario"], again["values"]) == (first["scenario"], first["values"])


def test_a_jump_mark_or_the_card_of_a_slider_is_no_setting(tmp_path: Path) -> None:
    targets = ["#inhalt", "#regler=immigration", "#topf=birth_capital", "#unsicher", "#u-pflege"]
    settings = ["", "#s=low", "#immigration=120000", "#von=2025&bis=2130", "#regler=a_b&s=low"]
    answers = read(tmp_path, [*targets, *settings])
    assert [answer["target"] for answer in answers] == [True] * 5 + [False] * 5
    assert [answer["dropped"] for answer in answers] == [[]] * 10


def test_a_link_switches_on_every_uncertain_assumption_with_or_without_underscore(
    tmp_path: Path,
) -> None:
    """``#assumption.neue_renten=lang`` and ``#assumption.pflege=ganz``, alone, with a law and all
    at once (Entscheid L-3.6)."""
    listed = web_export.inputs().assumptions
    single = [
        (f"assumption.{name}", other)
        for name, one in listed.assumptions.items()
        for other in one.alternatives
    ]
    assert any("_" in name for name, _ in single) and any("_" not in name for name, _ in single)
    answers = read(tmp_path, [f"#{name}={other}" for name, other in single])
    assert [answer["values"] for answer in answers] == [{name: other} for name, other in single]
    assert [answer["again"] for answer in answers] == [f"{n}={other}&v=1" for n, other in single]
    together = [
        {f"assumption.{name}": other for name, other in values.items()}
        for values in listed.together.values()
    ]
    links = ["#" + "&".join(f"{n}={other}" for n, other in values.items()) for values in together]
    law = {"vat_ahv_standard_rate_points": 2.4}
    joined = read(
        tmp_path, [*links, f"{links[0]}&vat_ahv_standard_rate_points=2.4&von=2025&bis=2130"]
    )
    assert [answer["values"] for answer in joined] == [*together, {**together[0], **law}]
    assert [answer["dropped"] for answer in [*answers, *joined]] == [[]] * (len(single) + 3)


def test_a_link_names_everything_it_does_not_know(tmp_path: Path) -> None:
    """A slip in a link is said and not swallowed: a name nobody knows, an assumption or a value
    that does not exist, and the point a mail program takes along at the end of a sentence."""
    known = "s=high&v=1.0.0&von=2025&bis=2130&bsv=1&rueck=1"
    links = {
        "#pflege=ganz": ["pflege"],
        "#assumptions.pflege=ganz": ["assumptions.pflege"],
        "#assumption.gibt_es_nicht=lang": ["assumption.gibt_es_nicht"],
        "#assumption.pflege=ganz.": ["assumption.pflege"],
        f"#{known}&Rentenalter=67&gibt_es_nicht=1": ["Rentenalter", "gibt_es_nicht"],
        "#s=high&assumption.bevoelkerung=eurostat": ["assumption.bevoelkerung"],  # base only
    }
    answers = read(tmp_path, list(links))
    assert [answer["dropped"] for answer in answers] == list(links.values())
    assert [answer["values"] for answer in answers] == [{}] * len(links)


def test_an_empty_value_in_a_link_is_no_zero(tmp_path: Path) -> None:
    """``#immigration=`` was read as no immigration at all, without a word about it."""
    old = "solidarity_fund_payout_start_year"
    links = {"#immigration=": "immigration", "#real_wage_growth=%20": "real_wage_growth"}
    links |= {f"#{old}=": old, "#reference_age_men=": "reference_age_men"}
    answers = read(tmp_path, [*links, "#immigration=0", f"#{old}=2095"])
    empty, [zero, year] = answers[: len(links)], answers[len(links) :]
    assert [answer["dropped"] for answer in empty] == [[name] for name in links.values()]
    assert [answer["values"] for answer in empty] == [{}] * len(links)
    assert (zero["dropped"], zero["values"]) == ([], {"immigration": {"support": 0}})
    assert (year["dropped"], year["values"]) == ([], {"solidarity_fund_payout_after_years": 65})


def test_the_page_knows_every_other_entry_its_scripts_read_from_an_address(tmp_path: Path) -> None:
    """The period, the switches and shared solutions are no slips."""
    scripts = {path.name: path.read_text(encoding="utf-8") for path in JS_DIR.glob("*.js")}
    named = set(
        re.findall(
            r"(?:query|URLSearchParams\((?:[^()]|\([^()]*\))*\))\.get\(\"([a-z]+)\"\)",
            "\n".join(scripts.values()),
        )
    )
    switches = re.search(r"const flags = \{([^}]*)\}", scripts["zeitraum.js"])
    assert switches is not None
    named |= set(re.findall(r"(\w+):", switches.group(1)))
    assert {"s", "v", "von", "bis", "bsv", "rueck", "bild", "varianten"} < named
    assert {"regler", "topf"} < named and len(named) == 10
    [answer] = read(tmp_path, ["#" + "&".join(f"{name}=1" for name in sorted(named))])
    assert (answer["dropped"], answer["values"]) == ([], {})


def test_the_card_a_link_names_stays_in_view_until_someone_takes_over() -> None:
    """On a phone everything stands in one column. The result comes after the jump to the card, with
    the chart of a pot 700 pixels of it, and pushed the card out of sight. Whoever touches, scrolls
    or types has taken over; from then on the page stays where they put it."""
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    assert "if (part) keepInView(() => stacked.matches && scrollToPart(part));" in script
    keep = script[script.index("function keepInView(show)") :]
    keep = keep[: keep.index("\n}\n")]
    assert '["pointerdown", "touchstart", "wheel", "keydown"]' in keep
    assert "watch.disconnect()" in keep
    assert '"#rechner, #rechner .toepfe"' in keep  # beside a longer column a pot changes no height


def test_a_link_shows_what_it_is_about() -> None:
    """The card it names, the chart of a pot («topf=») or the card of its uncertain assumption, on
    the first visit and in a tab that is already open (Entscheid Q-2.10)."""
    script = (JS_DIR / "rechner.js").read_text(encoding="utf-8")
    show = script[script.index("const showWanted = ") :]
    show = show[: show.index("\n  };\n")]
    assert "showPot(pot)" in show and "showCard(named)" in show
    assert "ids.every(isAssumption)" in show and "uncertainty.open(" in show
    assert "showWanted(wanted);" in script and "showWanted(asked);" in script
    change = script[script.index('addEventListener("hashchange"') :]
    assert change.index("const asked = ") < change.index("settled();")  # it rewrites the address
